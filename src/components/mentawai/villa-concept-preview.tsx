"use client";

import * as React from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { getTerrainHeight } from "@/lib/mentawai/terrain";
import type { MentawaiPlot } from "@/lib/mentawai/plots";

export interface VillaConceptPreviewProps {
  plot: MentawaiPlot;
  isSunset: boolean;
  highlightOpacity?: number;
}

// ---------------------------------------------------------------------------
// Lightweight Procedural Textures (Teak Planks & Turquoise Pool Ripple Map)
// ---------------------------------------------------------------------------
function createTeakDeckTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#8d603d";
  ctx.fillRect(0, 0, 256, 256);

  const plankCount = 16;
  const plankH = 256 / plankCount;
  const tones = ["#8f623e", "#845735", "#976944", "#7e5333", "#916440"];

  for (let i = 0; i < plankCount; i++) {
    const y = i * plankH;
    ctx.fillStyle = tones[i % tones.length];
    ctx.fillRect(0, y + 1, 256, plankH - 2);

    // Subtle teak wood grain streaks
    ctx.fillStyle = "rgba(56, 34, 18, 0.14)";
    ctx.fillRect(0, y + plankH * 0.35, 256, 1.5);
    ctx.fillStyle = "rgba(218, 174, 126, 0.1)";
    ctx.fillRect(0, y + plankH * 0.68, 256, 1.2);

    // Crisp dark architectural deck caulk seam
    ctx.fillStyle = "#4b311d";
    ctx.fillRect(0, y, 256, 1.4);

    // Staggered butt joint
    const jointX = ((i * 83 + 41) % 210) + 22;
    ctx.fillRect(jointX, y, 1.4, plankH);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3.2, 2.2);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createPoolWaterRippleTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const img = ctx.createImageData(256, 256);
  const data = img.data;
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const u = (x / 256) * Math.PI * 2;
      const v = (y / 256) * Math.PI * 2;
      const w1 = Math.sin(u * 4 + Math.cos(v * 3) * 1.1);
      const w2 = Math.cos(v * 5 - Math.sin(u * 3) * 0.9);
      const w3 = Math.sin((u + v) * 6) * 0.5;
      const val = Math.round(((w1 + w2 + w3) / 5 + 0.5) * 255);
      const idx = (y * 256 + x) * 4;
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
  tex.repeat.set(2.4, 1.4);
  tex.needsUpdate = true;
  return tex;
}

// ---------------------------------------------------------------------------
// Sub-Assembly: Minimalist Luxury Poolside Sun Lounger
// ---------------------------------------------------------------------------
interface SunLoungerProps {
  position: [number, number, number];
  rotationY?: number;
  teakMat: THREE.MeshStandardMaterial;
  cushionMat: THREE.MeshStandardMaterial;
  bronzeMat: THREE.MeshStandardMaterial;
}

function SunLounger({
  position,
  rotationY = 0,
  teakMat,
  cushionMat,
  bronzeMat,
}: SunLoungerProps) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Slim architectural teak slat base */}
      <mesh position={[0, 0.12, 0]} material={teakMat} castShadow receiveShadow>
        <boxGeometry args={[0.56, 0.06, 1.38]} />
      </mesh>
      {/* Recessed dark bronze legs */}
      <mesh position={[-0.22, 0.05, -0.52]} material={bronzeMat} castShadow>
        <boxGeometry args={[0.04, 0.1, 0.04]} />
      </mesh>
      <mesh position={[0.22, 0.05, -0.52]} material={bronzeMat} castShadow>
        <boxGeometry args={[0.04, 0.1, 0.04]} />
      </mesh>
      <mesh position={[-0.22, 0.05, 0.52]} material={bronzeMat} castShadow>
        <boxGeometry args={[0.04, 0.1, 0.04]} />
      </mesh>
      <mesh position={[0.22, 0.05, 0.52]} material={bronzeMat} castShadow>
        <boxGeometry args={[0.04, 0.1, 0.04]} />
      </mesh>
      {/* Cream Sunbrella main mattress cushion */}
      <mesh position={[0, 0.185, 0.16]} material={cushionMat} castShadow receiveShadow>
        <boxGeometry args={[0.51, 0.075, 0.96]} />
      </mesh>
      {/* Angled reclined backrest cushion facing ocean (+Z) */}
      <group position={[0, 0.27, -0.44]} rotation={[0.48, 0, 0]}>
        <mesh position={[0, 0, 0]} material={teakMat} castShadow>
          <boxGeometry args={[0.53, 0.04, 0.44]} />
        </mesh>
        <mesh position={[0, 0.05, 0.01]} material={cushionMat} castShadow receiveShadow>
          <boxGeometry args={[0.49, 0.065, 0.42]} />
        </mesh>
        {/* Rolled cream headrest bolster */}
        <mesh
          position={[0, 0.11, -0.1]}
          rotation={[0, 0, Math.PI / 2]}
          material={cushionMat}
          castShadow
        >
          <cylinderGeometry args={[0.045, 0.045, 0.42, 10]} />
        </mesh>
      </group>
    </group>
  );
}

// ---------------------------------------------------------------------------
// Main Component: <VillaConceptPreview />
// Museum-Grade Luxury Tropical Mentawai Architectural Residence
// Footprint ~9.5 x 6.5 world units; Local +Z faces the ocean / surf / sunset
// ---------------------------------------------------------------------------
export function VillaConceptPreview({
  plot,
  isSunset,
  highlightOpacity = 1,
}: VillaConceptPreviewProps) {
  const rootRef = React.useRef<THREE.Group>(null);
  const poolWaterMeshRef = React.useRef<THREE.Mesh>(null);

  // Compute exact terrain pad elevation at plot center
  const baseElevation = React.useMemo(
    () => getTerrainHeight(plot.center[0], plot.center[1]),
    [plot.center]
  );

  // Spring physics state for smooth entrance animation when toggled on or switching plots
  const springRef = React.useRef({ scale: 0.02, velocity: 0 });
  React.useEffect(() => {
    springRef.current.scale = 0.02;
    springRef.current.velocity = 0;
  }, [plot.id]);

  // Create shared architectural materials & procedural textures once
  const resources = React.useMemo(() => {
    const teakDeckTex = createTeakDeckTexture();
    const poolRippleTex = createPoolWaterRippleTexture();

    const plinthStone = new THREE.MeshStandardMaterial({
      color: "#cfc5b4",
      roughness: 0.88,
      metalness: 0.03,
    });

    const travertineCap = new THREE.MeshStandardMaterial({
      color: "#e6dfd1",
      roughness: 0.72,
      metalness: 0.04,
    });

    const poolCoping = new THREE.MeshStandardMaterial({
      color: "#efe8db",
      roughness: 0.64,
      metalness: 0.05,
    });

    const basaltWeir = new THREE.MeshStandardMaterial({
      color: "#1f3238",
      roughness: 0.24,
      metalness: 0.22,
    });

    const teakDeck = new THREE.MeshStandardMaterial({
      color: teakDeckTex ? "#ffffff" : "#8c5f3c",
      map: teakDeckTex ?? undefined,
      roughness: 0.72,
      metalness: 0.04,
    });

    const teakTimber = new THREE.MeshStandardMaterial({
      color: "#835431",
      roughness: 0.66,
      metalness: 0.05,
    });

    const oakFloor = new THREE.MeshStandardMaterial({
      color: "#a77d54",
      roughness: 0.58,
      metalness: 0.05,
    });

    const limewashWall = new THREE.MeshStandardMaterial({
      color: "#f4f0e8",
      roughness: 0.84,
      metalness: 0.02,
    });

    const bronzeFrame = new THREE.MeshStandardMaterial({
      color: "#252321",
      roughness: 0.34,
      metalness: 0.72,
    });

    const roofMetal = new THREE.MeshStandardMaterial({
      color: "#272b30",
      roughness: 0.5,
      metalness: 0.48,
    });

    const roofGravel = new THREE.MeshStandardMaterial({
      color: "#bab5a9",
      roughness: 0.94,
      metalness: 0.02,
    });

    const cushionCream = new THREE.MeshStandardMaterial({
      color: "#f6f1e6",
      roughness: 0.86,
      metalness: 0.0,
    });

    const planterFoliage = new THREE.MeshStandardMaterial({
      color: "#2b6836",
      roughness: 0.82,
      metalness: 0.02,
    });

    const poolBasin = new THREE.MeshStandardMaterial({
      color: "#0e6472",
      roughness: 0.48,
      metalness: 0.06,
      emissive: new THREE.Color("#0d5d6b"),
      emissiveIntensity: 0.14,
    });

    const poolWater = new THREE.MeshStandardMaterial({
      color: "#2cd6cc",
      roughness: 0.08,
      metalness: 0.16,
      transparent: true,
      opacity: 0.86,
      bumpMap: poolRippleTex ?? undefined,
      bumpScale: 0.03,
      emissive: new THREE.Color("#18b8b2"),
      emissiveIntensity: 0.18,
    });

    const archGlass = new THREE.MeshStandardMaterial({
      color: "#8fb6c0",
      roughness: 0.08,
      metalness: 0.28,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
    });

    const balconyGlass = new THREE.MeshStandardMaterial({
      color: "#9bc2cb",
      roughness: 0.08,
      metalness: 0.22,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
    });

    const interiorCoveGlow = new THREE.MeshStandardMaterial({
      color: "#ffe4b5",
      emissive: new THREE.Color("#ffb24a"),
      emissiveIntensity: 0.45,
      roughness: 0.35,
      metalness: 0.0,
    });

    const gardenUplight = new THREE.MeshStandardMaterial({
      color: "#ffe8bc",
      emissive: new THREE.Color("#ffa43b"),
      emissiveIntensity: 0.2,
      roughness: 0.22,
      metalness: 0.0,
    });

    const opaqueList = [
      plinthStone,
      travertineCap,
      poolCoping,
      basaltWeir,
      teakDeck,
      teakTimber,
      oakFloor,
      limewashWall,
      bronzeFrame,
      roofMetal,
      roofGravel,
      cushionCream,
      planterFoliage,
      poolBasin,
      interiorCoveGlow,
      gardenUplight,
    ];

    return {
      teakDeckTex,
      poolRippleTex,
      plinthStone,
      travertineCap,
      poolCoping,
      basaltWeir,
      teakDeck,
      teakTimber,
      oakFloor,
      limewashWall,
      bronzeFrame,
      roofMetal,
      roofGravel,
      cushionCream,
      planterFoliage,
      poolBasin,
      poolWater,
      archGlass,
      balconyGlass,
      interiorCoveGlow,
      gardenUplight,
      opaqueList,
    };
  }, []);

  // Re-flag canvas textures on mount (StrictMode safe) & dispose cleanly on unmount
  React.useEffect(() => {
    if (resources.teakDeckTex) resources.teakDeckTex.needsUpdate = true;
    if (resources.poolRippleTex) resources.poolRippleTex.needsUpdate = true;

    return () => {
      resources.teakDeckTex?.dispose();
      resources.poolRippleTex?.dispose();
      for (const m of resources.opaqueList) m.dispose();
      resources.poolWater.dispose();
      resources.archGlass.dispose();
      resources.balconyGlass.dispose();
    };
  }, [resources]);

  // Synchronize sunset architectural lighting & highlightOpacity cleanly without rebuilding meshes
  React.useEffect(() => {
    const op = THREE.MathUtils.clamp(highlightOpacity, 0, 1);
    const isTranslucent = op < 0.99;

    for (const m of resources.opaqueList) {
      m.transparent = isTranslucent;
      m.opacity = op;
      m.depthWrite = !isTranslucent;
    }

    resources.archGlass.opacity = (isSunset ? 0.34 : 0.44) * op;
    resources.balconyGlass.opacity = (isSunset ? 0.3 : 0.36) * op;
    resources.poolWater.opacity = 0.86 * op;

    // Dramatic warm luxury architectural illumination during Mentawai golden hour
    resources.interiorCoveGlow.emissiveIntensity = isSunset ? 2.65 : 0.38;
    resources.gardenUplight.emissiveIntensity = isSunset ? 3.1 : 0.14;
    resources.poolBasin.emissiveIntensity = isSunset ? 0.48 : 0.12;
  }, [isSunset, highlightOpacity, resources]);

  // Smooth spring entrance animation + gentle turquoise infinity pool surface shimmer
  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);

    // 1. Damped harmonic spring entrance (target = 1.0)
    const sp = springRef.current;
    if (Math.abs(1.0 - sp.scale) > 0.0006 || Math.abs(sp.velocity) > 0.0006) {
      const stiffness = 155;
      const damping = 16.5;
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
      // Subtle vertical emergence from the sculpted terrain pad
      rootRef.current.position.y = baseElevation - (1.0 - Math.min(1.0, s)) * 0.42;
    }

    // 2. Shimmering turquoise-aqua infinity pool water micro-animation
    const t = state.clock.elapsedTime;
    if (resources.poolRippleTex) {
      resources.poolRippleTex.offset.x = (t * 0.032) % 1;
      resources.poolRippleTex.offset.y = (t * 0.021) % 1;
    }
    if (poolWaterMeshRef.current) {
      poolWaterMeshRef.current.position.y = 0.916 + Math.sin(t * 1.9) * 0.006;
    }
    const basePoolGlow = isSunset ? 0.46 : 0.16;
    resources.poolWater.emissiveIntensity = basePoolGlow + Math.sin(t * 2.4) * 0.045;
  });

  // Architectural louver & mullion layouts
  const groundMullionXs = [-3.95, -2.15, -0.35, 1.45, 3.25];
  const upperMullionXs = [-3.85, -2.4, -0.95, 0.42];
  const teakLouverPositions = [-2.55, -2.25, -1.95, -1.65, -1.35, -1.05, -0.75, -0.45, -0.15];
  const lowerRoofRibXs = [-4.2, -3.15, -2.1, -1.05, 0.0, 1.05, 2.1, 3.15, 4.1];
  const upperRoofRibXs = [-4.15, -3.2, -2.25, -1.3, -0.35, 0.6];

  // Warm garden & poolside architectural uplight coordinates
  const uplightPositions: Array<[number, number, number]> = [
    [-4.38, 0.96, 2.98],
    [-1.96, 0.96, 3.05],
    [3.68, 0.96, 3.05],
    [4.42, 0.96, 1.35],
    [-4.38, 0.96, 0.25],
    [4.28, 0.96, -2.75],
  ];

  return (
    <group
      ref={rootRef}
      name={`villa-concept-${plot.id}`}
      position={[plot.center[0], baseElevation, plot.center[1]]}
      rotation={[0, plot.villaOrientation, 0]}
    >
      {/* =====================================================================
          1. SCULPTED TRAVERTINE & FOUNDATION RETAINING PLINTH
             Plunges -2.4 units into sloped cliff/beach terrain (ZERO floating!)
             Rises to +0.86 so inland terrain never clips into living floor
         ===================================================================== */}
      <group name="foundation-plinth">
        {/* Deep bedrock-anchored limestone retaining foundation (-2.4 to +0.46) */}
        <mesh position={[0, -0.97, -0.05]} material={resources.plinthStone} castShadow receiveShadow>
          <boxGeometry args={[9.2, 2.86, 6.1]} />
        </mesh>

        {/* Architectural vertical stone retaining fins along oceanfront cliff face */}
        {[-3.6, -1.2, 1.2, 3.6].map((fx) => (
          <mesh
            key={`fin-${fx}`}
            position={[fx, -0.97, 3.03]}
            material={resources.travertineCap}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[0.24, 2.82, 0.14]} />
          </mesh>
        ))}

        {/* Sleek recessed dark anodized bronze shadow-reveal band (+0.46 to +0.60) */}
        <mesh position={[0, 0.53, -0.02]} material={resources.bronzeFrame} castShadow receiveShadow>
          <boxGeometry args={[9.32, 0.14, 6.24]} />
        </mesh>

        {/* Cantilevered honed travertine main terrace slab (+0.60 to +0.86) */}
        <mesh position={[0, 0.73, 0.0]} material={resources.travertineCap} castShadow receiveShadow>
          <boxGeometry args={[9.5, 0.26, 6.5]} />
        </mesh>

        {/* Floating travertine rear entry arrival steps (-Z inland side) */}
        <mesh position={[1.55, 0.62, -3.45]} material={resources.travertineCap} castShadow receiveShadow>
          <boxGeometry args={[2.1, 0.16, 0.48]} />
        </mesh>
        <mesh position={[1.55, 0.4, -3.76]} material={resources.travertineCap} castShadow receiveShadow>
          <boxGeometry args={[2.3, 0.16, 0.48]} />
        </mesh>
        <mesh position={[1.55, 0.18, -4.06]} material={resources.plinthStone} castShadow receiveShadow>
          <boxGeometry args={[2.5, 0.16, 0.48]} />
        </mesh>
      </group>

      {/* =====================================================================
          2. TEAK SUN DECK & CANTILEVERED INFINITY POOL (Oceanfront +Z)
         ===================================================================== */}
      <group name="deck-and-infinity-pool">
        {/* Left Sun-Lounger Teak Deck */}
        <mesh position={[-3.25, 0.895, 1.54]} material={resources.teakDeck} castShadow receiveShadow>
          <boxGeometry args={[2.76, 0.07, 3.12]} />
        </mesh>

        {/* Poolside Living-to-Pool Teak Promenade */}
        <mesh position={[0.84, 0.895, 0.48]} material={resources.teakDeck} castShadow receiveShadow>
          <boxGeometry args={[5.44, 0.07, 1.0]} />
        </mesh>

        {/* Right Sunset Promenade Teak Deck */}
        <mesh position={[4.1, 0.895, 1.54]} material={resources.teakDeck} castShadow receiveShadow>
          <boxGeometry args={[1.08, 0.07, 3.12]} />
        </mesh>

        {/* Cantilevered Infinity Pool Structural Shell (projects to Z = +3.32) */}
        <mesh position={[0.84, 0.44, 2.22]} material={resources.plinthStone} castShadow receiveShadow>
          <boxGeometry args={[5.48, 0.92, 2.26]} />
        </mesh>

        {/* Recessed Deep Sukabumi Turquoise-Stone Pool Basin */}
        <mesh position={[0.84, 0.82, 2.15]} material={resources.poolBasin} receiveShadow>
          <boxGeometry args={[5.12, 0.16, 2.04]} />
        </mesh>

        {/* Crisp Travertine Pool Coping — Back, Left, and Right Edges */}
        <mesh position={[0.84, 0.92, 1.04]} material={resources.poolCoping} castShadow receiveShadow>
          <boxGeometry args={[5.46, 0.09, 0.18]} />
        </mesh>
        <mesh position={[-1.8, 0.92, 2.18]} material={resources.poolCoping} castShadow receiveShadow>
          <boxGeometry args={[0.18, 0.09, 2.18]} />
        </mesh>
        <mesh position={[3.48, 0.92, 2.18]} material={resources.poolCoping} castShadow receiveShadow>
          <boxGeometry args={[0.18, 0.09, 2.18]} />
        </mesh>

        {/* Signature Dark Basalt Infinity Weir Overflow Lip (Oceanward +Z edge) */}
        <mesh position={[0.84, 0.9, 3.22]} material={resources.basaltWeir} castShadow receiveShadow>
          <boxGeometry args={[5.42, 0.12, 0.08]} />
        </mesh>
        {/* Sleek Wet Infinity Cascade Wall Face */}
        <mesh position={[0.84, 0.56, 3.31]} material={resources.basaltWeir} receiveShadow>
          <boxGeometry args={[5.36, 0.62, 0.05]} />
        </mesh>

        {/* Shimmering Animated Turquoise-Aqua Infinity Pool Water Surface */}
        <mesh
          ref={poolWaterMeshRef}
          position={[0.84, 0.916, 2.15]}
          rotation={[-Math.PI / 2, 0, 0]}
          material={resources.poolWater}
          receiveShadow
        >
          <planeGeometry args={[5.16, 2.12]} />
        </mesh>
      </group>

      {/* =====================================================================
          3. MAIN GROUND-FLOOR LIVING PAVILION
             Warm Oak Floor, White Limewash Feature Walls, Bronze Mullions,
             Floor-to-Ceiling Tinted Glass & Sunset Recessed Cove Illumination
         ===================================================================== */}
      <group name="ground-living-pavilion">
        {/* Warm Oak-Teak Interior Flooring */}
        <mesh position={[-0.15, 0.895, -1.28]} material={resources.oakFloor} receiveShadow>
          <boxGeometry args={[8.1, 0.07, 3.05]} />
        </mesh>

        {/* Rear White Architectural Limewash Spine Wall */}
        <mesh position={[-0.15, 1.7, -2.76]} material={resources.limewashWall} castShadow receiveShadow>
          <boxGeometry args={[8.12, 1.62, 0.22]} />
        </mesh>

        {/* Left Solid Limewash Privacy Wing Wall */}
        <mesh position={[-4.1, 1.7, -1.32]} material={resources.limewashWall} castShadow receiveShadow>
          <boxGeometry args={[0.24, 1.62, 2.94]} />
        </mesh>

        {/* Right Iconic Projecting Architectural Blade Fin Wall */}
        <mesh position={[3.8, 1.7, -1.06]} material={resources.limewashWall} castShadow receiveShadow>
          <boxGeometry args={[0.24, 1.62, 3.42]} />
        </mesh>

        {/* Interior Honed Travertine Accent Core / Feature Divider */}
        <mesh position={[0.18, 1.7, -1.78]} material={resources.travertineCap} castShadow receiveShadow>
          <boxGeometry args={[0.3, 1.6, 1.48]} />
        </mesh>

        {/* Floor-to-Ceiling Tinted Architectural Glass Facade (+Z Panoramic Opening) */}
        <mesh position={[-0.18, 1.7, 0.2]} material={resources.archGlass} receiveShadow>
          <boxGeometry args={[7.74, 1.56, 0.04]} />
        </mesh>

        {/* Dark Anodized Bronze Sliding-Door Tracks (Top & Bottom) */}
        <mesh position={[-0.18, 0.94, 0.2]} material={resources.bronzeFrame} castShadow>
          <boxGeometry args={[7.82, 0.06, 0.09]} />
        </mesh>
        <mesh position={[-0.18, 2.46, 0.2]} material={resources.bronzeFrame} castShadow>
          <boxGeometry args={[7.82, 0.07, 0.1]} />
        </mesh>

        {/* Precision Vertical Anodized Bronze Mullions */}
        {groundMullionXs.map((mx) => (
          <mesh
            key={`gm-${mx}`}
            position={[mx, 1.7, 0.21]}
            material={resources.bronzeFrame}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[0.065, 1.56, 0.1]} />
          </mesh>
        ))}

        {/* Warm Recessed Architectural Interior Ceiling & LED Cove Glow */}
        <mesh position={[-0.15, 2.44, -1.25]} material={resources.interiorCoveGlow}>
          <boxGeometry args={[7.45, 0.045, 2.55]} />
        </mesh>

        {/* Minimalist Interior Lounge Silhouette (Visible Through Glass) */}
        {/* Cream L-Shaped Sunken Lounge Sofa */}
        <mesh position={[-2.05, 1.1, -1.65]} material={resources.cushionCream} castShadow receiveShadow>
          <boxGeometry args={[2.15, 0.34, 0.72]} />
        </mesh>
        <mesh position={[-2.92, 1.1, -0.98]} material={resources.cushionCream} castShadow receiveShadow>
          <boxGeometry args={[0.65, 0.34, 0.95]} />
        </mesh>
        {/* Sculptural Low Teak Coffee Table */}
        <mesh position={[-1.92, 1.04, -0.82]} material={resources.teakTimber} castShadow receiveShadow>
          <boxGeometry args={[1.05, 0.16, 0.58]} />
        </mesh>

        {/* Dining Pavilion Teak Table & Warm Linear Pendant Bar */}
        <mesh position={[1.95, 1.18, -1.18]} material={resources.teakTimber} castShadow receiveShadow>
          <boxGeometry args={[1.65, 0.08, 0.84]} />
        </mesh>
        <mesh position={[1.95, 1.04, -1.18]} material={resources.bronzeFrame} castShadow>
          <boxGeometry args={[1.15, 0.24, 0.38]} />
        </mesh>
        <mesh position={[1.95, 2.12, -1.18]} material={resources.interiorCoveGlow}>
          <boxGeometry args={[1.3, 0.04, 0.06]} />
        </mesh>

        {/* Golden-Hour Interior Architectural Warm Point Light (non-shadow-casting for 60fps!) */}
        {isSunset && (
          <pointLight
            position={[-0.2, 2.05, -0.65]}
            color="#ffba6b"
            intensity={2.4}
            distance={11}
            decay={2}
          />
        )}
      </group>

      {/* =====================================================================
          4. SIGNATURE TROPICAL FLOATING OVERHANGING GROUND ROOF
             Rich Teak Soffit Underside + Slim Charcoal Standing-Seam Profile
         ===================================================================== */}
      <group name="ground-floating-roof">
        {/* Warm Rich Teak Wood Soffit Underside */}
        <mesh position={[-0.14, 2.555, -1.04]} material={resources.teakTimber} castShadow receiveShadow>
          <boxGeometry args={[8.98, 0.11, 4.12]} />
        </mesh>

        {/* Slim Charcoal Standing-Seam Roof Deck & Cantilevered Fascia */}
        <mesh position={[-0.14, 2.675, -1.04]} material={resources.roofMetal} castShadow receiveShadow>
          <boxGeometry args={[9.18, 0.13, 4.26]} />
        </mesh>

        {/* Architectural Standing-Seam Roof Ribs (crisp detail from aerial & orbit views) */}
        {lowerRoofRibXs.map((rx) => (
          <mesh key={`lr-${rx}`} position={[rx, 2.755, -1.04]} material={resources.roofMetal} receiveShadow>
            <boxGeometry args={[0.045, 0.04, 4.18]} />
          </mesh>
        ))}

        {/* Landscaped Architectural Roof Gravel Court on Right (+X) Wing */}
        <mesh position={[2.45, 2.755, -1.1]} material={resources.roofGravel} receiveShadow>
          <boxGeometry args={[3.45, 0.05, 3.45]} />
        </mesh>

        {/* Subtle Warm Under-Eave Accent Light Strip Over Poolside Promenade */}
        <mesh position={[-0.14, 2.495, 0.88]} material={resources.interiorCoveGlow}>
          <boxGeometry args={[8.2, 0.028, 0.06]} />
        </mesh>
      </group>

      {/* =====================================================================
          5. UPPER MASTER SUITE VOLUME (Stylishly Offset Left Wing)
             White Limewash, Louvered Teak Privacy Screens & Glass Balustrade
         ===================================================================== */}
      <group name="upper-master-suite">
        {/* Warm Oak Master Floor */}
        <mesh position={[-1.72, 2.77, -1.25]} material={resources.oakFloor} receiveShadow>
          <boxGeometry args={[4.56, 0.06, 2.86]} />
        </mesh>

        {/* Master Suite Rear White Limewash Wall */}
        <mesh position={[-1.72, 3.42, -2.62]} material={resources.limewashWall} castShadow receiveShadow>
          <boxGeometry args={[4.62, 1.32, 0.2]} />
        </mesh>

        {/* Master Suite Left White Limewash Wall */}
        <mesh position={[-3.94, 3.42, -1.24]} material={resources.limewashWall} castShadow receiveShadow>
          <boxGeometry args={[0.2, 1.32, 2.86]} />
        </mesh>

        {/* Master Suite Right Wall Returning Into Roof Terrace */}
        <mesh position={[0.48, 3.42, -1.65]} material={resources.limewashWall} castShadow receiveShadow>
          <boxGeometry args={[0.2, 1.32, 2.04]} />
        </mesh>

        {/* Signature Louvered Teak Privacy Screen Wrapping East Terrace Side */}
        {teakLouverPositions.map((lz) => (
          <mesh
            key={`louver-${lz}`}
            position={[0.64, 3.42, lz]}
            material={resources.teakTimber}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[0.05, 1.32, 0.09]} />
          </mesh>
        ))}

        {/* Master Suite Floor-to-Ceiling Oceanfront Glass Facade */}
        <mesh position={[-1.72, 3.42, 0.14]} material={resources.archGlass} receiveShadow>
          <boxGeometry args={[4.38, 1.28, 0.04]} />
        </mesh>

        {/* Upper Bronze Mullions & Slider Tracks */}
        <mesh position={[-1.72, 2.8, 0.14]} material={resources.bronzeFrame} castShadow>
          <boxGeometry args={[4.44, 0.05, 0.08]} />
        </mesh>
        <mesh position={[-1.72, 4.04, 0.14]} material={resources.bronzeFrame} castShadow>
          <boxGeometry args={[4.44, 0.06, 0.09]} />
        </mesh>
        {upperMullionXs.map((mx) => (
          <mesh key={`um-${mx}`} position={[mx, 3.42, 0.15]} material={resources.bronzeFrame} castShadow>
            <boxGeometry args={[0.055, 1.28, 0.08]} />
          </mesh>
        ))}

        {/* Master Suite Platform Bed Silhouette & Warm Ceiling Cove Glow */}
        <mesh position={[-1.95, 2.92, -1.55]} material={resources.teakTimber} castShadow>
          <boxGeometry args={[1.55, 0.18, 1.48]} />
        </mesh>
        <mesh position={[-1.95, 3.06, -1.55]} material={resources.cushionCream} castShadow receiveShadow>
          <boxGeometry args={[1.38, 0.14, 1.32]} />
        </mesh>
        <mesh position={[-1.72, 4.02, -1.25]} material={resources.interiorCoveGlow}>
          <boxGeometry args={[4.0, 0.04, 2.3]} />
        </mesh>

        {/* Upper Teak Ocean-View Balcony Deck */}
        <mesh position={[-1.72, 2.77, 0.56]} material={resources.teakDeck} castShadow receiveShadow>
          <boxGeometry args={[4.64, 0.06, 0.78]} />
        </mesh>

        {/* Frameless Tinted Glass Balcony Balustrade + Slim Anodized Bronze Handrail */}
        <mesh position={[-1.72, 3.01, 0.93]} material={resources.balconyGlass} receiveShadow>
          <boxGeometry args={[4.6, 0.42, 0.03]} />
        </mesh>
        <mesh position={[-4.02, 3.01, 0.55]} material={resources.balconyGlass} receiveShadow>
          <boxGeometry args={[0.03, 0.42, 0.78]} />
        </mesh>
        <mesh position={[0.58, 3.01, 0.55]} material={resources.balconyGlass} receiveShadow>
          <boxGeometry args={[0.03, 0.42, 0.78]} />
        </mesh>
        {/* Slim Bronze Top Cap Rail */}
        <mesh position={[-1.72, 3.23, 0.93]} material={resources.bronzeFrame} castShadow>
          <boxGeometry args={[4.66, 0.035, 0.05]} />
        </mesh>
        <mesh position={[-4.02, 3.23, 0.55]} material={resources.bronzeFrame} castShadow>
          <boxGeometry args={[0.05, 0.035, 0.8]} />
        </mesh>
        <mesh position={[0.58, 3.23, 0.55]} material={resources.bronzeFrame} castShadow>
          <boxGeometry args={[0.05, 0.035, 0.8]} />
        </mesh>

        {/* Upper Signature Tropical Floating Overhanging Roof */}
        <mesh position={[-1.72, 4.13, -1.0]} material={resources.teakTimber} castShadow receiveShadow>
          <boxGeometry args={[5.52, 0.1, 4.12]} />
        </mesh>
        <mesh position={[-1.72, 4.245, -1.0]} material={resources.roofMetal} castShadow receiveShadow>
          <boxGeometry args={[5.72, 0.125, 4.28]} />
        </mesh>
        {upperRoofRibXs.map((rx) => (
          <mesh key={`ur-${rx}`} position={[rx, 4.32, -1.0]} material={resources.roofMetal} receiveShadow>
            <boxGeometry args={[0.04, 0.035, 4.2]} />
          </mesh>
        ))}
      </group>

      {/* =====================================================================
          6. LIFESTYLE DETAILS: SUN LOUNGERS, TEAK SIDE TABLE, PLANTERS & UPLIGHTS
         ===================================================================== */}
      <group name="lifestyle-and-lighting">
        {/* Two Minimalist Cream-Cushioned Sun Loungers Overlooking Pool & Ocean */}
        <SunLounger
          position={[-3.76, 0.93, 1.92]}
          rotationY={0.04}
          teakMat={resources.teakTimber}
          cushionMat={resources.cushionCream}
          bronzeMat={resources.bronzeFrame}
        />
        <SunLounger
          position={[-2.7, 0.93, 1.92]}
          rotationY={-0.04}
          teakMat={resources.teakTimber}
          cushionMat={resources.cushionCream}
          bronzeMat={resources.bronzeFrame}
        />

        {/* Minimalist Teak Side Table & Warm Tabletop Hurricane Lantern */}
        <group position={[-3.23, 0.93, 1.88]}>
          <mesh position={[0, 0.24, 0]} material={resources.teakTimber} castShadow receiveShadow>
            <cylinderGeometry args={[0.2, 0.2, 0.04, 14]} />
          </mesh>
          <mesh position={[0, 0.12, 0]} material={resources.bronzeFrame} castShadow>
            <cylinderGeometry args={[0.03, 0.06, 0.22, 10]} />
          </mesh>
          <mesh position={[0, 0.31, 0]} material={resources.gardenUplight}>
            <cylinderGeometry args={[0.045, 0.05, 0.1, 10]} />
          </mesh>
        </group>

        {/* Integrated Tropical Architectural Stone Planter Beds */}
        {/* West Wing Planter */}
        <mesh position={[-4.34, 0.98, -1.45]} material={resources.travertineCap} castShadow receiveShadow>
          <boxGeometry args={[0.56, 0.24, 2.75]} />
        </mesh>
        {[-2.25, -1.5, -0.75].map((pz) => (
          <mesh
            key={`wplant-${pz}`}
            position={[-4.34, 1.18, pz]}
            material={resources.planterFoliage}
            castShadow
            receiveShadow
          >
            <dodecahedronGeometry args={[0.28, 1]} />
          </mesh>
        ))}

        {/* East Wing Entry Planter */}
        <mesh position={[4.24, 0.98, -1.42]} material={resources.travertineCap} castShadow receiveShadow>
          <boxGeometry args={[0.62, 0.24, 2.65]} />
        </mesh>
        {[-2.15, -1.42, -0.68].map((pz) => (
          <mesh
            key={`eplant-${pz}`}
            position={[4.24, 1.2, pz]}
            material={resources.planterFoliage}
            castShadow
            receiveShadow
          >
            <dodecahedronGeometry args={[0.3, 1]} />
          </mesh>
        ))}

        {/* Warm Architectural Poolside & Garden Uplight Spheres (Glow Vividly at Sunset!) */}
        {uplightPositions.map(([lx, ly, lz], idx) => (
          <group key={`uplight-${idx}`} position={[lx, ly, lz]}>
            {/* Low-profile bronze bollard collar */}
            <mesh position={[0, -0.02, 0]} material={resources.bronzeFrame} castShadow>
              <cylinderGeometry args={[0.075, 0.09, 0.06, 10]} />
            </mesh>
            {/* Glowing warm optical orb */}
            <mesh position={[0, 0.045, 0]} material={resources.gardenUplight}>
              <sphereGeometry args={[0.07, 10, 10]} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}

export default VillaConceptPreview;
