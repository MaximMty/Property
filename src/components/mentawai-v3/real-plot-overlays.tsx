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
// Editorial Cartography Palette (High-Contrast Over Rainforest & Coral Reef)
// ---------------------------------------------------------------------------
const CARTOGRAPHY_STATUS: Record<
  V3PlotStatus,
  {
    washHex: string;
    lineHex: string;
    dotClass: string;
    idleFillOpacity: number;
    idleLineOpacity: number;
    idleLineWidth: number;
  }
> = {
  available: {
    washHex: "#2AD48E",
    lineHex: "#82F0C2",
    dotClass: "bg-[#1F6E4A]",
    idleFillOpacity: 0.19,
    idleLineOpacity: 0.92,
    idleLineWidth: 2.15,
  },
  reserved: {
    washHex: "#F59E0B",
    lineHex: "#FDE068",
    dotClass: "bg-[#B47B2B]",
    idleFillOpacity: 0.19,
    idleLineOpacity: 0.92,
    idleLineWidth: 2.15,
  },
  sold: {
    washHex: "#A8A29E",
    lineHex: "#DDD8CE",
    dotClass: "bg-[#78716C]",
    idleFillOpacity: 0.14,
    idleLineOpacity: 0.84,
    idleLineWidth: 1.95,
  },
};

// ---------------------------------------------------------------------------
// Animated Mentawai Reef Surf-Break Swell-Line Shader
// ---------------------------------------------------------------------------
// Renders organic, curved whitewater wave-crest lines rolling shoreward across
// each verified Mentawai reef break (Rifles, Kandui Left, 4 Bobs, Baby Kandui).
const SURF_SWELL_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SURF_SWELL_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform float uPhaseOffset;
  uniform float uBend;
  uniform float uPeelSkew;
  uniform float uWaveCount;

  varying vec2 vUv;

  void main() {
    // Normalized local break coordinates: x along wave face [-1, 1], y offshore -> shoreward [-1, 1]
    float x = (vUv.x - 0.5) * 2.0;
    float y = (vUv.y - 0.5) * 2.0;

    // Gentle organic ocean swell undulation along the breaking lip
    float ripple =
      sin(x * 4.8 + uTime * 0.62 + uPhaseOffset * 6.28318) * 0.032 +
      sin(x * 10.6 - uTime * 0.94 + y * 2.2) * 0.014;

    // Reef-refraction arc curvature + subtle right/left peeling angle
    float curvedY = y - (x * x) * uBend - x * uPeelSkew + ripple;

    // Continuously rolling parallel wave lines gliding offshore (-y) -> shoreward (+y)
    float travel = curvedY * (uWaveCount * 0.5) - uTime * 0.36 + uPhaseOffset;
    float cell = fract(travel);

    // Distance to crisp moving wave crest line (centered at cell = 0.5)
    float distToCrest = abs(cell - 0.5);
    float centerPeak = 1.0 - smoothstep(0.0, 0.94, abs(x));
    float crestWidth = mix(0.064, 0.128, centerPeak);
    float crestLine = 1.0 - smoothstep(crestWidth * 0.36, crestWidth * 1.38, distToCrest);

    // Soft lacy whitewater foam wake trailing immediately behind the crest (cell < 0.5)
    float behind = max(0.0, 0.5 - cell);
    float foamTrail =
      exp(-behind * 7.8) *
      smoothstep(0.55, 0.45, cell) *
      (0.35 + 0.65 * centerPeak);

    // Subtle shadowed steep wave face immediately ahead of the breaking lip (cell > 0.5)
    // Adds natural wave depth & keeps crests legible even over bright turquoise coral shallows (4 Bobs)
    float ahead = max(0.0, cell - 0.5);
    float troughShadow =
      exp(-ahead * 12.0) *
      smoothstep(0.47, 0.56, cell) *
      (0.28 + 0.72 * centerPeak);

    // Subtle moving surf foam shimmer along the wake
    float foamGrain = 0.78 + 0.22 * sin(x * 16.0 + travel * 5.0 + uTime * 1.15);

    // Seamless elliptical envelope so wave lines materialize offshore and dissolve gently over reef
    float envX = 1.0 - smoothstep(0.24, 0.98, abs(x));
    float envY = smoothstep(-0.98, -0.22, y) * (1.0 - smoothstep(0.22, 0.98, y));
    float radialFade = 1.0 - smoothstep(0.68, 1.0, length(vec2(x * 0.90, y * 0.92)));
    float envelope = envX * envY * radialFade;

    // Gentle Indian Ocean swell-set breathing cadence
    float setCadence = 0.88 + 0.12 * sin(uTime * 0.44 + uPhaseOffset * 6.28318);

    vec3 crestColor = vec3(1.0, 1.0, 1.0);
    vec3 wakeColor = vec3(0.74, 0.94, 0.98);
    vec3 troughColor = vec3(0.04, 0.21, 0.28);

    float brightEnergy = crestLine * 0.98 + foamTrail * 0.46 * foamGrain;
    float shadowEnergy = troughShadow * 0.24 * (1.0 - crestLine);
    float totalEnergy = brightEnergy + shadowEnergy;

    vec3 brightCol = mix(wakeColor, crestColor, clamp(crestLine * 1.2, 0.0, 1.0));
    vec3 finalColor = mix(brightCol, troughColor, clamp(shadowEnergy / max(totalEnergy, 0.0001), 0.0, 0.55));
    float alpha = clamp(totalEnergy * envelope * setCadence * uOpacity, 0.0, 0.96);

    if (alpha < 0.004) discard;
    gl_FragColor = vec4(finalColor, alpha);
  }
`;

interface SurfBreakGeometryConfig {
  /** Unit vector [tx, tz] pointing shoreward along the real reef swell travel direction */
  shoreDir: [number, number];
  /** Span along the wave face in world units (1 unit ≈ 9.78m) */
  width: number;
  /** Sweep distance along swell travel direction in world units */
  depth: number;
  /** Parabolic reef-refraction arc curvature */
  bend: number;
  /** Subtle directional peel skew (+ right-hander, - left-hander) */
  peelSkew: number;
  /** Number of rolling wave crests across the break window */
  waveCount: number;
}

const SURF_BREAK_SWELL_CONFIG: Record<string, SurfBreakGeometryConfig> = {
  rifles: {
    shoreDir: [-0.79, -0.61],
    width: 46,
    depth: 32,
    bend: 0.24,
    peelSkew: 0.14,
    waveCount: 3.2,
  },
  "kandui-left": {
    shoreDir: [0.65, -0.76],
    width: 44,
    depth: 30,
    bend: 0.26,
    peelSkew: -0.15,
    waveCount: 3.2,
  },
  "four-bobs": {
    shoreDir: [-0.82, 0.57],
    width: 44,
    depth: 30,
    bend: 0.22,
    peelSkew: 0.1,
    waveCount: 3.0,
  },
  "baby-kandui": {
    shoreDir: [0.91, 0.41],
    width: 48,
    depth: 32,
    bend: 0.28,
    peelSkew: -0.11,
    waveCount: 3.0,
  },
};

const DEFAULT_SURF_SWELL_CONFIG: SurfBreakGeometryConfig = {
  shoreDir: [0, -1],
  width: 34,
  depth: 24,
  bend: 0.24,
  peelSkew: 0.0,
  waveCount: 3.0,
};

interface SurfSwellUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: THREE.IUniform<number>;
  uOpacity: THREE.IUniform<number>;
  uPhaseOffset: THREE.IUniform<number>;
  uBend: THREE.IUniform<number>;
  uPeelSkew: THREE.IUniform<number>;
  uWaveCount: THREE.IUniform<number>;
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
        0.18
      );
      const linePts = buildTerrainPerimeterLinePoints(
        polygonXZ,
        terrainField,
        0.32,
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

    let targetFillOpacity = palette.idleFillOpacity;
    if (isDimmed) {
      targetFillOpacity = 0.02;
    } else if (isSelected) {
      targetFillOpacity = 0.1;
    } else if (isHovered) {
      targetFillOpacity = 0.3;
    } else if (anySelected) {
      targetFillOpacity = 0.06;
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
  const borderColor = isHovered
    ? "#FFFFFF"
    : isSelected
      ? "#FAF8F4"
      : palette.lineHex;
  const borderOpacity = isDimmed
    ? 0.16
    : isHovered
      ? 0.98
      : isSelected
        ? 0.96
        : anySelected
          ? 0.48
          : palette.idleLineOpacity;
  const lineWidth = isSelected
    ? 2.9
    : isHovered
      ? 2.8
      : palette.idleLineWidth;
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
          opacity={palette.idleFillOpacity}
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
// Terrain-Conforming Surf-Break Swell Patch Geometry Builder
// ---------------------------------------------------------------------------
// Conforms each surf-break patch smoothly above the real DEM/reef mesh so shallow
// reef elevation never clips the rolling wave lines while island ridges still occlude properly.
function buildTerrainConformingSurfGeometry(
  centerX: number,
  centerZ: number,
  swellYaw: number,
  width: number,
  depth: number,
  terrainField: RealTerrainField,
  yOffset = 0.48,
  segments = 14
): THREE.BufferGeometry {
  const cosY = Math.cos(swellYaw);
  const sinY = Math.sin(swellYaw);
  const stride = segments + 1;

  const positions = new Float32Array(stride * stride * 3);
  const uvs = new Float32Array(stride * stride * 2);
  const indices: number[] = [];

  let pIdx = 0;
  let uIdx = 0;

  for (let iv = 0; iv <= segments; iv++) {
    const v = iv / segments;
    const lz = -(v - 0.5) * depth;

    for (let iu = 0; iu <= segments; iu++) {
      const u = iu / segments;
      const lx = (u - 0.5) * width;

      const rx = lx * cosY + lz * sinY;
      const rz = -lx * sinY + lz * cosY;
      const wy = terrainField.sampleWorldY(centerX + rx, centerZ + rz) + yOffset;

      positions[pIdx++] = rx;
      positions[pIdx++] = wy;
      positions[pIdx++] = rz;

      uvs[uIdx++] = u;
      uvs[uIdx++] = v;
    }
  }

  for (let iv = 0; iv < segments; iv++) {
    for (let iu = 0; iu < segments; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = (iv + 1) * stride + iu + 1;
      const d = (iv + 1) * stride + iu;
      indices.push(a, b, c, a, c, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

// ---------------------------------------------------------------------------
// Animated Mentawai Surf Break Marker (Rolling Ocean Swell Lines)
// ---------------------------------------------------------------------------
interface SurfBreakMarkerProps {
  surfBreak: MentawaiSurfBreak;
  index: number;
  terrainField: RealTerrainField;
  terrainVersion: number;
  anyPlotSelected: boolean;
}

function SurfBreakMarker({
  surfBreak,
  index,
  terrainField,
  terrainVersion,
  anyPlotSelected,
}: SurfBreakMarkerProps) {
  const config =
    SURF_BREAK_SWELL_CONFIG[surfBreak.id] ?? DEFAULT_SURF_SWELL_CONFIG;

  const [centerX, centerZ] = React.useMemo(
    () => latLonToWorldXZ(surfBreak.latLon[0], surfBreak.latLon[1]),
    [surfBreak.latLon]
  );

  // Orient local +v (wave travel direction) strictly shoreward along real reef swell vector
  const swellYaw = React.useMemo(() => {
    const [tx, tz] = config.shoreDir;
    return Math.atan2(-tx, -tz);
  }, [config.shoreDir]);

  const shortName = React.useMemo(
    () => formatShortSurfBreakName(surfBreak.name),
    [surfBreak.name]
  );

  const { swellGeometry, labelY } = React.useMemo(() => {
    void terrainVersion;
    const geo = buildTerrainConformingSurfGeometry(
      centerX,
      centerZ,
      swellYaw,
      config.width,
      config.depth,
      terrainField,
      0.48,
      14
    );
    const centerTerrainY = terrainField.sampleWorldY(centerX, centerZ);
    return {
      swellGeometry: geo,
      labelY: centerTerrainY + 1.95,
    };
  }, [
    centerX,
    centerZ,
    swellYaw,
    config.width,
    config.depth,
    terrainField,
    terrainVersion,
  ]);

  React.useEffect(() => {
    return () => {
      swellGeometry.dispose();
    };
  }, [swellGeometry]);

  const swellShader = React.useMemo(() => {
    const uniforms: SurfSwellUniforms = {
      uTime: { value: 0 },
      uOpacity: { value: 0.9 },
      uPhaseOffset: { value: index * 0.29 },
      uBend: { value: config.bend },
      uPeelSkew: { value: config.peelSkew },
      uWaveCount: { value: config.waveCount },
    };

    const material = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: SURF_SWELL_VERTEX_SHADER,
      fragmentShader: SURF_SWELL_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });

    return { uniforms, material };
  }, [index, config.bend, config.peelSkew, config.waveCount]);

  React.useEffect(() => {
    return () => {
      swellShader.material.dispose();
    };
  }, [swellShader]);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const ease = 1 - Math.exp(-dt * 6.0);
    const targetOpacity = anyPlotSelected ? 0.36 : 0.92;

    swellShader.uniforms.uTime.value = state.clock.elapsedTime;
    swellShader.uniforms.uOpacity.value = THREE.MathUtils.lerp(
      swellShader.uniforms.uOpacity.value,
      targetOpacity,
      ease
    );
  });

  return (
    <group position={[centerX, 0, centerZ]} name={`surf-break-${surfBreak.id}`}>
      {/* Terrain-conforming animated curved surf-swell wave lines rolling shoreward across the reef */}
      <mesh
        geometry={swellGeometry}
        material={swellShader.material}
        raycast={noopRaycast}
        renderOrder={4}
      />

      {/* Understated translucent dark-ink editorial surf break label positioned cleanly above the wave lines */}
      <Html
        position={[0, labelY, 0]}
        center
        zIndexRange={[8, 0]}
        style={{ pointerEvents: "none" }}
      >
        <div
          className={`pointer-events-none -translate-y-7 select-none whitespace-nowrap rounded border border-[#F8F6F1]/20 bg-[#0B171D]/[0.68] px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.12em] text-[#F8F6F1]/95 shadow-sm backdrop-blur-sm transition-opacity duration-300 ${
            anyPlotSelected ? "opacity-45" : "opacity-95"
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

    return { stakeGeometries };
  }, []);

  React.useEffect(() => {
    return () => {
      shared.stakeGeometries.rod.dispose();
      shared.stakeGeometries.cap.dispose();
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
        surfBreaks.map((surfBreak, idx) => (
          <SurfBreakMarker
            key={surfBreak.id}
            surfBreak={surfBreak}
            index={idx}
            terrainField={terrainField}
            terrainVersion={terrainVersion}
            anyPlotSelected={anySelected}
          />
        ))}
    </group>
  );
}
