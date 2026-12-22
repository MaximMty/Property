"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import {
  fbm2D,
  getSlope,
  getTerrainHeight,
  isInsidePlotClearing,
  isOnPathway,
} from "@/lib/mentawai/terrain";
import type { LightingPreset } from "@/lib/mentawai/plots";
import {
  createOceanUniforms,
  createSeabedDepthTexture,
  OCEAN_DEFAULT_WORLD_SIZE,
  OCEAN_FRAGMENT_SHADER,
  OCEAN_VERTEX_SHADER,
  syncOceanUniformsWithLighting,
} from "@/components/mentawai/shaders/ocean-shader";

export interface IslandEnvironmentProps {
  lighting: LightingPreset;
}

const TERRAIN_WORLD_SIZE = 260;
const TERRAIN_SEGMENTS = 220;
const TERRAIN_TEX_SIZE = 1024;
const MICRO_TEX_SIZE = 512;

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

// Fast deterministic integer hash in [0, 1] for 1024x1024 micro-grain without trig overhead
function fastHash2D(x: number, y: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

// Seamlessly tileable periodic 2D value noise on [0, 1) x [0, 1)
function periodicNoise2D(
  u: number,
  v: number,
  period: number,
  seed: number
): number {
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const x0 = ((ix % period) + period) % period;
  const y0 = ((iy % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y1 = (y0 + 1) % period;

  const a = fastHash2D(x0 + seed * 97, y0 + seed * 53);
  const b = fastHash2D(x1 + seed * 97, y0 + seed * 53);
  const c = fastHash2D(x0 + seed * 97, y1 + seed * 53);
  const d = fastHash2D(x1 + seed * 97, y1 + seed * 53);

  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function createFallbackTexture(
  r: number,
  g: number,
  b: number,
  srgb: boolean
): THREE.DataTexture {
  const tex = new THREE.DataTexture(
    new Uint8Array([r, g, b, 255]),
    1,
    1,
    THREE.RGBAFormat
  );
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

interface TerrainTextureBundle {
  albedoMap: THREE.Texture;
  roughnessMap: THREE.Texture;
  normalMap: THREE.Texture;
  microBumpMap: THREE.Texture;
}

/**
 * Deterministically bakes:
 *  - 1024x1024 Albedo CanvasTexture (coral seabed, wet glistening shore, ivory-gold beach,
 *    compacted coral-limestone buggy trail, manicured olive-emerald plot pads, lush Mentawai
 *    rainforest ridges, stratified warm limestone / volcanic basalt cliffs)
 *  - 1024x1024 Roughness CanvasTexture
 *  - 1024x1024 Macro Tangent-Space Normal CanvasTexture (cliff strata, crevices, trail relief)
 *  - 512x512 Seamlessly Tiled Micro-Detail Bump CanvasTexture (repeat 36x36)
 */
function bakeTerrainTextures(): TerrainTextureBundle {
  if (typeof document === "undefined") {
    return {
      albedoMap: createFallbackTexture(100, 128, 76, true),
      roughnessMap: createFallbackTexture(215, 215, 215, false),
      normalMap: createFallbackTexture(128, 128, 255, false),
      microBumpMap: createFallbackTexture(128, 128, 128, false),
    };
  }

  // Sample exact continuous heightfield & organic fbm onto a 257x257 master grid
  // (denser than the 220x220 3D mesh) and refine steep faces directly with getSlope().
  const grid = 256;
  const stride = grid + 1;
  const hGrid = new Float32Array(stride * stride);
  const sGrid = new Float32Array(stride * stride);
  const fbmCoarseGrid = new Float32Array(stride * stride);
  const fbmMedGrid = new Float32Array(stride * stride);
  const halfWorld = TERRAIN_WORLD_SIZE * 0.5;

  for (let gy = 0; gy <= grid; gy++) {
    const wz = (gy / grid) * TERRAIN_WORLD_SIZE - halfWorld;
    for (let gx = 0; gx <= grid; gx++) {
      const wx = (gx / grid) * TERRAIN_WORLD_SIZE - halfWorld;
      const idx = gy * stride + gx;
      hGrid[idx] = getTerrainHeight(wx, wz);
      fbmCoarseGrid[idx] = fbm2D(wx * 0.042 + 7.1, wz * 0.042 - 3.4, 4);
      fbmMedGrid[idx] = fbm2D(wx * 0.135 - 5.2, wz * 0.135 + 8.6, 3);
    }
  }

  const gridStep = TERRAIN_WORLD_SIZE / grid;
  for (let gy = 0; gy <= grid; gy++) {
    const wz = (gy / grid) * TERRAIN_WORLD_SIZE - halfWorld;
    const ym = Math.max(0, gy - 1);
    const yp = Math.min(grid, gy + 1);
    for (let gx = 0; gx <= grid; gx++) {
      const idx = gy * stride + gx;
      const xm = Math.max(0, gx - 1);
      const xp = Math.min(grid, gx + 1);
      const hL = hGrid[gy * stride + xm];
      const hR = hGrid[gy * stride + xp];
      const hD = hGrid[ym * stride + gx];
      const hU = hGrid[yp * stride + gx];
      const dx = (xp - xm) * gridStep;
      const dz = (yp - ym) * gridStep;
      const nx = (hL - hR) / dx;
      const nz = (hD - hU) / dz;
      const approxSlope = 1.0 - 1.0 / Math.hypot(nx, 1.0, nz);

      if (approxSlope > 0.15 && hGrid[idx] > 1.0) {
        const wx = (gx / grid) * TERRAIN_WORLD_SIZE - halfWorld;
        sGrid[idx] = getSlope(wx, wz);
      } else {
        sGrid[idx] = approxSlope;
      }
    }
  }

  // Create 1024x1024 Albedo, Roughness, and Macro Normal canvases
  const size = TERRAIN_TEX_SIZE;
  const albedoCanvas = document.createElement("canvas");
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const albedoCtx = albedoCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext("2d");

  const normalCanvas = document.createElement("canvas");
  normalCanvas.width = size;
  normalCanvas.height = size;
  const normalCtx = normalCanvas.getContext("2d");

  if (!albedoCtx || !roughCtx || !normalCtx) {
    return {
      albedoMap: createFallbackTexture(100, 128, 76, true),
      roughnessMap: createFallbackTexture(215, 215, 215, false),
      normalMap: createFallbackTexture(128, 128, 255, false),
      microBumpMap: createFallbackTexture(128, 128, 128, false),
    };
  }

  const albedoImg = albedoCtx.createImageData(size, size);
  const roughImg = roughCtx.createImageData(size, size);
  const normalImg = normalCtx.createImageData(size, size);
  const albedoData = albedoImg.data;
  const roughData = roughImg.data;
  const normalData = normalImg.data;
  const reliefHeight = new Float32Array(size * size);

  for (let py = 0; py < size; py++) {
    // CanvasTexture (flipY=true) maps py=0 -> v=1 -> wz=-halfWorld on PlaneGeometry.rotateX(-PI/2)
    const v = (py + 0.5) / size;
    const wz = v * TERRAIN_WORLD_SIZE - halfWorld;
    const gy = v * grid;
    const y0 = Math.min(grid - 1, Math.floor(gy));
    const fy = gy - y0;
    const row0 = y0 * stride;
    const row1 = (y0 + 1) * stride;

    const inPathZ = wz > -28 && wz < 38;
    const inPlotZ = wz > -45 && wz < 42;

    for (let px = 0; px < size; px++) {
      const u = (px + 0.5) / size;
      const wx = u * TERRAIN_WORLD_SIZE - halfWorld;
      const gx = u * grid;
      const x0 = Math.min(grid - 1, Math.floor(gx));
      const fx = gx - x0;

      const i00 = row0 + x0;
      const i10 = row0 + x0 + 1;
      const i01 = row1 + x0;
      const i11 = row1 + x0 + 1;
      const w00 = (1 - fx) * (1 - fy);
      const w10 = fx * (1 - fy);
      const w01 = (1 - fx) * fy;
      const w11 = fx * fy;

      const h =
        hGrid[i00] * w00 +
        hGrid[i10] * w10 +
        hGrid[i01] * w01 +
        hGrid[i11] * w11;
      const slope =
        sGrid[i00] * w00 +
        sGrid[i10] * w10 +
        sGrid[i01] * w01 +
        sGrid[i11] * w11;
      const nCoarse =
        fbmCoarseGrid[i00] * w00 +
        fbmCoarseGrid[i10] * w10 +
        fbmCoarseGrid[i01] * w01 +
        fbmCoarseGrid[i11] * w11;
      const nMed =
        fbmMedGrid[i00] * w00 +
        fbmMedGrid[i10] * w10 +
        fbmMedGrid[i01] * w01 +
        fbmMedGrid[i11] * w11;

      const grainA = fastHash2D(px, py);
      const grainB = fastHash2D(px >> 1, py >> 1);
      const micro = grainA * 0.55 + grainB * 0.45 - 0.5;

      let r = 0;
      let g = 0;
      let b = 0;
      let roughness = 0.88;
      let relief = 0;

      // Subtle organic tide & biome elevation wobble
      const hWarp = h + (nCoarse - 0.5) * 0.24 + (nMed - 0.5) * 0.1;

      if (hWarp < -0.15) {
        // 1. Underwater seabed: pale coral sand -> blue-teal reef rock -> deep oceanic floor
        const reefT = smoothstep(-0.35, -3.4, hWarp);
        const deepT = smoothstep(-3.0, -8.5, hWarp);
        const coralPatch = smoothstep(0.42, 0.72, nMed * 0.65 + nCoarse * 0.35);

        // Pale sunlit coral sand
        const sandR = 224 + micro * 16;
        const sandG = 211 + micro * 14;
        const sandB = 178 + micro * 12;

        // Blue-teal reef shelf rock
        const reefR = lerp(52, 26, coralPatch) + micro * 10;
        const reefG = lerp(118, 74, coralPatch) + micro * 12;
        const reefB = lerp(124, 92, coralPatch) + micro * 12;

        // Deep seabed basalt
        const deepR = 14 + micro * 6;
        const deepG = 42 + micro * 8;
        const deepB = 62 + micro * 10;

        r = lerp(sandR, reefR, reefT);
        g = lerp(sandG, reefG, reefT);
        b = lerp(sandB, reefB, reefT);

        r = lerp(r, deepR, deepT);
        g = lerp(g, deepG, deepT);
        b = lerp(b, deepB, deepT);

        roughness = 0.89;
        relief = (nMed - 0.5) * 0.25 + micro * 0.12;
      } else {
        // 2. Wet shoreline sand (y in [-0.15, 0.55]) -> 3. Dry tropical ivory-gold beach (y in [0.55, 2.0])
        const wetToDry = smoothstep(0.28, 0.68, hWarp);
        const wetDark = smoothstep(-0.15, 0.25, hWarp);

        // Damp golden-tan wet sand
        const wetR = lerp(158, 186, wetDark) + micro * 12;
        const wetG = lerp(132, 160, wetDark) + micro * 11;
        const wetB = lerp(96, 122, wetDark) + micro * 9;

        // Warm sun-bleached Mentawai ivory-gold dry sand
        const dryVar = (nMed - 0.5) * 14;
        const dryR = 234 + dryVar + micro * 14;
        const dryG = 223 + dryVar * 0.9 + micro * 13;
        const dryB = 196 + dryVar * 0.75 + micro * 11;

        r = lerp(wetR, dryR, wetToDry);
        g = lerp(wetG, dryG, wetToDry);
        b = lerp(wetB, dryB, wetToDry);

        // Wet shoreline glistens subtly in sunlight (low roughness ~0.24 -> dry sand ~0.85)
        roughness = lerp(lerp(0.22, 0.38, wetDark), 0.85, wetToDry);
        // Delicate swash ripple lines on beach sand
        relief = Math.sin(h * 11.0 + nMed * 3.0) * 0.08 * (1 - smoothstep(1.3, 2.2, h)) + micro * 0.14;

        // 4. Jungle slopes & lush Mentawai rainforest floor (y >= 2.0, soft transition from 1.65 -> 2.45)
        if (hWarp > 1.5) {
          const jungleT = smoothstep(1.62, 2.48, hWarp);
          const ridgeSun = smoothstep(5.5, 14.5, h);
          const shadePocket = smoothstep(0.32, 0.74, nCoarse);
          const foliageMottle = nMed;

          // Deep moss-emerald rainforest humus -> sunlit tropical ridge olive-emerald (never neon)
          const jBaseR = lerp(42, 68, shadePocket) + ridgeSun * 14 + (foliageMottle - 0.5) * 18;
          const jBaseG = lerp(69, 102, shadePocket) + ridgeSun * 16 + (foliageMottle - 0.5) * 22;
          const jBaseB = lerp(39, 54, shadePocket) + ridgeSun * 8 + (foliageMottle - 0.5) * 10;

          // Subtle earthy forest-floor humus flecks in shaded undergrowth
          const humusPatch = smoothstep(0.68, 0.86, 1.0 - nMed) * (1.0 - ridgeSun * 0.5);
          const jR = lerp(jBaseR, 74, humusPatch * 0.45) + micro * 12;
          const jG = lerp(jBaseG, 67, humusPatch * 0.45) + micro * 14;
          const jB = lerp(jBaseB, 47, humusPatch * 0.45) + micro * 8;

          // Warm beach-dune dry coastal grass edge between sand and rainforest
          const duneEdge = Math.sin(jungleT * Math.PI) * 0.35;
          r = lerp(r, jR, jungleT) + duneEdge * 22;
          g = lerp(g, jG, jungleT) + duneEdge * 18;
          b = lerp(b, jB, jungleT) - duneEdge * 8;

          roughness = lerp(roughness, 0.9 + (nMed - 0.5) * 0.06, jungleT);
          relief = lerp(relief, (nMed - 0.5) * 0.45 + micro * 0.25, jungleT);
        }

        // 5. Buildable plot pads (isInsidePlotClearing & y > 1.8): manicured sunlit olive-emerald coastal lawn
        if (h > 1.72 && inPlotZ && wx > -56 && wx < 50) {
          const inOuter = isInsidePlotClearing(wx, wz, 0.95);
          if (inOuter) {
            const inInner = isInsidePlotClearing(wx, wz, 0.82);
            const lawnMask =
              (inInner ? 1.0 : 0.48 + (nMed - 0.5) * 0.32) *
              smoothstep(1.75, 2.15, h) *
              (1.0 - smoothstep(0.22, 0.3, slope));

            if (lawnMask > 0.01) {
              // Subtle manicured architectural lawn striping & sunlit olive-emerald turf
              const turfWave = Math.sin((wx * 0.55 + wz * 0.42) * 1.15) * 4.5;
              const lawnR = 96 + (nCoarse - 0.5) * 14 + turfWave + micro * 10;
              const lawnG = 132 + (nCoarse - 0.5) * 16 + turfWave * 1.1 + micro * 12;
              const lawnB = 72 + (nCoarse - 0.5) * 9 + turfWave * 0.5 + micro * 7;

              r = lerp(r, lawnR, clamp01(lawnMask));
              g = lerp(g, lawnG, clamp01(lawnMask));
              b = lerp(b, lawnB, clamp01(lawnMask));
              roughness = lerp(roughness, 0.84, clamp01(lawnMask));
              relief = lerp(relief, micro * 0.14 + turfWave * 0.01, clamp01(lawnMask));
            }
          }
        }

        // 6. Steep volcanic / limestone cliffs (organic FBM stone + moss, zero artificial striping)
        const cliffSlopeWarp = slope + (nMed - 0.5) * 0.05;
        if (cliffSlopeWarp > 0.25 && h > 1.6) {
          const cliffMask =
            smoothstep(0.26, 0.38, cliffSlopeWarp) * smoothstep(1.6, 2.5, h);

          if (cliffMask > 0.005) {
            // Smooth multi-octave organic coastal basalt & warm weathered limestone
            const stoneNoise = fbm2D(wx * 0.095 + 4.3, wz * 0.095 - 2.7, 4);
            const veinNoise = fbm2D(wx * 0.22 - 1.9, wz * 0.22 + 7.1, 3);
            const warmBlend = clamp01(stoneNoise * 0.72 + veinNoise * 0.28);

            // Natural Mentawai coastal rock tones (#5A5750 -> #928978)
            let rockR = lerp(78, 138, warmBlend) + micro * 10;
            let rockG = lerp(76, 130, warmBlend) + micro * 9;
            let rockB = lerp(70, 114, warmBlend) + micro * 8;

            // Clinging tropical moss blending organically across cliff faces
            const mossMask = clamp01(
              smoothstep(0.38, 0.74, nCoarse) * (1.0 - smoothstep(0.32, 0.46, slope)) * 0.55
            );
            rockR = lerp(rockR, 54, mossMask);
            rockG = lerp(rockG, 88, mossMask);
            rockB = lerp(rockB, 46, mossMask);

            r = lerp(r, rockR, cliffMask);
            g = lerp(g, rockG, cliffMask);
            b = lerp(b, rockB, cliffMask);

            roughness = lerp(roughness, lerp(0.78, 0.9, 1.0 - warmBlend), cliffMask);
            relief = lerp(relief, (stoneNoise - 0.5) * 0.45 + micro * 0.2, cliffMask);
          }
        }

        // 7. Coastal resort buggy pathway (isOnPathway & y > 0.6): refined compacted sandstone trail
        if (h > 0.55 && inPathZ && wx > -32 && wx < 30) {
          const onVerge = isOnPathway(wx, wz, 1.32);
          if (onVerge) {
            const onCore = isOnPathway(wx, wz, 0.86);
            const edgeBlend = onCore
              ? 1.0
              : clamp01(0.45 + (nMed - 0.5) * 0.7 + micro * 0.22);
            const pathMask = edgeBlend * smoothstep(0.65, 1.15, h);

            if (pathMask > 0.02) {
              // Warm weathered sandstone-limestone garden trail
              const stoneSpeck = grainA > 0.84 ? 10 : grainA < 0.14 ? -10 : 0;
              const pathR = 192 + (nMed - 0.5) * 14 + stoneSpeck + micro * 10;
              const pathG = 178 + (nMed - 0.5) * 12 + stoneSpeck + micro * 9;
              const pathB = 149 + (nMed - 0.5) * 10 + stoneSpeck * 0.8 + micro * 8;

              r = lerp(r, pathR, pathMask * 0.85);
              g = lerp(g, pathG, pathMask * 0.85);
              b = lerp(b, pathB, pathMask * 0.85);

              roughness = lerp(roughness, 0.82, pathMask);
              relief = lerp(relief, -0.18 + stoneSpeck * 0.012 + micro * 0.16, pathMask);
            }
          }
        }
      }

      const pixelIdx = py * size + px;
      const offset = pixelIdx * 4;
      albedoData[offset] = clamp(Math.round(r), 0, 255);
      albedoData[offset + 1] = clamp(Math.round(g), 0, 255);
      albedoData[offset + 2] = clamp(Math.round(b), 0, 255);
      albedoData[offset + 3] = 255;

      const roughByte = clamp(Math.round(roughness * 255), 0, 255);
      roughData[offset] = roughByte;
      roughData[offset + 1] = roughByte;
      roughData[offset + 2] = roughByte;
      roughData[offset + 3] = 255;

      reliefHeight[pixelIdx] = relief;
    }
  }

  // Convert macro relief heightfield into tangent-space RGB Normal Map (1024x1024)
  const normalStrength = 1.65;
  for (let py = 0; py < size; py++) {
    const ym = Math.max(0, py - 1);
    const yp = Math.min(size - 1, py + 1);
    for (let px = 0; px < size; px++) {
      const xm = Math.max(0, px - 1);
      const xp = Math.min(size - 1, px + 1);

      const hL = reliefHeight[py * size + xm];
      const hR = reliefHeight[py * size + xp];
      // Canvas py-1 corresponds to +V (north / -Z)
      const hUp = reliefHeight[ym * size + px];
      const hDown = reliefHeight[yp * size + px];

      const nx = (hL - hR) * normalStrength;
      const ny = (hDown - hUp) * normalStrength;
      const nz = 1.0;
      const invLen = 1.0 / Math.hypot(nx, ny, nz);

      const offset = (py * size + px) * 4;
      normalData[offset] = clamp(Math.round((nx * invLen * 0.5 + 0.5) * 255), 0, 255);
      normalData[offset + 1] = clamp(Math.round((ny * invLen * 0.5 + 0.5) * 255), 0, 255);
      normalData[offset + 2] = clamp(Math.round((nz * invLen * 0.5 + 0.5) * 255), 0, 255);
      normalData[offset + 3] = 255;
    }
  }

  albedoCtx.putImageData(albedoImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);
  normalCtx.putImageData(normalImg, 0, 0);

  const albedoMap = new THREE.CanvasTexture(albedoCanvas);
  albedoMap.colorSpace = THREE.SRGBColorSpace;
  albedoMap.wrapS = THREE.ClampToEdgeWrapping;
  albedoMap.wrapT = THREE.ClampToEdgeWrapping;
  albedoMap.anisotropy = 8;
  albedoMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.ClampToEdgeWrapping;
  roughnessMap.wrapT = THREE.ClampToEdgeWrapping;
  roughnessMap.anisotropy = 4;
  roughnessMap.needsUpdate = true;

  const normalMap = new THREE.CanvasTexture(normalCanvas);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.wrapS = THREE.ClampToEdgeWrapping;
  normalMap.wrapT = THREE.ClampToEdgeWrapping;
  normalMap.anisotropy = 8;
  normalMap.needsUpdate = true;

  // Bake crisp 512x512 seamlessly tiled micro-detail bump CanvasTexture (repeat 36x36)
  const microCanvas = document.createElement("canvas");
  microCanvas.width = MICRO_TEX_SIZE;
  microCanvas.height = MICRO_TEX_SIZE;
  const microCtx = microCanvas.getContext("2d");

  let microBumpMap: THREE.Texture;
  if (microCtx) {
    const microImg = microCtx.createImageData(MICRO_TEX_SIZE, MICRO_TEX_SIZE);
    const microData = microImg.data;
    for (let py = 0; py < MICRO_TEX_SIZE; py++) {
      const v = py / MICRO_TEX_SIZE;
      for (let px = 0; px < MICRO_TEX_SIZE; px++) {
        const u = px / MICRO_TEX_SIZE;
        const n1 = periodicNoise2D(u, v, 16, 1);
        const n2 = periodicNoise2D(u, v, 32, 2);
        const n3 = periodicNoise2D(u, v, 64, 3);
        const n4 = periodicNoise2D(u, v, 128, 4);
        const grain = periodicNoise2D(u, v, 256, 5);
        // Combined tactile organic sand/turf/stone relief
        const val = n1 * 0.34 + n2 * 0.26 + n3 * 0.2 + n4 * 0.12 + grain * 0.08;
        const byteVal = clamp(Math.round(val * 255), 0, 255);
        const o = (py * MICRO_TEX_SIZE + px) * 4;
        microData[o] = byteVal;
        microData[o + 1] = byteVal;
        microData[o + 2] = byteVal;
        microData[o + 3] = 255;
      }
    }
    microCtx.putImageData(microImg, 0, 0);
    const tex = new THREE.CanvasTexture(microCanvas);
    tex.colorSpace = THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(36, 36);
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    microBumpMap = tex;
  } else {
    microBumpMap = createFallbackTexture(128, 128, 128, false);
  }

  return { albedoMap, roughnessMap, normalMap, microBumpMap };
}

/**
 * Generates a weathered Indonesian Ulin ironwood / teak plank CanvasTexture
 * for the arrival jetty & wooden Mentawai surf-transfer boats.
 */
function createWeatheredTimberTexture(): THREE.Texture {
  if (typeof document === "undefined") {
    return createFallbackTexture(138, 108, 82, true);
  }
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return createFallbackTexture(138, 108, 82, true);

  const img = ctx.createImageData(size, size);
  const data = img.data;

  for (let py = 0; py < size; py++) {
    const v = py / size;
    for (let px = 0; px < size; px++) {
      const u = px / size;
      // Stretched wood grain fibers along U axis
      const grainWarp = periodicNoise2D(u, v, 8, 11) * 0.45;
      const fiber = periodicNoise2D(u, v + grainWarp * 0.08, 48, 13);
      const fineRing = Math.sin((v * 26.0 + grainWarp * 6.5) * Math.PI) * 0.5 + 0.5;
      const saltBleach = periodicNoise2D(u, v, 12, 17);

      const tone = 0.72 + fiber * 0.24 + fineRing * 0.14;
      const r = clamp(Math.round(lerp(122, 168, saltBleach * 0.55) * tone), 0, 255);
      const g = clamp(Math.round(lerp(95, 136, saltBleach * 0.55) * tone), 0, 255);
      const b = clamp(Math.round(lerp(72, 106, saltBleach * 0.55) * tone), 0, 255);

      const o = (py * size + px) * 4;
      data[o] = r;
      data[o + 1] = g;
      data[o + 2] = b;
      data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Lofts a sculpted minimalist Mentawai wooden speedboat / surf-transfer hull
 * with pointed flared bow, curved sheer line, keel, flat transom stern, and
 * tapered flush teak deck.
 * Material groups:
 *   0: Upper hull sheer & flat transom (hullColor)
 *   1: Lower hull chine-to-keel (accentColor)
 *   2: Tapered flush teak deck cap (teakMaterial)
 * Centered at (0, 0, 0), pointing toward +Z.
 */
function createSculptedBoatHullGeometry(
  length: number,
  beam: number,
  depth: number
): THREE.BufferGeometry {
  const stations = 14;
  const profileCount = 5; // starboard sheer, starboard chine, keel, port chine, port sheer
  const positions: number[] = [];
  const uvs: number[] = [];

  const upperIndices: number[] = [];
  const lowerIndices: number[] = [];
  const deckIndices: number[] = [];

  const halfLen = length * 0.5;
  const halfBeam = beam * 0.5;

  for (let i = 0; i <= stations; i++) {
    const t = i / stations; // 0 = stern (-Z), 1 = pointed bow (+Z)
    const z = lerp(-halfLen, halfLen, t);

    // Classic sleek wooden launch beam taper: full amidships, tapered stern, razor bow
    const bowTaper = Math.pow(1 - Math.max(0, (t - 0.35) / 0.65), 0.74);
    const sternTaper = 0.78 + 0.22 * smoothstep(0.0, 0.35, t);
    const widthFactor = i === stations ? 0.004 : bowTaper * sternTaper;
    const w = halfBeam * widthFactor;

    // Subtle rising sheer line toward the bow so it cuts ocean swells cleanly
    const sheerY = depth * (0.48 + 0.24 * Math.pow(t, 2.1));
    const chineY = -depth * (0.04 - 0.14 * Math.pow(t, 2.4));
    const keelY = -depth * (0.36 - 0.32 * Math.pow(t, 3.0));
    const chineW = w * 0.84;

    const ring: Array<[number, number]> = [
      [w, sheerY],
      [chineW, chineY],
      [0, keelY],
      [-chineW, chineY],
      [-w, sheerY],
    ];

    for (let j = 0; j < profileCount; j++) {
      positions.push(ring[j][0], ring[j][1], z);
      uvs.push(t * 2.0, j / (profileCount - 1));
    }
  }

  // Side & bottom hull quads split cleanly at the chine line (CCW outward-facing)
  for (let i = 0; i < stations; i++) {
    for (let j = 0; j < profileCount - 1; j++) {
      const a = i * profileCount + j;
      const b = (i + 1) * profileCount + j;
      const c = (i + 1) * profileCount + (j + 1);
      const d = i * profileCount + (j + 1);
      const target = j === 1 || j === 2 ? lowerIndices : upperIndices;
      target.push(a, b, c, a, c, d);
    }
  }

  // Flat stern transom cap (i = 0, outward normal -Z)
  const transomCenterIdx = positions.length / 3;
  positions.push(0, depth * 0.14, -halfLen);
  uvs.push(0.5, 0.5);
  for (let j = 0; j < profileCount - 1; j++) {
    upperIndices.push(transomCenterIdx, j, j + 1);
  }
  upperIndices.push(transomCenterIdx, profileCount - 1, 0);

  // Flush curved teak deck following exact sheer outline (outward normal +Y)
  const deckBaseIdx = positions.length / 3;
  for (let i = 0; i <= stations; i++) {
    const stbdIdx = i * profileCount;
    const portIdx = i * profileCount + (profileCount - 1);
    const sx = positions[stbdIdx * 3];
    const sy = positions[stbdIdx * 3 + 1];
    const sz = positions[stbdIdx * 3 + 2];
    const px = positions[portIdx * 3];
    const py = positions[portIdx * 3 + 1];
    const pz = positions[portIdx * 3 + 2];
    const t = i / stations;
    positions.push(sx, sy, sz);
    uvs.push(t * 3.0, 0);
    positions.push(px, py, pz);
    uvs.push(t * 3.0, 1);
  }
  for (let i = 0; i < stations; i++) {
    const s0 = deckBaseIdx + i * 2;
    const p0 = s0 + 1;
    const s1 = s0 + 2;
    const p1 = s0 + 3;
    deckIndices.push(s0, p0, p1, s0, p1, s1);
  }

  const allIndices = [...upperIndices, ...lowerIndices, ...deckIndices];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(allIndices);
  geo.addGroup(0, upperIndices.length, 0);
  geo.addGroup(upperIndices.length, lowerIndices.length, 1);
  geo.addGroup(upperIndices.length + lowerIndices.length, deckIndices.length, 2);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Generates an organic low-lying neighboring Mentawai island silhouette
 * fading gracefully below sea level at its perimeter.
 */
function createDistantIslandGeometry(
  width: number,
  depth: number,
  peakHeight: number,
  seed: number
): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, depth, 46, 22);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const halfW = width * 0.5;
  const halfD = depth * 0.5;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const nx = x / halfW;
    const nz = z / halfD;
    const r = Math.hypot(nx, nz);

    const envelope = Math.pow(Math.max(0, 1 - r * r), 1.65);
    const ridge1 = Math.exp(-Math.pow((nx + 0.22) * 2.1, 2) - nz * nz * 2.6);
    const ridge2 =
      0.72 * Math.exp(-Math.pow((nx - 0.34) * 2.5, 2) - nz * nz * 2.8);
    const n = fbm2D(x * 0.045 + seed * 13.7, z * 0.045 - seed * 7.3, 4);

    const y =
      envelope * peakHeight * (0.48 + 0.65 * Math.max(ridge1, ridge2)) * (0.65 + 0.6 * n) -
      1.15 * (1 - envelope);
    pos.setY(i, y);
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

// ---------------------------------------------------------------------------
// 1. High-Res Sculpted Island Terrain Mesh
// ---------------------------------------------------------------------------

function SculptedIslandTerrain() {
  const { geometry, material, textures } = useMemo(() => {
    const geo = new THREE.PlaneGeometry(
      TERRAIN_WORLD_SIZE,
      TERRAIN_WORLD_SIZE,
      TERRAIN_SEGMENTS,
      TERRAIN_SEGMENTS
    );
    geo.rotateX(-Math.PI / 2);

    const posAttr = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      posAttr.setY(i, getTerrainHeight(x, z));
    }
    posAttr.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();

    const tex = bakeTerrainTextures();

    const mat = new THREE.MeshStandardMaterial({
      map: tex.albedoMap,
      roughnessMap: tex.roughnessMap,
      normalMap: tex.normalMap,
      normalScale: new THREE.Vector2(0.82, 0.82),
      bumpMap: tex.microBumpMap,
      bumpScale: 0.09,
      roughness: 1.0,
      metalness: 0.02,
    });

    // Combine 1024x1024 macro cliff/strata normalMap AND 512x512 tiled micro bumpMap (36x36)
    mat.customProgramCacheKey = () => "mentawai-terrain-dual-normal-bump-v1";
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
        #if defined( USE_NORMALMAP_TANGENTSPACE ) && defined( USE_BUMPMAP )
          normal = perturbNormalArb( - vViewPosition, normal, dHdxy_fwd(), faceDirection );
        #endif`
      );
    };

    return { geometry: geo, material: mat, textures: tex };
  }, []);

  useEffect(() => {
    textures.albedoMap.needsUpdate = true;
    textures.roughnessMap.needsUpdate = true;
    textures.normalMap.needsUpdate = true;
    textures.microBumpMap.needsUpdate = true;
    return () => {
      geometry.dispose();
      material.dispose();
      textures.albedoMap.dispose();
      textures.roughnessMap.dispose();
      textures.normalMap.dispose();
      textures.microBumpMap.dispose();
    };
  }, [geometry, material, textures]);

  return (
    <mesh
      name="mentawai-island-terrain"
      geometry={geometry}
      material={material}
      castShadow
      receiveShadow
    />
  );
}

// ---------------------------------------------------------------------------
// 2. Custom GLSL Tropical Indian Ocean
// ---------------------------------------------------------------------------

function TropicalOcean({ lighting }: { lighting: LightingPreset }) {
  const initialLightingRef = useRef(lighting);

  const { geometry, depthTexture, uniforms, material } = useMemo(() => {
    const geo = new THREE.PlaneGeometry(620, 620, 180, 180);
    geo.rotateX(-Math.PI / 2);
    geo.computeBoundingSphere();

    const depthTex = createSeabedDepthTexture(OCEAN_DEFAULT_WORLD_SIZE, 256);
    const shaderUniforms = createOceanUniforms(
      depthTex,
      initialLightingRef.current,
      OCEAN_DEFAULT_WORLD_SIZE
    );

    const mat = new THREE.ShaderMaterial({
      vertexShader: OCEAN_VERTEX_SHADER,
      fragmentShader: OCEAN_FRAGMENT_SHADER,
      uniforms: shaderUniforms,
      transparent: true,
      depthWrite: false,
      toneMapped: true,
    });

    return {
      geometry: geo,
      depthTexture: depthTex,
      uniforms: shaderUniforms,
      material: mat,
    };
  }, []);

  useEffect(() => {
    syncOceanUniformsWithLighting(uniforms, lighting);
  }, [lighting, uniforms]);

  useEffect(() => {
    depthTexture.needsUpdate = true;
    return () => {
      geometry.dispose();
      material.dispose();
      depthTexture.dispose();
    };
  }, [geometry, material, depthTexture]);

  useFrame((_, delta) => {
    uniforms.uTime.value += Math.min(delta, 0.05);
  });

  return (
    <mesh
      name="mentawai-tropical-ocean"
      position={[0, 0, 0]}
      geometry={geometry}
      material={material}
      renderOrder={1}
    />
  );
}

// ---------------------------------------------------------------------------
// 3. Arrival Ironwood Jetty & Bobbing Wooden Mentawai Boats
// ---------------------------------------------------------------------------

interface JettyPlankTransform {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  rotX: number;
  shade: number;
}

interface JettyPilingDef {
  x: number;
  z: number;
  seabedY: number;
  topY: number;
  isMooringPost: boolean;
}

interface BollardPosition {
  x: number;
  y: number;
  z: number;
}

const JETTY_X = 10.5;
const JETTY_START_Z = 33.8;
const JETTY_RAMP_END_Z = 35.35;
const JETTY_END_Z = 45.8;
const JETTY_DECK_Y = 0.95;
const JETTY_SHORE_Y = 0.7;

const BOLLARD_POSITIONS: BollardPosition[] = [
  { x: JETTY_X - 0.94, y: JETTY_DECK_Y, z: 36.4 },
  { x: JETTY_X + 0.94, y: JETTY_DECK_Y, z: 36.4 },
  { x: JETTY_X - 0.94, y: JETTY_DECK_Y, z: 40.9 },
  { x: JETTY_X + 0.94, y: JETTY_DECK_Y, z: 40.9 },
  { x: JETTY_X - 2.24, y: JETTY_DECK_Y, z: 45.8 },
  { x: JETTY_X + 2.24, y: JETTY_DECK_Y, z: 45.8 },
];

interface MentawaiBoatProps {
  basePosition: [number, number, number];
  baseYaw: number;
  phaseOffset: number;
  hasBimini: boolean;
  hullGeometry: THREE.BufferGeometry;
  hullColor: string;
  accentColor: string;
  teakMaterial: THREE.MeshStandardMaterial;
  darkMetalMaterial: THREE.MeshStandardMaterial;
  cushionMaterial: THREE.MeshStandardMaterial;
  surfboardColors: [string, string];
}

function MentawaiBoat({
  basePosition,
  baseYaw,
  phaseOffset,
  hasBimini,
  hullGeometry,
  hullColor,
  accentColor,
  teakMaterial,
  darkMetalMaterial,
  cushionMaterial,
  surfboardColors,
}: MentawaiBoatProps) {
  const groupRef = useRef<THREE.Group>(null);

  const hullMaterials = useMemo(() => {
    const upperMat = new THREE.MeshStandardMaterial({
      color: hullColor,
      roughness: 0.36,
      metalness: 0.06,
    });
    const lowerMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      roughness: 0.44,
      metalness: 0.05,
    });
    return [upperMat, lowerMat, teakMaterial];
  }, [hullColor, accentColor, teakMaterial]);

  useEffect(() => {
    return () => {
      hullMaterials[0].dispose();
      hullMaterials[1].dispose();
    };
  }, [hullMaterials]);

  useFrame(({ clock }) => {
    const group = groupRef.current;
    if (!group) return;
    const t = clock.getElapsedTime();
    const heave =
      Math.sin(t * 1.42 + phaseOffset) * 0.052 +
      Math.sin(t * 0.86 + phaseOffset * 1.65) * 0.022;
    const roll = Math.sin(t * 1.18 + phaseOffset + 0.7) * 0.044;
    const pitch = Math.cos(t * 1.34 + phaseOffset) * 0.026;
    const yawSway = Math.sin(t * 0.44 + phaseOffset) * 0.032;

    group.position.set(basePosition[0], basePosition[1] + heave, basePosition[2]);
    group.rotation.set(pitch, baseYaw + yawSway, roll);
  });

  return (
    <group
      ref={groupRef}
      position={basePosition}
      rotation={[0, baseYaw, 0]}
    >
      {/* Sculpted curved two-tone wooden boat hull with tapered flush teak deck */}
      <mesh
        geometry={hullGeometry}
        material={hullMaterials}
        castShadow
        receiveShadow
      />

      {/* Minimalist helm console & tinted acrylic windscreen */}
      <mesh position={[0, 0.62, 0.14]} material={teakMaterial} castShadow>
        <boxGeometry args={[0.56, 0.46, 0.42]} />
      </mesh>
      <mesh position={[0, 0.94, 0.24]} rotation={[-0.38, 0, 0]}>
        <boxGeometry args={[0.54, 0.3, 0.035]} />
        <meshStandardMaterial
          color="#1D3642"
          roughness={0.14}
          metalness={0.25}
          transparent
          opacity={0.72}
        />
      </mesh>

      {/* Cream linen bench cushions tucked strictly inside beam envelope */}
      <mesh position={[0, 0.44, -1.12]} material={cushionMaterial} castShadow>
        <boxGeometry args={[0.92, 0.13, 0.5]} />
      </mesh>
      <mesh position={[0, 0.46, 0.68]} material={cushionMaterial} castShadow>
        <boxGeometry args={[0.72, 0.12, 0.44]} />
      </mesh>

      {/* Twin sleek Mentawai surfboards resting bow-to-stern along the starboard rail */}
      <mesh
        position={[0.42, 0.56, -0.35]}
        rotation={[Math.PI / 2 + 0.03, 0.04, 0.18]}
        scale={[1.45, 1.0, 0.28]}
        castShadow
      >
        <capsuleGeometry args={[0.11, 1.38, 6, 12]} />
        <meshStandardMaterial
          color={surfboardColors[0]}
          roughness={0.26}
          metalness={0.04}
        />
      </mesh>
      <mesh
        position={[0.36, 0.62, -0.38]}
        rotation={[Math.PI / 2 + 0.03, 0.02, 0.22]}
        scale={[1.4, 1.0, 0.28]}
        castShadow
      >
        <capsuleGeometry args={[0.105, 1.32, 6, 12]} />
        <meshStandardMaterial
          color={surfboardColors[1]}
          roughness={0.26}
          metalness={0.04}
        />
      </mesh>

      {/* Sleek stern outboard engine */}
      <group position={[0, 0.38, -2.14]}>
        <mesh position={[0, 0.2, -0.05]} material={darkMetalMaterial} castShadow>
          <boxGeometry args={[0.28, 0.4, 0.34]} />
        </mesh>
        <mesh position={[0, -0.22, -0.02]} material={darkMetalMaterial}>
          <boxGeometry args={[0.13, 0.54, 0.2]} />
        </mesh>
      </group>

      {/* Optional sand-linen bimini sun canopy */}
      {hasBimini && (
        <group position={[0, 1.34, -0.45]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[1.18, 0.045, 1.48]} />
            <meshStandardMaterial
              color="#EDE4D3"
              roughness={0.92}
              metalness={0.0}
            />
          </mesh>
          {(
            [
              [-0.48, -0.46, -0.6],
              [0.48, -0.46, -0.6],
              [-0.48, -0.46, 0.6],
              [0.48, -0.46, 0.6],
            ] as Array<[number, number, number]>
          ).map(([sx, sy, sz], idx) => (
            <mesh
              key={idx}
              position={[sx, sy, sz]}
              material={darkMetalMaterial}
            >
              <cylinderGeometry args={[0.016, 0.016, 0.94, 6]} />
            </mesh>
          ))}
        </group>
      )}
    </group>
  );
}

function ArrivalJettyAndBoats({ lighting }: { lighting: LightingPreset }) {
  const plankInstancedRef = useRef<THREE.InstancedMesh>(null);
  const pilingInstancedRef = useRef<THREE.InstancedMesh>(null);
  const wetSleeveInstancedRef = useRef<THREE.InstancedMesh>(null);

  const isSunset = lighting.id === "sunset";
  const isMorning = lighting.id === "morning";
  const bollardEmissive = isSunset ? 3.8 : isMorning ? 1.35 : 0.4;
  const jettyLightIntensity = isSunset ? 3.4 : isMorning ? 0.85 : 0.0;

  // Deterministic jetty plank, piling, crossbeam, timber texture & sculpted boat hull assets
  const {
    planks,
    pilings,
    crossbeamZList,
    plankGeo,
    pilingGeo,
    wetSleeveGeo,
    boatHullGeo,
    timberTex,
    plankMaterial,
    pilingMaterial,
    wetSleeveMaterial,
    teakMaterial,
    darkMetalMaterial,
    cushionMaterial,
    ropeMaterial,
    bollardLensMaterial,
    bollardHaloMaterial,
  } = useMemo(() => {
    const plankList: JettyPlankTransform[] = [];

    // Ramp planks rising cleanly from sandy shore (z=33.8, y=0.70) to deck (z=35.35, y=0.95)
    const rampCount = 6;
    const rampAngle = -Math.atan2(
      JETTY_DECK_Y - JETTY_SHORE_Y,
      JETTY_RAMP_END_Z - JETTY_START_Z
    );
    for (let i = 0; i < rampCount; i++) {
      const t = (i + 0.5) / rampCount;
      const z = lerp(JETTY_START_Z, JETTY_RAMP_END_Z, t);
      const y = lerp(JETTY_SHORE_Y, JETTY_DECK_Y, t);
      const shade = 0.86 + fastHash2D(i, 7) * 0.22;
      plankList.push({
        x: JETTY_X,
        y,
        z,
        sx: 2.18,
        sy: 0.075,
        sz: 0.22,
        rotX: rampAngle,
        shade,
      });
    }

    // Main horizontal ironwood boardwalk planks (z=35.48 -> z=44.95)
    const walkSteps = 36;
    for (let i = 0; i < walkSteps; i++) {
      const t = (i + 0.5) / walkSteps;
      const z = lerp(JETTY_RAMP_END_Z + 0.05, 44.98, t);
      const shade = 0.84 + fastHash2D(i + 20, 13) * 0.24;
      plankList.push({
        x: JETTY_X,
        y: JETTY_DECK_Y,
        z,
        sx: 2.18,
        sy: 0.075,
        sz: 0.225,
        rotX: 0,
        shade,
      });
    }

    // T-shaped boat mooring dock at z = 45.8 (width 4.85m from x=8.07..12.92, z=45.0..46.65)
    const tDockPlanks = 7;
    for (let i = 0; i < tDockPlanks; i++) {
      const t = (i + 0.5) / tDockPlanks;
      const z = lerp(45.02, 46.62, t);
      const shade = 0.85 + fastHash2D(i + 70, 29) * 0.22;
      plankList.push({
        x: JETTY_X,
        y: JETTY_DECK_Y,
        z,
        sx: 4.86,
        sy: 0.08,
        sz: 0.2,
        rotX: 0,
        shade,
      });
    }

    // Pilings along walkway + T-dock, each extending accurately down into getTerrainHeight(x, z)
    const pilingList: JettyPilingDef[] = [];
    const walkwayBents = [34.25, 36.15, 38.05, 39.95, 41.85, 43.75, 45.08];
    for (let i = 0; i < walkwayBents.length; i++) {
      const z = walkwayBents[i];
      const deckH =
        z < JETTY_RAMP_END_Z
          ? lerp(
              JETTY_SHORE_Y,
              JETTY_DECK_Y,
              (z - JETTY_START_Z) / (JETTY_RAMP_END_Z - JETTY_START_Z)
            )
          : JETTY_DECK_Y;
      const isPost = i === 2 || i === 4;
      for (const side of [-1, 1]) {
        const px = JETTY_X + side * 0.9;
        pilingList.push({
          x: px,
          z,
          seabedY: getTerrainHeight(px, z) - 0.85,
          topY: isPost ? deckH + 0.56 : deckH - 0.06,
          isMooringPost: isPost,
        });
      }
    }

    // T-dock corner & outer mooring pilings
    const tDockPilingCoords: Array<[number, number, boolean]> = [
      [JETTY_X - 2.26, 45.14, true],
      [JETTY_X + 2.26, 45.14, true],
      [JETTY_X - 2.26, 46.48, true],
      [JETTY_X + 2.26, 46.48, true],
      [JETTY_X - 0.9, 46.48, false],
      [JETTY_X + 0.9, 46.48, false],
    ];
    for (const [px, pz, isPost] of tDockPilingCoords) {
      pilingList.push({
        x: px,
        z: pz,
        seabedY: getTerrainHeight(px, pz) - 0.85,
        topY: isPost ? JETTY_DECK_Y + 0.62 : JETTY_DECK_Y - 0.06,
        isMooringPost: isPost,
      });
    }

    const woodTex = createWeatheredTimberTexture();

    const pGeo = new THREE.BoxGeometry(1, 1, 1);
    const pilGeo = new THREE.CylinderGeometry(0.115, 0.135, 1, 10);
    const sleeveGeo = new THREE.CylinderGeometry(0.138, 0.145, 0.85, 10);
    const hullGeo = createSculptedBoatHullGeometry(4.15, 1.38, 0.72);

    const pMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      color: "#FFFFFF",
      roughness: 0.84,
      metalness: 0.02,
    });
    const pilMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      color: "#7A624B",
      roughness: 0.9,
      metalness: 0.02,
    });
    const sleeveMat = new THREE.MeshStandardMaterial({
      color: "#3A372B",
      roughness: 0.52,
      metalness: 0.04,
    });
    const tMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      color: "#A47249",
      roughness: 0.56,
      metalness: 0.04,
    });
    const metalMat = new THREE.MeshStandardMaterial({
      color: "#292D32",
      roughness: 0.42,
      metalness: 0.65,
    });
    const cushMat = new THREE.MeshStandardMaterial({
      color: "#F2ECE0",
      roughness: 0.88,
      metalness: 0.0,
    });
    const rMat = new THREE.MeshStandardMaterial({
      color: "#C4AF87",
      roughness: 0.95,
      metalness: 0.0,
    });
    const lensMat = new THREE.MeshStandardMaterial({
      color: "#FFE1B0",
      emissive: "#FFAF4D",
      emissiveIntensity: 1.5,
      roughness: 0.2,
      metalness: 0.0,
      toneMapped: false,
    });
    const haloMat = new THREE.MeshBasicMaterial({
      color: "#FFBC64",
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    return {
      planks: plankList,
      pilings: pilingList,
      crossbeamZList: walkwayBents,
      plankGeo: pGeo,
      pilingGeo: pilGeo,
      wetSleeveGeo: sleeveGeo,
      boatHullGeo: hullGeo,
      timberTex: woodTex,
      plankMaterial: pMat,
      pilingMaterial: pilMat,
      wetSleeveMaterial: sleeveMat,
      teakMaterial: tMat,
      darkMetalMaterial: metalMat,
      cushionMaterial: cushMat,
      ropeMaterial: rMat,
      bollardLensMaterial: lensMat,
      bollardHaloMaterial: haloMat,
    };
  }, []);

  // Sync bollard glow intensity dynamically with Morning / Midday / Golden Hour lighting
  useEffect(() => {
    bollardLensMaterial.emissiveIntensity = bollardEmissive;
    bollardHaloMaterial.opacity = isSunset ? 0.38 : isMorning ? 0.14 : 0.03;
  }, [bollardEmissive, isSunset, isMorning, bollardLensMaterial, bollardHaloMaterial]);

  // Populate instanced plank, piling & wet waterline sleeve transforms
  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();

    if (plankInstancedRef.current) {
      for (let i = 0; i < planks.length; i++) {
        const p = planks[i];
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(p.rotX, 0, 0);
        dummy.scale.set(p.sx, p.sy, p.sz);
        dummy.updateMatrix();
        plankInstancedRef.current.setMatrixAt(i, dummy.matrix);
        tint.setRGB(p.shade, p.shade * 0.98, p.shade * 0.94);
        plankInstancedRef.current.setColorAt(i, tint);
      }
      plankInstancedRef.current.instanceMatrix.needsUpdate = true;
      if (plankInstancedRef.current.instanceColor) {
        plankInstancedRef.current.instanceColor.needsUpdate = true;
      }
    }

    if (pilingInstancedRef.current) {
      for (let i = 0; i < pilings.length; i++) {
        const pil = pilings[i];
        const height = Math.max(0.6, pil.topY - pil.seabedY);
        dummy.position.set(pil.x, pil.seabedY + height * 0.5, pil.z);
        dummy.rotation.set(0, (i * 0.73) % (Math.PI * 2), 0);
        dummy.scale.set(1, height, 1);
        dummy.updateMatrix();
        pilingInstancedRef.current.setMatrixAt(i, dummy.matrix);
      }
      pilingInstancedRef.current.instanceMatrix.needsUpdate = true;
    }

    if (wetSleeveInstancedRef.current) {
      let wetIdx = 0;
      for (let i = 0; i < pilings.length; i++) {
        const pil = pilings[i];
        if (pil.seabedY < -0.15) {
          dummy.position.set(pil.x, -0.05, pil.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          wetSleeveInstancedRef.current.setMatrixAt(wetIdx++, dummy.matrix);
        }
      }
      wetSleeveInstancedRef.current.count = wetIdx;
      wetSleeveInstancedRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [planks, pilings]);

  useEffect(() => {
    timberTex.needsUpdate = true;
    return () => {
      plankGeo.dispose();
      pilingGeo.dispose();
      wetSleeveGeo.dispose();
      boatHullGeo.dispose();
      timberTex.dispose();
      plankMaterial.dispose();
      pilingMaterial.dispose();
      wetSleeveMaterial.dispose();
      teakMaterial.dispose();
      darkMetalMaterial.dispose();
      cushionMaterial.dispose();
      ropeMaterial.dispose();
      bollardLensMaterial.dispose();
      bollardHaloMaterial.dispose();
    };
  }, [
    plankGeo,
    pilingGeo,
    wetSleeveGeo,
    boatHullGeo,
    timberTex,
    plankMaterial,
    pilingMaterial,
    wetSleeveMaterial,
    teakMaterial,
    darkMetalMaterial,
    cushionMaterial,
    ropeMaterial,
    bollardLensMaterial,
    bollardHaloMaterial,
  ]);

  const mooringPosts = useMemo(
    () => pilings.filter((p) => p.isMooringPost),
    [pilings]
  );

  const mooringLines = useMemo(() => {
    const endpoints: Array<[THREE.Vector3, THREE.Vector3]> = [
      [
        new THREE.Vector3(7.32, 0.54, 44.95),
        new THREE.Vector3(JETTY_X - 2.26, JETTY_DECK_Y + 0.38, 45.14),
      ],
      [
        new THREE.Vector3(13.48, 0.54, 45.15),
        new THREE.Vector3(JETTY_X + 2.26, JETTY_DECK_Y + 0.38, 45.14),
      ],
    ];
    const upAxis = new THREE.Vector3(0, 1, 0);
    return endpoints.map(([from, to]) => {
      const delta = new THREE.Vector3().subVectors(to, from);
      const length = delta.length();
      const midpoint = new THREE.Vector3().addVectors(from, to).multiplyScalar(0.5);
      const quaternion = new THREE.Quaternion().setFromUnitVectors(
        upAxis,
        delta.normalize()
      );
      return { midpoint, quaternion, length };
    });
  }, []);

  return (
    <group name="mentawai-arrival-jetty-and-boats">
      {/* Shore timber abutment beam anchoring ramp into beach sand */}
      <mesh
        position={[JETTY_X, JETTY_SHORE_Y - 0.14, JETTY_START_Z - 0.08]}
        material={pilingMaterial}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[2.42, 0.34, 0.42]} />
      </mesh>

      {/* Instanced weathered ironwood deck planks (ramp + boardwalk + T-dock) */}
      <instancedMesh
        ref={plankInstancedRef}
        args={[plankGeo, plankMaterial, planks.length]}
        castShadow
        receiveShadow
        frustumCulled={false}
      />

      {/* Instanced submerged timber pilings reaching exact seabed depth */}
      <instancedMesh
        ref={pilingInstancedRef}
        args={[pilingGeo, pilingMaterial, pilings.length]}
        castShadow
        receiveShadow
        frustumCulled={false}
      />

      {/* Darkened waterline tidal barnacle sleeves on submerged pilings */}
      <instancedMesh
        ref={wetSleeveInstancedRef}
        args={[wetSleeveGeo, wetSleeveMaterial, pilings.length]}
        frustumCulled={false}
      />

      {/* Longitudinal timber stringers beneath boardwalk */}
      {[-0.82, 0.82].map((dx, i) => (
        <mesh
          key={`stringer-${i}`}
          position={[JETTY_X + dx, JETTY_DECK_Y - 0.14, 40.3]}
          material={pilingMaterial}
          castShadow
        >
          <boxGeometry args={[0.14, 0.18, 10.25]} />
        </mesh>
      ))}

      {/* Subtle ironwood side curb rails along walkway */}
      {[-1.04, 1.04].map((dx, i) => (
        <mesh
          key={`curb-${i}`}
          position={[JETTY_X + dx, JETTY_DECK_Y + 0.055, 40.2]}
          material={teakMaterial}
          castShadow
        >
          <boxGeometry args={[0.09, 0.08, 9.75]} />
        </mesh>
      ))}

      {/* Transverse crossbeams under walkway bents */}
      {crossbeamZList.map((z, i) => {
        const y =
          z < JETTY_RAMP_END_Z
            ? lerp(
                JETTY_SHORE_Y,
                JETTY_DECK_Y,
                (z - JETTY_START_Z) / (JETTY_RAMP_END_Z - JETTY_START_Z)
              ) - 0.16
            : JETTY_DECK_Y - 0.16;
        return (
          <mesh
            key={`beam-${i}`}
            position={[JETTY_X, y, z]}
            material={pilingMaterial}
            castShadow
          >
            <boxGeometry args={[2.24, 0.16, 0.16]} />
          </mesh>
        );
      })}

      {/* T-dock structural transverse beams */}
      {[45.14, 46.48].map((z, i) => (
        <mesh
          key={`tbeam-${i}`}
          position={[JETTY_X, JETTY_DECK_Y - 0.16, z]}
          material={pilingMaterial}
          castShadow
        >
          <boxGeometry args={[4.88, 0.18, 0.18]} />
        </mesh>
      ))}

      {/* Manila mooring rope wraps & bronze cleats on tall mooring pilings */}
      {mooringPosts.map((post, i) => (
        <group key={`rope-${i}`} position={[post.x, post.topY - 0.22, post.z]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} material={ropeMaterial}>
            <torusGeometry args={[0.13, 0.032, 6, 12]} />
          </mesh>
          <mesh
            position={[0, 0.055, 0]}
            rotation={[Math.PI / 2, 0, 0]}
            material={ropeMaterial}
          >
            <torusGeometry args={[0.128, 0.03, 6, 12]} />
          </mesh>
          <mesh position={[0, 0.24, 0]} material={darkMetalMaterial}>
            <cylinderGeometry args={[0.125, 0.125, 0.04, 10]} />
          </mesh>
        </group>
      ))}

      {/* 6 Minimalist Architectural Solar Deck Bollard Lights */}
      {BOLLARD_POSITIONS.map((b, i) => (
        <group key={`bollard-${i}`} position={[b.x, b.y, b.z]}>
          {/* Matte bronze cylindrical body */}
          <mesh position={[0, 0.2, 0]} material={darkMetalMaterial} castShadow>
            <cylinderGeometry args={[0.055, 0.062, 0.4, 10]} />
          </mesh>
          {/* Warm glowing amber glass lantern collar */}
          <mesh position={[0, 0.45, 0]} material={bollardLensMaterial}>
            <cylinderGeometry args={[0.048, 0.048, 0.12, 10]} />
          </mesh>
          {/* Subtle golden halo sphere visible especially at Golden Hour sunset */}
          <mesh position={[0, 0.45, 0]} material={bollardHaloMaterial}>
            <sphereGeometry args={[0.18, 10, 10]} />
          </mesh>
          {/* Minimalist beveled solar top cap */}
          <mesh position={[0, 0.53, 0]} material={darkMetalMaterial} castShadow>
            <cylinderGeometry args={[0.064, 0.072, 0.045, 10]} />
          </mesh>
        </group>
      ))}

      {/* Warm golden pier light pools (vivid at Golden Hour sunset, soft at morning) */}
      {jettyLightIntensity > 0.05 && (
        <>
          <pointLight
            position={[JETTY_X, JETTY_DECK_Y + 1.15, 38.8]}
            color="#FFB454"
            intensity={jettyLightIntensity}
            distance={8.5}
            decay={2}
          />
          <pointLight
            position={[JETTY_X, JETTY_DECK_Y + 1.15, 45.6]}
            color="#FFB454"
            intensity={jettyLightIntensity * 1.15}
            distance={10.5}
            decay={2}
          />
        </>
      )}

      {/* Point-to-point manila mooring ropes linking each boat bow cleat to T-dock mooring pilings */}
      {mooringLines.map((line, idx) => (
        <mesh
          key={`mooring-line-${idx}`}
          position={line.midpoint}
          quaternion={line.quaternion}
          material={ropeMaterial}
        >
          <cylinderGeometry args={[0.018, 0.018, line.length, 6]} />
        </mesh>
      ))}

      {/* Boat 1: Mentawai luxury surf-transfer launch moored port side (7.6, 43.5) */}
      <MentawaiBoat
        basePosition={[7.6, 0.04, 43.5]}
        baseYaw={-0.2}
        phaseOffset={0.4}
        hasBimini
        hullGeometry={boatHullGeo}
        hullColor="#F4EFE6"
        accentColor="#1C3D4F"
        teakMaterial={teakMaterial}
        darkMetalMaterial={darkMetalMaterial}
        cushionMaterial={cushionMaterial}
        surfboardColors={["#E7C582", "#4BA8A0"]}
      />

      {/* Boat 2: Open wooden Mentawai surf-runner speedboat moored starboard (13.6, 44.5) */}
      <MentawaiBoat
        basePosition={[13.6, 0.04, 44.5]}
        baseYaw={0.24}
        phaseOffset={2.35}
        hasBimini={false}
        hullGeometry={boatHullGeo}
        hullColor="#EDE5D8"
        accentColor="#264D43"
        teakMaterial={teakMaterial}
        darkMetalMaterial={darkMetalMaterial}
        cushionMaterial={cushionMaterial}
        surfboardColors={["#F2EFE9", "#D97A54"]}
      />
    </group>
  );
}

// ---------------------------------------------------------------------------
// 4. Distant Mentawai Horizon Islands (distance ~175-210)
// ---------------------------------------------------------------------------

interface HorizonIslandDef {
  id: string;
  position: [number, number, number];
  rotationY: number;
  width: number;
  depth: number;
  peakHeight: number;
  seed: number;
}

const HORIZON_ISLANDS: HorizonIslandDef[] = [
  {
    // Northwest-West outer Mentawai island silhouette (distance ~195)
    id: "mentawai-horizon-nw",
    position: [-162, -0.35, -108],
    rotationY: 0.42,
    width: 98,
    depth: 38,
    peakHeight: 13.5,
    seed: 1.7,
  },
  {
    // Northeast neighboring island silhouette (distance ~198)
    id: "mentawai-horizon-ne",
    position: [148, -0.35, -132],
    rotationY: -0.58,
    width: 86,
    depth: 34,
    peakHeight: 11.2,
    seed: 4.3,
  },
  {
    // Southeast low tropical island ridge (distance ~184)
    id: "mentawai-horizon-se",
    position: [154, -0.35, 100],
    rotationY: 0.74,
    width: 74,
    depth: 30,
    peakHeight: 8.8,
    seed: 7.9,
  },
];

function DistantHorizonIslands({ lighting }: { lighting: LightingPreset }) {
  const { geometries, material } = useMemo(() => {
    const geos = HORIZON_ISLANDS.map((isl) =>
      createDistantIslandGeometry(isl.width, isl.depth, isl.peakHeight, isl.seed)
    );
    const mat = new THREE.MeshStandardMaterial({
      color: "#3F5E5B",
      roughness: 0.96,
      metalness: 0.0,
      fog: true,
    });
    return { geometries: geos, material: mat };
  }, []);

  useEffect(() => {
    // Soft aerial-perspective tint blended gently with time-of-day atmospheric haze
    const baseJungle = new THREE.Color("#33534A");
    const haze = new THREE.Color(lighting.fogColor);
    const blendFactor = lighting.id === "sunset" ? 0.56 : 0.44;
    material.color.copy(baseJungle).lerp(haze, blendFactor);
  }, [lighting, material]);

  useEffect(() => {
    return () => {
      geometries.forEach((g) => g.dispose());
      material.dispose();
    };
  }, [geometries, material]);

  return (
    <group name="mentawai-horizon-islands">
      {HORIZON_ISLANDS.map((isl, idx) => (
        <mesh
          key={isl.id}
          position={isl.position}
          rotation={[0, isl.rotationY, 0]}
          geometry={geometries[idx]}
          material={material}
        />
      ))}
    </group>
  );
}

// ---------------------------------------------------------------------------
// 5. High-Altitude Soft Translucent Layered Tropical Clouds (y = 48-62)
// ---------------------------------------------------------------------------

interface CloudPuffDef {
  offset: [number, number, number];
  scale: [number, number, number];
}

interface CloudClusterDef {
  id: number;
  baseX: number;
  baseY: number;
  baseZ: number;
  speed: number;
  puffs: CloudPuffDef[];
}

function buildTropicalCloudClusters(): CloudClusterDef[] {
  const clusters: CloudClusterDef[] = [];
  const count = 10;

  for (let i = 0; i < count; i++) {
    // Keep clouds strictly out along the distant horizon perimeter so they frame
    // eye-level & 360° views without ever crossing in front of the aerial overview camera
    const angle = (i / count) * Math.PI * 2 + (fastHash2D(i, 31) - 0.5) * 0.36;
    const radius = 165 + fastHash2D(i, 37) * 85;
    const baseX = Math.cos(angle) * radius;
    const baseZ = Math.sin(angle) * radius;
    const baseY = 58.0 + fastHash2D(i, 41) * 18.0; // y in [58, 76] far above horizon
    const speed = 0.42 + fastHash2D(i, 43) * 0.45;

    const puffCount = 5 + (i % 3);
    const puffs: CloudPuffDef[] = [];
    for (let j = 0; j < puffCount; j++) {
      const puffAngle = (j / puffCount) * Math.PI * 2 + i * 0.7;
      const spread = j === 0 ? 0 : 4.2 + fastHash2D(i * 11 + j, 53) * 7.8;
      const ox = Math.cos(puffAngle) * spread * 1.35;
      const oz = Math.sin(puffAngle) * spread * 0.85;
      const oy = j === 0 ? 1.1 : (fastHash2D(i * 13 + j, 59) - 0.42) * 2.2;

      const rx = (j === 0 ? 9.5 : 5.6) + fastHash2D(i * 17 + j, 61) * 5.2;
      const ry = (j === 0 ? 2.6 : 1.7) + fastHash2D(i * 19 + j, 67) * 1.4;
      const rz = (j === 0 ? 6.8 : 4.4) + fastHash2D(i * 23 + j, 71) * 3.8;

      puffs.push({
        offset: [ox, oy, oz],
        scale: [rx, ry, rz],
      });
    }

    clusters.push({ id: i, baseX, baseY, baseZ, speed, puffs });
  }

  return clusters;
}

const CLOUD_CLUSTERS = buildTropicalCloudClusters();

function HighAltitudeTropicalClouds({ lighting }: { lighting: LightingPreset }) {
  const clusterRefs = useRef<Array<THREE.Group | null>>([]);

  const { puffGeometry, upperMaterial, lowerMaterial } = useMemo(() => {
    const geo = new THREE.IcosahedronGeometry(1, 2);
    const upperMat = new THREE.MeshLambertMaterial({
      color: "#FFFFFF",
      emissive: "#FFF6EA",
      emissiveIntensity: 0.25,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
      fog: true,
    });
    const lowerMat = new THREE.MeshLambertMaterial({
      color: "#E4EEF5",
      emissive: "#DCE8F2",
      emissiveIntensity: 0.16,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      fog: true,
    });
    return {
      puffGeometry: geo,
      upperMaterial: upperMat,
      lowerMaterial: lowerMat,
    };
  }, []);

  useEffect(() => {
    const sunCol = new THREE.Color(lighting.sunColor);
    const skyCol = new THREE.Color(lighting.hemiSky);
    const white = new THREE.Color("#FFFFFF");

    if (lighting.id === "sunset") {
      upperMaterial.color.copy(white).lerp(sunCol, 0.58);
      upperMaterial.emissive.copy(sunCol);
      upperMaterial.emissiveIntensity = 0.38;
      upperMaterial.opacity = 0.28;

      lowerMaterial.color.copy(skyCol).lerp(sunCol, 0.35);
      lowerMaterial.emissive.copy(skyCol);
      lowerMaterial.emissiveIntensity = 0.18;
      lowerMaterial.opacity = 0.2;
    } else if (lighting.id === "morning") {
      upperMaterial.color.copy(white).lerp(sunCol, 0.22);
      upperMaterial.emissive.copy(sunCol);
      upperMaterial.emissiveIntensity = 0.24;
      upperMaterial.opacity = 0.26;

      lowerMaterial.color.copy(white).lerp(skyCol, 0.35);
      lowerMaterial.emissive.copy(skyCol);
      lowerMaterial.emissiveIntensity = 0.14;
      lowerMaterial.opacity = 0.18;
    } else {
      upperMaterial.color.copy(white);
      upperMaterial.emissive.copy(white);
      upperMaterial.emissiveIntensity = 0.26;
      upperMaterial.opacity = 0.26;

      lowerMaterial.color.copy(white).lerp(skyCol, 0.28);
      lowerMaterial.emissive.copy(skyCol);
      lowerMaterial.emissiveIntensity = 0.14;
      lowerMaterial.opacity = 0.18;
    }
  }, [lighting, upperMaterial, lowerMaterial]);

  useEffect(() => {
    return () => {
      puffGeometry.dispose();
      upperMaterial.dispose();
      lowerMaterial.dispose();
    };
  }, [puffGeometry, upperMaterial, lowerMaterial]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    for (let i = 0; i < CLOUD_CLUSTERS.length; i++) {
      const group = clusterRefs.current[i];
      if (!group) continue;
      const cluster = CLOUD_CLUSTERS[i];
      group.position.x += cluster.speed * dt;
      group.position.z -= cluster.speed * 0.28 * dt;

      // Wrap seamlessly across outer sky boundary
      if (group.position.x > 215) group.position.x = -215;
      if (group.position.z < -215) group.position.z = 215;
    }
  });

  return (
    <group name="mentawai-tropical-clouds">
      {CLOUD_CLUSTERS.map((cluster, idx) => (
        <group
          key={cluster.id}
          ref={(el) => {
            clusterRefs.current[idx] = el;
          }}
          position={[cluster.baseX, cluster.baseY, cluster.baseZ]}
        >
          {cluster.puffs.map((puff, pIdx) => (
            <mesh
              key={pIdx}
              position={puff.offset}
              scale={puff.scale}
              geometry={puffGeometry}
              material={pIdx % 2 === 0 ? upperMaterial : lowerMaterial}
              renderOrder={2}
            />
          ))}
        </group>
      ))}
    </group>
  );
}

// ---------------------------------------------------------------------------
// Root Export: <IslandEnvironment lighting={LightingPreset} />
// ---------------------------------------------------------------------------

export function IslandEnvironment({ lighting }: IslandEnvironmentProps) {
  return (
    <group name="mentawai-island-environment">
      <SculptedIslandTerrain />
      <TropicalOcean lighting={lighting} />
      <ArrivalJettyAndBoats lighting={lighting} />
      <DistantHorizonIslands lighting={lighting} />
      <HighAltitudeTropicalClouds lighting={lighting} />
    </group>
  );
}

export default IslandEnvironment;
