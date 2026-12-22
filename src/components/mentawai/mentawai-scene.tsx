"use client";

import * as React from "react";
import * as THREE from "three";
import { Canvas } from "@react-three/fiber";
import { Environment, Sky } from "@react-three/drei";
import {
  ISLAND_OVERVIEW_CAMERA,
  TIME_OF_DAY_CONFIGS,
  type CameraPreset,
  type MentawaiPlot,
  type PlotStatus,
  type TimeOfDay,
} from "@/lib/mentawai/plots";
import { IslandEnvironment } from "./island-environment";
import { IslandVegetation } from "./island-vegetation";
import { PlotOverlays } from "./plot-overlays";
import { VillaConceptPreview } from "./villa-concept-preview";
import { CameraRig } from "./camera-rig";

export interface MentawaiSceneProps {
  plots: MentawaiPlot[];
  selectedPlot: MentawaiPlot | null;
  hoveredPlotId: string | null;
  statusFilter: PlotStatus | "all";
  timeOfDay: TimeOfDay;
  cameraPreset: CameraPreset;
  autoRotate: boolean;
  showVillaConcept: boolean;
  transitionNonce: number;
  onHoverPlot: (plotId: string | null) => void;
  onSelectPlot: (plotId: string) => void;
  onReady?: () => void;
}

class SceneErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full w-full items-center justify-center bg-slate-950 p-8 text-center text-white">
          <div className="max-w-md space-y-3">
            <p className="font-display text-lg font-semibold">
              WebGL 3D Viewport Unavailable
            </p>
            <p className="text-xs leading-relaxed text-slate-300">
              Your browser or GPU could not initialize the interactive 3D Mentawai scene.
              Please enable hardware acceleration or try a modern browser. ({this.state.message})
            </p>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function MentawaiScene({
  plots,
  selectedPlot,
  hoveredPlotId,
  statusFilter,
  timeOfDay,
  cameraPreset,
  autoRotate,
  showVillaConcept,
  transitionNonce,
  onHoverPlot,
  onSelectPlot,
  onReady,
}: MentawaiSceneProps) {
  const lighting = TIME_OF_DAY_CONFIGS[timeOfDay];
  const isSunset = timeOfDay === "sunset";

  // Sold showcase plot M-07 always demonstrates a live BuildView villa on the island
  const soldShowcasePlot = React.useMemo(
    () => plots.find((p) => p.status === "sold") ?? null,
    [plots]
  );

  // Selected plot shows villa concept when user enables preview (avoid double-render on M-07)
  const shouldRenderSelectedVilla = Boolean(
    selectedPlot &&
      showVillaConcept &&
      selectedPlot.id !== soldShowcasePlot?.id
  );

  const shouldRenderSoldVilla = Boolean(
    soldShowcasePlot &&
      (selectedPlot?.id !== soldShowcasePlot.id || showVillaConcept)
  );

  return (
    <SceneErrorBoundary>
      <div className="relative h-full w-full select-none">
        <Canvas
          shadows="percentage"
          dpr={[1, 2]}
          gl={{
            antialias: true,
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: isSunset ? 1.06 : 1.0,
            powerPreference: "high-performance",
          }}
          camera={{
            position: ISLAND_OVERVIEW_CAMERA.position,
            fov: 42,
            near: 0.4,
            far: 950,
          }}
          onCreated={() => {
            onReady?.();
          }}
        >
          <color attach="background" args={[lighting.fogColor]} />
          <fog attach="fog" args={[lighting.fogColor, lighting.fogNear, lighting.fogFar]} />

          {/* Physical Atmospheric Tropical Sky */}
          <Sky
            distance={450000}
            sunPosition={lighting.sunPosition}
            turbidity={lighting.skyTurbidity}
            rayleigh={lighting.skyRayleigh}
            mieCoefficient={lighting.skyMieCoefficient}
            mieDirectionalG={lighting.skyMieDirectionalG}
          />

          {/* Balanced Sun + Sky Hemisphere + Subtle IBL Reflections */}
          <ambientLight intensity={lighting.ambientIntensity} />
          <hemisphereLight
            args={[lighting.hemiSky, lighting.hemiGround, lighting.hemiIntensity]}
          />
          <directionalLight
            position={lighting.sunPosition}
            color={lighting.sunColor}
            intensity={lighting.sunIntensity}
            castShadow
            shadow-mapSize={[2048, 2048]}
            shadow-camera-left={-82}
            shadow-camera-right={82}
            shadow-camera-top={82}
            shadow-camera-bottom={-82}
            shadow-camera-near={10}
            shadow-camera-far={340}
            shadow-bias={-0.0014}
            shadow-normalBias={0.18}
          />

          {/* Subtle cool Indian Ocean sky bounce fill from opposite azimuth */}
          <directionalLight
            position={[-lighting.sunPosition[0] * 0.5, 42, -lighting.sunPosition[2] * 0.5]}
            color={isSunset ? "#6B8EC4" : "#B8E4FF"}
            intensity={0.38}
          />

          <React.Suspense fallback={null}>
            <Environment preset={lighting.envPreset} environmentIntensity={0.45} />
          </React.Suspense>

          {/* Sculpted Mentawai Island, Custom GLSL Tropical Ocean, Jetty, Boats & Clouds */}
          <IslandEnvironment lighting={lighting} />

          {/* 933 Instanced Coconut Palms, Rainforest Canopy & Coastal Limestone Boulders */}
          <IslandVegetation />

          {/* Interactive Terrain-Conforming Land Plots */}
          <PlotOverlays
            plots={plots}
            selectedPlotId={selectedPlot?.id ?? null}
            hoveredPlotId={hoveredPlotId}
            statusFilter={statusFilter}
            onHoverPlot={onHoverPlot}
            onSelectPlot={onSelectPlot}
          />

          {/* Active BuildView Showcase Villa on Sold Plot M-07 */}
          {shouldRenderSoldVilla && soldShowcasePlot && (
            <VillaConceptPreview plot={soldShowcasePlot} isSunset={isSunset} />
          )}

          {/* Optional Architectural Villa Concept on Selected Plot */}
          {shouldRenderSelectedVilla && selectedPlot && (
            <VillaConceptPreview plot={selectedPlot} isSunset={isSunset} />
          )}

          {/* Cinematic Damped Camera Fly-In & 360° Orbit Controller */}
          <CameraRig
            selectedPlot={selectedPlot}
            cameraPreset={cameraPreset}
            autoRotate={autoRotate}
            transitionNonce={transitionNonce}
          />
        </Canvas>
      </div>
    </SceneErrorBoundary>
  );
}
