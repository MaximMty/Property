"use client";

import * as React from "react";
import * as THREE from "three";
import { ThreeEvent, useFrame } from "@react-three/fiber";
import { Html, Line } from "@react-three/drei";
import {
  latLonToWorldXZ,
  type RealTerrainField,
} from "@/lib/mentawai-v3/geo";
import type {
  MentawaiSurfBreak,
  RealMentawaiPlot,
  V3PlotStatus,
} from "@/lib/mentawai-v3/plots";

export interface RealPlotOverlaysProps {
  plots: RealMentawaiPlot[];
  surfBreaks: MentawaiSurfBreak[];
  terrainField: RealTerrainField;
  terrainVersion: number;
  selectedPlotId: string | null;
  hoveredPlotId: string | null;
  statusFilter: V3PlotStatus | "all";
  showSurfBreaks: boolean;
  onHoverPlot: (plotId: string | null) => void;
  onSelectPlot: (plotId: string) => void;
}

const noopRaycast: THREE.Object3D["raycast"] = () => {};

// ---------------------------------------------------------------------------
// Quiet Natural Editorial Cartography Palette (Aman / Architectural Survey)
// ---------------------------------------------------------------------------
const CARTOGRAPHY_STATUS: Record<
  V3PlotStatus,
  {
    washHex: string;
    lineHex: string;
    dotClass: string;
  }
> = {
  available: {
    washHex: "#1F6E4A",
    lineHex: "#1F6E4A",
    dotClass: "bg-[#1F6E4A]",
  },
  reserved: {
    washHex: "#B47B2B",
    lineHex: "#B47B2B",
    dotClass: "bg-[#B47B2B]",
  },
  sold: {
    washHex: "#78716C",
    lineHex: "#78716C",
    dotClass: "bg-[#78716C]",
  },
};

// ---------------------------------------------------------------------------
// Terrain-Conforming Parcel Geometry Builders
// ---------------------------------------------------------------------------
function buildTerrainConformingParcelGeometry(
  polygonXZ: Array<[number, number]>,
  terrainField: RealTerrainField,
  yOffset = 0.14
): THREE.BufferGeometry {
  let cx = 0;
  let cz = 0;
  for (const [x, z] of polygonXZ) {
    cx += x;
    cz += z;
  }
  cx /= polygonXZ.length;
  cz /= polygonXZ.length;

  const radialRings = 8;
  const edgeSubdivisions = 8;

  const ringPts: Array<[number, number]> = [];
  for (let i = 0; i < polygonXZ.length; i++) {
    const a = polygonXZ[i];
    const b = polygonXZ[(i + 1) % polygonXZ.length];
    for (let s = 0; s < edgeSubdivisions; s++) {
      const t = s / edgeSubdivisions;
      ringPts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }

  const n = ringPts.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const centerY = terrainField.sampleWorldY(cx, cz) + yOffset;
  positions.push(cx, centerY, cz);
  uvs.push(0.5, 0.5);

  for (let r = 1; r <= radialRings; r++) {
    const frac = r / radialRings;
    for (let i = 0; i < n; i++) {
      const [px, pz] = ringPts[i];
      const x = cx + (px - cx) * frac;
      const z = cz + (pz - cz) * frac;
      const y = terrainField.sampleWorldY(x, z) + yOffset;
      positions.push(x, y, z);
      const angle = (i / n) * Math.PI * 2;
      uvs.push(
        0.5 + 0.5 * frac * Math.cos(angle),
        0.5 + 0.5 * frac * Math.sin(angle)
      );
    }
  }

  for (let i = 0; i < n; i++) {
    const next = (i + 1) % n;
    indices.push(0, 1 + next, 1 + i);
  }

  for (let r = 1; r < radialRings; r++) {
    const ringStart = 1 + (r - 1) * n;
    const nextRingStart = 1 + r * n;
    for (let i = 0; i < n; i++) {
      const next = (i + 1) % n;
      const a = ringStart + i;
      const b = ringStart + next;
      const c = nextRingStart + next;
      const d = nextRingStart + i;
      indices.push(a, b, c, a, c, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3)
  );
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function buildTerrainPerimeterLinePoints(
  polygonXZ: Array<[number, number]>,
  terrainField: RealTerrainField,
  yOffset = 0.22,
  subdivisionsPerEdge = 12
): Array<[number, number, number]> {
  const pts: Array<[number, number, number]> = [];
  for (let i = 0; i < polygonXZ.length; i++) {
    const a = polygonXZ[i];
    const b = polygonXZ[(i + 1) % polygonXZ.length];
    for (let s = 0; s < subdivisionsPerEdge; s++) {
      const t = s / subdivisionsPerEdge;
      const x = a[0] + (b[0] - a[0]) * t;
      const z = a[1] + (b[1] - a[1]) * t;
      const y = terrainField.sampleWorldY(x, z) + yOffset;
      pts.push([x, y, z]);
    }
  }
  if (pts.length > 0) {
    pts.push(pts[0]);
  }
  return pts;
}

function formatCompactUsd(priceUsd: number): string {
  if (priceUsd >= 1_000_000) {
    return `$${(priceUsd / 1_000_000).toFixed(2)}M`;
  }
  return `$${Math.round(priceUsd / 1000)}k`;
}

function formatShortSurfBreakName(name: string): string {
  return name.replace(/\s*\([^)]*\)$/, "");
}

// ---------------------------------------------------------------------------
// Shared Reusable Architectural Survey Stake Geometries
// ---------------------------------------------------------------------------
interface SharedStakeGeometries {
  rod: THREE.CylinderGeometry;
  cap: THREE.SphereGeometry;
}

// ---------------------------------------------------------------------------
// Single Real Mentawai Architectural Survey Parcel
// ---------------------------------------------------------------------------
interface SingleRealPlotParcelProps {
  plot: RealMentawaiPlot;
  terrainField: RealTerrainField;
  terrainVersion: number;
  isSelected: boolean;
  isHovered: boolean;
  isDimmed: boolean;
  anySelected: boolean;
  stakeGeometries: SharedStakeGeometries;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
}

function SingleRealPlotParcel({
  plot,
  terrainField,
  terrainVersion,
  isSelected,
  isHovered,
  isDimmed,
  anySelected,
  stakeGeometries,
  onHover,
  onSelect,
}: SingleRealPlotParcelProps) {
  const fillMatRef = React.useRef<THREE.MeshBasicMaterial>(null);
  const isPointerInsideRef = React.useRef(false);

  const palette = CARTOGRAPHY_STATUS[plot.status];

  // Rebuild terrain-conforming geometries cleanly whenever real DEM updates
  const { fillGeometry, borderPoints, cornerPositions, labelPosition } =
    React.useMemo(() => {
      void terrainVersion;

      const polygonXZ = plot.polygonLatLon.map(([lat, lon]) =>
        latLonToWorldXZ(lat, lon)
      );
      const [centerX, centerZ] = latLonToWorldXZ(
        plot.centerLatLon[0],
        plot.centerLatLon[1]
      );
      const centerY = terrainField.sampleWorldY(centerX, centerZ);

      const fillGeo = buildTerrainConformingParcelGeometry(
        polygonXZ,
        terrainField,
        0.14
      );
      const linePts = buildTerrainPerimeterLinePoints(
        polygonXZ,
        terrainField,
        0.22,
        12
      );
      const corners = polygonXZ.map<[number, number, number]>(([x, z]) => [
        x,
        terrainField.sampleWorldY(x, z) + 0.1,
        z,
      ]);

      return {
        fillGeometry: fillGeo,
        borderPoints: linePts,
        cornerPositions: corners,
        labelPosition: [centerX, centerY + 2.5, centerZ] as [
          number,
          number,
          number,
        ],
      };
    }, [plot, terrainField, terrainVersion]);

  React.useEffect(() => {
    return () => {
      fillGeometry.dispose();
    };
  }, [fillGeometry]);

  // Ensure cursor never stays stuck if component unmounts while hovered
  React.useEffect(() => {
    return () => {
      if (isPointerInsideRef.current) {
        document.body.style.cursor = "auto";
        isPointerInsideRef.current = false;
      }
    };
  }, []);

  // Quiet, steady opacity transition on terrain wash (zero pulsing or shimmer)
  useFrame((_, rawDelta) => {
    const fillMat = fillMatRef.current;
    if (!fillMat) return;

    const dt = Math.min(rawDelta, 0.05);
    const ease = 1 - Math.exp(-dt * 9.0);

    let targetFillOpacity = 0.11;
    if (isDimmed) {
      targetFillOpacity = 0.02;
    } else if (isSelected) {
      targetFillOpacity = 0.09;
    } else if (isHovered) {
      targetFillOpacity = 0.26;
    } else if (anySelected) {
      targetFillOpacity = 0.045;
    }

    fillMat.opacity = THREE.MathUtils.lerp(
      fillMat.opacity,
      targetFillOpacity,
      ease
    );
  });

  const handlePointerOver = (e: ThreeEvent<PointerEvent>) => {
    if (isDimmed) return;
    e.stopPropagation();
    isPointerInsideRef.current = true;
    document.body.style.cursor = "pointer";
    onHover(plot.id);
  };

  const handlePointerOut = (e: ThreeEvent<PointerEvent>) => {
    if (!isPointerInsideRef.current) return;
    e.stopPropagation();
    isPointerInsideRef.current = false;
    document.body.style.cursor = "auto";
    onHover(null);
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    if (isDimmed) return;
    e.stopPropagation();
    onSelect(plot.id);
  };

  const isHighlighted = isHovered || isSelected;
  const borderColor = isHighlighted ? "#FAF8F4" : palette.lineHex;
  const borderOpacity = isDimmed
    ? 0.14
    : isHighlighted
      ? 0.94
      : anySelected
        ? 0.36
        : 0.78;
  const lineWidth = isSelected ? 2.6 : isHovered ? 2.2 : 1.5;
  const showSurveyStakes = !isDimmed && (isHighlighted || !anySelected);

  // Strictly hidden when selected (unobstructed beach & canopy view) or dimmed
  const showFloatingTag =
    !isDimmed && !isSelected && (!anySelected || isHovered);

  const formattedPrice = formatCompactUsd(plot.priceUsd);

  return (
    <group name={`real-parcel-${plot.id}`}>
      {/* 1. Subtle Terrain-Conforming Natural Land Wash */}
      <mesh
        geometry={fillGeometry}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
        onClick={handleClick}
        renderOrder={2}
      >
        <meshBasicMaterial
          ref={fillMatRef}
          color={palette.washHex}
          transparent
          opacity={0.11}
          depthWrite={false}
          side={THREE.DoubleSide}
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-2}
        />
      </mesh>

      {/* 2. Crisp Hairline Terrain-Conforming Boundary Line */}
      <Line
        points={borderPoints}
        color={borderColor}
        lineWidth={lineWidth}
        transparent
        opacity={borderOpacity}
      />

      {/* 3. Minimalist Static Corner Architectural Survey Stakes */}
      {showSurveyStakes &&
        cornerPositions.map((pos, idx) => (
          <group key={idx} position={pos}>
            <mesh
              geometry={stakeGeometries.rod}
              position={[0, 0.5, 0]}
              raycast={noopRaycast}
            >
              <meshStandardMaterial
                color="#F4F1EA"
                roughness={0.88}
                metalness={0.04}
              />
            </mesh>
            <mesh
              geometry={stakeGeometries.cap}
              position={[0, 1.04, 0]}
              raycast={noopRaycast}
            >
              <meshStandardMaterial
                color={isHighlighted ? "#FAF8F4" : "#EAE5DA"}
                roughness={0.82}
                metalness={0.04}
              />
            </mesh>
          </group>
        ))}

      {/* 4. Refined Warm-Ivory Editorial Floating Plot Tag */}
      {showFloatingTag && (
        <Html
          position={labelPosition}
          center
          zIndexRange={[10, 0]}
          style={{ pointerEvents: "auto" }}
        >
          <div className="flex flex-col items-center">
            <button
              type="button"
              onMouseEnter={() => onHover(plot.id)}
              onMouseLeave={() => onHover(null)}
              onClick={(ev) => {
                ev.stopPropagation();
                onSelect(plot.id);
              }}
              className={`flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-0.5 text-left backdrop-blur-sm transition-colors duration-150 ${
                isHovered
                  ? "border-stone-900/35 bg-[#FAF8F4] text-[#161614] shadow-md"
                  : "border-stone-900/20 bg-[#F8F6F1]/[0.94] text-[#161614] shadow-sm hover:border-stone-900/35 hover:bg-[#FAF8F4]"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${palette.dotClass}`}
              />
              <span className="text-[11px] font-medium tracking-[0.01em] text-[#161614] tabular-nums">
                {isHovered
                  ? `${plot.code} · ${plot.areaSqm.toLocaleString("en-US")} m² · ${formattedPrice}`
                  : `${plot.code} · ${formattedPrice}`}
              </span>
            </button>
            <div
              className={`h-2 w-px transition-opacity duration-150 ${
                isHovered ? "bg-[#FAF8F4]/90" : "bg-[#FAF8F4]/55"
              }`}
            />
          </div>
        </Html>
      )}
    </group>
  );
}

// ---------------------------------------------------------------------------
// Calm Editorial Mentawai Surf Break Marker (Static, No Pulsing)
// ---------------------------------------------------------------------------
interface SurfBreakMarkerProps {
  surfBreak: MentawaiSurfBreak;
  anyPlotSelected: boolean;
  ringGeometry: THREE.RingGeometry;
}

function SurfBreakMarker({
  surfBreak,
  anyPlotSelected,
  ringGeometry,
}: SurfBreakMarkerProps) {
  const worldPos = React.useMemo<[number, number, number]>(() => {
    const [x, z] = latLonToWorldXZ(surfBreak.latLon[0], surfBreak.latLon[1]);
    return [x, 0.14, z];
  }, [surfBreak.latLon]);

  const shortName = React.useMemo(
    () => formatShortSurfBreakName(surfBreak.name),
    [surfBreak.name]
  );

  return (
    <group position={worldPos} name={`surf-break-${surfBreak.id}`}>
      {/* Single static crisp hairline white-cyan reef marker ring */}
      <mesh
        geometry={ringGeometry}
        rotation={[-Math.PI / 2, 0, 0]}
        raycast={noopRaycast}
        renderOrder={2}
      >
        <meshBasicMaterial
          color="#E6F6F8"
          transparent
          opacity={anyPlotSelected ? 0.18 : 0.35}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Understated translucent dark-ink editorial surf break label */}
      <Html
        position={[0, 1.35, 0]}
        center
        zIndexRange={[8, 0]}
        style={{ pointerEvents: "none" }}
      >
        <div
          className={`pointer-events-none select-none whitespace-nowrap rounded border border-[#F8F6F1]/15 bg-[#0B171D]/68 px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.12em] text-[#F8F6F1]/90 backdrop-blur-sm transition-opacity duration-300 ${
            anyPlotSelected ? "opacity-45" : "opacity-90"
          }`}
        >
          {shortName}
        </div>
      </Html>
    </group>
  );
}

// ---------------------------------------------------------------------------
// Exported Main Component: <RealPlotOverlays />
// ---------------------------------------------------------------------------
export function RealPlotOverlays({
  plots,
  surfBreaks,
  terrainField,
  terrainVersion,
  selectedPlotId,
  hoveredPlotId,
  statusFilter,
  showSurfBreaks,
  onHoverPlot,
  onSelectPlot,
}: RealPlotOverlaysProps) {
  const anySelected = selectedPlotId !== null;

  // Shared geometries disposed cleanly on unmount
  const shared = React.useMemo(() => {
    const stakeGeometries: SharedStakeGeometries = {
      rod: new THREE.CylinderGeometry(0.05, 0.05, 1.0, 10),
      cap: new THREE.SphereGeometry(0.085, 12, 10),
    };
    const surfRing = new THREE.RingGeometry(0.96, 1.06, 48);

    return { stakeGeometries, surfRing };
  }, []);

  React.useEffect(() => {
    return () => {
      shared.stakeGeometries.rod.dispose();
      shared.stakeGeometries.cap.dispose();
      shared.surfRing.dispose();
    };
  }, [shared]);

  return (
    <group name="real-karangmajat-plot-overlays">
      {plots.map((plot) => {
        const matchesFilter =
          statusFilter === "all" || plot.status === statusFilter;
        return (
          <SingleRealPlotParcel
            key={plot.id}
            plot={plot}
            terrainField={terrainField}
            terrainVersion={terrainVersion}
            isSelected={plot.id === selectedPlotId}
            isHovered={plot.id === hoveredPlotId}
            isDimmed={!matchesFilter}
            anySelected={anySelected}
            stakeGeometries={shared.stakeGeometries}
            onHover={onHoverPlot}
            onSelect={onSelectPlot}
          />
        );
      })}

      {showSurfBreaks &&
        surfBreaks.map((surfBreak) => (
          <SurfBreakMarker
            key={surfBreak.id}
            surfBreak={surfBreak}
            anyPlotSelected={anySelected}
            ringGeometry={shared.surfRing}
          />
        ))}
    </group>
  );
}
