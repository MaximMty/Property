"use client";

import * as React from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import {
  WORLD_SIZE,
  type PlotDetailPatch,
  type RealTerrainField,
} from "@/lib/mentawai-v3/geo";
import type { V3LightingPreset } from "@/lib/mentawai-v3/plots";

export interface RealIslandTerrainProps {
  satelliteTexture: THREE.Texture | null;
  maskTexture: THREE.DataTexture | null;
  terrainField: RealTerrainField;
  detailPatch: PlotDetailPatch | null;
  lighting: V3LightingPreset;
  terrainVersion: number;
}

const TERRAIN_SEGMENTS = 256;
const OCEAN_SIZE = 3400;
const OCEAN_SEGMENTS = 140;
const OCEAN_Y = -0.05;

function getTextureDimensions(texture: THREE.Texture | null): [number, number] {
  if (!texture || !texture.image) return [1024, 1024];
  const img = texture.image as { width?: number; height?: number };
  const w = typeof img.width === "number" && img.width > 0 ? img.width : 1024;
  const h = typeof img.height === "number" && img.height > 0 ? img.height : 1024;
  return [w, h];
}

function textureNeedsManualSrgbDecode(texture: THREE.Texture | null): number {
  if (!texture) return 0.0;
  return texture.colorSpace !== THREE.SRGBColorSpace &&
    texture.colorSpace !== THREE.LinearSRGBColorSpace
    ? 1.0
    : 0.0;
}

function computeSkyHorizonColor(
  lighting: V3LightingPreset,
  target: THREE.Color
): THREE.Color {
  target.set(lighting.fogColor);
  const skyTint = new THREE.Color(lighting.hemiSky);
  return target.lerp(skyTint, 0.3);
}

// ---------------------------------------------------------------------------
// Shared WebGL1/WebGL2-safe GLSL Optical Water Noise & Micro-Wave Functions
// ---------------------------------------------------------------------------
// Used identically in both RealIslandTerrain (optical water over real coral
// reefs) and EndlessIndianOcean so ripples, Fresnel reflections, and sparkling
// sunlight glints flow continuously across the island-to-ocean boundary.

const SHARED_WATER_GLSL = /* glsl */ `
  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise2D(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm3(vec2 p) {
    float val = 0.0;
    float amp = 0.5;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 3; i++) {
      val += amp * noise2D(p);
      p = rot * p * 2.04 + vec2(13.7, 29.3);
      amp *= 0.5;
    }
    return val;
  }

  // Distance-aware multi-scale Indian Ocean wind wave & capillary normal gradient.
  // Broad macro-chop stays velvety at 4km overview; crisp capillary ripples emerge up close.
  vec2 computeOceanWaveGrad(vec2 xz, float t, float camDist) {
    float nearDetail = 1.0 - smoothstep(45.0, 260.0, camDist);
    float midDetail = 1.0 - smoothstep(180.0, 820.0, camDist);

    vec2 grad = vec2(0.0);

    // Macro Indian Ocean swell-train facet slopes (visible from high overview)
    vec2 d0 = vec2(0.74, -0.67);
    grad += d0 * cos(dot(xz, d0) * 0.14 - t * 0.72) * 0.022;

    vec2 d1 = vec2(-0.52, -0.85);
    grad += d1 * cos(dot(xz, d1) * 0.23 - t * 0.96) * 0.018;

    // Medium trade-wind chop
    vec2 d2 = vec2(0.88, 0.47);
    grad += d2 * cos(dot(xz, d2) * 0.48 - t * 1.38) * 0.024 * (0.35 + 0.65 * midDetail);

    vec2 d3 = vec2(-0.34, 0.94);
    grad += d3 * cos(dot(xz, d3) * 0.82 + t * 1.72) * 0.020 * midDetail;

    // Fine close-up capillary ripples for razor-sharp 360 plot orbit
    vec2 d4 = vec2(0.61, -0.79);
    grad += d4 * cos(dot(xz, d4) * 1.95 - t * 2.35) * 0.026 * nearDetail;

    vec2 d5 = vec2(-0.84, 0.54);
    grad += d5 * cos(dot(xz, d5) * 3.30 - t * 2.90) * 0.018 * nearDetail;

    // Organic dual-drift noise micro-facet gradient
    vec2 nA = xz * 0.095 + vec2(t * 0.065, -t * 0.052);
    vec2 nB = xz * 0.240 + vec2(-t * 0.095, t * 0.078);
    float eps = 0.085;
    float hC = noise2D(nA) * 0.62 + noise2D(nB) * 0.38 * midDetail;
    float hX = noise2D(nA + vec2(eps, 0.0)) * 0.62 + noise2D(nB + vec2(eps, 0.0)) * 0.38 * midDetail;
    float hZ = noise2D(nA + vec2(0.0, eps)) * 0.62 + noise2D(nB + vec2(0.0, eps)) * 0.38 * midDetail;
    vec2 nGrad = vec2(hX - hC, hZ - hC) / eps;

    grad += nGrad * (0.036 + 0.052 * nearDetail);
    return grad;
  }

  vec3 computeSkyReflection(
    vec3 R,
    vec3 L,
    vec3 skyHorizonColor,
    vec3 hemiSkyColor,
    vec3 sunGlintColor
  ) {
    float skyElev = clamp(R.y, 0.0, 1.0);
    vec3 skyRefl = mix(skyHorizonColor, hemiSkyColor, pow(skyElev, 0.56));

    float sunsetFactor = 1.0 - smoothstep(0.14, 0.50, L.y);
    vec2 rHoriz = normalize(R.xz + vec2(0.0001));
    vec2 lHoriz = normalize(L.xz + vec2(0.0001));
    float sunAzimuth = pow(max(dot(rHoriz, lHoriz), 0.0), 4.5);
    float horizonBand = pow(1.0 - skyElev, 2.5);
    skyRefl += sunGlintColor * sunAzimuth * horizonBand * (0.20 + 0.72 * sunsetFactor);

    return skyRefl;
  }

  vec3 computeSunSpecular(
    vec3 N,
    vec3 V,
    vec3 L,
    vec2 xz,
    float t,
    float camDist,
    vec3 sunGlintColor,
    float sunIntensity
  ) {
    vec3 H = normalize(L + V);
    float NdotH = max(dot(N, H), 0.0);
    float sunsetFactor = 1.0 - smoothstep(0.14, 0.50, L.y);
    float sunVis = smoothstep(-0.02, 0.08, L.y);

    float specBroad = pow(NdotH, 74.0) * (0.28 + 0.44 * sunsetFactor);
    float nearBoost = mix(0.65, 1.15, 1.0 - smoothstep(60.0, 380.0, camDist));
    float sparkleNoise = 0.60 + 0.40 * noise2D(xz * 0.62 + vec2(t * 0.85, -t * 0.68));
    float specCrisp = pow(NdotH, 420.0) * 2.55 * sparkleNoise * nearBoost;

    float intensityScale = clamp(sunIntensity * 0.42, 0.62, 1.28);
    return sunGlintColor * (specBroad + specCrisp) * intensityScale * sunVis;
  }
`;

// ---------------------------------------------------------------------------
// 1. Real Pulau Karangmajat Sculpted 3D Terrain + Reef Optical Water Shaders
// ---------------------------------------------------------------------------

const TERRAIN_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vElevation;

  void main() {
    vUv = uv;
    vElevation = position.y;

    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);

    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const TERRAIN_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform sampler2D uSatTex;
  uniform float uHasSat;
  uniform float uDecodeSatSrgb;
  uniform vec2 uSatTexelSize;

  uniform sampler2D uMaskTex;
  uniform float uHasMask;

  uniform sampler2D uDetailTex;
  uniform float uHasDetail;
  uniform float uDecodeDetailSrgb;
  uniform vec4 uDetailBounds;
  uniform vec2 uDetailTexelSize;

  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uSunIntensity;
  uniform vec3 uHemiSky;
  uniform vec3 uHemiGround;
  uniform float uHemiIntensity;
  uniform vec3 uSkyHorizonColor;
  uniform vec3 uSunGlintColor;
  uniform vec3 uOceanDeepColor;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vElevation;

  ${SHARED_WATER_GLSL}

  vec3 decodeIfNeeded(vec3 c, float flag) {
    return flag > 0.5 ? pow(max(c, vec3(0.0)), vec3(2.2)) : c;
  }

  vec3 sampleSat(vec2 uv) {
    return decodeIfNeeded(texture2D(uSatTex, clamp(uv, 0.0005, 0.9995)).rgb, uDecodeSatSrgb);
  }

  vec3 sampleDetail(vec2 uv) {
    return decodeIfNeeded(texture2D(uDetailTex, clamp(uv, 0.0005, 0.9995)).rgb, uDecodeDetailSrgb);
  }

  // Perceptual lightness proxy (sqrt linear luma) extracts palm crown & beach micro-relief
  // cleanly across dark tropical canopy without blowing out at bright sand boundaries.
  float microHeightProxy(vec3 linearRgb) {
    float luma = dot(linearRgb, vec3(0.2126, 0.7152, 0.0722));
    return sqrt(max(luma, 0.0));
  }

  void main() {
    if (uHasSat < 0.5 || uHasMask < 0.5) {
      discard;
    }

    vec4 mask = texture2D(uMaskTex, vUv);
    float reefAlpha = mask.r;
    float landFactor = mask.g;
    float normElev = mask.b;

    float uvBorder =
      smoothstep(0.0, 0.012, vUv.x) *
      smoothstep(0.0, 0.012, 1.0 - vUv.x) *
      smoothstep(0.0, 0.012, vUv.y) *
      smoothstep(0.0, 0.012, 1.0 - vUv.y);
    float alpha = smoothstep(0.02, 0.96, reefAlpha) * uvBorder;
    if (alpha < 0.004) {
      discard;
    }

    vec3 viewVec = cameraPosition - vWorldPos;
    float camDist = length(viewVec);
    vec3 V = viewVec / max(camDist, 0.0001);
    vec3 L = normalize(uSunDir);

    // --- 1. Base Progressive Satellite Photography (z15 -> z16) + 4-Tap Micro-Relief ---
    vec3 satColor = sampleSat(vUv);

    vec2 satTap = uSatTexelSize * 1.15;
    float hL = microHeightProxy(sampleSat(vUv - vec2(satTap.x, 0.0)));
    float hR = microHeightProxy(sampleSat(vUv + vec2(satTap.x, 0.0)));
    float hD = microHeightProxy(sampleSat(vUv - vec2(0.0, satTap.y)));
    float hU = microHeightProxy(sampleSat(vUv + vec2(0.0, satTap.y)));
    // +U -> +X (East), +V -> -Z (North): dh/dx = (hR - hL), dh/dz = -(hU - hD)
    vec2 microGrad = vec2(hR - hL, hU - hD);

    // --- 2. Dynamic Ultra-HD Zoom-18 (0.59m/px) Detail Patch with Soft 8% Edge Feather ---
    // Kept in uniform control flow (uHasDetail) so GPU mipmap derivatives stay artifact-free.
    // Includes subtle 5-tap unsharp-mask contrast sharpening (1.0 texel kernel, clamped cleanly).
    if (uHasDetail > 0.5) {
      float du = (vWorldPos.x - uDetailBounds.x) / max(0.0001, uDetailBounds.y - uDetailBounds.x);
      // worldZMin is North (top of CanvasTexture -> detailUv.y = 1.0); worldZMax is South (0.0)
      float dv = 1.0 - (vWorldPos.z - uDetailBounds.z) / max(0.0001, uDetailBounds.w - uDetailBounds.z);

      float edgeX = smoothstep(0.0, 0.08, du) * (1.0 - smoothstep(0.92, 1.0, du));
      float edgeY = smoothstep(0.0, 0.08, dv) * (1.0 - smoothstep(0.92, 1.0, dv));
      float detailWeight = edgeX * edgeY;

      vec2 detailUv = vec2(du, dv);
      vec3 detailCol = sampleDetail(detailUv);

      // 1.0 texel 4-neighbor taps shared cleanly by 5-tap unsharp mask & micro-relief gradient
      vec2 dTap = uDetailTexelSize;
      vec3 dColL = sampleDetail(detailUv - vec2(dTap.x, 0.0));
      vec3 dColR = sampleDetail(detailUv + vec2(dTap.x, 0.0));
      vec3 dColD = sampleDetail(detailUv - vec2(0.0, dTap.y));
      vec3 dColU = sampleDetail(detailUv + vec2(0.0, dTap.y));

      float closeSharp = 1.0 - smoothstep(38.0, 135.0, camDist);
      float detailBlend = detailWeight * closeSharp;
      if (detailBlend > 0.01) {
        vec3 blurCol = (dColL + dColR + dColD + dColU) * 0.25;
        vec3 highPass = detailCol - blurCol;
        vec3 sharpDelta = clamp(highPass * (0.42 * detailBlend), vec3(-0.07), vec3(0.07));
        vec3 nbMin = min(detailCol, min(min(dColL, dColR), min(dColD, dColU)));
        vec3 nbMax = max(detailCol, max(max(dColL, dColR), max(dColD, dColU)));
        detailCol = clamp(
          detailCol + sharpDelta,
          max(vec3(0.0), nbMin * 0.88),
          min(vec3(1.0), nbMax * 1.12 + 0.01)
        );
      }

      float dhL = microHeightProxy(dColL);
      float dhR = microHeightProxy(dColR);
      float dhD = microHeightProxy(dColD);
      float dhU = microHeightProxy(dColU);
      vec2 detailGrad = vec2(dhR - dhL, dhU - dhD);

      satColor = mix(satColor, detailCol, detailWeight);
      microGrad = mix(microGrad, detailGrad, detailWeight);
    }

    float satLuma = dot(satColor, vec3(0.2126, 0.7152, 0.0722));
    float sunsetFactor = 1.0 - smoothstep(0.14, 0.50, L.y);

    // --- 3. Photorealistic Land & Tropical Canopy Shading (Preserving Natural Fidelity) ---
    vec3 N_dem = normalize(vWorldNormal);
    // Soft-limit sharp sand-to-canopy luminance edges so coastlines never produce dark halos
    vec2 clampedGrad = microGrad / (1.0 + length(microGrad) * 6.0);
    float greenExcess = clamp((satColor.g - max(satColor.r, satColor.b)) * 5.0, 0.0, 1.0);
    float microDistScale = mix(0.70, 1.38, 1.0 - smoothstep(38.0, 260.0, camDist));
    float reliefAmp = (1.55 + 1.45 * greenExcess) * microDistScale * smoothstep(0.15, 0.75, landFactor);
    vec3 N_land = normalize(N_dem + vec3(-clampedGrad.x * reliefAmp, 0.0, clampedGrad.y * reliefAmp));

    // Gentle relief-centered directional sun modulation (~0.78 - 1.18) so real Maxar/Esri
    // photography gains crisp 3D depth without pitch-black shadows or washed-out highlights.
    float wrapNdotL = clamp((dot(N_land, L) + 0.48) / 1.48, 0.0, 1.0);
    float flatWrap = clamp((L.y + 0.48) / 1.48, 0.26, 1.0);
    float reliefDelta = clamp(0.5 + (wrapNdotL - flatWrap) * 1.25, 0.0, 1.0);
    float reliefMod = mix(0.80, 1.18, reliefDelta);

    float directSun = clamp(dot(N_land, L) * 0.58 + 0.42, 0.0, 1.0);
    float sunMod = mix(reliefMod, mix(0.78, 1.18, directSun), 0.34);

    // Warm/cool hemisphere fill + time-of-day sun tint
    vec3 hemiFill = mix(uHemiGround, uHemiSky, clamp(N_land.y * 0.5 + 0.5, 0.0, 1.0));
    float hemiLuma = max(dot(hemiFill, vec3(0.2126, 0.7152, 0.0722)), 0.08);
    vec3 hemiChroma = hemiFill / hemiLuma;
    vec3 coolShadowTint = mix(vec3(1.0), clamp(hemiChroma, vec3(0.72), vec3(1.24)), 0.22 * clamp(uHemiIntensity, 0.6, 1.2));
    vec3 warmSunTint = mix(vec3(1.0), uSunColor, 0.38);
    vec3 lightingTint = mix(coolShadowTint, warmSunTint, 0.46 + 0.54 * reliefDelta);

    float sunIntensityScale = clamp(uSunIntensity / 2.55, 0.90, 1.07);
    float valleyAO = mix(0.95, 1.04, smoothstep(0.0, 0.45, normElev));

    vec3 litLand = satColor * sunMod * lightingTint * sunIntensityScale * valleyAO;

    // Subtle sunlit warm canopy grazing translucency during Morning & Golden Hour
    float canopyRim = pow(1.0 - max(dot(N_land, V), 0.0), 3.0) * max(dot(V, -L), 0.0);
    litLand += satColor * uSunColor * canopyRim * greenExcess * (0.14 + 0.26 * sunsetFactor);

    // Distance-faded organic micro-grain texture on land pixels strictly up close (< 75 units)
    // Adds subtle tactile sand & palm-canopy crispness without bilinear zoom blur (amplitude ±0.022)
    float closeGrainFade = 1.0 - smoothstep(18.0, 75.0, camDist);
    float landGrainMask = smoothstep(0.25, 0.78, landFactor) * closeGrainFade;
    if (landGrainMask > 0.005) {
      float gCoarse = noise2D(vWorldPos.xz * 3.8);
      float gFine = noise2D(vWorldPos.xz * 9.5 + vec2(17.3, 41.9));
      float organicGrain = (gCoarse * 0.55 + gFine * 0.45) * 2.0 - 1.0;
      float lumaScale = mix(0.22, 1.0, sqrt(clamp(satLuma, 0.0, 1.0)));
      litLand = max(vec3(0.0), litLand + vec3(organicGrain * 0.022 * lumaScale * landGrainMask));
    }

    // --- 4. Live Optical Water Layer Over Real Photographed Coral Reefs & Surf Breaks ---
    // Preserve 100% of photographed turquoise lagoons, coral shelves, sandbars & whitewater surf!
    float surfWhite = smoothstep(0.24, 0.58, satLuma);

    // Harmonize reef water subtly to current time-of-day sky/sun mood
    vec3 reefMoodTint = mix(vec3(1.0), mix(uHemiSky, uSunColor, 0.52), 0.22);
    float twilightDepthDim = mix(1.0, 0.80, sunsetFactor * (1.0 - surfWhite * 0.85));
    vec3 reefBase = satColor * reefMoodTint * twilightDepthDim;

    // In the soft outer deep-water skirt (never touching bright reefs/surf!), harmonize dark
    // outer satellite water seamlessly toward uOceanDeepColor so the boundary is 100% invisible.
    float outerSkirt = 1.0 - smoothstep(0.10, 0.65, reefAlpha);
    float darkOuterWater = (1.0 - smoothstep(0.015, 0.095, satLuma)) * (1.0 - landFactor);
    reefBase = mix(reefBase, uOceanDeepColor, outerSkirt * darkOuterWater * 0.78);

    // Animated multi-octave wave normal (identical math to EndlessIndianOcean)
    vec2 waveGrad = computeOceanWaveGrad(vWorldPos.xz, uTime, camDist);
    // Slightly gentler chop right over sheltered shallow coral reefs & foamy surf
    float shallowCalm = mix(0.62, 1.0, outerSkirt);
    vec3 N_water = normalize(vec3(-waveGrad.x * shallowCalm, 1.0, -waveGrad.y * shallowCalm));

    // Delicate animated sunlight shimmer over turquoise shallow reef channels up close
    float turquoiseSignal = clamp((satColor.g + satColor.b - satColor.r * 1.75) * 2.2, 0.0, 1.0) * (1.0 - surfWhite);
    float shimmerWave = noise2D(vWorldPos.xz * 0.45 + vec2(uTime * 0.22, -uTime * 0.17))
      * noise2D(vWorldPos.xz * 0.68 - vec2(uTime * 0.19, uTime * 0.24));
    float closeFade = 1.0 - smoothstep(45.0, 260.0, camDist);
    reefBase += reefBase * smoothstep(0.26, 0.72, shimmerWave) * turquoiseSignal * closeFade * 0.16;

    // Schlick Fresnel sky reflection (gentle over bright reefs so lagoons glow crystal clear)
    float NdotV_w = max(dot(N_water, V), 0.001);
    float fresnel = 0.02 + 0.98 * pow(1.0 - NdotV_w, 5.0);
    float reflStrength = clamp(fresnel * mix(0.62, 0.86, outerSkirt) * (1.0 - surfWhite * 0.58), 0.015, 0.80);

    vec3 R = reflect(-V, N_water);
    vec3 skyRefl = computeSkyReflection(R, L, uSkyHorizonColor, uHemiSky, uSunGlintColor);
    vec3 litWater = mix(reefBase, skyRefl, reflStrength);

    // Crisp sparkling sunlight specular glints across lagoons and reefs
    vec3 waterSpec = computeSunSpecular(
      N_water,
      V,
      L,
      vWorldPos.xz,
      uTime,
      camDist,
      uSunGlintColor,
      uSunIntensity
    );
    litWater += waterSpec * (1.0 - surfWhite * 0.62);

    // --- 5. Seamless Coastline Transition & Damp Shoreline Sheen ---
    float landBlend = smoothstep(0.16, 0.78, landFactor);
    vec3 surfaceColor = mix(litWater, litLand, landBlend);

    float lowCoast = 1.0 - smoothstep(0.05, 0.28, vElevation);
    float wetShoreBand =
      smoothstep(0.10, 0.42, landFactor) *
      (1.0 - smoothstep(0.48, 0.82, landFactor)) *
      lowCoast;
    vec3 wetSpec = computeSunSpecular(
      normalize(mix(N_water, N_land, 0.65)),
      V,
      L,
      vWorldPos.xz,
      uTime * 0.5,
      camDist,
      uSunGlintColor,
      uSunIntensity
    );
    surfaceColor += wetSpec * wetShoreBand * 0.14;

    // --- 6. Smooth Atmospheric Distance Horizon Fog ---
    float fogFactor = smoothstep(uFogNear, uFogFar, camDist);
    vec3 finalColor = mix(surfaceColor, uFogColor, fogFactor);

    gl_FragColor = vec4(finalColor, alpha);

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// ---------------------------------------------------------------------------
// 2. Endless Photorealistic Indian Ocean Shaders
// ---------------------------------------------------------------------------

const OCEAN_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vSwellHeight;

  const float PI = 3.14159265359;

  void addOceanSwell(
    vec2 xz,
    vec2 dir,
    float wavelength,
    float amplitude,
    float steepness,
    float speed,
    inout vec3 disp,
    inout vec3 tangent,
    inout vec3 binormal
  ) {
    float k = 2.0 * PI / wavelength;
    float omega = sqrt(9.8 * k) * speed;
    float phase = k * dot(dir, xz) - omega * uTime;
    float c = cos(phase);
    float s = sin(phase);
    float ka = k * amplitude;
    float qa = steepness * amplitude;

    disp.x += dir.x * qa * c;
    disp.y += amplitude * s;
    disp.z += dir.y * qa * c;

    float qkaS = steepness * ka * s;
    tangent += vec3(
      -dir.x * dir.x * qkaS,
      dir.x * ka * c,
      -dir.x * dir.y * qkaS
    );
    binormal += vec3(
      -dir.x * dir.y * qkaS,
      dir.y * ka * c,
      -dir.y * dir.y * qkaS
    );
  }

  void main() {
    vec4 baseWorld = modelMatrix * vec4(position, 1.0);
    vec2 xz = baseWorld.xz;
    float radialDist = length(xz);

    // Strictly damp vertical swell displacement inside r < 260 so ocean swells
    // NEVER poke up through Pulau Karangmajat's low coral beaches or reef shallows!
    float islandCalm = smoothstep(252.0, 355.0, radialDist);
    // Smoothly calm swells near the far horizon for a razor-clean ocean-sky horizon line
    float horizonCalm = 1.0 - smoothstep(1050.0, 1650.0, radialDist);
    float swellScale = islandCalm * horizonCalm;

    vec3 disp = vec3(0.0);
    vec3 tangent = vec3(1.0, 0.0, 0.0);
    vec3 binormal = vec3(0.0, 0.0, 1.0);

    // 4 deep Indian Ocean directional groundswells (wavelengths cleanly resolved by 140x140 mesh)
    addOceanSwell(
      xz,
      normalize(vec2(0.76, -0.65)),
      220.0,
      0.34 * swellScale,
      0.16,
      1.15,
      disp,
      tangent,
      binormal
    );
    addOceanSwell(
      xz,
      normalize(vec2(0.45, -0.89)),
      152.0,
      0.22 * swellScale,
      0.14,
      1.25,
      disp,
      tangent,
      binormal
    );
    addOceanSwell(
      xz,
      normalize(vec2(0.92, 0.39)),
      108.0,
      0.14 * swellScale,
      0.12,
      1.35,
      disp,
      tangent,
      binormal
    );
    addOceanSwell(
      xz,
      normalize(vec2(-0.55, -0.83)),
      82.0,
      0.09 * swellScale,
      0.10,
      1.45,
      disp,
      tangent,
      binormal
    );

    vec3 displacedWorld = baseWorld.xyz + disp;
    vWorldPos = displacedWorld;
    vWorldNormal = normalize(cross(binormal, tangent));
    vSwellHeight = disp.y;

    gl_Position = projectionMatrix * viewMatrix * vec4(displacedWorld, 1.0);
  }
`;

const OCEAN_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uSunIntensity;
  uniform vec3 uHemiSky;
  uniform vec3 uSkyHorizonColor;
  uniform vec3 uOceanDeepColor;
  uniform vec3 uOceanHorizonColor;
  uniform vec3 uSunGlintColor;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vSwellHeight;

  ${SHARED_WATER_GLSL}

  void main() {
    vec3 viewVec = cameraPosition - vWorldPos;
    float camDist = length(viewVec);
    vec3 V = viewVec / max(camDist, 0.0001);
    vec3 L = normalize(uSunDir);

    // Multi-scale wind-wave micro-normals (matching RealIslandTerrain seamlessly!)
    vec2 waveGrad = computeOceanWaveGrad(vWorldPos.xz, uTime, camDist);
    vec3 N = normalize(vWorldNormal + vec3(-waveGrad.x, 0.0, -waveGrad.y));

    float NdotV = max(dot(N, V), 0.001);
    float radialDist = length(vWorldPos.xz);

    // Rich equatorial Indian Ocean base palette: deep sapphire near the island
    // matching Esri's Mentawai outer sea, grading naturally toward uOceanHorizonColor
    float horizonGrad = clamp(
      smoothstep(240.0, 1250.0, radialDist) * 0.65 + pow(1.0 - NdotV, 2.2) * 0.45,
      0.0,
      1.0
    );
    vec3 baseWater = mix(uOceanDeepColor, uOceanHorizonColor, horizonGrad);

    // Subtle organic open-ocean current / wind-lane variation so the vast sea feels alive
    float oceanMacro = fbm3(vWorldPos.xz * 0.0042 + vec2(uTime * 0.008, -uTime * 0.006));
    baseWater *= mix(0.91, 1.09, oceanMacro);

    // Subtle deep-turquoise subsurface scattering on sunlit open-ocean swell crests
    float crestLift = smoothstep(-0.15, 0.42, vSwellHeight);
    float backScatter = pow(clamp(dot(V, -L + N * 0.38), 0.0, 1.0), 3.4);
    vec3 sssTint = mix(uOceanHorizonColor, vec3(0.03, 0.24, 0.30), 0.45);
    baseWater += sssTint * (0.20 + 0.80 * crestLift) * backScatter * 0.28;

    // Subtle diffuse sky-sun radiance on wave fronts
    float NdotL = max(dot(N, L), 0.0);
    vec3 swellSunTint = mix(vec3(0.86), mix(vec3(1.08), uSunColor * 1.12, 0.30), NdotL);
    baseWater *= swellSunTint;

    // Realistic Schlick Fresnel sky & golden-hour reflections
    float fresnel = 0.02 + 0.98 * pow(1.0 - NdotV, 5.0);
    float reflFactor = clamp(fresnel * 0.88, 0.02, 0.88);
    vec3 R = reflect(-V, N);
    vec3 skyRefl = computeSkyReflection(R, L, uSkyHorizonColor, uHemiSky, uSunGlintColor);

    vec3 surfaceColor = mix(baseWater, skyRefl, reflFactor);

    // Crisp sparkling sun-path specular reflections across Indian Ocean swells
    vec3 sunSpec = computeSunSpecular(
      N,
      V,
      L,
      vWorldPos.xz,
      uTime,
      camDist,
      uSunGlintColor,
      uSunIntensity
    );
    surfaceColor += sunSpec;

    // Seamless atmospheric horizon mist (matches RealIslandTerrain + dissolves ocean edges 100%)
    float distFog = smoothstep(uFogNear, uFogFar, camDist);
    float radialFog = smoothstep(1040.0, 1640.0, radialDist);
    float fogFactor = clamp(max(distFog, radialFog), 0.0, 1.0);
    vec3 finalColor = mix(surfaceColor, uFogColor, fogFactor);

    gl_FragColor = vec4(finalColor, 1.0);

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function RealIslandTerrain({
  satelliteTexture,
  maskTexture,
  terrainField,
  detailPatch,
  lighting,
  terrainVersion,
}: RealIslandTerrainProps) {
  const elapsedRef = React.useRef(0);

  // Tiny 1x1 fallback GPU textures so WebGL samplers are always valid before async tiles resolve
  const fallbackSatTexture = React.useMemo(() => {
    const tex = new THREE.DataTexture(
      new Uint8Array([8, 40, 66, 255]),
      1,
      1,
      THREE.RGBAFormat,
      THREE.UnsignedByteType
    );
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }, []);

  const fallbackMaskTexture = React.useMemo(() => {
    const tex = new THREE.DataTexture(
      new Uint8Array([0, 0, 0, 255]),
      1,
      1,
      THREE.RGBAFormat,
      THREE.UnsignedByteType
    );
    tex.colorSpace = THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
  }, []);

  // 1. Sculpted Pulau Karangmajat 3D Terrain + Coral Reef Geometry
  // PlaneGeometry rotated -PI/2 around X maps:
  //   uv=(0,1) -> (-250, 0, -250) North-West (top-left of flipY=true CanvasTexture)
  //   uv=(1,0) -> (+250, 0, +250) South-East (bottom-right of flipY=true CanvasTexture)
  const terrainGeometry = React.useMemo(() => {
    const geo = new THREE.PlaneGeometry(
      WORLD_SIZE,
      WORLD_SIZE,
      TERRAIN_SEGMENTS,
      TERRAIN_SEGMENTS
    );
    geo.rotateX(-Math.PI / 2);
    return geo;
  }, []);

  // 2. Endless Indian Ocean Plane Geometry (3400 x 3400, 140 x 140)
  const oceanGeometry = React.useMemo(() => {
    const geo = new THREE.PlaneGeometry(
      OCEAN_SIZE,
      OCEAN_SIZE,
      OCEAN_SEGMENTS,
      OCEAN_SEGMENTS
    );
    geo.rotateX(-Math.PI / 2);
    return geo;
  }, []);

  // 3. Custom GLSL Materials (created once; uniforms updated cleanly in effects/useFrame)
  const terrainMaterial = React.useMemo(() => {
    const sunDir = new THREE.Vector3(...lighting.sunPosition).normalize();
    const skyHorizon = computeSkyHorizonColor(lighting, new THREE.Color());

    return new THREE.ShaderMaterial({
      vertexShader: TERRAIN_VERTEX_SHADER,
      fragmentShader: TERRAIN_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: true,
      toneMapped: true,
      uniforms: {
        uTime: { value: 0 },
        uSatTex: { value: fallbackSatTexture },
        uHasSat: { value: 0 },
        uDecodeSatSrgb: { value: 0 },
        uSatTexelSize: { value: new THREE.Vector2(1 / 1024, 1 / 1024) },
        uMaskTex: { value: fallbackMaskTexture },
        uHasMask: { value: 0 },
        uDetailTex: { value: fallbackSatTexture },
        uHasDetail: { value: 0 },
        uDecodeDetailSrgb: { value: 0 },
        uDetailBounds: { value: new THREE.Vector4(-1, 1, -1, 1) },
        uDetailTexelSize: { value: new THREE.Vector2(1 / 1024, 1 / 1024) },
        uSunDir: { value: sunDir },
        uSunColor: { value: new THREE.Color(lighting.sunColor) },
        uSunIntensity: { value: lighting.sunIntensity },
        uHemiSky: { value: new THREE.Color(lighting.hemiSky) },
        uHemiGround: { value: new THREE.Color(lighting.hemiGround) },
        uHemiIntensity: { value: lighting.hemiIntensity },
        uSkyHorizonColor: { value: skyHorizon },
        uSunGlintColor: { value: new THREE.Color(lighting.sunGlintColor) },
        uOceanDeepColor: { value: new THREE.Color(lighting.oceanDeepColor) },
        uFogColor: { value: new THREE.Color(lighting.fogColor) },
        uFogNear: { value: lighting.fogNear },
        uFogFar: { value: lighting.fogFar },
      },
    });
    // Intentionally construct material once; lighting & texture effects sync uniforms live
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fallbackSatTexture, fallbackMaskTexture]);

  const oceanMaterial = React.useMemo(() => {
    const sunDir = new THREE.Vector3(...lighting.sunPosition).normalize();
    const skyHorizon = computeSkyHorizonColor(lighting, new THREE.Color());

    return new THREE.ShaderMaterial({
      vertexShader: OCEAN_VERTEX_SHADER,
      fragmentShader: OCEAN_FRAGMENT_SHADER,
      transparent: false,
      depthWrite: true,
      toneMapped: true,
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: sunDir },
        uSunColor: { value: new THREE.Color(lighting.sunColor) },
        uSunIntensity: { value: lighting.sunIntensity },
        uHemiSky: { value: new THREE.Color(lighting.hemiSky) },
        uSkyHorizonColor: { value: skyHorizon },
        uOceanDeepColor: { value: new THREE.Color(lighting.oceanDeepColor) },
        uOceanHorizonColor: { value: new THREE.Color(lighting.oceanHorizonColor) },
        uSunGlintColor: { value: new THREE.Color(lighting.sunGlintColor) },
        uFogColor: { value: new THREE.Color(lighting.fogColor) },
        uFogNear: { value: lighting.fogNear },
        uFogFar: { value: lighting.fogFar },
      },
    });
    // Intentionally construct material once; lighting effect syncs uniforms live
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Displace every terrain vertex from real AWS Terrarium DEM whenever terrainVersion updates
  React.useEffect(() => {
    const posAttr = terrainGeometry.attributes.position as THREE.BufferAttribute;
    const count = posAttr.count;

    for (let i = 0; i < count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      posAttr.setY(i, terrainField.sampleWorldY(x, z));
    }

    posAttr.needsUpdate = true;
    terrainGeometry.computeVertexNormals();
    terrainGeometry.computeBoundingBox();
    terrainGeometry.computeBoundingSphere();
  }, [terrainGeometry, terrainField, terrainVersion]);

  // Sync progressive z15 -> z16 satellite texture
  React.useEffect(() => {
    const u = terrainMaterial.uniforms;
    u.uSatTex.value = satelliteTexture ?? fallbackSatTexture;
    u.uHasSat.value = satelliteTexture ? 1.0 : 0.0;
    u.uDecodeSatSrgb.value = textureNeedsManualSrgbDecode(satelliteTexture);

    const [w, h] = getTextureDimensions(satelliteTexture);
    (u.uSatTexelSize.value as THREE.Vector2).set(1 / w, 1 / h);
  }, [terrainMaterial, satelliteTexture, fallbackSatTexture]);

  // Sync land / reef mask DataTexture
  React.useEffect(() => {
    const u = terrainMaterial.uniforms;
    u.uMaskTex.value = maskTexture ?? fallbackMaskTexture;
    u.uHasMask.value = maskTexture ? 1.0 : 0.0;
  }, [terrainMaterial, maskTexture, fallbackMaskTexture]);

  // Sync dynamic ultra-HD z18 plot detail patch
  React.useEffect(() => {
    const u = terrainMaterial.uniforms;
    if (detailPatch) {
      u.uDetailTex.value = detailPatch.texture;
      u.uHasDetail.value = 1.0;
      u.uDecodeDetailSrgb.value = textureNeedsManualSrgbDecode(detailPatch.texture);
      (u.uDetailBounds.value as THREE.Vector4).set(
        detailPatch.worldXMin,
        detailPatch.worldXMax,
        detailPatch.worldZMin,
        detailPatch.worldZMax
      );
      const [dw, dh] = getTextureDimensions(detailPatch.texture);
      (u.uDetailTexelSize.value as THREE.Vector2).set(1 / dw, 1 / dh);
    } else {
      u.uDetailTex.value = fallbackSatTexture;
      u.uHasDetail.value = 0.0;
      u.uDecodeDetailSrgb.value = 0.0;
    }
  }, [terrainMaterial, detailPatch, fallbackSatTexture]);

  // Sync time-of-day lighting preset across both island terrain and endless ocean shaders
  React.useEffect(() => {
    const tu = terrainMaterial.uniforms;
    const ou = oceanMaterial.uniforms;

    const sunDir = (tu.uSunDir.value as THREE.Vector3)
      .set(...lighting.sunPosition)
      .normalize();
    (ou.uSunDir.value as THREE.Vector3).copy(sunDir);

    (tu.uSunColor.value as THREE.Color).set(lighting.sunColor);
    tu.uSunIntensity.value = lighting.sunIntensity;
    (tu.uHemiSky.value as THREE.Color).set(lighting.hemiSky);
    (tu.uHemiGround.value as THREE.Color).set(lighting.hemiGround);
    tu.uHemiIntensity.value = lighting.hemiIntensity;
    computeSkyHorizonColor(lighting, tu.uSkyHorizonColor.value as THREE.Color);
    (tu.uSunGlintColor.value as THREE.Color).set(lighting.sunGlintColor);
    (tu.uOceanDeepColor.value as THREE.Color).set(lighting.oceanDeepColor);
    (tu.uFogColor.value as THREE.Color).set(lighting.fogColor);
    tu.uFogNear.value = lighting.fogNear;
    tu.uFogFar.value = lighting.fogFar;

    (ou.uSunColor.value as THREE.Color).set(lighting.sunColor);
    ou.uSunIntensity.value = lighting.sunIntensity;
    (ou.uHemiSky.value as THREE.Color).set(lighting.hemiSky);
    computeSkyHorizonColor(lighting, ou.uSkyHorizonColor.value as THREE.Color);
    (ou.uOceanDeepColor.value as THREE.Color).set(lighting.oceanDeepColor);
    (ou.uOceanHorizonColor.value as THREE.Color).set(lighting.oceanHorizonColor);
    (ou.uSunGlintColor.value as THREE.Color).set(lighting.sunGlintColor);
    (ou.uFogColor.value as THREE.Color).set(lighting.fogColor);
    ou.uFogNear.value = lighting.fogNear;
    ou.uFogFar.value = lighting.fogFar;
  }, [terrainMaterial, oceanMaterial, lighting]);

  // Clean GPU resource disposal on unmount (re-arming fallback textures for React Strict Mode)
  React.useEffect(() => {
    fallbackSatTexture.needsUpdate = true;
    fallbackMaskTexture.needsUpdate = true;

    return () => {
      terrainGeometry.dispose();
      oceanGeometry.dispose();
      terrainMaterial.dispose();
      oceanMaterial.dispose();
      fallbackSatTexture.dispose();
      fallbackMaskTexture.dispose();
    };
  }, [
    terrainGeometry,
    oceanGeometry,
    terrainMaterial,
    oceanMaterial,
    fallbackSatTexture,
    fallbackMaskTexture,
  ]);

  // Animate optical ocean swells, lagoon micro-ripples, and sun sparkles smoothly
  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    elapsedRef.current += delta;
    const t = elapsedRef.current;

    terrainMaterial.uniforms.uTime.value = t;
    oceanMaterial.uniforms.uTime.value = t;
  });

  return (
    <group name="real-karangmajat-island-and-ocean">
      {/* Endless Photorealistic Indian Ocean Plane underneath island */}
      <mesh
        name="endless-indian-ocean"
        geometry={oceanGeometry}
        material={oceanMaterial}
        position={[0, OCEAN_Y, 0]}
        frustumCulled={false}
        renderOrder={0}
      />

      {/* Sculpted Real Pulau Karangmajat 3D Terrain + Photographed Reefs + Live Optical Water */}
      <mesh
        name="real-karangmajat-terrain"
        geometry={terrainGeometry}
        material={terrainMaterial}
        position={[0, 0, 0]}
        renderOrder={1}
      />
    </group>
  );
}
