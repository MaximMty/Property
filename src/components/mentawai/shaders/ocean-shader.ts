import * as THREE from "three";
import { fbm2D, getTerrainHeight } from "@/lib/mentawai/terrain";
import type { LightingPreset } from "@/lib/mentawai/plots";

export const OCEAN_DEFAULT_WORLD_SIZE = 260;
export const OCEAN_MAX_DEPTH = 12.5;

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3.0 - 2.0 * t);
}

/**
 * Samples the Mentawai island terrain heightfield across [-worldSize/2, worldSize/2]
 * and packs bathymetric data into an RGBA DataTexture:
 *   R: Normalized seabed depth (0 at waterline/dry land -> 1 at OCEAN_MAX_DEPTH)
 *   G: Shallow coral reef proximity (peaks across 0.7m - 5.6m reef shelf with organic coral modulation)
 *   B: Outer surf break bar strength (highlights exposed reef-break zones & SW outer surf bar,
 *      calms the sheltered southern swimming lagoon around the arrival jetty)
 *   A: 255
 */
export function createSeabedDepthTexture(
  worldSize: number = OCEAN_DEFAULT_WORLD_SIZE,
  resolution: number = 256
): THREE.DataTexture {
  const data = new Uint8Array(resolution * resolution * 4);
  const halfWorld = worldSize * 0.5;

  for (let iy = 0; iy < resolution; iy++) {
    const v = (iy + 0.5) / resolution;
    const wz = v * worldSize - halfWorld;

    for (let ix = 0; ix < resolution; ix++) {
      const u = (ix + 0.5) / resolution;
      const wx = u * worldSize - halfWorld;

      const terrainHeight = getTerrainHeight(wx, wz);
      const waterDepth = Math.max(0, -terrainHeight);

      // R: normalized seabed depth [0, 1] -> reconstructed in GLSL as depth = R * uMaxDepth
      const normalizedDepth = clamp01(waterDepth / OCEAN_MAX_DEPTH);

      // G: shallow coral reef proximity [0, 1]
      let reefProximity = 0;
      if (waterDepth > 0.02) {
        const shelfBand =
          smoothstep(0.25, 1.35, waterDepth) *
          (1.0 - smoothstep(4.2, 7.4, waterDepth));
        const coralNoise = fbm2D(wx * 0.075 + 4.3, wz * 0.075 - 2.7, 3);
        const lagoonClearance =
          1.0 -
          0.35 *
            Math.exp(
              -((wx - 10.5) * (wx - 10.5) + (wz - 42.0) * (wz - 42.0)) / 180.0
            );
        reefProximity = clamp01(
          shelfBand * (0.55 + 0.55 * coralNoise) * lagoonClearance
        );
      }

      // B: outer Mentawai surf break bar strength [0, 1]
      let surfBreakStrength = 0;
      if (waterDepth > 0.45) {
        // Reef shelf breaking depth band (0.9m - 3.1m)
        const depthBreakWindow =
          smoothstep(0.75, 1.35, waterDepth) *
          (1.0 - smoothstep(2.35, 3.35, waterDepth));

        // Exposed Indian Ocean swell aspect (strongest SW, W, NW, and outer N reef edges)
        const distFromCenter = Math.hypot(wx, wz) || 1;
        const dirX = wx / distFromCenter;
        const dirZ = wz / distFromCenter;
        const swExposure = clamp01((-dirX * 0.72 + dirZ * 0.48) * 0.65 + 0.52);

        // Dedicated Mentawai outer southwest surf reef bar off Plot M-01 (-64, 34) -> (-44, 24)
        const dxBar = (wx + 55.0) / 24.0;
        const dzBar = (wz - 28.0) / 16.0;
        const swSurfBar = Math.exp(-(dxBar * dxBar + dzBar * dzBar));

        // Sheltered southern swimming lagoon & jetty calm zone around (10.5, 42)
        const dxLag = (wx - 10.5) / 20.0;
        const dzLag = (wz - 41.0) / 18.0;
        const lagoonShelter = 1.0 - 0.88 * Math.exp(-(dxLag * dxLag + dzLag * dzLag));

        const barNoise = 0.72 + 0.28 * fbm2D(wx * 0.055 - 1.9, wz * 0.055 + 6.4, 3);
        surfBreakStrength = clamp01(
          (depthBreakWindow * (0.45 + 0.55 * swExposure) +
            swSurfBar * 0.72 * smoothstep(0.8, 2.1, waterDepth) * (1.0 - smoothstep(3.4, 5.2, waterDepth))) *
            lagoonShelter *
            barNoise
        );
      }

      const idx = (iy * resolution + ix) * 4;
      data[idx] = Math.round(normalizedDepth * 255);
      data[idx + 1] = Math.round(reefProximity * 255);
      data[idx + 2] = Math.round(surfBreakStrength * 255);
      data[idx + 3] = 255;
    }
  }

  const texture = new THREE.DataTexture(
    data,
    resolution,
    resolution,
    THREE.RGBAFormat,
    THREE.UnsignedByteType
  );
  texture.colorSpace = THREE.NoColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.generateMipmaps = false;
  texture.flipY = false;
  texture.needsUpdate = true;

  return texture;
}

export interface OceanShaderUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: THREE.IUniform<number>;
  uDepthMap: THREE.IUniform<THREE.DataTexture>;
  uDepthWorldSize: THREE.IUniform<number>;
  uMaxDepth: THREE.IUniform<number>;
  uWaveScale: THREE.IUniform<number>;
  uShallowColor: THREE.IUniform<THREE.Color>;
  uMidColor: THREE.IUniform<THREE.Color>;
  uDeepColor: THREE.IUniform<THREE.Color>;
  uSunGlintColor: THREE.IUniform<THREE.Color>;
  uSunColor: THREE.IUniform<THREE.Color>;
  uSkyColor: THREE.IUniform<THREE.Color>;
  uFogColor: THREE.IUniform<THREE.Color>;
  uSunDir: THREE.IUniform<THREE.Vector3>;
  uSunIntensity: THREE.IUniform<number>;
}

export function createOceanUniforms(
  depthMap: THREE.DataTexture,
  lighting: LightingPreset,
  depthWorldSize: number = OCEAN_DEFAULT_WORLD_SIZE
): OceanShaderUniforms {
  const sunDir = new THREE.Vector3(...lighting.sunPosition).normalize();
  return {
    uTime: { value: 0 },
    uDepthMap: { value: depthMap },
    uDepthWorldSize: { value: depthWorldSize },
    uMaxDepth: { value: OCEAN_MAX_DEPTH },
    uWaveScale: { value: 1.0 },
    uShallowColor: { value: new THREE.Color(lighting.shallowWaterColor) },
    uMidColor: { value: new THREE.Color(lighting.midWaterColor) },
    uDeepColor: { value: new THREE.Color(lighting.deepWaterColor) },
    uSunGlintColor: { value: new THREE.Color(lighting.sunGlintColor) },
    uSunColor: { value: new THREE.Color(lighting.sunColor) },
    uSkyColor: { value: new THREE.Color(lighting.hemiSky) },
    uFogColor: { value: new THREE.Color(lighting.fogColor) },
    uSunDir: { value: sunDir },
    uSunIntensity: { value: lighting.sunIntensity },
  };
}

export function syncOceanUniformsWithLighting(
  uniforms: OceanShaderUniforms,
  lighting: LightingPreset
): void {
  uniforms.uShallowColor.value.set(lighting.shallowWaterColor);
  uniforms.uMidColor.value.set(lighting.midWaterColor);
  uniforms.uDeepColor.value.set(lighting.deepWaterColor);
  uniforms.uSunGlintColor.value.set(lighting.sunGlintColor);
  uniforms.uSunColor.value.set(lighting.sunColor);
  uniforms.uSkyColor.value.set(lighting.hemiSky);
  uniforms.uFogColor.value.set(lighting.fogColor);
  uniforms.uSunDir.value.set(...lighting.sunPosition).normalize();
  uniforms.uSunIntensity.value = lighting.sunIntensity;
}

export const OCEAN_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform sampler2D uDepthMap;
  uniform float uDepthWorldSize;
  uniform float uMaxDepth;
  uniform float uWaveScale;

  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vDepth;
  varying vec2 vUv;

  const float PI = 3.14159265359;

  void addGerstnerWave(
    vec2 xz,
    vec2 dir,
    float wavelength,
    float amplitude,
    float steepness,
    float speedMul,
    inout vec3 disp,
    inout vec3 tangent,
    inout vec3 binormal
  ) {
    float k = 2.0 * PI / wavelength;
    float omega = sqrt(9.8 * k) * speedMul;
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
    vUv = uv;

    vec4 baseWorld = modelMatrix * vec4(position, 1.0);
    vec2 xz = baseWorld.xz;

    // Sample bathymetry depth texture across [-uDepthWorldSize/2, uDepthWorldSize/2]
    vec2 depthUv = clamp(xz / uDepthWorldSize + 0.5, 0.002, 0.998);
    vec4 depthData = texture2D(uDepthMap, depthUv);
    float depth = depthData.r * uMaxDepth;
    vDepth = depth;

    // Smooth shoreline damping for depth < 0.8m so waves never clip dry beach sand
    float shoreDamp = smoothstep(0.06, 0.85, depth);

    // Gently calm swells inside the sheltered southern arrival lagoon (x ~ 10.5, z ~ 42)
    vec2 lagDelta = xz - vec2(10.5, 42.0);
    float lagoonCalm = 1.0 - 0.56 * exp(-dot(lagDelta, lagDelta) / 340.0);

    // Subtle horizon attenuation toward the outer edges of the 620x620 ocean mesh
    float horizonCalm = 1.0 - smoothstep(200.0, 305.0, length(xz)) * 0.55;

    float ampScale = uWaveScale * shoreDamp * lagoonCalm * horizonCalm;

    vec3 disp = vec3(0.0);
    vec3 tangent = vec3(1.0, 0.0, 0.0);
    vec3 binormal = vec3(0.0, 0.0, 1.0);

    // 4 directional rolling Indian Ocean Gerstner swells
    addGerstnerWave(
      xz,
      normalize(vec2(0.76, -0.65)),
      38.0,
      0.24 * ampScale,
      0.26,
      0.92,
      disp,
      tangent,
      binormal
    );
    addGerstnerWave(
      xz,
      normalize(vec2(0.52, -0.85)),
      23.5,
      0.135 * ampScale,
      0.22,
      1.05,
      disp,
      tangent,
      binormal
    );
    addGerstnerWave(
      xz,
      normalize(vec2(0.93, 0.36)),
      15.2,
      0.075 * ampScale,
      0.18,
      1.15,
      disp,
      tangent,
      binormal
    );
    addGerstnerWave(
      xz,
      normalize(vec2(-0.42, -0.91)),
      9.4,
      0.042 * ampScale,
      0.15,
      1.28,
      disp,
      tangent,
      binormal
    );

    vec3 displacedWorld = baseWorld.xyz + disp;
    vWorldPos = displacedWorld;
    vNormal = normalize(cross(binormal, tangent));

    gl_Position = projectionMatrix * viewMatrix * vec4(displacedWorld, 1.0);
  }
`;

export const OCEAN_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform sampler2D uDepthMap;
  uniform float uDepthWorldSize;
  uniform float uMaxDepth;
  uniform vec3 uShallowColor;
  uniform vec3 uMidColor;
  uniform vec3 uDeepColor;
  uniform vec3 uSunGlintColor;
  uniform vec3 uSunColor;
  uniform vec3 uSkyColor;
  uniform vec3 uFogColor;
  uniform vec3 uSunDir;
  uniform float uSunIntensity;

  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vDepth;
  varying vec2 vUv;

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

  float fbm(vec2 p) {
    float val = 0.0;
    float amp = 0.5;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      val += amp * noise2D(p);
      p = rot * p * 2.03 + vec2(17.1, 31.7);
      amp *= 0.5;
    }
    return val;
  }

  // Procedural dual-layer interference caustics for shallow sunlit sandbars
  float sandbarCaustics(vec2 p, float t) {
    vec2 p1 = p * 0.82 + vec2(t * 0.34, -t * 0.26);
    vec2 p2 = mat2(0.78, -0.62, 0.62, 0.78) * p * 1.12 + vec2(-t * 0.29, t * 0.37);

    float n1 = noise2D(p1 * 1.35 + vec2(sin(p1.y * 1.6 + t * 0.7) * 0.45, cos(p1.x * 1.5 - t * 0.6) * 0.45));
    float n2 = noise2D(p2 * 1.45 + vec2(cos(p2.y * 1.7 - t * 0.8) * 0.45, sin(p2.x * 1.4 + t * 0.75) * 0.45));

    float ridge1 = 1.0 - abs(n1 * 2.0 - 1.0);
    float ridge2 = 1.0 - abs(n2 * 2.0 - 1.0);
    float web = pow(ridge1 * ridge2, 2.35);
    return clamp(web * 2.4, 0.0, 1.0);
  }

  // Analytic multi-octave wave normal perturbation for crisp 360-degree closeup ripples
  vec2 computeRippleGradient(vec2 xz, float t, float detailFade, float shoreCalm) {
    vec2 grad = vec2(0.0);

    // Medium capillary swells
    vec2 d1 = vec2(0.82, -0.57);
    float p1 = dot(xz, d1) * 1.25 - t * 2.05;
    grad += d1 * cos(p1) * 0.065;

    vec2 d2 = vec2(-0.56, -0.83);
    float p2 = dot(xz, d2) * 1.95 - t * 2.45;
    grad += d2 * cos(p2) * 0.048;

    vec2 d3 = vec2(0.32, 0.95);
    float p3 = dot(xz, d3) * 3.10 + t * 2.95;
    grad += d3 * cos(p3) * 0.032 * (0.4 + 0.6 * detailFade);

    // Fine sparkling close-up wind chop
    vec2 d4 = vec2(0.94, 0.34);
    float p4 = dot(xz, d4) * 5.20 - t * 3.65;
    grad += d4 * cos(p4) * 0.022 * detailFade;

    vec2 d5 = vec2(-0.74, 0.67);
    float p5 = dot(xz, d5) * 7.80 - t * 4.30;
    grad += d5 * cos(p5) * 0.015 * detailFade;

    // Organic domain-warped fbm micro-facet perturbation
    vec2 nCoordA = xz * 0.42 + vec2(t * 0.24, -t * 0.19);
    vec2 nCoordB = xz * 0.78 + vec2(-t * 0.28, t * 0.22);
    float eps = 0.08;
    float hC = noise2D(nCoordA) * 0.65 + noise2D(nCoordB) * 0.35;
    float hX = noise2D(nCoordA + vec2(eps, 0.0)) * 0.65 + noise2D(nCoordB + vec2(eps, 0.0)) * 0.35;
    float hZ = noise2D(nCoordA + vec2(0.0, eps)) * 0.65 + noise2D(nCoordB + vec2(0.0, eps)) * 0.35;
    vec2 noiseGrad = vec2(hX - hC, hZ - hC) / eps;

    grad += noiseGrad * (0.048 + 0.052 * detailFade);

    return grad * (0.35 + 0.65 * shoreCalm);
  }

  void main() {
    // High-precision per-pixel bathymetry lookup
    vec2 depthUv = clamp(vWorldPos.xz / uDepthWorldSize + 0.5, 0.002, 0.998);
    vec4 depthSample = texture2D(uDepthMap, depthUv);
    float depth = depthSample.r * uMaxDepth;
    float reefProx = depthSample.g;
    float surfBar = depthSample.b;

    vec3 viewVec = cameraPosition - vWorldPos;
    float camDist = length(viewVec);
    vec3 V = viewVec / max(camDist, 0.0001);
    vec3 L = normalize(uSunDir);

    // Distance-attenuated analytic micro-ripple normal to eliminate far moire while preserving HD close-ups
    float detailFade = 1.0 - smoothstep(32.0, 185.0, camDist);
    float shoreCalm = smoothstep(0.05, 1.2, depth);
    vec2 rippleGrad = computeRippleGradient(vWorldPos.xz, uTime, detailFade, shoreCalm);
    vec3 N = normalize(vNormal + vec3(-rippleGrad.x, 0.0, -rippleGrad.y));

    // --- 1. Photorealistic Mentawai Water Depth Color Ramp ---
    // Shallow crystal aqua (0 - 2.2m) -> Vibrant jade/turquoise reef (2.2 - 5.5m) -> Deep Indian Ocean sapphire (> 5.5m)
    float tShallowToMid = smoothstep(0.35, 2.35, depth);
    float tMidToDeep = smoothstep(2.15, 5.85, depth);

    // Subtle sunlit warm sand glow shining through ultra-shallow edge water (0 - 0.85m)
    vec3 sandTint = mix(uShallowColor, vec3(0.76, 0.72, 0.56), 0.36);
    vec3 shallowBase = mix(sandTint, uShallowColor, smoothstep(0.05, 0.85, depth));
    vec3 waterColor = mix(shallowBase, uMidColor, tShallowToMid);
    waterColor = mix(waterColor, uDeepColor, tMidToDeep);

    // --- 2. Organic Dark Coral Reef Patches (depth 1.1m - 5.8m) ---
    float reefDepthMask = smoothstep(0.95, 1.95, depth) * (1.0 - smoothstep(4.6, 6.4, depth));
    float coralMacro = fbm(vWorldPos.xz * 0.072 + vec2(3.1, -4.8));
    float coralDetail = noise2D(vWorldPos.xz * 0.29 - vec2(1.4, 2.6));
    float coralPatch = smoothstep(0.46, 0.74, coralMacro * 0.72 + coralDetail * 0.28);
    float coralWeight = coralPatch * reefDepthMask * (0.45 + 0.55 * reefProx);
    // Natural Mentawai dark coral-indigo / mossy reef head color (linear space)
    vec3 coralColor = mix(uDeepColor * 0.55, vec3(0.008, 0.042, 0.046), 0.50);
    waterColor = mix(waterColor, coralColor, coralWeight * 0.65);

    // --- 3. Shimmering Procedural Underwater Sandbar Caustics (depth 0 - 2.4m) ---
    float causticDepthMask = smoothstep(0.06, 0.32, depth) * (1.0 - smoothstep(1.45, 2.55, depth));
    vec2 refractedXZ = vWorldPos.xz + N.xz * depth * 0.38;
    float caustics = sandbarCaustics(refractedXZ * 0.55, uTime);
    float sunLift = clamp(L.y * 1.45 + 0.25, 0.28, 1.0);
    // Caustics glow brightest over sandy channels, subdued over dark coral heads
    vec3 causticLight = mix(uShallowColor, uSunGlintColor, 0.62) * caustics * causticDepthMask * (1.0 - coralWeight * 0.7) * sunLift;
    waterColor += causticLight * 0.34;

    // --- 4. Subsurface Turquoise Wave-Crest Scattering ---
    float crestHeight = smoothstep(-0.08, 0.24, vWorldPos.y);
    float backScatter = pow(clamp(dot(V, -L + N * 0.42), 0.0, 1.0), 3.2);
    float sssIntensity = (0.18 + 0.82 * crestHeight) * backScatter * smoothstep(0.6, 3.0, depth);
    vec3 sssColor = mix(uMidColor, uShallowColor, 0.62) * 1.35;
    waterColor += sssColor * sssIntensity * 0.36;

    // --- 5. Schlick Fresnel Sky Reflection & Golden-Hour Horizon Sheen ---
    float NdotV = max(dot(N, V), 0.001);
    float fresnel = 0.02 + 0.98 * pow(1.0 - NdotV, 5.0);
    // Slightly soften grazing reflection right over shallow turquoise sand so lagoons glow crystal clear from overview
    float shallowClearMod = mix(0.62, 1.0, smoothstep(0.4, 3.8, depth));
    float reflFactor = clamp(fresnel * shallowClearMod, 0.02, 0.88);

    vec3 R = reflect(-V, N);
    float skyElev = clamp(R.y, 0.0, 1.0);
    vec3 skyReflection = mix(uFogColor, uSkyColor, pow(skyElev, 0.55));

    // Warm horizon reflection glow toward the sun (especially dramatic at Golden Hour!)
    float sunsetFactor = 1.0 - smoothstep(0.14, 0.48, L.y);
    vec2 rHoriz = normalize(R.xz + vec2(0.0001));
    vec2 sunHoriz = normalize(L.xz + vec2(0.0001));
    float sunAzimuthAlign = pow(max(dot(rHoriz, sunHoriz), 0.0), 4.0);
    float horizonBand = pow(1.0 - skyElev, 2.6);
    skyReflection += uSunGlintColor * sunAzimuthAlign * horizonBand * (0.28 + 0.68 * sunsetFactor);

    vec3 surfaceColor = mix(waterColor, skyReflection, reflFactor);

    // --- 6. Dual-Lobe Crisp Sparkling Sun Specular Path ---
    vec3 H = normalize(L + V);
    float NdotH = max(dot(N, H), 0.0);
    float NdotL = max(dot(N, L), 0.0);

    // Broad liquid gold sun track across waves
    float specBroad = pow(NdotH, 86.0) * (0.34 + 0.38 * sunsetFactor);
    // Crisp diamond sparkle highlights on wave micro-facets
    float sparkleMask = 0.65 + 0.35 * noise2D(vWorldPos.xz * 2.4 + vec2(uTime * 1.1, -uTime * 0.8));
    float specCrisp = pow(NdotH, 520.0) * 2.9 * sparkleMask;

    vec3 sunSpecular = uSunGlintColor * (specBroad + specCrisp) * clamp(uSunIntensity * 0.45, 0.65, 1.35) * smoothstep(-0.02, 0.08, L.y);
    surfaceColor += sunSpecular;

    // --- 7. Animated Shoreline Swash Foam Rings (depth < 0.9m) ---
    float foamNoiseCoarse = fbm(vWorldPos.xz * 0.36 + vec2(uTime * 0.08, -uTime * 0.06));
    float foamNoiseFine = noise2D(vWorldPos.xz * 1.45 - vec2(uTime * 0.22, uTime * 0.18));
    float foamWarp = foamNoiseCoarse * 0.55 + foamNoiseFine * 0.45;

    float shoreEdgeIn = smoothstep(0.008, 0.055, depth);
    float shoreBand = shoreEdgeIn * (1.0 - smoothstep(0.05, 0.92, depth));
    // Curling incoming shoreline foam rings
    float swashPhase = depth * 12.8 - uTime * 2.05 + foamWarp * 4.2;
    float swashRings = pow(max(0.0, sin(swashPhase)), 3.2);
    float lacyShore = smoothstep(0.32, 0.72, swashRings * (0.62 + 0.58 * foamNoiseFine));
    // Delicate persistent foam ribbon right along the wet waterline
    float wetEdgeFoam = shoreEdgeIn * (1.0 - smoothstep(0.05, 0.26, depth)) * smoothstep(0.24, 0.64, foamWarp);
    float shoreFoam = clamp((lacyShore * shoreBand * 0.92 + wetEdgeFoam * 0.85), 0.0, 1.0);

    // --- 8. Rolling Offshore Mentawai Reef Surf Swell Whitewater (depth 1.0m - 2.6m) ---
    float reefBreakBand = smoothstep(0.88, 1.32, depth) * (1.0 - smoothstep(2.20, 2.85, depth));
    vec2 swellDir = normalize(vec2(0.76, -0.65));
    // Wave lines wrap/refract around bathymetric depth contours
    float swellCoord = dot(vWorldPos.xz, swellDir) * 0.34 - depth * 1.85 - uTime * 1.48 + foamNoiseCoarse * 2.4;
    float breakerCrest = pow(max(0.0, sin(swellCoord)), 6.0);
    // Trailing frothy whitewater dissipation behind each breaking crest
    float breakerTrail = pow(max(0.0, sin(swellCoord - 0.55)), 2.4) * smoothstep(0.36, 0.78, foamWarp) * 0.58;
    float reefPresence = clamp(surfBar * 1.15 + 0.22, 0.0, 1.0);
    float reefFoam = clamp((breakerCrest * 0.95 + breakerTrail) * reefBreakBand * reefPresence * (0.62 + 0.52 * foamNoiseFine), 0.0, 1.0);

    // Combine foam with physically-grounded sunlit + hemisphere tinting (linear space, warm cream-gold at sunset)
    float totalFoam = clamp(max(shoreFoam, reefFoam * 0.92), 0.0, 1.0);
    vec3 foamLitColor = mix(uSkyColor * 0.52 + vec3(0.26), uSunColor * 0.86 + vec3(0.14), 0.55 + 0.35 * NdotL);
    foamLitColor = clamp(foamLitColor, vec3(0.24), vec3(1.12));
    surfaceColor = mix(surfaceColor, foamLitColor, totalFoam * 0.88);

    // --- 9. Smooth Radial Distance Fog (distance 150 -> 340) ---
    float radialDist = length(vWorldPos.xz);
    float fogDist = max(radialDist, camDist * 0.86);
    float fogFactor = smoothstep(150.0, 340.0, fogDist);
    vec3 finalColor = mix(surfaceColor, uFogColor, fogFactor);

    // Translucent crystal shoreline feathering so shallow water reveals coral sand & pilings cleanly
    float shoreAlpha = smoothstep(0.015, 0.26, depth);
    float depthOpacity = mix(0.68, 0.99, smoothstep(0.22, 2.35, depth));
    float alpha = clamp(max(shoreAlpha * depthOpacity, totalFoam * 0.92), 0.0, 1.0);
    alpha = mix(alpha, 1.0, fogFactor);

    gl_FragColor = vec4(finalColor, alpha);

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
