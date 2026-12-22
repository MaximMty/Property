"use client";

import * as React from "react";
import * as THREE from "three";
import { Canvas } from "@react-three/fiber";
import { Environment, Sky } from "@react-three/drei";
import type { PlotDetailPatch, RealTerrainField } from "@/lib/mentawai-v3/geo";
import {
  KARANGMAJAT_OVERVIEW_CAMERA,
  KARANGMAJAT_SURF_BREAKS,
  V3_LIGHTING_PRESETS,
  type RealMentawaiPlot,
  type V3CameraPreset,
  type V3PlotStatus,
  type V3TimeOfDay,
} from "@/lib/mentawai-v3/plots";
import { RealIslandTerrain } from "./real-island-terrain";
import { RealPlotOverlays } from "./real-plot-overlays";
import { RealVillaPreview } from "./real-villa-preview";
import { V3CameraRig } from "./v3-camera-rig";

export interface V3SceneProps {
  plots: RealMentawaiPlot[];
  selectedPlot: RealMentawaiPlot | null;
  hoveredPlotId: string | null;
  statusFilter: V3PlotStatus | "all";
  timeOfDay: V3TimeOfDay;
  cameraPreset: V3CameraPreset;
  autoRotate: boolean;
  showVillaConcept: boolean;
  showSurfBreaks: boolean;
  transitionNonce: number;
  satelliteTexture: THREE.Texture | null;
  maskTexture: THREE.DataTexture | null;
  terrainField: RealTerrainField;
  terrainVersion: number;
  detailPatch: PlotDetailPatch | null;
  onHoverPlot: (plotId: string | null) => void;
  onSelectPlot: (plotId: string) => void;
  onAltitudeChange: (altitudeMeters: number) => void;
  onCanvasReady?: () => void;
}

class V3SceneErrorBoundary extends React.Component<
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
        <div className="flex h-full w-full items-center justify-center bg-[#0B171D] p-8 text-center text-[#F8F6F1]">
          <div className="max-w-md space-y-3">
            <p className="font-display text-lg font-semibold">
              WebGL 3D Viewport Unavailable
            </p>
            <p className="text-xs leading-relaxed text-slate-300">
              Your browser could not initialize the real-time 3D satellite scene for Pulau
              Karangmajat. Please enable hardware acceleration or use a modern desktop browser. (
              {this.state.message})
            </p>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function V3Scene({
  plots,
  selectedPlot,
  hoveredPlotId,
  statusFilter,
  timeOfDay,
  cameraPreset,
  autoRotate,
  showVillaConcept,
  showSurfBreaks,
  transitionNonce,
  satelliteTexture,
  maskTexture,
  terrainField,
  terrainVersion,
  detailPatch,
  onHoverPlot,
  onSelectPlot,
  onAltitudeChange,
  onCanvasReady,
}: V3SceneProps) {
  const lighting = V3_LIGHTING_PRESETS[timeOfDay];
  const isSunset = timeOfDay === "sunset";

  const shouldRenderSelectedVilla = Boolean(
    selectedPlot && showVillaConcept && terrainVersion > 0
  );

  return (
    <V3SceneErrorBoundary>
      <div className="relative h-full w-full select-none">
        <Canvas
          shadows="percentage"
          dpr={[1, 2]}
          gl={{
            antialias: true,
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: lighting.exposure,
            powerPreference: "high-performance",
          }}
          camera={{
            position: KARANGMAJAT_OVERVIEW_CAMERA.position,
            fov: 40,
            near: 0.6,
            far: 4200,
          }}
          onCreated={() => {
            onCanvasReady?.();
          }}
        >
          <color attach="background" args={[lighting.fogColor]} />
          <fog
            attach="fog"
            args={[lighting.fogColor, lighting.fogNear, lighting.fogFar]}
          />

          {/* Real Equatorial Mentawai Physical Sky */}
          <Sky
            distance={450000}
            sunPosition={lighting.sunPosition}
            turbidity={lighting.skyTurbidity}
            rayleigh={lighting.skyRayleigh}
            mieCoefficient={lighting.skyMieCoefficient}
            mieDirectionalG={lighting.skyMieDirectionalG}
          />

          {/* Physically Balanced Sun + Sky Hemisphere + IBL Reflections */}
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
            shadow-camera-left={-220}
            shadow-camera-right={220}
            shadow-camera-top={220}
            shadow-camera-bottom={-220}
            shadow-camera-near={20}
            shadow-camera-far={1200}
            shadow-bias={-0.001}
            shadow-normalBias={0.14}
          />
          <directionalLight
            position={[
              -lighting.sunPosition[0] * 0.45,
              140,
              -lighting.sunPosition[2] * 0.45,
            ]}
            color={isSunset ? "#7EA0D4" : "#C5E8FF"}
            intensity={0.4}
          />

          <React.Suspense fallback={null}>
            <Environment preset={lighting.envPreset} environmentIntensity={0.48} />
          </React.Suspense>

          {/* Real Satellite Pulau Karangmajat 3D Terrain + Endless Optical Indian Ocean */}
          <RealIslandTerrain
            satelliteTexture={satelliteTexture}
            maskTexture={maskTexture}
            terrainField={terrainField}
            detailPatch={detailPatch}
            lighting={lighting}
            terrainVersion={terrainVersion}
          />

          {/* Quiet Editorial Architectural Survey Parcels + Mentawai Surf Break Markers */}
          <RealPlotOverlays
            plots={plots}
            surfBreaks={KARANGMAJAT_SURF_BREAKS}
            terrainField={terrainField}
            terrainVersion={terrainVersion}
            selectedPlotId={selectedPlot?.id ?? null}
            hoveredPlotId={hoveredPlotId}
            statusFilter={statusFilter}
            showSurfBreaks={showSurfBreaks}
            onHoverPlot={onHoverPlot}
            onSelectPlot={onSelectPlot}
          />

          {/* Optional True-Scale Villa Concept (Strictly On-Demand — Land-First Default OFF) */}
          {shouldRenderSelectedVilla && selectedPlot && (
            <RealVillaPreview
              plot={selectedPlot}
              terrainField={terrainField}
              terrainVersion={terrainVersion}
              isSunset={isSunset}
            />
          )}

          {/* Cinematic Drone Fly-In & Free 360° Orbit Controller */}
          <V3CameraRig
            selectedPlot={selectedPlot}
            cameraPreset={cameraPreset}
            autoRotate={autoRotate}
            transitionNonce={transitionNonce}
            terrainField={terrainField}
            onAltitudeChange={onAltitudeChange}
          />
        </Canvas>
      </div>
    </V3SceneErrorBoundary>
  );
}
