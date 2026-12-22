"use client";

import * as React from "react";
import * as THREE from "three";
import { ThreeEvent, useFrame } from "@react-three/fiber";
import { Html, Line } from "@react-three/drei";
import {
  latLonToWorldXZ,
  type RealTerrainField,
} from "@/lib/mentawai-v3/geo";
import {
  V3_STATUS_STYLE,
  type MentawaiSurfBreak,
  type RealMentawaiPlot,
  type V3PlotStatus,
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
// Astra 6.3-Inspired Holographic Light-Curtain Perimeter Shaders
// ---------------------------------------------------------------------------
const LIGHT_CURTAIN_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const LIGHT_CURTAIN_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uGlowColor;
  uniform float uTime;
  uniform float uIntensity;
  uniform float uActive;

  varying vec2 vUv;

  void main() {
    // 1. Razor-sharp glowing laser footprint right where the curtain meets terrain
    float baseLaser = exp(-vUv.y * 24.0);
    float innerCore = exp(-vUv.y * 6.5);

    // 2. Smooth architectural vertical fade strictly reaching 0.0 at top edge
    float topFade = smoothstep(1.0, 0.68, vUv.y);
    float curtain = pow(1.0 - vUv.y, 2.3) * topFade;

    // 3. Subtle horizontal architectural scanlines & rising shimmer pulse on hover/selection
    float fineScan = 0.92 + 0.08 * sin(vUv.y * 46.0 - uTime * 2.2);
    float lateralShimmer = 0.93 + 0.07 * sin(vUv.x * 0.72 - uTime * 1.45);
    float wavePos = fract(uTime * 0.36);
    float risePulse = exp(-pow((vUv.y - wavePos) * 7.2, 2.0)) * topFade * (1.0 - vUv.y * 0.55);

    float energy =
      curtain * 0.34 * fineScan * lateralShimmer +
      innerCore * 0.30 +
      baseLaser * (0.68 + 0.38 * uActive) +
      risePulse * (0.04 + 0.38 * uActive);

    // Blend status color toward luminous highlight and crisp white along laser base
    vec3 col = mix(uColor, uGlowColor, clamp(innerCore * 0.55 + uActive * 0.28, 0.0, 1.0));
    col = mix(col, vec3(1.0), baseLaser * (0.28 + 0.52 * uActive));

    float alpha = clamp(energy * uIntensity * topFade, 0.0, 1.0);
    if (alpha < 0.002) discard;

    gl_FragColor = vec4(col, alpha);
  }
`;

interface RibbonUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uColor: THREE.IUniform<THREE.Color>;
  uGlowColor: THREE.IUniform<THREE.Color>;
  uTime: THREE.IUniform<number>;
  uIntensity: THREE.IUniform<number>;
  uActive: THREE.IUniform<number>;
}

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
      uvs.push(0.5 + 0.5 * frac * Math.cos(angle), 0.5 + 0.5 * frac * Math.sin(angle));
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
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function buildPerimeterRibbonGeometry(
  polygonXZ: Array<[number, number]>,
  terrainField: RealTerrainField,
  baseYOffset = 0.12,
  wallHeight = 1.6,
  subdivisionsPerEdge = 10
): THREE.BufferGeometry {
  const perimeterPts: Array<[number, number]> = [];
  for (let i = 0; i < polygonXZ.length; i++) {
    const a = polygonXZ[i];
    const b = polygonXZ[(i + 1) % polygonXZ.length];
    for (let s = 0; s < subdivisionsPerEdge; s++) {
      const t = s / subdivisionsPerEdge;
      perimeterPts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  if (perimeterPts.length > 0) {
    perimeterPts.push(perimeterPts[0]);
  }

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  let cumulativeArc = 0;
  for (let i = 0; i < perimeterPts.length; i++) {
    const [x, z] = perimeterPts[i];
    if (i > 0) {
      const [px, pz] = perimeterPts[i - 1];
      cumulativeArc += Math.hypot(x - px, z - pz);
    }
    const groundY = terrainField.sampleWorldY(x, z);
    const bottomY = groundY + baseYOffset;
    const topY = groundY + wallHeight;

    // Bottom vertex (uv.y = 0)
    positions.push(x, bottomY, z);
    uvs.push(cumulativeArc, 0);

    // Top vertex (uv.y = 1)
    positions.push(x, topY, z);
    uvs.push(cumulativeArc, 1);
  }

  const segCount = perimeterPts.length - 1;
  for (let i = 0; i < segCount; i++) {
    const b0 = i * 2;
    const t0 = b0 + 1;
    const b1 = (i + 1) * 2;
    const t1 = b1 + 1;
    indices.push(b0, b1, t1, b0, t1, t0);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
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
// Shared Reusable Survey-Pin Geometries (Disposed Cleanly by Parent)
// ---------------------------------------------------------------------------
interface SharedPinGeometries {
  rod: THREE.CylinderGeometry;
  cap: THREE.OctahedronGeometry;
  collar: THREE.RingGeometry;
}

// ---------------------------------------------------------------------------
// Single Real Mentawai Holographic Plot Parcel
// ---------------------------------------------------------------------------
interface SingleRealPlotParcelProps {
  plot: RealMentawaiPlot;
  terrainField: RealTerrainField;
  terrainVersion: number;
  isSelected: boolean;
  isHovered: boolean;
  isDimmed: boolean;
  anySelected: boolean;
  pinGeometries: SharedPinGeometries;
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
  pinGeometries,
  onHover,
  onSelect,
}: SingleRealPlotParcelProps) {
  const fillMatRef = React.useRef<THREE.MeshBasicMaterial>(null);
  const capRefs = React.useRef<Array<THREE.Mesh | null>>([]);
  const isPointerInsideRef = React.useRef(false);

  const style = V3_STATUS_STYLE[plot.status];

  // Rebuild all terrain-conforming geometries cleanly whenever real DEM loads (terrainVersion)
  const {
    fillGeometry,
    ribbonGeometry,
    borderPoints,
    cornerPositions,
    labelPosition,
  } = React.useMemo(() => {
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
    const ribbonGeo = buildPerimeterRibbonGeometry(
      polygonXZ,
      terrainField,
      0.12,
      1.6,
      10
    );
    const linePts = buildTerrainPerimeterLinePoints(
      polygonXZ,
      terrainField,
      0.22,
      12
    );
    const corners = polygonXZ.map<[number, number, number]>(([x, z]) => [
      x,
      terrainField.sampleWorldY(x, z) + 0.12,
      z,
    ]);

    return {
      fillGeometry: fillGeo,
      ribbonGeometry: ribbonGeo,
      borderPoints: linePts,
      cornerPositions: corners,
      labelPosition: [centerX, centerY + 2.8, centerZ] as [number, number, number],
    };
  }, [plot, terrainField, terrainVersion]);

  React.useEffect(() => {
    return () => {
      fillGeometry.dispose();
      ribbonGeometry.dispose();
    };
  }, [fillGeometry, ribbonGeometry]);

  // Custom Astra-style vertical-fade light-curtain ShaderMaterial
  const ribbonShader = React.useMemo(() => {
    const uniforms: RibbonUniforms = {
      uColor: { value: new THREE.Color(style.hex) },
      uGlowColor: { value: new THREE.Color(style.glowHex) },
      uTime: { value: 0 },
      uIntensity: { value: 0.48 },
      uActive: { value: 0 },
    };

    const material = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: LIGHT_CURTAIN_VERTEX_SHADER,
      fragmentShader: LIGHT_CURTAIN_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });

    return { material, uniforms };
  }, [style.hex, style.glowHex]);

  React.useEffect(() => {
    return () => {
      ribbonShader.material.dispose();
    };
  }, [ribbonShader]);

  // Ensure cursor never stays stuck if component unmounts while hovered
  React.useEffect(() => {
    return () => {
      if (isPointerInsideRef.current) {
        document.body.style.cursor = "auto";
        isPointerInsideRef.current = false;
      }
    };
  }, []);

  // Smooth architectural feedback transitions in useFrame
  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    const ease = 1 - Math.exp(-dt * 8.5);

    // 1. Subtle terrain-conforming parcel fill opacity
    const fillMat = fillMatRef.current;
    if (fillMat) {
      let targetFillOpacity = 0.14;
      if (isDimmed) {
        targetFillOpacity = 0.02;
      } else if (isSelected) {
        targetFillOpacity = 0.09;
      } else if (isHovered) {
        targetFillOpacity = 0.34 + Math.sin(t * 3.4) * 0.015;
      } else if (anySelected) {
        targetFillOpacity = 0.055;
      }
      fillMat.opacity = THREE.MathUtils.lerp(fillMat.opacity, targetFillOpacity, ease);
    }

    // 2. Astra rising vertical light-curtain shader uniforms
    const { uniforms } = ribbonShader;
    uniforms.uTime.value = t;

    let targetRibbonIntensity = 0.52;
    if (isDimmed) {
      targetRibbonIntensity = 0.07;
    } else if (isHovered) {
      targetRibbonIntensity = 1.02;
    } else if (isSelected) {
      targetRibbonIntensity = 0.84;
    } else if (anySelected) {
      targetRibbonIntensity = 0.2;
    }

    const targetActive = !isDimmed && (isHovered || isSelected) ? 1.0 : 0.0;
    uniforms.uIntensity.value = THREE.MathUtils.lerp(
      uniforms.uIntensity.value,
      targetRibbonIntensity,
      ease
    );
    uniforms.uActive.value = THREE.MathUtils.lerp(
      uniforms.uActive.value,
      targetActive,
      ease
    );

    // 3. Subtle corner survey beacon shimmer
    const isBeaconActive = isHovered || isSelected;
    const capScale = isBeaconActive ? 1.12 + Math.sin(t * 3.0) * 0.12 : 0.85;
    for (let i = 0; i < capRefs.current.length; i++) {
      const cap = capRefs.current[i];
      if (!cap) continue;
      cap.scale.setScalar(capScale);
      cap.rotation.y = t * (isBeaconActive ? 1.4 : 0.45) + i * 0.8;
    }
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
  const borderColor = isHighlighted ? "#FFFFFF" : style.hex;
  const borderOpacity = isDimmed
    ? 0.14
    : isHighlighted
      ? 0.96
      : anySelected
        ? 0.42
        : 0.82;
  const lineWidth = isSelected ? 2.6 : isHovered ? 2.5 : 1.6;
  const showSurveyPins = !isDimmed && (isHighlighted || !anySelected);

  // Hide floating <Html> pin when selected (unobstructed 360° beach & villa view) or dimmed
  const showFloatingPin = !isDimmed && !isSelected && (!anySelected || isHovered);

  const formattedPrice = formatCompactUsd(plot.priceUsd);

  return (
    <group name={`real-parcel-${plot.id}`}>
      {/* 1. Subtle Terrain-Conforming Interactive Parcel Fill */}
      <mesh
        geometry={fillGeometry}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
        onClick={handleClick}
        renderOrder={2}
      >
        <meshBasicMaterial
          ref={fillMatRef}
          color={isHighlighted ? style.glowHex : style.hex}
          transparent
          opacity={0.14}
          depthWrite={false}
          side={THREE.DoubleSide}
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-2}
        />
      </mesh>

      {/* 2. Astra-Style Rising Vertical Light-Curtain Perimeter Ribbon */}
      <mesh
        geometry={ribbonGeometry}
        material={ribbonShader.material}
        raycast={noopRaycast}
        renderOrder={4}
      />

      {/* 3. Precision Luminous Terrain-Hugging Perimeter Line */}
      <Line
        points={borderPoints}
        color={borderColor}
        lineWidth={lineWidth}
        transparent
        opacity={borderOpacity}
      />

      {/* 3b. Sleek Slender Glowing Corner Survey Pins */}
      {showSurveyPins &&
        cornerPositions.map((pos, idx) => (
          <group key={idx} position={pos}>
            {/* Subtle ground survey collar */}
            <mesh
              geometry={pinGeometries.collar}
              rotation={[-Math.PI / 2, 0, 0]}
              position={[0, 0.05, 0]}
              raycast={noopRaycast}
              renderOrder={3}
            >
              <meshBasicMaterial
                color={isHighlighted ? "#FFFFFF" : style.glowHex}
                transparent
                opacity={isHighlighted ? 0.82 : 0.45}
                depthWrite={false}
                side={THREE.DoubleSide}
              />
            </mesh>

            {/* Slender architectural titanium survey pin rod */}
            <mesh
              geometry={pinGeometries.rod}
              position={[0, 0.62, 0]}
              raycast={noopRaycast}
            >
              <meshStandardMaterial
                color="#F8FAFC"
                emissive={isHighlighted ? style.glowHex : style.hex}
                emissiveIntensity={isHighlighted ? 1.15 : 0.45}
                roughness={0.25}
                metalness={0.5}
              />
            </mesh>

            {/* Precision luminous diamond survey beacon cap */}
            <mesh
              ref={(el) => {
                capRefs.current[idx] = el;
              }}
              geometry={pinGeometries.cap}
              position={[0, 1.32, 0]}
              raycast={noopRaycast}
            >
              <meshBasicMaterial
                color={isHighlighted ? "#FFFFFF" : style.glowHex}
                transparent
                opacity={isHighlighted ? 0.98 : 0.88}
              />
            </mesh>
          </group>
        ))}

      {/* 4. Floating Luxury Glassmorphic Plot Pin */}
      {showFloatingPin && (
        <Html
          position={labelPosition}
          center
          zIndexRange={[20, 0]}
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
              className={`group flex items-center gap-2 whitespace-nowrap rounded-full border px-2.5 py-1 text-left transition-all duration-200 ${
                isHovered
                  ? "scale-105 border-white bg-white/95 text-slate-950 shadow-[0_12px_32px_rgba(0,0,0,0.45)] ring-1 ring-white/80"
                  : "border-white/20 bg-slate-950/75 text-white shadow-[0_8px_24px_rgba(0,0,0,0.42)] backdrop-blur-md hover:border-white/50 hover:bg-slate-950/90"
              }`}
            >
              <span
                className={`h-2 w-2 shrink-0 rounded-full ring-1 ring-white/35 ${style.dotClass} ${
                  plot.status === "available"
                    ? "shadow-[0_0_8px_rgba(52,211,153,0.85)]"
                    : ""
                }`}
              />
              <span className="font-display text-[11px] font-semibold tracking-tight">
                {plot.code}
              </span>
              <span
                className={`text-[11px] font-medium tabular-nums ${
                  isHovered ? "text-slate-600" : "text-slate-300"
                }`}
              >
                {isHovered
                  ? `${plot.areaSqm.toLocaleString("en-US")} m² · ${formattedPrice}`
                  : formattedPrice}
              </span>
            </button>
            {/* Delicate hairline architectural leader stem */}
            <div
              className={`h-2.5 w-px transition-opacity duration-200 ${
                isHovered
                  ? "bg-gradient-to-b from-white to-transparent opacity-95"
                  : "bg-gradient-to-b from-white/55 to-transparent opacity-70"
              }`}
            />
          </div>
        </Html>
      )}
    </group>
  );
}

// ---------------------------------------------------------------------------
// Real Mentawai Surf Break Ocean Beacon
// ---------------------------------------------------------------------------
interface SurfBreakBeaconProps {
  surfBreak: MentawaiSurfBreak;
  index: number;
  anyPlotSelected: boolean;
  ringGeometry: THREE.RingGeometry;
  coreRingGeometry: THREE.RingGeometry;
}

function SurfBreakBeacon({
  surfBreak,
  index,
  anyPlotSelected,
  ringGeometry,
  coreRingGeometry,
}: SurfBreakBeaconProps) {
  const outerRingARef = React.useRef<THREE.Mesh>(null);
  const outerRingBRef = React.useRef<THREE.Mesh>(null);
  const matARef = React.useRef<THREE.MeshBasicMaterial>(null);
  const matBRef = React.useRef<THREE.MeshBasicMaterial>(null);

  const worldPos = React.useMemo<[number, number, number]>(() => {
    const [x, z] = latLonToWorldXZ(surfBreak.latLon[0], surfBreak.latLon[1]);
    return [x, 0.15, z];
  }, [surfBreak.latLon]);

  const shortName = React.useMemo(
    () => formatShortSurfBreakName(surfBreak.name),
    [surfBreak.name]
  );

  // Gently expanding translucent cyan-white water rings over photographed reef breaks
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const baseOpacity = anyPlotSelected ? 0.22 : 0.46;

    const cycleA = (t * 0.28 + index * 0.23) % 1;
    const cycleB = (cycleA + 0.5) % 1;

    if (outerRingARef.current && matARef.current) {
      const sA = 0.75 + cycleA * 2.85;
      outerRingARef.current.scale.set(sA, sA, 1);
      matARef.current.opacity = Math.sin(cycleA * Math.PI) * baseOpacity;
    }

    if (outerRingBRef.current && matBRef.current) {
      const sB = 0.75 + cycleB * 2.85;
      outerRingBRef.current.scale.set(sB, sB, 1);
      matBRef.current.opacity = Math.sin(cycleB * Math.PI) * baseOpacity;
    }
  });

  return (
    <group position={worldPos} name={`surf-break-${surfBreak.id}`}>
      {/* Steady subtle reef anchor ring */}
      <mesh
        geometry={coreRingGeometry}
        rotation={[-Math.PI / 2, 0, 0]}
        raycast={noopRaycast}
        renderOrder={2}
      >
        <meshBasicMaterial
          color="#CFFAFE"
          transparent
          opacity={anyPlotSelected ? 0.28 : 0.55}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Dual phase-offset expanding ocean swell rings */}
      <mesh
        ref={outerRingARef}
        geometry={ringGeometry}
        rotation={[-Math.PI / 2, 0, 0]}
        raycast={noopRaycast}
        renderOrder={2}
      >
        <meshBasicMaterial
          ref={matARef}
          color="#E0F7FA"
          transparent
          opacity={0.3}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>

      <mesh
        ref={outerRingBRef}
        geometry={ringGeometry}
        rotation={[-Math.PI / 2, 0, 0]}
        raycast={noopRaycast}
        renderOrder={2}
      >
        <meshBasicMaterial
          ref={matBRef}
          color="#A5F3FC"
          transparent
          opacity={0.3}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Ultra-clean compact dark-glass surf tag (non-interactive so it never blocks orbiting) */}
      <Html
        position={[0, 1.45, 0]}
        center
        zIndexRange={[10, 0]}
        style={{ pointerEvents: "none" }}
      >
        <div
          className={`pointer-events-none select-none flex items-center gap-1.5 whitespace-nowrap rounded-full border border-cyan-200/25 bg-slate-950/68 px-2 py-0.5 text-[10px] font-medium tracking-wide text-cyan-50 shadow-[0_6px_20px_rgba(0,0,0,0.35)] backdrop-blur-md transition-all duration-300 ${
            anyPlotSelected ? "scale-90 opacity-50" : "opacity-95"
          }`}
        >
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-300 shadow-[0_0_7px_rgba(103,232,249,0.9)]" />
          <span>{shortName}</span>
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
    const pinGeometries: SharedPinGeometries = {
      rod: new THREE.CylinderGeometry(0.036, 0.042, 1.24, 8),
      cap: new THREE.OctahedronGeometry(0.135, 0),
      collar: new THREE.RingGeometry(0.11, 0.21, 16),
    };
    const surfRing = new THREE.RingGeometry(0.92, 1.12, 36);
    const surfCoreRing = new THREE.RingGeometry(0.32, 0.54, 24);

    return { pinGeometries, surfRing, surfCoreRing };
  }, []);

  React.useEffect(() => {
    return () => {
      shared.pinGeometries.rod.dispose();
      shared.pinGeometries.cap.dispose();
      shared.pinGeometries.collar.dispose();
      shared.surfRing.dispose();
      shared.surfCoreRing.dispose();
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
            pinGeometries={shared.pinGeometries}
            onHover={onHoverPlot}
            onSelect={onSelectPlot}
          />
        );
      })}

      {showSurfBreaks &&
        surfBreaks.map((surfBreak, idx) => (
          <SurfBreakBeacon
            key={surfBreak.id}
            surfBreak={surfBreak}
            index={idx}
            anyPlotSelected={anySelected}
            ringGeometry={shared.surfRing}
            coreRingGeometry={shared.surfCoreRing}
          />
        ))}
    </group>
  );
}
