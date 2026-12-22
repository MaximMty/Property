"use client";

import * as React from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import {
  latLonToWorldXZ,
  type RealTerrainField,
} from "@/lib/mentawai-v3/geo";
import type { RealMentawaiPlot } from "@/lib/mentawai-v3/plots";

export interface RealVillaPreviewProps {
  plot: RealMentawaiPlot;
  terrainField: RealTerrainField;
  terrainVersion: number;
  isSunset: boolean;
}

const noopRaycast: THREE.Object3D["raycast"] = () => {};

// ---------------------------------------------------------------------------
// Procedural Architectural PBR Textures (Photorealistic Stone, Weathered Teak,
// Cedar Soffit, Dark-Teal Pool Ripples & Soft Ground Contact Shadow Apron)
// ---------------------------------------------------------------------------
function createHonedLimestoneTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#c8bfb0";
  ctx.fillRect(0, 0, size, size);

  // Subtle sedimentary travertine mineral bands
  for (let y = 0; y < size; y += 2) {
    const wave = Math.sin(y * 0.11) * 0.5 + Math.cos(y * 0.043) * 0.5;
    const alpha = 0.03 + Math.abs(wave) * 0.045;
    ctx.fillStyle =
      wave > 0 ? `rgba(244, 238, 226, ${alpha})` : `rgba(116, 105, 90, ${alpha})`;
    ctx.fillRect(0, y, size, 2);
  }

  // Large-format honed architectural limestone ashlar joints
  const rows = 4;
  const rowH = size / rows;
  ctx.strokeStyle = "rgba(92, 82, 69, 0.22)";
  ctx.lineWidth = 1.2;
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();

    const offset = r % 2 === 0 ? 0 : size / 4;
    for (let c = 0; c < 2; c++) {
      const x = (offset + c * (size / 2)) % size;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + rowH);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.4, 1.8);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createWeatheredTeakTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#543d2c";
  ctx.fillRect(0, 0, size, size);

  const plankCount = 16;
  const plankH = size / plankCount;
  // Natural desaturated weathered coastal ironwood / teak tones
  const tones = ["#5b4331", "#4e3828", "#624936", "#4a3526", "#58402e"];

  for (let i = 0; i < plankCount; i++) {
    const y = i * plankH;
    ctx.fillStyle = tones[i % tones.length];
    ctx.fillRect(0, y + 1, size, plankH - 1.8);

    // Subtle organic wood grain streaks
    ctx.fillStyle = "rgba(32, 20, 12, 0.18)";
    ctx.fillRect(0, y + plankH * 0.34, size, 1.2);
    ctx.fillStyle = "rgba(176, 142, 108, 0.08)";
    ctx.fillRect(0, y + plankH * 0.68, size, 1.0);

    // Crisp architectural dark deck caulk groove
    ctx.fillStyle = "#2b1d14";
    ctx.fillRect(0, y, size, 1.4);

    // Staggered plank butt joint
    const jointX = ((i * 79 + 37) % 210) + 22;
    ctx.fillRect(jointX, y, 1.3, plankH);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.6, 1.9);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createCedarSoffitTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#6e4b30";
  ctx.fillRect(0, 0, size, size);

  const battens = 24;
  const h = size / battens;
  for (let i = 0; i < battens; i++) {
    const y = i * h;
    ctx.fillStyle = i % 2 === 0 ? "#745034" : "#67452c";
    ctx.fillRect(0, y + 0.8, size, h - 1.5);
    ctx.fillStyle = "#362214";
    ctx.fillRect(0, y, size, 1.2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.2, 2.2);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createPoolRippleTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      const w1 = Math.sin(u * 4 + Math.cos(v * 3) * 1.15);
      const w2 = Math.cos(v * 5 - Math.sin(u * 3) * 0.95);
      const w3 = Math.sin((u - v) * 6) * 0.45;
      const val = Math.round(((w1 + w2 + w3) / 4.9 + 0.5) * 255);
      const idx = (y * size + x) * 4;
      data[idx] = val;
      data[idx + 1] = val;
      data[idx + 2] = val;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.2, 1.3);
  tex.needsUpdate = true;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, size, size);

  // Soft architectural ambient-occlusion contact apron (rounded box-ellipse falloff)
  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let y = 0; y < size; y++) {
    const ny = (y / (size - 1)) * 2 - 1;
    for (let x = 0; x < size; x++) {
      const nx = (x / (size - 1)) * 2 - 1;
      // Signed distance to inner architectural footprint core [-0.56..0.56]
      const qx = Math.max(0, Math.abs(nx) - 0.52);
      const qy = Math.max(0, Math.abs(ny) - 0.50);
      const d = Math.hypot(qx / 0.48, qy / 0.50);
      const t = Math.max(0, Math.min(1, 1 - d));
      // Smooth cubic falloff from deep shadow beneath plinth to 0 at edges
      const alpha = t * t * (3 - 2 * t) * 0.58;
      const idx = (y * size + x) * 4;
      data[idx] = 10;
      data[idx + 1] = 15;
      data[idx + 2] = 18;
      data[idx + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a terrain-conforming contact-shadow apron geometry in the villa's local
 * coordinate frame so it drapes smoothly over flat beaches AND sloped jungle ridges
 * (like KM-07) with zero clipping or floating edges.
 */
function buildTerrainConformingShadowApron(
  centerX: number,
  centerZ: number,
  baseElevation: number,
  yaw: number,
  terrainField: RealTerrainField,
  width = 8.4,
  depth = 6.6,
  segments = 12
): THREE.BufferGeometry {
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iz = 0; iz <= segments; iz++) {
    const v = iz / segments;
    const lz = (v - 0.5) * depth;
    for (let ix = 0; ix <= segments; ix++) {
      const u = ix / segments;
      const lx = (u - 0.5) * width;

      // Rotate local (lx, lz) by group Y-rotation into world XZ
      const wx = centerX + lx * cosY + lz * sinY;
      const wz = centerZ - lx * sinY + lz * cosY;
      const localGroundY =
        terrainField.sampleWorldY(wx, wz) - baseElevation + 0.075;

      positions.push(lx, localGroundY, lz);
      uvs.push(u, 1 - v);
    }
  }

  const stride = segments + 1;
  for (let iz = 0; iz < segments; iz++) {
    for (let ix = 0; ix < segments; ix++) {
      const a = iz * stride + ix;
      const b = a + 1;
      const c = (iz + 1) * stride + ix + 1;
      const d = (iz + 1) * stride + ix;
      indices.push(a, d, c, a, c, b);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

// ---------------------------------------------------------------------------
// Minimalist Poolside Architectural Teak & Sand-Linen Lounger
// ---------------------------------------------------------------------------
interface ArchitecturalLoungerProps {
  position: [number, number, number];
  teakMat: THREE.MeshStandardMaterial;
  linenMat: THREE.MeshStandardMaterial;
  bronzeMat: THREE.MeshStandardMaterial;
}

function ArchitecturalLounger({
  position,
  teakMat,
  linenMat,
  bronzeMat,
}: ArchitecturalLoungerProps) {
  return (
    <group position={position}>
      {/* Low recessed bronze rail */}
      <mesh position={[0, 0.03, 0]} material={bronzeMat} castShadow>
        <boxGeometry args={[0.32, 0.04, 0.72]} />
      </mesh>
      {/* Slim weathered teak frame */}
      <mesh position={[0, 0.065, 0]} material={teakMat} castShadow receiveShadow>
        <boxGeometry args={[0.38, 0.035, 0.88]} />
      </mesh>
      {/* Warm sand-linen main cushion */}
      <mesh position={[0, 0.105, 0.1]} material={linenMat} castShadow receiveShadow>
        <boxGeometry args={[0.34, 0.045, 0.62]} />
      </mesh>
      {/* Angled backrest facing ocean (+Z) */}
      <group position={[0, 0.16, -0.28]} rotation={[0.46, 0, 0]}>
        <mesh material={teakMat} castShadow>
          <boxGeometry args={[0.35, 0.025, 0.28]} />
        </mesh>
        <mesh position={[0, 0.032, 0]} material={linenMat} castShadow receiveShadow>
          <boxGeometry args={[0.32, 0.04, 0.26]} />
        </mesh>
      </group>
    </group>
  );
}

// ---------------------------------------------------------------------------
// Exported Main Component: <RealVillaPreview />
// True-to-Scale Photorealistic Mentawai Luxury Tropical Estate (~5.8 x 4.2 units)
// Local +Z faces the real Mentawai ocean / surf break / sunset via plot.oceanFacingYaw
// ---------------------------------------------------------------------------
export function RealVillaPreview({
  plot,
  terrainField,
  terrainVersion,
  isSunset,
}: RealVillaPreviewProps) {
  const rootRef = React.useRef<THREE.Group>(null);
  const poolWaterRef = React.useRef<THREE.Mesh>(null);
  const entranceRef = React.useRef({ scale: 0.02, velocity: 0 });
  const sunsetBlendRef = React.useRef(isSunset ? 1 : 0);

  // Reset entrance animation smoothly whenever user switches plots
  React.useEffect(() => {
    entranceRef.current.scale = 0.02;
    entranceRef.current.velocity = 0;
  }, [plot.id]);

  // Exact real-world placement + slope-adaptive podium anchoring & shadow apron
  const siteData = React.useMemo(() => {
    void terrainVersion;

    const [centerX, centerZ] = latLonToWorldXZ(
      plot.centerLatLon[0],
      plot.centerLatLon[1]
    );
    const baseElevation = terrainField.sampleWorldY(centerX, centerZ);
    const yaw = plot.oceanFacingYaw;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);

    // Sample terrain heights at the 4 estate plinth corners so sloped ridges (KM-07)
    // never poke through the terrace or expose a gap beneath the podium!
    const sampleCorners: Array<[number, number]> = [
      [-2.85, -2.05],
      [2.85, -2.05],
      [-2.85, 2.05],
      [2.85, 2.05],
    ];
    let maxDeltaY = 0;
    let minDeltaY = 0;
    for (const [lx, lz] of sampleCorners) {
      const wx = centerX + lx * cosY + lz * sinY;
      const wz = centerZ - lx * sinY + lz * cosY;
      const dy = terrainField.sampleWorldY(wx, wz) - baseElevation;
      if (dy > maxDeltaY) maxDeltaY = dy;
      if (dy < minDeltaY) minDeltaY = dy;
    }

    // Raise datum gently only if uphill ridge slope demands it; always plunge >= 1.2 units below terrain
    const padLift = Math.max(0, Math.min(0.42, maxDeltaY - 0.14));
    const plinthBottomY = Math.min(-1.2, minDeltaY - 0.72) - padLift;
    const shadowApronGeo = buildTerrainConformingShadowApron(
      centerX,
      centerZ,
      baseElevation,
      yaw,
      terrainField
    );

    return {
      centerX,
      centerZ,
      baseElevation,
      padLift,
      plinthBottomY,
      shadowApronGeo,
    };
  }, [plot, terrainField, terrainVersion]);

  React.useEffect(() => {
    return () => {
      siteData.shadowApronGeo.dispose();
    };
  }, [siteData.shadowApronGeo]);

  // Create photorealistic architectural PBR materials & procedural textures once
  const resources = React.useMemo(() => {
    const limestoneTex = createHonedLimestoneTexture();
    const teakDeckTex = createWeatheredTeakTexture();
    const cedarSoffitTex = createCedarSoffitTexture();
    const poolRippleTex = createPoolRippleTexture();
    const contactShadowTex = createContactShadowTexture();

    const limestonePodium = new THREE.MeshStandardMaterial({
      color: limestoneTex ? "#e6dfd3" : "#b9ae9c",
      map: limestoneTex ?? undefined,
      roughness: 0.88,
      metalness: 0.02,
    });

    const travertineSlab = new THREE.MeshStandardMaterial({
      color: limestoneTex ? "#f0eae0" : "#d3cab9",
      map: limestoneTex ?? undefined,
      roughness: 0.76,
      metalness: 0.03,
    });

    const warmPlasterWall = new THREE.MeshStandardMaterial({
      color: "#dfd8cb",
      roughness: 0.86,
      metalness: 0.02,
    });

    const volcanicStone = new THREE.MeshStandardMaterial({
      color: "#2b2f33",
      roughness: 0.76,
      metalness: 0.08,
    });

    const basaltWeir = new THREE.MeshStandardMaterial({
      color: "#182024",
      roughness: 0.22,
      metalness: 0.24,
    });

    const teakDeck = new THREE.MeshStandardMaterial({
      color: teakDeckTex ? "#ffffff" : "#563e2c",
      map: teakDeckTex ?? undefined,
      roughness: 0.74,
      metalness: 0.04,
    });

    const cedarSoffit = new THREE.MeshStandardMaterial({
      color: cedarSoffitTex ? "#ffffff" : "#6f4a2e",
      map: cedarSoffitTex ?? undefined,
      roughness: 0.66,
      metalness: 0.04,
    });

    const timberLouver = new THREE.MeshStandardMaterial({
      color: "#63432b",
      roughness: 0.68,
      metalness: 0.04,
    });

    const walnutFloor = new THREE.MeshStandardMaterial({
      color: "#6a4c35",
      roughness: 0.56,
      metalness: 0.05,
    });

    const matteBronze = new THREE.MeshStandardMaterial({
      color: "#1c1b1a",
      roughness: 0.36,
      metalness: 0.7,
    });

    const charcoalZincRoof = new THREE.MeshStandardMaterial({
      color: "#25292e",
      roughness: 0.42,
      metalness: 0.56,
    });

    const roofBallast = new THREE.MeshStandardMaterial({
      color: "#6b6963",
      roughness: 0.94,
      metalness: 0.02,
    });

    const sandLinen = new THREE.MeshStandardMaterial({
      color: "#e6dfd1",
      roughness: 0.88,
      metalness: 0.0,
    });

    const planterFoliage = new THREE.MeshStandardMaterial({
      color: "#2d4629",
      roughness: 0.88,
      metalness: 0.02,
    });

    const poolBasin = new THREE.MeshStandardMaterial({
      color: "#0b2c32",
      roughness: 0.54,
      metalness: 0.08,
      emissive: new THREE.Color("#0e4f58"),
      emissiveIntensity: 0.08,
    });

    // Dark-teal reflective cantilevered infinity pool water
    const poolWater = new THREE.MeshStandardMaterial({
      color: "#0d4a52",
      metalness: 0.15,
      roughness: 0.06,
      transparent: true,
      opacity: 0.88,
      bumpMap: poolRippleTex ?? undefined,
      bumpScale: 0.018,
      emissive: new THREE.Color("#0d5a63"),
      emissiveIntensity: 0.08,
    });

    // Ultra-crisp floor-to-ceiling tinted reflective architectural low-E glass
    const archGlass = new THREE.MeshStandardMaterial({
      color: "#21363d",
      metalness: 0.35,
      roughness: 0.08,
      transparent: true,
      opacity: 0.54,
      side: THREE.DoubleSide,
    });

    const balustradeGlass = new THREE.MeshStandardMaterial({
      color: "#2c454e",
      metalness: 0.32,
      roughness: 0.08,
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide,
    });

    // Warm tungsten architectural interior & soffit illumination
    const interiorTungsten = new THREE.MeshStandardMaterial({
      color: "#ffe1b8",
      emissive: new THREE.Color("#ff9d3b"),
      emissiveIntensity: 0.45,
      roughness: 0.35,
      metalness: 0.0,
    });

    const exteriorBollardGlow = new THREE.MeshStandardMaterial({
      color: "#ffe4be",
      emissive: new THREE.Color("#ffa445"),
      emissiveIntensity: 0.18,
      roughness: 0.28,
      metalness: 0.0,
    });

    const contactShadow = new THREE.MeshBasicMaterial({
      map: contactShadowTex ?? undefined,
      color: contactShadowTex ? "#ffffff" : "#0a0f12",
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    const allMaterials: THREE.Material[] = [
      limestonePodium,
      travertineSlab,
      warmPlasterWall,
      volcanicStone,
      basaltWeir,
      teakDeck,
      cedarSoffit,
      timberLouver,
      walnutFloor,
      matteBronze,
      charcoalZincRoof,
      roofBallast,
      sandLinen,
      planterFoliage,
      poolBasin,
      poolWater,
      archGlass,
      balustradeGlass,
      interiorTungsten,
      exteriorBollardGlow,
      contactShadow,
    ];

    const allTextures: THREE.CanvasTexture[] = [
      limestoneTex,
      teakDeckTex,
      cedarSoffitTex,
      poolRippleTex,
      contactShadowTex,
    ].filter((t): t is THREE.CanvasTexture => t !== null);

    return {
      poolRippleTex,
      limestonePodium,
      travertineSlab,
      warmPlasterWall,
      volcanicStone,
      basaltWeir,
      teakDeck,
      cedarSoffit,
      timberLouver,
      walnutFloor,
      matteBronze,
      charcoalZincRoof,
      roofBallast,
      sandLinen,
      planterFoliage,
      poolBasin,
      poolWater,
      archGlass,
      balustradeGlass,
      interiorTungsten,
      exteriorBollardGlow,
      contactShadow,
      allMaterials,
      allTextures,
    };
  }, []);

  // StrictMode-safe texture upload + clean disposal on unmount
  React.useEffect(() => {
    for (const tex of resources.allTextures) {
      tex.needsUpdate = true;
    }

    return () => {
      for (const tex of resources.allTextures) {
        tex.dispose();
      }
      for (const mat of resources.allMaterials) {
        mat.dispose();
      }
    };
  }, [resources]);

  // Smooth damped entrance scale animation + sunset lighting transition + gentle pool ripple
  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;

    // 1. Damped harmonic entrance animation
    const sp = entranceRef.current;
    if (Math.abs(1.0 - sp.scale) > 0.0005 || Math.abs(sp.velocity) > 0.0005) {
      const stiffness = 148;
      const damping = 18.5;
      const force = (1.0 - sp.scale) * stiffness - sp.velocity * damping;
      sp.velocity += force * dt;
      sp.scale = Math.max(0.01, sp.scale + sp.velocity * dt);
    } else {
      sp.scale = 1.0;
      sp.velocity = 0;
    }

    if (rootRef.current) {
      const s = sp.scale;
      rootRef.current.scale.set(s, s, s);
      const emergeOffset = (1.0 - Math.min(1.0, s)) * 0.28;
      rootRef.current.position.y = siteData.baseElevation - emergeOffset;
    }

    // 2. Smoothly blend warm tungsten architectural illumination between daylight & golden hour
    const targetSunset = isSunset ? 1.0 : 0.0;
    sunsetBlendRef.current = THREE.MathUtils.lerp(
      sunsetBlendRef.current,
      targetSunset,
      1 - Math.exp(-dt * 4.5)
    );
    const sb = sunsetBlendRef.current;

    resources.interiorTungsten.emissiveIntensity = THREE.MathUtils.lerp(0.45, 2.55, sb);
    resources.exteriorBollardGlow.emissiveIntensity = THREE.MathUtils.lerp(0.16, 2.75, sb);
    resources.poolBasin.emissiveIntensity = THREE.MathUtils.lerp(0.06, 0.34, sb);
    resources.poolWater.emissiveIntensity =
      THREE.MathUtils.lerp(0.06, 0.28, sb) + Math.sin(t * 2.1) * 0.02;
    resources.archGlass.opacity = THREE.MathUtils.lerp(0.54, 0.37, sb);
    resources.balustradeGlass.opacity = THREE.MathUtils.lerp(0.38, 0.30, sb);

    // 3. Subtle dark-teal infinity pool surface ripple drift
    if (resources.poolRippleTex) {
      resources.poolRippleTex.offset.x = (t * 0.024) % 1;
      resources.poolRippleTex.offset.y = (t * 0.016) % 1;
    }
    if (poolWaterRef.current) {
      poolWaterRef.current.position.y = 0.562 + Math.sin(t * 1.8) * 0.003;
    }
  });

  // Architectural rhythm arrays (all proportioned cleanly to 5.8 x 4.2 estate footprint)
  const plinthButtressXs = [-2.25, -0.75, 0.75, 2.25];
  const groundMullionXs = [-2.42, -1.24, -0.06, 1.12, 2.30];
  const upperMullionXs = [-2.36, -1.42, -0.48, 0.38];
  const timberLouverZs = [-1.52, -1.32, -1.12, -0.92, -0.72, -0.52, -0.32, -0.12];
  const lowerRoofSeamXs = [-2.65, -1.9, -1.15, -0.4, 0.35, 1.1, 1.85, 2.6];
  const upperRoofSeamXs = [-2.58, -1.94, -1.3, -0.66, -0.02, 0.58];
  const bollardPositions: Array<[number, number, number]> = [
    [-2.74, 0.595, 1.92],
    [-1.12, 0.595, 1.98],
    [2.38, 0.595, 1.98],
    [2.74, 0.595, 0.85],
    [-2.74, 0.595, 0.25],
    [1.62, 0.56, -2.02],
  ];

  // Foundation plinth geometry spans seamlessly from deep bedrock plinthBottomY up to +0.42
  const plinthTopY = 0.42;
  const plinthHeight = plinthTopY - siteData.plinthBottomY;
  const plinthCenterY = siteData.plinthBottomY + plinthHeight * 0.5;

  return (
    <group
      ref={rootRef}
      name={`real-villa-preview-${plot.id}`}
      position={[siteData.centerX, siteData.baseElevation, siteData.centerZ]}
      rotation={[0, plot.oceanFacingYaw, 0]}
    >
      {/* =====================================================================
          0. TERRAIN-CONFORMING SOFT CONTACT-SHADOW APRON
             Grounds the architectural plinth naturally onto the real z18 beach/ridge
         ===================================================================== */}
      <mesh
        geometry={siteData.shadowApronGeo}
        material={resources.contactShadow}
        raycast={noopRaycast}
        renderOrder={1}
      />

      {/* All architectural volumes lifted cleanly by slope-adaptive padLift */}
      <group position={[0, siteData.padLift, 0]}>
        {/* ===================================================================
            1. HONED WARM LIMESTONE / TRAVERTINE PODIUM PLINTH (5.8 x 4.2)
               Anchored >= -1.2 units below terrain so ZERO floating on ridges
           =================================================================== */}
        <group name="limestone-podium-plinth">
          {/* Deep anchored honed limestone foundation core */}
          <mesh
            position={[0, plinthCenterY, -0.02]}
            material={resources.limestonePodium}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[5.62, plinthHeight, 4.02]} />
          </mesh>

          {/* Subtle oceanfront architectural limestone retaining ribs */}
          {plinthButtressXs.map((bx) => (
            <mesh
              key={`rib-${bx}`}
              position={[bx, plinthCenterY, 2.01]}
              material={resources.travertineSlab}
              castShadow
              receiveShadow
            >
              <boxGeometry args={[0.14, plinthHeight - 0.04, 0.08]} />
            </mesh>
          ))}

          {/* Recessed dark matte-bronze shadow reveal band */}
          <mesh
            position={[0, 0.45, 0]}
            material={resources.matteBronze}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[5.72, 0.06, 4.1]} />
          </mesh>

          {/* Cantilevered honed travertine main estate terrace deck (5.80 x 4.20) */}
          <mesh
            position={[0, 0.515, 0]}
            material={resources.travertineSlab}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[5.8, 0.09, 4.2]} />
          </mesh>

          {/* Sculpted inland arrival court & floating travertine entry steps (-Z) */}
          <mesh
            position={[0.88, 0.44, -2.22]}
            material={resources.travertineSlab}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[1.42, 0.08, 0.34]} />
          </mesh>
          <mesh
            position={[0.88, 0.3, -2.44]}
            material={resources.limestonePodium}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[1.56, 0.08, 0.34]} />
          </mesh>
          {/* Low dark volcanic arrival retaining planter wall */}
          <mesh
            position={[-1.32, 0.62, -2.02]}
            material={resources.volcanicStone}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[2.55, 0.14, 0.24]} />
          </mesh>
          <mesh
            position={[-1.32, 0.72, -2.02]}
            material={resources.planterFoliage}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[2.35, 0.09, 0.16]} />
          </mesh>
        </group>

        {/* ===================================================================
            2. WEATHERED DARK TEAK SUN DECK & VOLCANIC-STONE INFINITY POOL (+Z)
           =================================================================== */}
        <group name="teak-deck-and-infinity-pool">
          {/* West oceanfront sun-lounger weathered dark teak deck */}
          <mesh
            position={[-1.94, 0.578, 1.15]}
            material={resources.teakDeck}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[1.76, 0.036, 1.76]} />
          </mesh>

          {/* Living-to-pool teak promenade */}
          <mesh
            position={[0.86, 0.578, 0.56]}
            material={resources.teakDeck}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[3.86, 0.036, 0.62]} />
          </mesh>

          {/* East sunset teak terrace */}
          <mesh
            position={[2.56, 0.578, 1.44]}
            material={resources.teakDeck}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[0.56, 0.036, 1.18]} />
          </mesh>

          {/* Two sleek minimalist teak-and-linen sun loungers */}
          <ArchitecturalLounger
            position={[-2.32, 0.596, 1.24]}
            teakMat={resources.timberLouver}
            linenMat={resources.sandLinen}
            bronzeMat={resources.matteBronze}
          />
          <ArchitecturalLounger
            position={[-1.62, 0.596, 1.24]}
            teakMat={resources.timberLouver}
            linenMat={resources.sandLinen}
            bronzeMat={resources.matteBronze}
          />
          {/* Minimalist volcanic-stone poolside side table */}
          <mesh
            position={[-1.97, 0.65, 1.12]}
            material={resources.volcanicStone}
            castShadow
            receiveShadow
          >
            <cylinderGeometry args={[0.11, 0.11, 0.11, 14]} />
          </mesh>

          {/* Cantilevered Dark Volcanic Stone Infinity Pool Structural Shell */}
          <mesh
            position={[0.62, 0.34, 1.56]}
            material={resources.volcanicStone}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[3.36, 0.52, 1.38]} />
          </mesh>

          {/* Recessed Dark Sukabumi-Stone Pool Basin */}
          <mesh position={[0.62, 0.51, 1.54]} material={resources.poolBasin} receiveShadow>
            <boxGeometry args={[3.16, 0.09, 1.24]} />
          </mesh>

          {/* Dark Volcanic Basalt Pool Coping (Back, West, East edges) */}
          <mesh
            position={[0.62, 0.578, 0.89]}
            material={resources.volcanicStone}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[3.36, 0.048, 0.11]} />
          </mesh>
          <mesh
            position={[-1.01, 0.578, 1.56]}
            material={resources.volcanicStone}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[0.11, 0.048, 1.32]} />
          </mesh>
          <mesh
            position={[2.24, 0.578, 1.56]}
            material={resources.volcanicStone}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[0.11, 0.048, 1.32]} />
          </mesh>

          {/* Knife-Edge Wet Basalt Infinity Weir Lip (+Z ocean cantilever) */}
          <mesh
            position={[0.62, 0.562, 2.22]}
            material={resources.basaltWeir}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[3.34, 0.072, 0.055]} />
          </mesh>
          <mesh position={[0.62, 0.35, 2.255]} material={resources.basaltWeir} receiveShadow>
            <boxGeometry args={[3.3, 0.4, 0.03]} />
          </mesh>

          {/* Dark-Teal Reflective Cantilevered Infinity Pool Water */}
          <mesh
            ref={poolWaterRef}
            position={[0.62, 0.562, 1.56]}
            rotation={[-Math.PI / 2, 0, 0]}
            material={resources.poolWater}
            receiveShadow
          >
            <planeGeometry args={[3.14, 1.26]} />
          </mesh>
        </group>

        {/* ===================================================================
            3. MAIN GROUND-FLOOR PANORAMIC GLASS LIVING PAVILION
               Tinted Reflective Glass, Matte-Black Bronze Mullions & Warm Interior
           =================================================================== */}
        <group name="ground-living-pavilion">
          {/* Oiled dark walnut-teak interior floor */}
          <mesh position={[-0.08, 0.578, -0.74]} material={resources.walnutFloor} receiveShadow>
            <boxGeometry args={[5.02, 0.036, 1.98]} />
          </mesh>

          {/* Rear warm lime-plaster architectural spine wall */}
          <mesh
            position={[-0.08, 1.03, -1.70]}
            material={resources.warmPlasterWall}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[5.04, 0.9, 0.14]} />
          </mesh>

          {/* Dark volcanic stone arrival gallery anchor wall */}
          <mesh
            position={[0.92, 1.03, -1.78]}
            material={resources.volcanicStone}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[1.55, 0.9, 0.08]} />
          </mesh>

          {/* West solid limestone privacy wing wall */}
          <mesh
            position={[-2.54, 1.03, -0.74]}
            material={resources.warmPlasterWall}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[0.15, 0.9, 1.96]} />
          </mesh>

          {/* East projecting architectural blade wall */}
          <mesh
            position={[2.38, 1.03, -0.58]}
            material={resources.warmPlasterWall}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[0.15, 0.9, 2.24]} />
          </mesh>

          {/* Interior honed travertine fireplace/gallery monolith */}
          <mesh
            position={[0.18, 1.02, -1.06]}
            material={resources.travertineSlab}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[0.22, 0.88, 0.92]} />
          </mesh>

          {/* Floor-to-ceiling tinted reflective panoramic glass facade (+Z) */}
          <mesh position={[-0.08, 1.03, 0.24]} material={resources.archGlass} receiveShadow>
            <boxGeometry args={[4.82, 0.86, 0.025]} />
          </mesh>

          {/* Matte-black bronze top & bottom slider tracks */}
          <mesh position={[-0.08, 0.605, 0.24]} material={resources.matteBronze} castShadow>
            <boxGeometry args={[4.88, 0.036, 0.06]} />
          </mesh>
          <mesh position={[-0.08, 1.455, 0.24]} material={resources.matteBronze} castShadow>
            <boxGeometry args={[4.88, 0.04, 0.065]} />
          </mesh>

          {/* Slim precision matte-black bronze vertical mullions */}
          {groundMullionXs.map((mx) => (
            <mesh
              key={`gm-${mx}`}
              position={[mx, 1.03, 0.245]}
              material={resources.matteBronze}
              castShadow
              receiveShadow
            >
              <boxGeometry args={[0.04, 0.86, 0.065]} />
            </mesh>
          ))}

          {/* Recessed warm tungsten architectural ceiling cove wash */}
          <mesh position={[-0.08, 1.445, -0.72]} material={resources.interiorTungsten}>
            <boxGeometry args={[4.62, 0.025, 1.56]} />
          </mesh>

          {/* Minimalist interior architectural lounge & dining massing (seen through glass) */}
          <mesh
            position={[-1.26, 0.70, -1.02]}
            material={resources.sandLinen}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[1.34, 0.2, 0.44]} />
          </mesh>
          <mesh
            position={[-1.80, 0.70, -0.62]}
            material={resources.sandLinen}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[0.40, 0.2, 0.58]} />
          </mesh>
          <mesh position={[-1.18, 0.66, -0.48]} material={resources.timberLouver} castShadow>
            <boxGeometry args={[0.66, 0.1, 0.36]} />
          </mesh>

          {/* Dining pavilion slab table + warm linear architectural pendant */}
          <mesh position={[1.28, 0.75, -0.68]} material={resources.timberLouver} castShadow>
            <boxGeometry args={[1.05, 0.05, 0.54]} />
          </mesh>
          <mesh position={[1.28, 0.66, -0.68]} material={resources.matteBronze} castShadow>
            <boxGeometry args={[0.72, 0.14, 0.24]} />
          </mesh>
          <mesh position={[1.28, 1.24, -0.68]} material={resources.interiorTungsten}>
            <boxGeometry args={[0.84, 0.024, 0.036]} />
          </mesh>

          {/* Warm tungsten golden-hour interior bounce light (non-shadow-casting for 60fps) */}
          {isSunset && (
            <pointLight
              position={[-0.1, 1.22, -0.35]}
              color="#ffb45e"
              intensity={2.2}
              distance={8.5}
              decay={2}
            />
          )}
        </group>

        {/* ===================================================================
            4. LOWER FLOATING OVERHANGING TROPICAL ROOF
               Warm Cedar/Teak Soffit Underside + Charcoal Standing-Seam Zinc Top
           =================================================================== */}
        <group name="lower-floating-roof">
          {/* Warm linear cedar/teak wood soffit underside */}
          <mesh
            position={[-0.05, 1.505, -0.62]}
            material={resources.cedarSoffit}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[5.74, 0.065, 2.74]} />
          </mesh>

          {/* Slim charcoal standing-seam zinc roof plate & fascia */}
          <mesh
            position={[-0.05, 1.575, -0.62]}
            material={resources.charcoalZincRoof}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[5.96, 0.082, 2.88]} />
          </mesh>

          {/* Precision standing-seam zinc roof ribs (catches realistic sunlight from drone orbit) */}
          {lowerRoofSeamXs.map((rx) => (
            <mesh
              key={`lseam-${rx}`}
              position={[rx, 1.622, -0.62]}
              material={resources.charcoalZincRoof}
              receiveShadow
            >
              <boxGeometry args={[0.028, 0.024, 2.82]} />
            </mesh>
          ))}

          {/* East exposed roof ballast gravel terrace beside upper master suite */}
          <mesh
            position={[1.54, 1.622, -0.66]}
            material={resources.roofBallast}
            receiveShadow
          >
            <boxGeometry args={[2.16, 0.03, 2.26]} />
          </mesh>

          {/* Subtle under-eave warm linear soffit accent wash */}
          <mesh position={[-0.05, 1.468, 0.62]} material={resources.interiorTungsten}>
            <boxGeometry args={[5.2, 0.018, 0.035]} />
          </mesh>
        </group>

        {/* ===================================================================
            5. OFFSET UPPER MASTER SUITE & TIMBER LOUVER SCREEN
               Stepped Second Tropical Roof + Frameless Glass Ocean Balcony
           =================================================================== */}
        <group name="upper-master-suite">
          {/* Upper walnut master floor */}
          <mesh position={[-1.02, 1.635, -0.74]} material={resources.walnutFloor} receiveShadow>
            <boxGeometry args={[2.92, 0.036, 1.84]} />
          </mesh>

          {/* Rear & West warm plaster shear walls */}
          <mesh
            position={[-1.02, 2.01, -1.62]}
            material={resources.warmPlasterWall}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[2.94, 0.74, 0.13]} />
          </mesh>
          <mesh
            position={[-2.44, 2.01, -0.73]}
            material={resources.warmPlasterWall}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[0.13, 0.74, 1.86]} />
          </mesh>
          {/* East return wall */}
          <mesh
            position={[0.38, 2.01, -0.98]}
            material={resources.warmPlasterWall}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[0.13, 0.74, 1.36]} />
          </mesh>

          {/* Architectural vertical cedar/teak timber privacy louvers */}
          {timberLouverZs.map((lz) => (
            <mesh
              key={`louver-${lz}`}
              position={[0.48, 2.01, lz]}
              material={resources.timberLouver}
              castShadow
              receiveShadow
            >
              <boxGeometry args={[0.032, 0.74, 0.058]} />
            </mesh>
          ))}

          {/* Master suite panoramic tinted reflective glass facade (+Z) */}
          <mesh position={[-1.02, 2.01, 0.16]} material={resources.archGlass} receiveShadow>
            <boxGeometry args={[2.76, 0.71, 0.022]} />
          </mesh>

          {/* Matte-black bronze upper tracks & vertical mullions */}
          <mesh position={[-1.02, 1.655, 0.16]} material={resources.matteBronze} castShadow>
            <boxGeometry args={[2.82, 0.032, 0.052]} />
          </mesh>
          <mesh position={[-1.02, 2.36, 0.16]} material={resources.matteBronze} castShadow>
            <boxGeometry args={[2.82, 0.036, 0.056]} />
          </mesh>
          {upperMullionXs.map((mx) => (
            <mesh
              key={`um-${mx}`}
              position={[mx, 2.01, 0.165]}
              material={resources.matteBronze}
              castShadow
            >
              <boxGeometry args={[0.034, 0.71, 0.055]} />
            </mesh>
          ))}

          {/* Minimalist master platform bed + warm interior ceiling cove */}
          <mesh position={[-1.18, 1.72, -0.94]} material={resources.timberLouver} castShadow>
            <boxGeometry args={[1.02, 0.11, 0.96]} />
          </mesh>
          <mesh position={[-1.18, 1.81, -0.94]} material={resources.sandLinen} castShadow>
            <boxGeometry args={[0.92, 0.09, 0.86]} />
          </mesh>
          <mesh position={[-1.02, 2.345, -0.74]} material={resources.interiorTungsten}>
            <boxGeometry args={[2.52, 0.022, 1.44]} />
          </mesh>

          {/* Upper teak ocean-view balcony deck + frameless tinted glass balustrade */}
          <mesh position={[-1.02, 1.635, 0.44]} material={resources.teakDeck} castShadow receiveShadow>
            <boxGeometry args={[2.96, 0.036, 0.52]} />
          </mesh>
          <mesh position={[-1.02, 1.79, 0.68]} material={resources.balustradeGlass} receiveShadow>
            <boxGeometry args={[2.94, 0.27, 0.02]} />
          </mesh>
          <mesh position={[-2.48, 1.79, 0.43]} material={resources.balustradeGlass} receiveShadow>
            <boxGeometry args={[0.02, 0.27, 0.52]} />
          </mesh>
          <mesh position={[0.44, 1.79, 0.43]} material={resources.balustradeGlass} receiveShadow>
            <boxGeometry args={[0.02, 0.27, 0.52]} />
          </mesh>
          {/* Slim bronze balcony cap rail */}
          <mesh position={[-1.02, 1.93, 0.68]} material={resources.matteBronze} castShadow>
            <boxGeometry args={[2.98, 0.024, 0.034]} />
          </mesh>
          <mesh position={[-2.48, 1.93, 0.43]} material={resources.matteBronze} castShadow>
            <boxGeometry args={[0.034, 0.024, 0.54]} />
          </mesh>
          <mesh position={[0.44, 1.93, 0.43]} material={resources.matteBronze} castShadow>
            <boxGeometry args={[0.034, 0.024, 0.54]} />
          </mesh>

          {/* Upper Stepped Floating Overhanging Tropical Roof */}
          <mesh
            position={[-1.0, 2.415, -0.60]}
            material={resources.cedarSoffit}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[3.52, 0.058, 2.66]} />
          </mesh>
          <mesh
            position={[-1.0, 2.48, -0.60]}
            material={resources.charcoalZincRoof}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[3.7, 0.072, 2.8]} />
          </mesh>
          {upperRoofSeamXs.map((rx) => (
            <mesh
              key={`useam-${rx}`}
              position={[rx, 2.522, -0.60]}
              material={resources.charcoalZincRoof}
              receiveShadow
            >
              <boxGeometry args={[0.026, 0.022, 2.74]} />
            </mesh>
          ))}

          {/* Subtle golden-hour upper suite interior light */}
          {isSunset && (
            <pointLight
              position={[-1.02, 2.15, -0.42]}
              color="#ffbc6b"
              intensity={1.35}
              distance={6.0}
              decay={2}
            />
          )}
        </group>

        {/* ===================================================================
            6. ARCHITECTURAL BRONZE PATH & POOLSIDE MICRO-BOLLARDS
           =================================================================== */}
        <group name="architectural-bollards">
          {bollardPositions.map(([bx, by, bz], idx) => (
            <group key={`bollard-${idx}`} position={[bx, by, bz]}>
              <mesh position={[0, 0.05, 0]} material={resources.matteBronze} castShadow>
                <cylinderGeometry args={[0.024, 0.028, 0.1, 8]} />
              </mesh>
              <mesh position={[0, 0.11, 0]} material={resources.exteriorBollardGlow}>
                <cylinderGeometry args={[0.02, 0.02, 0.024, 8]} />
              </mesh>
            </group>
          ))}
        </group>
      </group>
    </group>
  );
}
