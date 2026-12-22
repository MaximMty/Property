"use client";

import * as React from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import {
  METERS_PER_UNIT,
  type RealTerrainField,
} from "@/lib/mentawai-v3/geo";
import {
  getV3PlotCamera,
  KARANGMAJAT_OVERVIEW_CAMERA,
  type RealMentawaiPlot,
  type V3CameraPreset,
} from "@/lib/mentawai-v3/plots";

interface V3CameraRigProps {
  selectedPlot: RealMentawaiPlot | null;
  cameraPreset: V3CameraPreset;
  autoRotate: boolean;
  transitionNonce: number;
  terrainField: RealTerrainField;
  onAltitudeChange?: (altitudeMeters: number) => void;
}

export function V3CameraRig({
  selectedPlot,
  cameraPreset,
  autoRotate,
  transitionNonce,
  terrainField,
  onAltitudeChange,
}: V3CameraRigProps) {
  const controlsRef = React.useRef<OrbitControlsImpl>(null);
  const { camera, size } = useThree();
  const isPortrait = size.width < size.height;

  const desiredPos = React.useRef(
    new THREE.Vector3(...KARANGMAJAT_OVERVIEW_CAMERA.position)
  );
  const desiredTarget = React.useRef(
    new THREE.Vector3(...KARANGMAJAT_OVERVIEW_CAMERA.target)
  );
  const isTransitioning = React.useRef(false);
  const userInteracting = React.useRef(false);
  const lastReportedAlt = React.useRef(-1);
  const altTimer = React.useRef(0);

  // Trigger smooth cinematic drone flight whenever selection or preset changes
  React.useEffect(() => {
    if (!selectedPlot || cameraPreset === "overview") {
      if (isPortrait) {
        // Pull back smoothly on narrow portrait mobile so all 7 parcels & both coasts fit cleanly
        desiredPos.current.set(-8, 700, 560);
        desiredTarget.current.set(-8, 0, 16);
      } else {
        desiredPos.current.set(...KARANGMAJAT_OVERVIEW_CAMERA.position);
        desiredTarget.current.set(...KARANGMAJAT_OVERVIEW_CAMERA.target);
      }
    } else {
      const { position, target } = getV3PlotCamera(
        selectedPlot,
        cameraPreset,
        terrainField
      );
      desiredPos.current.set(...position);
      desiredTarget.current.set(...target);
    }
    isTransitioning.current = true;
  }, [selectedPlot, cameraPreset, transitionNonce, terrainField, isPortrait]);

  // Immediately yield flight when user grabs mouse/touch to orbit or zoom manually
  React.useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;

    const handleStart = () => {
      userInteracting.current = true;
      isTransitioning.current = false;
    };
    const handleEnd = () => {
      userInteracting.current = false;
    };

    controls.addEventListener("start", handleStart);
    controls.addEventListener("end", handleEnd);
    return () => {
      controls.removeEventListener("start", handleStart);
      controls.removeEventListener("end", handleEnd);
    };
  }, []);

  useFrame((_, rawDelta) => {
    const controls = controlsRef.current;
    if (!controls) return;

    const delta = Math.min(rawDelta, 0.05);

    if (isTransitioning.current && !userInteracting.current) {
      const ease = 1 - Math.exp(-delta * 3.1);
      camera.position.lerp(desiredPos.current, ease);
      controls.target.lerp(desiredTarget.current, ease);

      const posDist = camera.position.distanceTo(desiredPos.current);
      const tgtDist = controls.target.distanceTo(desiredTarget.current);
      if (posDist < 0.35 && tgtDist < 0.25) {
        camera.position.copy(desiredPos.current);
        controls.target.copy(desiredTarget.current);
        isTransitioning.current = false;
      }
    }

    // Clamp safely above real DEM elevation and sea level
    const groundY = Math.max(
      0,
      terrainField.sampleWorldY(camera.position.x, camera.position.z)
    );
    const minSafeY = groundY + 4.5;
    if (camera.position.y < minSafeY) {
      camera.position.y = THREE.MathUtils.lerp(camera.position.y, minSafeY, 0.35);
    }

    controls.update();

    // Throttled live altitude telemetry callback (~5Hz)
    if (onAltitudeChange) {
      altTimer.current += delta;
      if (altTimer.current > 0.2) {
        altTimer.current = 0;
        const altM = Math.max(10, Math.round(camera.position.y * METERS_PER_UNIT));
        if (Math.abs(altM - lastReportedAlt.current) >= 5) {
          lastReportedAlt.current = altM;
          onAltitudeChange(altM);
        }
      }
    }
  });

  const isCloseMode = Boolean(selectedPlot && cameraPreset !== "overview");

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.065}
      rotateSpeed={0.65}
      zoomSpeed={0.9}
      panSpeed={0.75}
      autoRotate={autoRotate && !isTransitioning.current}
      autoRotateSpeed={isCloseMode ? 0.55 : 0.22}
      minDistance={isCloseMode ? 14 : 65}
      maxDistance={isCloseMode ? 220 : isPortrait ? 1150 : 680}
      minPolarAngle={0.12}
      maxPolarAngle={Math.PI / 2 - 0.06}
      target={KARANGMAJAT_OVERVIEW_CAMERA.target}
    />
  );
}
