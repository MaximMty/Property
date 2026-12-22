/**
 * Deterministic Mentawai Island Terrain Heightfield & Geography Math
 * ---------------------------------------------------------------------------
 * Single source of truth shared by:
 *   - High-resolution sculpted 3D island mesh & 2048px terrain texture baker
 *   - Custom GLSL ocean depth/foam/reef-break texture baker
 *   - Instanced palm trees, jungle canopy & coastal boulders
 *   - Terrain-conforming interactive land parcel meshes & boundary lines
 *   - 3D villa concept previews & arrival jetty placement
 *   - Cinematic camera fly-in targets & eye-level viewpoints
 *
 * World scale: 1 Three.js unit ≈ 2.2 meters. Sea level Y = 0.0.
 */

export interface PlotPadDef {
  id: string;
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  rotation: number;
  targetHeight?: number;
  polygon: Array<[number, number]>;
}

// 7 curated Mentawai land plots with exact coordinates matching the island bays & ridges.
// Defined here so terrain heightfield can gently terrace buildable pads while preserving
// organic cliffs, coves, and beachfront slopes.
export const PLOT_GEOMETRIES: PlotPadDef[] = [
  {
    // M-01: West-facing surf beachfront cove overlooking outer reef break
    id: "M-01",
    cx: -36,
    cz: 16,
    rx: 10.5,
    rz: 8.5,
    rotation: 0.35,
    targetHeight: 2.8,
    polygon: [
      [-45.5, 11.0],
      [-31.5, 7.2],
      [-26.5, 19.2],
      [-38.5, 25.0],
      [-46.2, 20.4],
    ],
  },
  {
    // M-02: Sheltered turquoise lagoon beachfront steps from arrival jetty
    id: "M-02",
    cx: -5,
    cz: 29,
    rx: 9.5,
    rz: 7.2,
    rotation: -0.06,
    targetHeight: 2.1,
    polygon: [
      [-14.5, 23.2],
      [4.2, 22.0],
      [5.0, 33.8],
      [-12.6, 35.4],
    ],
  },
  {
    // M-03: Elevated central-east cliffside ridge with 270° panoramic reef views
    id: "M-03",
    cx: 26,
    cz: -4,
    rx: 11.5,
    rz: 9.5,
    rotation: -0.25,
    targetHeight: 11.2,
    polygon: [
      [15.0, -11.5],
      [34.5, -13.5],
      [38.2, 2.5],
      [21.5, 6.2],
      [14.2, -1.5],
    ],
  },
  {
    // M-04: Southeast emerald palm bay beachfront (Reserved)
    id: "M-04",
    cx: 32,
    cz: 20,
    rx: 9.5,
    rz: 8.0,
    rotation: -0.45,
    targetHeight: 3.1,
    polygon: [
      [22.5, 14.2],
      [39.0, 11.5],
      [42.8, 22.8],
      [29.5, 29.2],
      [21.2, 23.8],
    ],
  },
  {
    // M-05: Dramatic northwest Sunset Point waterfront peninsula
    id: "M-05",
    cx: -35,
    cz: -22,
    rx: 11.0,
    rz: 9.0,
    rotation: 0.42,
    targetHeight: 6.4,
    polygon: [
      [-46.5, -26.5],
      [-31.0, -31.8],
      [-23.5, -21.0],
      [-31.2, -11.5],
      [-45.0, -15.2],
    ],
  },
  {
    // M-06: Elevated emerald jungle canopy hillside sanctuary
    id: "M-06",
    cx: -5,
    cz: -14,
    rx: 9.2,
    rz: 8.0,
    rotation: 0.12,
    targetHeight: 12.6,
    polygon: [
      [-14.5, -21.2],
      [4.2, -22.5],
      [6.4, -7.8],
      [-12.5, -5.8],
    ],
  },
  {
    // M-07: Northeast Twin Reef beachfront (Sold – active BuildView villa!)
    id: "M-07",
    cx: 16,
    cz: -30,
    rx: 10.5,
    rz: 7.8,
    rotation: -0.18,
    targetHeight: 3.6,
    polygon: [
      [5.5, -35.8],
      [24.2, -36.5],
      [27.2, -24.8],
      [9.5, -22.8],
    ],
  },
];

// Fast deterministic hash & 2D smooth value noise
function hash2(ix: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

export function noise2D(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3.0 - 2.0 * fx);
  const uz = fz * fz * (3.0 - 2.0 * fz);

  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);

  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

export function fbm2D(x: number, z: number, octaves = 5): number {
  let value = 0;
  let amplitude = 0.5;
  let frequency = 1.0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    value += amplitude * noise2D(x * frequency, z * frequency);
    norm += amplitude;
    frequency *= 2.04;
    amplitude *= 0.48;
  }
  return value / norm;
}

export function ridgeNoise2D(x: number, z: number, octaves = 4): number {
  let value = 0;
  let amplitude = 0.5;
  let frequency = 1.0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    const n = noise2D(x * frequency, z * frequency);
    const ridge = 1.0 - Math.abs(n * 2.0 - 1.0);
    value += amplitude * ridge * ridge;
    norm += amplitude;
    frequency *= 2.08;
    amplitude *= 0.5;
  }
  return value / norm;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function gaussian(x: number, z: number, cx: number, cz: number, rx: number, rz: number): number {
  const dx = (x - cx) / rx;
  const dz = (z - cz) / rz;
  return Math.exp(-(dx * dx + dz * dz));
}

/**
 * Computes raw Mentawai island elevation before plot pad terracing.
 * Features:
 * - Organic crescent tropical island silhouette with sheltered southern turquoise lagoon
 * - Dramatic northwest Sunset Point headland & eastern cliffside ridge
 * - Lush central jungle peak (~18m)
 * - Broad shallow turquoise coral reef shelf offshore (especially SW surf break & S lagoon)
 */
function rawIslandHeight(x: number, z: number): number {
  // Subtle organic coastline warp so bays & headlands feel genuinely Mentawai
  const warpX = (fbm2D(x * 0.018 + 3.1, z * 0.018 - 1.7, 3) - 0.5) * 18.0;
  const warpZ = (fbm2D(x * 0.018 - 5.4, z * 0.018 + 4.2, 3) - 0.5) * 18.0;
  const wx = x + warpX;
  const wz = z + warpZ;

  // Main island massing composed of natural volcanic lobes
  const mainBody = gaussian(wx, wz, 0, -4, 52, 42) * 18.0;
  const westPeninsula = gaussian(wx, wz, -38, -16, 26, 20) * 11.2;
  const southwestCove = gaussian(wx, wz, -36, 16, 24, 19) * 7.8;
  const eastHeadland = gaussian(wx, wz, 34, -2, 26, 23) * 13.5;
  const southeastBay = gaussian(wx, wz, 33, 21, 22, 18) * 7.4;
  const northeastReefPoint = gaussian(wx, wz, 18, -32, 24, 18) * 8.2;
  const southLagoonBeach = gaussian(wx, wz, -2, 24, 24, 17) * 6.5;

  // Carve out the sheltered southern turquoise swimming lagoon (bay mouth at x≈12, z≈46)
  const lagoonCarve = gaussian(x, z, 11, 44, 18, 15) * 7.8;
  // Carve out a subtle western surf cove between M-05 and M-01
  const westBayCarve = gaussian(x, z, -56, -2, 16, 15) * 5.2;

  const baseMass =
    Math.max(
      mainBody,
      westPeninsula,
      southwestCove,
      eastHeadland,
      southeastBay,
      northeastReefPoint,
      southLagoonBeach
    ) +
    0.28 * (westPeninsula + eastHeadland + southLagoonBeach) -
    lagoonCarve -
    westBayCarve;

  // Broad shallow Mentawai coral reef shelf surrounding the island
  const reefShelf = gaussian(wx, wz, -4, 4, 84, 72) * 7.2;
  // Outer southwest Mentawai surf reef bar (creates realistic offshore breaking waves!)
  const outerSurfReef = gaussian(x, z, -64, 34, 24, 14) * 3.1;

  // Multi-scale natural terrain ridges and fine topographic texture
  const ridge = ridgeNoise2D(x * 0.025 + 11.2, z * 0.025 - 7.3, 4);
  const detail = fbm2D(x * 0.07 - 2.1, z * 0.07 + 9.4, 3) - 0.5;

  // Combine seabed (-11.5) + reef shelf + land mass + ridges
  let h = -11.5 + reefShelf + outerSurfReef + baseMass;

  // Add lush volcanic ridge relief on dry land & subtle coastal cliff character
  const landMask = smoothstep(-0.5, 4.5, h);
  h += landMask * (ridge * 4.8 + detail * 1.6);

  // Softly flatten beach shore transition so white sand coves slope gracefully into crystal water
  if (h > -1.2 && h < 2.2) {
    const beachBlend = 1.0 - Math.abs(h - 0.5) / 1.7;
    h -= Math.max(0, beachBlend) * 0.25;
  }

  // Far outer ocean gracefully drops to deep Indian Ocean floor
  const radialDist = Math.hypot(x, z);
  const deepDrop = smoothstep(75, 130, radialDist);
  h = h * (1 - deepDrop) + -12.5 * deepDrop;

  return h;
}

/**
 * Public terrain height query — blends subtle architectural terracing pads for
 * the 7 Mentawai plots so every parcel & villa preview sits cleanly on sculpted land.
 */
export function getTerrainHeight(x: number, z: number): number {
  let h = rawIslandHeight(x, z);

  for (let i = 0; i < PLOT_GEOMETRIES.length; i++) {
    const pad = PLOT_GEOMETRIES[i];
    if (pad.targetHeight === undefined) continue;

    const dx = x - pad.cx;
    const dz = z - pad.cz;
    // Fast bounding reject
    const maxR = Math.max(pad.rx, pad.rz) * 1.85;
    if (Math.abs(dx) > maxR || Math.abs(dz) > maxR) continue;

    const cos = Math.cos(pad.rotation);
    const sin = Math.sin(pad.rotation);
    const lx = (dx * cos - dz * sin) / pad.rx;
    const lz = (dx * sin + dz * cos) / pad.rz;
    const d = Math.hypot(lx, lz);

    if (d < 1.7) {
      const influence = 1.0 - smoothstep(0.55, 1.65, d);
      // Blend toward gently contoured pad elevation
      h = h * (1 - influence * 0.78) + pad.targetHeight * (influence * 0.78);
    }
  }

  return h;
}

export function getTerrainNormal(x: number, z: number): [number, number, number] {
  const eps = 0.65;
  const hL = getTerrainHeight(x - eps, z);
  const hR = getTerrainHeight(x + eps, z);
  const hD = getTerrainHeight(x, z - eps);
  const hU = getTerrainHeight(x, z + eps);

  const nx = hL - hR;
  const ny = 2.0 * eps;
  const nz = hD - hU;
  const len = Math.hypot(nx, ny, nz) || 1;
  return [nx / len, ny / len, nz / len];
}

export function getSlope(x: number, z: number): number {
  const [, ny] = getTerrainNormal(x, z);
  return 1.0 - ny;
}

export function getWaterDepth(x: number, z: number): number {
  return Math.max(0, -getTerrainHeight(x, z));
}

export function pointInPolygon(x: number, z: number, poly: Array<[number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const zi = poly[i][1];
    const xj = poly[j][0];
    const zj = poly[j][1];
    const intersect =
      zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Checks if a coordinate falls inside the central buildable pad of any plot
 * (used to keep villas and survey clearing free of palm trunks while framing edges).
 */
export function isInsidePlotClearing(x: number, z: number, scale = 0.86): boolean {
  for (let i = 0; i < PLOT_GEOMETRIES.length; i++) {
    const pad = PLOT_GEOMETRIES[i];
    const dx = x - pad.cx;
    const dz = z - pad.cz;
    const cos = Math.cos(pad.rotation);
    const sin = Math.sin(pad.rotation);
    const lx = (dx * cos - dz * sin) / (pad.rx * scale);
    const lz = (dx * sin + dz * cos) / (pad.rz * scale);
    if (lx * lx + lz * lz < 1.0) return true;
  }
  return false;
}

// Coastal resort buggy pathway spline waypoints connecting Jetty -> Lagoon -> Ridge -> Plots
const PATH_SEGMENTS: Array<[[number, number], [number, number]]> = [
  [[10, 32], [6, 22]],
  [[6, 22], [10, 10]],
  [[10, 10], [22, 14]],
  [[10, 10], [15, -4]],
  [[10, 10], [-6, 12]],
  [[-6, 12], [-25, 14]],
  [[-6, 12], [-10, -4]],
  [[-10, -4], [-25, -16]],
  [[15, -4], [12, -22]],
];

function distToSegment(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): number {
  const vx = bx - ax;
  const vz = bz - az;
  const wx = px - ax;
  const wz = pz - az;
  const lenSq = vx * vx + vz * vz || 1;
  const t = Math.max(0, Math.min(1, (wx * vx + wz * vz) / lenSq));
  return Math.hypot(px - (ax + t * vx), pz - (az + t * vz));
}

export function isOnPathway(x: number, z: number, halfWidth = 1.65): boolean {
  for (let i = 0; i < PATH_SEGMENTS.length; i++) {
    const [a, b] = PATH_SEGMENTS[i];
    if (distToSegment(x, z, a[0], a[1], b[0], b[1]) <= halfWidth) {
      return true;
    }
  }
  return false;
}
