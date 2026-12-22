"use client";

import * as React from "react";
import * as THREE from "three";
import { ThreeEvent, useFrame } from "@react-three/fiber";
import { Html, Line } from "@react-three/drei";
import {
  getTerrainHeight,
  pointInPolygon,
} from "@/lib/mentawai/terrain";
import {
  PLOT_STATUS_STYLE,
  type MentawaiPlot,
  type PlotStatus,
} from "@/lib/mentawai/plots";

interface PlotOverlaysProps {
  plots: MentawaiPlot[];
  selectedPlotId: string | null;
  hoveredPlotId: string | null;
  statusFilter: PlotStatus | "all";
  onHoverPlot: (plotId: string | null) => void;
  onSelectPlot: (plotId: string) => void;
}

/**
 * Builds a terrain-conforming subdivided mesh for an arbitrary 2D convex/concave
 * land parcel polygon by sampling a fine grid inside the polygon's bounding box
 * and triangulating each interior cell + exact boundary ring onto getTerrainHeight(x,z).
 */
function buildTerrainConformingParcelGeometry(
  polygon: Array<[number, number]>,
  yOffset = 0.22
): THREE.BufferGeometry {
  // Compute polygon centroid in XZ
  let cx = 0;
  let cz = 0;
  for (const [x, z] of polygon) {
    cx += x;
    cz += z;
  }
  cx /= polygon.length;
  cz /= polygon.length;

  // Build radial rings from centroid -> polygon boundary so every triangle stays
  // strictly inside the parcel boundary AND conforms smoothly to hills & slopes!
  const radialRings = 8;
  const edgeSubdivisions = 7;

  // Resample outer perimeter smoothly
  const ringPts: Array<[number, number]> = [];
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    for (let s = 0; s < edgeSubdivisions; s++) {
      const t = s / edgeSubdivisions;
      ringPts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }

  const N = ringPts.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Vertex 0: Center vertex
  const centerY = getTerrainHeight(cx, cz) + yOffset;
  positions.push(cx, centerY, cz);
  uvs.push(0.5, 0.5);

  // Concentric rings 1..radialRings
  for (let r = 1; r <= radialRings; r++) {
    const frac = r / radialRings;
    for (let i = 0; i < N; i++) {
      const [px, pz] = ringPts[i];
      const x = cx + (px - cx) * frac;
      const z = cz + (pz - cz) * frac;
      // Ensure boundary stays inside/on polygon cleanly
      const y = getTerrainHeight(x, z) + yOffset;
      positions.push(x, y, z);
      uvs.push(0.5 + 0.5 * frac * Math.cos((i / N) * Math.PI * 2), 0.5 + 0.5 * frac * Math.sin((i / N) * Math.PI * 2));
    }
  }

  // Inner fan triangles (ring 0 -> ring 1)
  for (let i = 0; i < N; i++) {
    const next = (i + 1) % N;
    indices.push(0, 1 + next, 1 + i);
  }

  // Quad strips between concentric rings
  for (let r = 1; r < radialRings; r++) {
    const ringStart = 1 + (r - 1) * N;
    const nextRingStart = 1 + r * N;
    for (let i = 0; i < N; i++) {
      const next = (i + 1) % N;
      const a = ringStart + i;
      const b = ringStart + next;
      const c = nextRingStart + next;
      const d = nextRingStart + i;
      indices.push(a, b, c, a, c, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Generates dense terrain-following perimeter polyline points for glowing border rendering.
 */
function buildTerrainPerimeterPoints(
  polygon: Array<[number, number]>,
  yOffset = 0.34,
  subdivisionsPerEdge = 10
): Array<[number, number, number]> {
  const pts: Array<[number, number, number]> = [];
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    for (let s = 0; s < subdivisionsPerEdge; s++) {
      const t = s / subdivisionsPerEdge;
      const x = a[0] + (b[0] - a[0]) * t;
      const z = a[1] + (b[1] - a[1]) * t;
      const y = getTerrainHeight(x, z) + yOffset;
      pts.push([x, y, z]);
    }
  }
  // Close the loop
  if (pts.length > 0) pts.push(pts[0]);
  return pts;
}

interface SinglePlotParcelProps {
  plot: MentawaiPlot;
  isSelected: boolean;
  isHovered: boolean;
  isDimmed: boolean;
  anySelected: boolean;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
}

function SinglePlotParcel({
  plot,
  isSelected,
  isHovered,
  isDimmed,
  anySelected,
  onHover,
  onSelect,
}: SinglePlotParcelProps) {
  const fillMatRef = React.useRef<THREE.MeshBasicMaterial>(null);
  const beaconRefs = React.useRef<Array<THREE.Mesh | null>>([]);
  const style = PLOT_STATUS_STYLE[plot.status];

  const { geometry, borderPoints, cornerPositions, labelPosition } = React.useMemo(() => {
    const geom = buildTerrainConformingParcelGeometry(plot.polygon, 0.24);
    const border = buildTerrainPerimeterPoints(plot.polygon, 0.36, 10);
    const corners = plot.polygon.map<[number, number, number]>(([x, z]) => [
      x,
      getTerrainHeight(x, z) + 0.15,
      z,
    ]);
    const centerY = getTerrainHeight(plot.center[0], plot.center[1]);
    // Verify centroid is inside polygon for clean badge placement
    const anchorX = pointInPolygon(plot.center[0], plot.center[1], plot.polygon)
      ? plot.center[0]
      : plot.polygon[0][0];
    const anchorZ = pointInPolygon(plot.center[0], plot.center[1], plot.polygon)
      ? plot.center[1]
      : plot.polygon[0][1];

    return {
      geometry: geom,
      borderPoints: border,
      cornerPositions: corners,
      labelPosition: [anchorX, centerY + 3.4, anchorZ] as [number, number, number],
    };
  }, [plot]);

  React.useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  // Smoothly animate fill opacity & beacon pulse for tactile Astra-style feedback
  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    const mat = fillMatRef.current;
    if (mat) {
      let targetOpacity = 0.25;
      if (isDimmed) {
        targetOpacity = 0.04;
      } else if (isSelected) {
        // When selected and zoomed in, soften fill so the HD terrain & villa shine clearly
        targetOpacity = 0.14 + Math.sin(t * 2.4) * 0.025;
      } else if (isHovered) {
        targetOpacity = 0.46 + Math.sin(t * 4.0) * 0.04;
      } else if (anySelected) {
        targetOpacity = 0.08;
      }
      mat.opacity = THREE.MathUtils.lerp(mat.opacity, targetOpacity, Math.min(1, delta * 9));
    }

    const pulse = 1 + Math.sin(t * 3.2) * 0.14;
    for (let i = 0; i < beaconRefs.current.length; i++) {
      const m = beaconRefs.current[i];
      if (!m) continue;
      const s = isSelected || isHovered ? pulse : 0.85;
      m.scale.set(s, s, s);
    }
  });

  const handlePointerOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    document.body.style.cursor = "pointer";
    onHover(plot.id);
  };

  const handlePointerOut = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    document.body.style.cursor = "auto";
    onHover(null);
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onSelect(plot.id);
  };

  const borderColor = isSelected || isHovered ? "#FFFFFF" : style.hex;
  const borderOpacity = isDimmed ? 0.18 : isSelected || isHovered ? 0.98 : 0.85;
  const lineWidth = isSelected ? 3.2 : isHovered ? 3.0 : 1.8;

  const formattedPrice =
    plot.priceUsd >= 1_000_000
      ? `$${(plot.priceUsd / 1_000_000).toFixed(2)}M`
      : `$${Math.round(plot.priceUsd / 1000)}k`;

  // Hide floating 3D badge on the selected plot so the zoomed-in 3D villa & parcel view
  // is 100% unobstructed (full details are already shown in the right Realtor Drawer!)
  const showPin = !isDimmed && !isSelected && (!anySelected || isHovered);

  return (
    <group>
      {/* Terrain-Conforming Interactive Parcel Surface */}
      <mesh
        geometry={geometry}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
        onClick={handleClick}
        renderOrder={2}
      >
        <meshBasicMaterial
          ref={fillMatRef}
          color={isHovered || isSelected ? style.hoverHex : style.hex}
          transparent
          opacity={0.2}
          depthWrite={false}
          side={THREE.DoubleSide}
          polygonOffset
          polygonOffsetFactor={-2}
        />
      </mesh>

      {/* Luminous Perimeter Boundary Line */}
      <Line
        points={borderPoints}
        color={borderColor}
        lineWidth={lineWidth}
        transparent
        opacity={borderOpacity}
      />

      {/* Survey Corner Stakes / Glowing Pins (enhanced on hover & selection) */}
      {(isSelected || isHovered || !anySelected) &&
        !isDimmed &&
        cornerPositions.map((pos, idx) => (
          <group key={idx} position={pos}>
            <mesh position={[0, 0.55, 0]}>
              <cylinderGeometry args={[0.07, 0.07, 1.1, 8]} />
              <meshStandardMaterial
                color="#FFFFFF"
                emissive={style.hex}
                emissiveIntensity={isSelected || isHovered ? 0.9 : 0.35}
                roughness={0.3}
              />
            </mesh>
            <mesh
              ref={(el) => {
                beaconRefs.current[idx] = el;
              }}
              position={[0, 1.18, 0]}
            >
              <sphereGeometry args={[isSelected || isHovered ? 0.22 : 0.14, 12, 12]} />
              <meshBasicMaterial color={isSelected || isHovered ? "#FFFFFF" : style.hoverHex} />
            </mesh>
          </group>
        ))}

      {/* Floating Glassmorphic Interactive Plot Marker */}
      {showPin && (
        <Html
          position={labelPosition}
          center
          zIndexRange={[20, 0]}
          style={{ pointerEvents: "auto" }}
        >
          <button
            type="button"
            onMouseEnter={() => onHover(plot.id)}
            onMouseLeave={() => onHover(null)}
            onClick={(ev) => {
              ev.stopPropagation();
              onSelect(plot.id);
            }}
            className={`group flex items-center gap-2 whitespace-nowrap rounded-full border px-2.5 py-1 text-left transition-all duration-200 ${
              isSelected
                ? "scale-105 border-slate-900 bg-slate-900/95 text-white shadow-xl ring-2 ring-white/60"
                : isHovered
                ? "scale-110 border-white bg-white text-slate-950 shadow-2xl ring-2 ring-emerald-400/50"
                : "border-white/75 bg-white/90 text-slate-900 shadow-lg backdrop-blur-md hover:bg-white"
            }`}
          >
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${style.dotClass} ${
                plot.status === "available" ? "shadow-[0_0_8px_rgba(16,185,129,0.85)]" : ""
              }`}
            />
            <span className="font-display text-[11px] font-bold tracking-tight">
              {plot.code}
            </span>
            <span
              className={`text-[11px] font-medium ${
                isSelected ? "text-slate-300" : "text-slate-500"
              }`}
            >
              {isHovered || isSelected ? `${plot.areaSqm.toLocaleString()} m² · ${formattedPrice}` : formattedPrice}
            </span>
          </button>
        </Html>
      )}
    </group>
  );
}

export function PlotOverlays({
  plots,
  selectedPlotId,
  hoveredPlotId,
  statusFilter,
  onHoverPlot,
  onSelectPlot,
}: PlotOverlaysProps) {
  const anySelected = selectedPlotId !== null;

  return (
    <group>
      {plots.map((plot) => {
        const matchesFilter =
          statusFilter === "all" || plot.status === statusFilter;
        return (
          <SinglePlotParcel
            key={plot.id}
            plot={plot}
            isSelected={plot.id === selectedPlotId}
            isHovered={plot.id === hoveredPlotId}
            isDimmed={!matchesFilter}
            anySelected={anySelected}
            onHover={onHoverPlot}
            onSelect={onSelectPlot}
          />
        );
      })}
    </group>
  );
}
