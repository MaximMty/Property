"use client";

import * as React from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import {
  getSlope,
  getTerrainHeight,
  getTerrainNormal,
  isInsidePlotClearing,
  isOnPathway,
  PLOT_GEOMETRIES,
} from "@/lib/mentawai/terrain";

// ---------------------------------------------------------------------------
// Deterministic Seeded PRNG (Mulberry32) — zero Math.random() calls
// ---------------------------------------------------------------------------
function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Clean Non-Indexed BufferGeometry Merger (with Position, Normal & Vertex Color)
// ---------------------------------------------------------------------------
function mergeColoredGeometries(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const nonIndexedParts: THREE.BufferGeometry[] = [];
  let totalVertices = 0;

  for (let i = 0; i < parts.length; i++) {
    const src = parts[i];
    const g = src.index ? src.toNonIndexed() : src.clone();
    if (!g.getAttribute("normal")) {
      g.computeVertexNormals();
    }
    const posAttr = g.getAttribute("position");
    if (!g.getAttribute("color")) {
      const white = new Float32Array(posAttr.count * 3);
      white.fill(1);
      g.setAttribute("color", new THREE.BufferAttribute(white, 3));
    }
    totalVertices += posAttr.count;
    nonIndexedParts.push(g);
  }

  const positions = new Float32Array(totalVertices * 3);
  const normals = new Float32Array(totalVertices * 3);
  const colors = new Float32Array(totalVertices * 3);

  let offset = 0;
  for (let i = 0; i < nonIndexedParts.length; i++) {
    const g = nonIndexedParts[i];
    const pos = g.getAttribute("position") as THREE.BufferAttribute;
    const norm = g.getAttribute("normal") as THREE.BufferAttribute;
    const col = g.getAttribute("color") as THREE.BufferAttribute;

    positions.set(pos.array as Float32Array, offset * 3);
    normals.set(norm.array as Float32Array, offset * 3);
    colors.set(col.array as Float32Array, offset * 3);
    offset += pos.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  merged.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  merged.computeBoundingSphere();
  return merged;
}

function setUniformVertexColor(geo: THREE.BufferGeometry, color: THREE.Color): void {
  const count = geo.getAttribute("position").count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = color.r;
    arr[i * 3 + 1] = color.g;
    arr[i * 3 + 2] = color.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(arr, 3));
}

/**
 * Computes welded smooth normals for non-indexed geometries (such as displaced
 * IcosahedronGeometry) and blends them with flat face normals.
 * - smoothness = 1.0 -> silky soft organic botanical normals
 * - smoothness = 0.68 -> faceted-yet-smooth coastal rock normals
 */
function computeBlendedSmoothNormals(geo: THREE.BufferGeometry, smoothness: number): void {
  geo.computeVertexNormals();
  const pos = geo.getAttribute("position") as THREE.BufferAttribute;
  const norm = geo.getAttribute("normal") as THREE.BufferAttribute;

  const accum = new Map<string, [number, number, number]>();
  const keys = new Array<string>(pos.count);

  for (let i = 0; i < pos.count; i++) {
    const key = `${Math.round(pos.getX(i) * 500)},${Math.round(pos.getY(i) * 500)},${Math.round(pos.getZ(i) * 500)}`;
    keys[i] = key;
    const nx = norm.getX(i);
    const ny = norm.getY(i);
    const nz = norm.getZ(i);
    const existing = accum.get(key);
    if (existing) {
      existing[0] += nx;
      existing[1] += ny;
      existing[2] += nz;
    } else {
      accum.set(key, [nx, ny, nz]);
    }
  }

  for (let i = 0; i < pos.count; i++) {
    const sum = accum.get(keys[i]);
    if (!sum) continue;
    const sLen = Math.hypot(sum[0], sum[1], sum[2]) || 1;
    const sx = sum[0] / sLen;
    const sy = sum[1] / sLen;
    const sz = sum[2] / sLen;

    const fx = norm.getX(i);
    const fy = norm.getY(i);
    const fz = norm.getZ(i);

    const bx = fx + (sx - fx) * smoothness;
    const by = fy + (sy - fy) * smoothness;
    const bz = fz + (sz - fz) * smoothness;
    const bLen = Math.hypot(bx, by, bz) || 1;

    norm.setXYZ(i, bx / bLen, by / bLen, bz / bLen);
  }
  norm.needsUpdate = true;
}

// ---------------------------------------------------------------------------
// 1. Sculpted Curved Coconut Palm Trunk Geometry (with organic bark rings)
// ---------------------------------------------------------------------------
function buildPalmTrunkGeometry(): {
  geometry: THREE.BufferGeometry;
  apexPosition: THREE.Vector3;
} {
  // Natural tropical phototropic curve: grounded root -> coastal arc (+Z) -> sunlit tip turn-up
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, -0.45, -0.04),
    new THREE.Vector3(0.02, 0.75, 0.14),
    new THREE.Vector3(0.07, 2.35, 0.56),
    new THREE.Vector3(0.11, 4.15, 1.06),
    new THREE.Vector3(0.09, 5.72, 1.34),
  ]);

  const tubularSegments = 26;
  const radialSegments = 7;
  const frames = curve.computeFrenetFrames(tubularSegments, false);

  const ringCount = tubularSegments + 1;
  const vertsPerRing = radialSegments + 1;
  const totalVerts = ringCount * vertsPerRing;

  const positions = new Float32Array(totalVerts * 3);
  const colors = new Float32Array(totalVerts * 3);
  const indices: number[] = [];

  const rootColor = new THREE.Color("#4e3e30");
  const barkMidColor = new THREE.Color("#7a634b");
  const barkLightColor = new THREE.Color("#91785d");
  const neckColor = new THREE.Color("#695d41");
  const tmpColor = new THREE.Color();
  const pt = new THREE.Vector3();
  const vertex = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, pt);

    const N = frames.normals[i];
    const B = frames.binormals[i];

    // Flared fibrous palm root swelling at bottom, slender elegant taper to crown neck
    const rootFlare = Math.pow(Math.max(0, 1 - t * 4.5), 2.2) * 0.13;
    const baseRadius = THREE.MathUtils.lerp(0.175, 0.074, Math.pow(t, 0.72)) + rootFlare;

    // Characteristic Mentawai coconut leaf-scar bark rings (annuli)
    const ringWave = Math.sin(t * Math.PI * 24.0);
    const ringBump = 1.0 + (t > 0.08 && t < 0.96 ? ringWave * 0.085 : 0);
    const radius = baseRadius * ringBump;

    // Subtle organic bark tone gradient + per-ring light/shadow contrast
    if (t < 0.18) {
      tmpColor.lerpColors(rootColor, barkMidColor, t / 0.18);
    } else if (t < 0.9) {
      const ringTint = (ringWave * 0.5 + 0.5) * 0.38;
      tmpColor.lerpColors(barkMidColor, barkLightColor, ringTint);
    } else {
      tmpColor.lerpColors(barkMidColor, neckColor, (t - 0.9) / 0.1);
    }

    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);

      vertex.x = pt.x + radius * (cos * N.x + sin * B.x);
      vertex.y = pt.y + radius * (cos * N.y + sin * B.y);
      vertex.z = pt.z + radius * (cos * N.z + sin * B.z);

      const idx = i * vertsPerRing + j;
      positions[idx * 3] = vertex.x;
      positions[idx * 3 + 1] = vertex.y;
      positions[idx * 3 + 2] = vertex.z;

      // Subtle directional shading around circumference for organic depth
      const shade = 0.93 + 0.07 * Math.cos(v - 0.8);
      colors[idx * 3] = tmpColor.r * shade;
      colors[idx * 3 + 1] = tmpColor.g * shade;
      colors[idx * 3 + 2] = tmpColor.b * shade;
    }
  }

  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * vertsPerRing + j;
      const b = (i + 1) * vertsPerRing + j;
      const c = (i + 1) * vertsPerRing + (j + 1);
      const d = i * vertsPerRing + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();

  const apexPosition = curve.getPointAt(1.0);
  return { geometry, apexPosition };
}

// ---------------------------------------------------------------------------
// 2. Sculpted Lush Palm Crown Geometry (12 Arching V-Folded Fronds + 3 Coconuts)
// ---------------------------------------------------------------------------
function buildSingleFrondGeometry(
  azimuth: number,
  elevation: number,
  length: number,
  archDrop: number,
  maxHalfWidth: number,
  rollTilt: number,
  baseColor: THREE.Color,
  midColor: THREE.Color,
  tipColor: THREE.Color
): THREE.BufferGeometry {
  const segments = 7;
  const cols = 3; // left leaflet edge, central rachis ridge, right leaflet edge
  const vertCount = (segments + 1) * cols;

  const positions = new Float32Array(vertCount * 3);
  const colors = new Float32Array(vertCount * 3);
  const indices: number[] = [];

  const cosAz = Math.cos(azimuth);
  const sinAz = Math.sin(azimuth);
  // Forward horizontal direction in XZ plane
  const dirX = sinAz;
  const dirZ = cosAz;
  // Right perpendicular vector in XZ plane
  const rightX = cosAz;
  const rightZ = -sinAz;

  const tmpColor = new THREE.Color();

  for (let s = 0; s <= segments; s++) {
    const u = s / segments;

    // Graceful arching parabolic/catenary frond spine
    const reach = u * length * Math.cos(elevation * (1 - u * 0.35));
    const rise = Math.sin(elevation) * length * u - archDrop * Math.pow(u, 2.15);

    const cx = dirX * reach;
    const cy = rise;
    const cz = dirZ * reach;

    // Tapered feathered leaflet envelope: slim petiole -> full lush mid-blade -> pointed tip
    let halfW: number;
    if (u < 0.14) {
      halfW = THREE.MathUtils.lerp(0.032, maxHalfWidth * 0.42, u / 0.14);
    } else if (u < 0.5) {
      const k = (u - 0.14) / 0.36;
      halfW = THREE.MathUtils.lerp(maxHalfWidth * 0.42, maxHalfWidth, Math.sin(k * Math.PI * 0.5));
    } else {
      const k = (u - 0.5) / 0.5;
      halfW = Math.max(0.008, maxHalfWidth * Math.pow(1 - k, 1.25));
    }

    // Subtle botanical feather serration on alternating leaflet stations
    if (s > 1 && s < segments) {
      halfW *= s % 2 === 0 ? 1.0 : 0.86;
    }

    // Natural chevron V-droop of coconut leaflets downward from central spine
    const leafletDroop = halfW * (0.34 + u * 0.22);
    const twist = rollTilt * u;

    // Rich botanical gradient from deep tropical green base to sunlit lime-emerald tips
    if (u < 0.48) {
      tmpColor.lerpColors(baseColor, midColor, u / 0.48);
    } else {
      tmpColor.lerpColors(midColor, tipColor, (u - 0.48) / 0.52);
    }

    const rowBase = s * cols;

    // Left leaflet outer tip
    const lIdx = rowBase;
    positions[lIdx * 3] = cx - rightX * halfW;
    positions[lIdx * 3 + 1] = cy - leafletDroop + twist * halfW;
    positions[lIdx * 3 + 2] = cz - rightZ * halfW;
    colors[lIdx * 3] = tmpColor.r * 0.94;
    colors[lIdx * 3 + 1] = tmpColor.g * 0.96;
    colors[lIdx * 3 + 2] = tmpColor.b * 0.92;

    // Central raised rachis spine (catches warm highlight)
    const mIdx = rowBase + 1;
    positions[mIdx * 3] = cx;
    positions[mIdx * 3 + 1] = cy + halfW * 0.08;
    positions[mIdx * 3 + 2] = cz;
    colors[mIdx * 3] = Math.min(1, tmpColor.r * 1.07);
    colors[mIdx * 3 + 1] = Math.min(1, tmpColor.g * 1.07);
    colors[mIdx * 3 + 2] = Math.min(1, tmpColor.b * 1.02);

    // Right leaflet outer tip
    const rIdx = rowBase + 2;
    positions[rIdx * 3] = cx + rightX * halfW;
    positions[rIdx * 3 + 1] = cy - leafletDroop - twist * halfW;
    positions[rIdx * 3 + 2] = cz + rightZ * halfW;
    colors[rIdx * 3] = tmpColor.r * 0.91;
    colors[rIdx * 3 + 1] = tmpColor.g * 0.94;
    colors[rIdx * 3 + 2] = tmpColor.b * 0.9;
  }

  for (let s = 0; s < segments; s++) {
    const row = s * cols;
    const next = (s + 1) * cols;
    // Left blade panel
    indices.push(row, next, row + 1, row + 1, next, next + 1);
    // Right blade panel
    indices.push(row + 1, next + 1, row + 2, row + 2, next + 1, next + 2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildPalmCrownGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const rng = createRng(90421);

  const deepBase = new THREE.Color("#1a4723");
  const lowerMid = new THREE.Color("#29672f");
  const lowerTip = new THREE.Color("#4f8d38");

  const mainMid = new THREE.Color("#317534");
  const mainTip = new THREE.Color("#63a340");

  const youngBase = new THREE.Color("#255c2b");
  const youngMid = new THREE.Color("#3e8737");
  const youngTip = new THREE.Color("#79b848");

  // Lower drooping mature tier (4 wide iconic coastal palm fronds)
  for (let i = 0; i < 4; i++) {
    const az = (i / 4) * Math.PI * 2 + 0.22 + (rng() - 0.5) * 0.24;
    parts.push(
      buildSingleFrondGeometry(
        az,
        0.04 + (rng() - 0.5) * 0.12,
        2.35 + rng() * 0.3,
        1.18 + rng() * 0.24,
        0.34 + rng() * 0.05,
        (rng() - 0.5) * 0.35,
        deepBase,
        lowerMid,
        lowerTip
      )
    );
  }

  // Middle full canopy tier (5 lush gracefully arching fronds)
  for (let i = 0; i < 5; i++) {
    const az = (i / 5) * Math.PI * 2 + 0.65 + (rng() - 0.5) * 0.22;
    parts.push(
      buildSingleFrondGeometry(
        az,
        0.36 + rng() * 0.16,
        2.4 + rng() * 0.32,
        1.25 + rng() * 0.25,
        0.35 + rng() * 0.05,
        (rng() - 0.5) * 0.3,
        deepBase,
        mainMid,
        mainTip
      )
    );
  }

  // Upper young sunlit crown tier (3 proud upward-sweeping fronds)
  for (let i = 0; i < 3; i++) {
    const az = (i / 3) * Math.PI * 2 + 1.15 + (rng() - 0.5) * 0.26;
    parts.push(
      buildSingleFrondGeometry(
        az,
        0.78 + rng() * 0.18,
        1.78 + rng() * 0.24,
        0.78 + rng() * 0.18,
        0.28 + rng() * 0.04,
        (rng() - 0.5) * 0.22,
        youngBase,
        youngMid,
        youngTip
      )
    );
  }

  // Small fibrous crown heart cap overlapping trunk apex cleanly
  const heart = new THREE.IcosahedronGeometry(0.16, 1);
  heart.scale(1.0, 1.35, 1.0);
  heart.translate(0, -0.06, 0);
  setUniformVertexColor(heart, new THREE.Color("#4b3f2b"));
  parts.push(heart);

  // 3 ripe Mentawai coconuts tucked tightly underneath the frond petioles
  const coconutColors = [
    new THREE.Color("#5b4725"),
    new THREE.Color("#685328"),
    new THREE.Color("#544c26"),
  ];
  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2 + 0.45;
    const nut = new THREE.SphereGeometry(0.115, 7, 5);
    nut.scale(0.88, 1.16, 0.88);
    nut.rotateZ(0.22);
    nut.rotateY(angle);
    nut.translate(Math.cos(angle) * 0.135, -0.21 - (i % 2) * 0.03, Math.sin(angle) * 0.135);
    setUniformVertexColor(nut, coconutColors[i]);
    parts.push(nut);
  }

  const merged = mergeColoredGeometries(parts);
  for (let i = 0; i < parts.length; i++) parts[i].dispose();
  return merged;
}

// ---------------------------------------------------------------------------
// 3. Multi-Lobed Organic Tropical Rainforest Canopy Cluster Geometry
// ---------------------------------------------------------------------------
function buildRainforestCanopyGeometry(): THREE.BufferGeometry {
  const lobes: Array<{
    pos: [number, number, number];
    scale: [number, number, number];
    detail: number;
    seed: number;
  }> = [
    // Tall central tropical umbrella crown
    { pos: [0.0, 0.82, 0.0], scale: [1.02, 0.78, 0.96], detail: 2, seed: 11.3 },
    // Secondary upper-side sunlit puff
    { pos: [0.68, 0.56, 0.44], scale: [0.76, 0.62, 0.72], detail: 2, seed: 27.1 },
    // Opposite fuller broad-leaf shoulder
    { pos: [-0.72, 0.46, 0.28], scale: [0.8, 0.64, 0.74], detail: 1, seed: 43.7 },
    // Rear overlapping foliage mass
    { pos: [-0.22, 0.52, -0.68], scale: [0.82, 0.65, 0.75], detail: 1, seed: 61.9 },
    // Lower front-right understory skirt (embeds cleanly into sloped hills!)
    { pos: [0.46, -0.05, -0.45], scale: [0.72, 0.62, 0.68], detail: 1, seed: 79.4 },
    // Lower front-left bushy grounding skirt
    { pos: [-0.36, -0.1, 0.56], scale: [0.74, 0.58, 0.7], detail: 1, seed: 95.2 },
  ];

  const parts: THREE.BufferGeometry[] = [];
  const v = new THREE.Vector3();

  for (let li = 0; li < lobes.length; li++) {
    const lobe = lobes[li];
    const geo = new THREE.IcosahedronGeometry(1.0, lobe.detail);
    const pos = geo.getAttribute("position") as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);

    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);

      // Multi-frequency organic botanical puff displacement
      const n1 = Math.sin(v.x * 3.1 + lobe.seed) * Math.cos(v.y * 2.7 - lobe.seed * 0.5) * Math.sin(v.z * 3.3 + 1.4);
      const n2 = Math.cos(v.x * 5.8 - v.z * 4.9 + lobe.seed) * 0.45;
      const disp = 1.0 + n1 * 0.16 + n2 * 0.08;

      const wx = v.x * disp * lobe.scale[0] + lobe.pos[0];
      const wy = v.y * disp * lobe.scale[1] + lobe.pos[1];
      const wz = v.z * disp * lobe.scale[2] + lobe.pos[2];

      pos.setXYZ(i, wx, wy, wz);

      // Rich internal foliage ambient occlusion & warm sunlit crown tint
      // (multiplies cleanly with per-instance Mentawai rainforest color!)
      const heightFactor = THREE.MathUtils.clamp((wy + 0.55) / 2.15, 0, 1);
      const radialAO = THREE.MathUtils.clamp(Math.hypot(wx, wz) / 1.45, 0.25, 1.0);
      const shade = 0.52 + heightFactor * 0.52 + radialAO * 0.1;

      colors[i * 3] = Math.min(1.12, shade * (0.96 + heightFactor * 0.09));
      colors[i * 3 + 1] = Math.min(1.14, shade * (1.0 + heightFactor * 0.07));
      colors[i * 3 + 2] = Math.min(1.05, shade * (0.93 + heightFactor * 0.02));
    }

    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    computeBlendedSmoothNormals(geo, 1.0);
    parts.push(geo);
  }

  const merged = mergeColoredGeometries(parts);
  for (let i = 0; i < parts.length; i++) parts[i].dispose();
  return merged;
}

// ---------------------------------------------------------------------------
// 4. Coastal Volcanic Basalt & Uplifted Limestone Boulder Geometry
// ---------------------------------------------------------------------------
function buildCoastalBoulderGeometry(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1.0, 2);
  const pos = geo.getAttribute("position") as THREE.BufferAttribute;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);

    // Chiseled geological stratification & angular coastal rock facets
    const ridge1 = 1.0 - Math.abs(Math.sin(v.x * 2.2 + v.z * 1.9 + 0.7));
    const ridge2 = Math.sin(v.y * 3.4 - v.x * 2.5 + 1.3) * Math.cos(v.z * 2.8 + 0.4);
    const strata = Math.sin(v.y * 6.2 + v.x * 1.1) * 0.045;

    const disp = 0.86 + ridge1 * 0.22 + ridge2 * 0.12 + strata;

    // Naturally grounded, slightly flattened coastal boulder proportions
    const flattenBottom = v.y < 0 ? 0.62 : 0.76;
    pos.setXYZ(i, v.x * disp * 1.08, v.y * disp * flattenBottom, v.z * disp * 0.96);
  }

  computeBlendedSmoothNormals(geo, 0.68);
  const norm = geo.getAttribute("normal") as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    const py = pos.getY(i);
    const ny = norm.getY(i);

    // Damp darker underside & subtle coastal mossy patina on upward-facing ledges
    const baseShade = THREE.MathUtils.clamp(0.74 + (py + 0.6) * 0.28, 0.64, 1.06);
    const mossMask = THREE.MathUtils.smoothstep(ny, 0.58, 0.92) * THREE.MathUtils.smoothstep(py, -0.05, 0.45);

    colors[i * 3] = baseShade * (1.0 - mossMask * 0.14);
    colors[i * 3 + 1] = baseShade * (1.0 + mossMask * 0.04);
    colors[i * 3 + 2] = baseShade * (1.0 - mossMask * 0.2);
  }

  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeBoundingSphere();
  return geo;
}

// ---------------------------------------------------------------------------
// Spatial Exclusion & Geographic Helpers
// ---------------------------------------------------------------------------
function isNearJetty(x: number, z: number): boolean {
  return x >= 7 && x <= 14 && z >= 30 && z <= 48;
}

function isInCleanSwimmingCove(x: number, z: number): boolean {
  // Keep M-01 surf beachfront cove, M-02 southern lagoon, M-04 palm cove & jetty channel rock-free
  const distLagoon = Math.hypot((x - 1) / 22, (z - 38) / 14);
  const distM01Beach = Math.hypot((x + 44) / 14, (z - 19) / 13);
  const distM04Beach = Math.hypot((x - 39) / 13, (z - 25) / 12);
  return distLagoon < 1.0 || distM01Beach < 1.0 || distM04Beach < 1.0;
}

// Fast 2D spatial hash for organic minimum distance spacing
class SpatialSpacingGrid {
  private readonly cellSize: number;
  private readonly cells = new Map<string, Array<[number, number]>>();

  constructor(cellSize: number) {
    this.cellSize = cellSize;
  }

  canPlace(x: number, z: number, minDist: number): boolean {
    const cx = Math.floor(x / this.cellSize);
    const cz = Math.floor(z / this.cellSize);
    const minDistSq = minDist * minDist;

    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const bucket = this.cells.get(`${cx + dx},${cz + dz}`);
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const px = bucket[i][0] - x;
          const pz = bucket[i][1] - z;
          if (px * px + pz * pz < minDistSq) return false;
        }
      }
    }
    return true;
  }

  insert(x: number, z: number): void {
    const key = `${Math.floor(x / this.cellSize)},${Math.floor(z / this.cellSize)}`;
    let bucket = this.cells.get(key);
    if (!bucket) {
      bucket = [];
      this.cells.set(key, bucket);
    }
    bucket.push([x, z]);
  }
}

interface PalmInstanceData {
  trunkMatrix: THREE.Matrix4;
  apexWorld: THREE.Vector3;
  crownBaseQuat: THREE.Quaternion;
  crownScale: THREE.Vector3;
  crownColor: THREE.Color;
  trunkColor: THREE.Color;
  swayPhase: number;
  swaySpeed: number;
  swayAmp: number;
}

interface StaticInstanceData {
  matrix: THREE.Matrix4;
  color: THREE.Color;
}

// ---------------------------------------------------------------------------
// Deterministic Mentawai Island Vegetation & Geology Placement Generator
// ---------------------------------------------------------------------------
function generateVegetationPlacement(trunkApexLocal: THREE.Vector3) {
  const rng = createRng(20261219);

  // =========================================================================
  // 1. SCULPTED CURVED COCONUT PALMS (~410 instances)
  // =========================================================================
  const palms: PalmInstanceData[] = [];
  const palmGrid = new SpatialSpacingGrid(3.0);

  const palmCrownTints = [
    new THREE.Color("#f3f9ea"),
    new THREE.Color("#e8f4dd"),
    new THREE.Color("#fbf8e6"),
    new THREE.Color("#dcedd3"),
    new THREE.Color("#eef6de"),
  ];
  const palmTrunkTints = [
    new THREE.Color("#ffffff"),
    new THREE.Color("#f2eadf"),
    new THREE.Color("#e7dfd4"),
    new THREE.Color("#faf2e7"),
  ];

  const tmpPos = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpEuler = new THREE.Euler(0, 0, 0, "YXZ");
  const tmpScale = new THREE.Vector3();
  const tmpMat = new THREE.Matrix4();

  const tryAddPalm = (x: number, z: number, minSpacing: number, preferOceanLean: boolean): boolean => {
    if (isNearJetty(x, z)) return false;
    if (isInsidePlotClearing(x, z, 0.98)) return false;
    // Keep M-03 eastern cliffside oceanfront sightline framed without blocking the panorama
    if (x > 34 && x < 48 && z > -10 && z < 3) return false;
    if (isOnPathway(x, z, 2.2)) return false;

    const y = getTerrainHeight(x, z);
    if (y < 1.1 || y > 16.5) return false;

    const slope = getSlope(x, z);
    if (slope > 0.36) return false;

    if (!palmGrid.canPlace(x, z, minSpacing)) return false;
    palmGrid.insert(x, z);

    // Compute outward ocean direction from downhill terrain normal + island radial
    const [nx, , nz] = getTerrainNormal(x, z);
    const radLen = Math.hypot(x, z + 4) || 1;
    const outX = nx * 1.4 + (x / radLen) * 0.55;
    const outZ = nz * 1.4 + ((z + 4) / radLen) * 0.55;
    const oceanYaw = Math.atan2(outX, outZ);

    const isCoastal = y < 4.4 || preferOceanLean;
    const yaw = isCoastal
      ? oceanYaw + (rng() - 0.5) * 0.95
      : rng() * Math.PI * 2;

    // Iconic graceful seaward lean for Mentawai beachfront palms
    const leanPitch = isCoastal
      ? 0.08 + rng() * 0.16
      : 0.01 + rng() * 0.09;
    const leanRoll = (rng() - 0.5) * 0.08;

    const heightScale = isCoastal
      ? 0.84 + rng() * 0.44
      : 0.74 + rng() * 0.52;
    const girthScale = heightScale * (0.9 + rng() * 0.22);

    tmpPos.set(x, y - 0.08, z);
    tmpEuler.set(leanPitch, yaw, leanRoll, "YXZ");
    tmpQuat.setFromEuler(tmpEuler);
    tmpScale.set(girthScale, heightScale, girthScale);

    const trunkMatrix = new THREE.Matrix4().compose(tmpPos, tmpQuat, tmpScale);

    // Exact world-space trunk apex for lock-tight crown attachment
    const apexWorld = trunkApexLocal.clone().applyMatrix4(trunkMatrix);

    // Crown slightly counters trunk lean toward the sky (phototropic canopy posture)
    const crownEuler = new THREE.Euler(leanPitch * 0.48, yaw + (rng() - 0.5) * 0.6, leanRoll * 0.5, "YXZ");
    const crownBaseQuat = new THREE.Quaternion().setFromEuler(crownEuler);
    const crownUniform = (girthScale * 0.4 + heightScale * 0.6) * (0.92 + rng() * 0.2);

    palms.push({
      trunkMatrix,
      apexWorld,
      crownBaseQuat,
      crownScale: new THREE.Vector3(crownUniform, crownUniform, crownUniform),
      crownColor: palmCrownTints[Math.floor(rng() * palmCrownTints.length)].clone(),
      trunkColor: palmTrunkTints[Math.floor(rng() * palmTrunkTints.length)].clone(),
      swayPhase: x * 0.08 + z * 0.06 + rng() * Math.PI * 2,
      swaySpeed: 1.05 + rng() * 0.55,
      swayAmp: (isCoastal ? 0.048 : 0.036) * (0.85 + rng() * 0.35),
    });
    return true;
  };

  // Pass 1A: Curated framing coconut palms along the perimeters of all 7 Mentawai plots
  for (let pIdx = 0; pIdx < PLOT_GEOMETRIES.length; pIdx++) {
    const pad = PLOT_GEOMETRIES[pIdx];
    const cosR = Math.cos(pad.rotation);
    const sinR = Math.sin(pad.rotation);
    const targetPerPlot = 13;
    let added = 0;
    for (let attempt = 0; attempt < 95 && added < targetPerPlot; attempt++) {
      const angle = rng() * Math.PI * 2;
      const ringScale = 1.05 + rng() * 0.38;
      const lx = Math.cos(angle) * pad.rx * ringScale;
      const lz = Math.sin(angle) * pad.rz * ringScale;
      const wx = pad.cx + lx * cosR + lz * sinR;
      const wz = pad.cz - lx * sinR + lz * cosR;
      if (tryAddPalm(wx, wz, 2.6, true)) {
        added++;
      }
    }
  }

  // Pass 1B: Iconic Mentawai coastal beachfront palm belt (y ∈ [1.1, 4.4])
  for (let attempt = 0; attempt < 4200 && palms.length < 250; attempt++) {
    const x = (rng() - 0.5) * 134;
    const z = (rng() - 0.5) * 116;
    const y = getTerrainHeight(x, z);
    if (y >= 1.1 && y <= 4.4) {
      tryAddPalm(x, z, 2.35, true);
    }
  }

  // Pass 1C: Lush coves, ridges & upper tropical hillside palms across the entire island
  for (let attempt = 0; attempt < 6500 && palms.length < 415; attempt++) {
    const x = (rng() - 0.5) * 130;
    const z = (rng() - 0.5) * 112;
    tryAddPalm(x, z, 2.55, false);
  }

  // =========================================================================
  // 2. LUSH TROPICAL RAINFOREST CANOPY CLUSTERS (~395 instances)
  // =========================================================================
  const canopyPalette = [
    new THREE.Color("#1e4d2b"), // deep emerald
    new THREE.Color("#2d6a37"), // lush jungle green
    new THREE.Color("#3d7d3d"), // sunlit tropical green
    new THREE.Color("#4b7f3a"), // warm olive canopy
    new THREE.Color("#194127"), // shaded jade
  ];

  const canopies: StaticInstanceData[] = [];
  const canopyGrid = new SpatialSpacingGrid(3.4);

  const tryAddCanopy = (x: number, z: number, minSpacing: number): boolean => {
    if (isNearJetty(x, z)) return false;
    if (isInsidePlotClearing(x, z, 1.24)) return false;
    // Keep M-03 eastern cliff ocean panorama sightline unobstructed
    if (x > 33 && x < 54 && z > -14 && z < 6) return false;
    if (isOnPathway(x, z, 2.4)) return false;

    const y = getTerrainHeight(x, z);
    if (y < 3.2 || y > 18.0) return false;

    const slope = getSlope(x, z);
    if (slope >= 0.42) return false;

    if (!canopyGrid.canPlace(x, z, minSpacing)) return false;
    canopyGrid.insert(x, z);

    // Refined tropical rainforest canopy proportions so elevated plots remain clearly visible
    const elevFactor = THREE.MathUtils.clamp((y - 3.2) / 11.5, 0, 1);
    const sx = (1.32 + elevFactor * 0.72) * (0.78 + rng() * 0.42);
    const sz = sx * (0.85 + rng() * 0.28);
    const sy = (1.02 + elevFactor * 0.62) * (0.78 + rng() * 0.38);

    // Subtle hillside alignment so lower skirts seat flush on slopes
    const [nx, , nz] = getTerrainNormal(x, z);
    tmpPos.set(x, y - 0.32 - slope * 0.85, z);
    tmpEuler.set(nz * 0.18, rng() * Math.PI * 2, -nx * 0.18, "YXZ");
    tmpQuat.setFromEuler(tmpEuler);
    tmpScale.set(sx, sy, sz);
    tmpMat.compose(tmpPos, tmpQuat, tmpScale);

    // Slightly favor deeper jade/emerald in shaded valleys, warmer sunlit greens on ridges
    const colorPick = rng();
    let baseCol: THREE.Color;
    if (elevFactor > 0.55 && colorPick > 0.52) {
      baseCol = canopyPalette[colorPick > 0.78 ? 3 : 2];
    } else if (colorPick < 0.24) {
      baseCol = canopyPalette[4];
    } else {
      baseCol = canopyPalette[Math.floor(rng() * canopyPalette.length)];
    }

    const col = baseCol.clone();
    col.offsetHSL((rng() - 0.5) * 0.025, (rng() - 0.5) * 0.06, (rng() - 0.5) * 0.04);

    canopies.push({ matrix: tmpMat.clone(), color: col });
    return true;
  };

  // Pass 2A: Dense inland hillside & ridge rainforest blanket
  for (let attempt = 0; attempt < 9000 && canopies.length < 395; attempt++) {
    const x = (rng() - 0.5) * 118;
    const z = (rng() - 0.5) * 100;
    tryAddCanopy(x, z, 2.45);
  }

  // Pass 2B: Slightly tighter undergrowth fill if needed to hit lush target count
  for (let attempt = 0; attempt < 3000 && canopies.length < 395; attempt++) {
    const x = (rng() - 0.5) * 110;
    const z = (rng() - 0.5) * 94;
    tryAddCanopy(x, z, 1.9);
  }

  // =========================================================================
  // 3. COASTAL VOLCANIC & LIMESTONE BOULDERS (~145 instances)
  // =========================================================================
  const boulderPalette = [
    new THREE.Color("#7a786e"),
    new THREE.Color("#66665f"),
    new THREE.Color("#8b8679"),
  ];

  const boulders: StaticInstanceData[] = [];
  const boulderGrid = new SpatialSpacingGrid(2.6);

  const tryAddBoulder = (
    x: number,
    z: number,
    minY: number,
    maxY: number,
    minSlope: number,
    minSpacing: number,
    scaleRange: [number, number]
  ): boolean => {
    if (isNearJetty(x, z)) return false;
    if (isInsidePlotClearing(x, z, 0.94)) return false;
    if (isOnPathway(x, z, 2.2)) return false;

    const y = getTerrainHeight(x, z);
    if (y < minY || y > maxY) return false;

    const slope = getSlope(x, z);
    if (slope < minSlope) return false;

    if (y <= 1.2 && isInCleanSwimmingCove(x, z)) return false;
    if (!boulderGrid.canPlace(x, z, minSpacing)) return false;
    boulderGrid.insert(x, z);

    const sBase = scaleRange[0] + rng() * (scaleRange[1] - scaleRange[0]);
    const sx = sBase * (0.82 + rng() * 0.52);
    const sy = sBase * (0.62 + rng() * 0.42);
    const sz = sBase * (0.78 + rng() * 0.48);

    const [nx, , nz] = getTerrainNormal(x, z);
    tmpPos.set(x, y - sy * 0.34, z);
    tmpEuler.set(
      nz * 0.35 + (rng() - 0.5) * 0.25,
      rng() * Math.PI * 2,
      -nx * 0.35 + (rng() - 0.5) * 0.25,
      "YXZ"
    );
    tmpQuat.setFromEuler(tmpEuler);
    tmpScale.set(sx, sy, sz);
    tmpMat.compose(tmpPos, tmpQuat, tmpScale);

    const col = boulderPalette[Math.floor(rng() * boulderPalette.length)].clone();
    // Wet darker coastal rock tone right near the waterline
    if (y < 0.85) {
      col.multiplyScalar(0.84);
    } else {
      col.offsetHSL(0, 0, (rng() - 0.5) * 0.06);
    }

    boulders.push({ matrix: tmpMat.clone(), color: col });
    return true;
  };

  // Pass 3A: Iconic Reef Point Promontories — M-03 cliff base, M-05 Sunset Point headland, NE reef tip
  const promontoryZones: Array<{ cx: number; cz: number; rx: number; rz: number; count: number }> = [
    // M-03 dramatic east cliffside headland & base
    { cx: 43, cz: -4, rx: 12, rz: 15, count: 24 },
    // M-05 iconic northwest Sunset Point limestone peninsula edge
    { cx: -46, cz: -24, rx: 13, rz: 13, count: 24 },
    // Northeast Twin Reef headland shoulder
    { cx: 30, cz: -33, rx: 10, rz: 9, count: 14 },
  ];

  for (let zi = 0; zi < promontoryZones.length; zi++) {
    const zone = promontoryZones[zi];
    let added = 0;
    for (let attempt = 0; attempt < 360 && added < zone.count; attempt++) {
      const ang = rng() * Math.PI * 2;
      const rad = Math.sqrt(rng());
      const x = zone.cx + Math.cos(ang) * zone.rx * rad;
      const z = zone.cz + Math.sin(ang) * zone.rz * rad;
      if (tryAddBoulder(x, z, -0.38, 12.5, 0.07, 1.9, [0.95, 2.35])) {
        added++;
      }
    }
  }

  // Pass 3B: Steep rocky coastal cliff headlands across the island (slope > 0.22 & y > 0.2)
  for (let attempt = 0; attempt < 3600 && boulders.length < 126; attempt++) {
    const x = (rng() - 0.5) * 136;
    const z = (rng() - 0.5) * 118;
    tryAddBoulder(x, z, 0.2, 14.5, 0.22, 2.1, [0.85, 2.25]);
  }

  // Pass 3C: Sparing shallow shore volcanic rocks along rocky coastal points (keeping sandy coves clean!)
  for (let attempt = 0; attempt < 2600 && boulders.length < 148; attempt++) {
    const x = (rng() - 0.5) * 140;
    const z = (rng() - 0.5) * 124;
    tryAddBoulder(x, z, -0.4, 1.2, 0.13, 2.6, [0.75, 1.85]);
  }

  return { palms, canopies, boulders };
}

// ---------------------------------------------------------------------------
// <IslandVegetation /> Component — 4 InstancedMesh Draw Calls at Silky 60 FPS
// ---------------------------------------------------------------------------
export function IslandVegetation() {
  const trunkRef = React.useRef<THREE.InstancedMesh>(null);
  const crownRef = React.useRef<THREE.InstancedMesh>(null);
  const canopyRef = React.useRef<THREE.InstancedMesh>(null);
  const boulderRef = React.useRef<THREE.InstancedMesh>(null);

  // Build procedural geometries, materials & deterministic island placement once
  const assets = React.useMemo(() => {
    const { geometry: trunkGeo, apexPosition } = buildPalmTrunkGeometry();
    const crownGeo = buildPalmCrownGeometry();
    const canopyGeo = buildRainforestCanopyGeometry();
    const boulderGeo = buildCoastalBoulderGeometry();

    const trunkMat = new THREE.MeshStandardMaterial({
      color: "#ffffff",
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.0,
    });

    const crownMat = new THREE.MeshStandardMaterial({
      color: "#ffffff",
      vertexColors: true,
      roughness: 0.56,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });

    const canopyMat = new THREE.MeshStandardMaterial({
      color: "#ffffff",
      vertexColors: true,
      roughness: 0.84,
      metalness: 0.02,
    });

    const boulderMat = new THREE.MeshStandardMaterial({
      color: "#ffffff",
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.06,
    });

    const placement = generateVegetationPlacement(apexPosition);

    return {
      trunkGeo,
      crownGeo,
      canopyGeo,
      boulderGeo,
      trunkMat,
      crownMat,
      canopyMat,
      boulderMat,
      placement,
    };
  }, []);

  // Reusable scratch objects for zero-allocation 60fps trade-wind sway
  const swayScratch = React.useMemo(
    () => ({
      euler: new THREE.Euler(0, 0, 0, "XYZ"),
      swayQuat: new THREE.Quaternion(),
      finalQuat: new THREE.Quaternion(),
      matrix: new THREE.Matrix4(),
    }),
    []
  );

  // Populate static instance matrices & per-instance botanical color variations
  React.useLayoutEffect(() => {
    const { palms, canopies, boulders } = assets.placement;

    if (trunkRef.current) {
      for (let i = 0; i < palms.length; i++) {
        trunkRef.current.setMatrixAt(i, palms[i].trunkMatrix);
        trunkRef.current.setColorAt(i, palms[i].trunkColor);
      }
      trunkRef.current.instanceMatrix.needsUpdate = true;
      if (trunkRef.current.instanceColor) trunkRef.current.instanceColor.needsUpdate = true;
    }

    if (crownRef.current) {
      const m = new THREE.Matrix4();
      for (let i = 0; i < palms.length; i++) {
        const p = palms[i];
        m.compose(p.apexWorld, p.crownBaseQuat, p.crownScale);
        crownRef.current.setMatrixAt(i, m);
        crownRef.current.setColorAt(i, p.crownColor);
      }
      crownRef.current.instanceMatrix.needsUpdate = true;
      if (crownRef.current.instanceColor) crownRef.current.instanceColor.needsUpdate = true;
    }

    if (canopyRef.current) {
      for (let i = 0; i < canopies.length; i++) {
        canopyRef.current.setMatrixAt(i, canopies[i].matrix);
        canopyRef.current.setColorAt(i, canopies[i].color);
      }
      canopyRef.current.instanceMatrix.needsUpdate = true;
      if (canopyRef.current.instanceColor) canopyRef.current.instanceColor.needsUpdate = true;
    }

    if (boulderRef.current) {
      for (let i = 0; i < boulders.length; i++) {
        boulderRef.current.setMatrixAt(i, boulders[i].matrix);
        boulderRef.current.setColorAt(i, boulders[i].color);
      }
      boulderRef.current.instanceMatrix.needsUpdate = true;
      if (boulderRef.current.instanceColor) boulderRef.current.instanceColor.needsUpdate = true;
    }
  }, [assets]);

  // Clean GPU resource disposal on unmount
  React.useEffect(() => {
    return () => {
      assets.trunkGeo.dispose();
      assets.crownGeo.dispose();
      assets.canopyGeo.dispose();
      assets.boulderGeo.dispose();
      assets.trunkMat.dispose();
      assets.crownMat.dispose();
      assets.canopyMat.dispose();
      assets.boulderMat.dispose();
    };
  }, [assets]);

  // Gentle Mentawai Indian Ocean trade-wind sway on palm crowns (~0.1ms/frame, zero allocations)
  useFrame((state) => {
    const mesh = crownRef.current;
    if (!mesh) return;

    const t = state.clock.elapsedTime;
    const { palms } = assets.placement;
    const { euler, swayQuat, finalQuat, matrix } = swayScratch;

    // Travelling coastal breeze wave sweeping west-to-east across the island
    const globalGust = 0.82 + 0.28 * Math.sin(t * 0.42);

    for (let i = 0; i < palms.length; i++) {
      const p = palms[i];
      const w1 = Math.sin(t * p.swaySpeed + p.swayPhase);
      const w2 = Math.sin(t * (p.swaySpeed * 0.58) + p.swayPhase * 1.7) * 0.45;
      const amp = p.swayAmp * globalGust;

      euler.set((w1 + w2) * amp, w2 * amp * 0.55, Math.cos(t * p.swaySpeed * 0.85 + p.swayPhase) * amp * 0.8);
      swayQuat.setFromEuler(euler);
      finalQuat.copy(p.crownBaseQuat).multiply(swayQuat);
      matrix.compose(p.apexWorld, finalQuat, p.crownScale);
      mesh.setMatrixAt(i, matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  const { palms, canopies, boulders } = assets.placement;

  return (
    <group name="mentawai-island-vegetation">
      {/* 1A. Curved Sculpted Coconut Palm Trunks */}
      <instancedMesh
        ref={trunkRef}
        args={[assets.trunkGeo, assets.trunkMat, palms.length]}
        castShadow
        receiveShadow
        frustumCulled={false}
      />

      {/* 1B. Animated Arching Coconut Palm Crowns + Coconuts */}
      <instancedMesh
        ref={crownRef}
        args={[assets.crownGeo, assets.crownMat, palms.length]}
        castShadow
        receiveShadow
        frustumCulled={false}
      />

      {/* 2. Lush Multi-Lobed Tropical Rainforest Canopy Clusters */}
      <instancedMesh
        ref={canopyRef}
        args={[assets.canopyGeo, assets.canopyMat, canopies.length]}
        castShadow
        receiveShadow
        frustumCulled={false}
      />

      {/* 3. Coastal Volcanic Basalt & Limestone Boulders */}
      <instancedMesh
        ref={boulderRef}
        args={[assets.boulderGeo, assets.boulderMat, boulders.length]}
        castShadow
        receiveShadow
        frustumCulled={false}
      />
    </group>
  );
}

export default IslandVegetation;
