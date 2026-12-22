"use client";

import * as React from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import {
  getPlotCameraPosition,
  ISLAND_OVERVIEW_CAMERA,
  type CameraPreset,
  type MentawaiPlot,
} from "@/lib/mentawai/plots";
import { getTerrainHeight } from "@/lib/mentawai/terrain";

interface CameraRigProps {
  selectedPlot: MentawaiPlot | null;
  cameraPreset: CameraPreset;
  autoRotate: boolean;
  transitionNonce: number;
}

export function CameraRig({
  selectedPlot,
  cameraPreset,
  autoRotate,
  transitionNonce,
}: CameraRigProps) {
  const controlsRef = React.useRef<OrbitControlsImpl>(null);
  const { camera } = useThree();

  const desiredPos = React.useRef(new THREE.Vector3(...ISLAND_OVERVIEW_CAMERA.position));
  const desiredTarget = React.useRef(new THREE.Vector3(...ISLAND_OVERVIEW_CAMERA.target));
  const isTransitioning = React.useRef(false);
  const userInteracting = React.useRef(false);

  // Compute new flight destination whenever plot, preset, or manual reset changes
  React.useEffect(() => {
    if (!selectedPlot || cameraPreset === "overview") {
      desiredPos.current.set(...ISLAND_OVERVIEW_CAMERA.position);
      desiredTarget.current.set(...ISLAND_OVERVIEW_CAMERA.target);
    } else {
      const { position, target } = getPlotCameraPosition(selectedPlot, cameraPreset);
      desiredPos.current.set(...position);
      desiredTarget.current.set(...target);
    }
    isTransitioning.current = true;
  }, [selectedPlot, cameraPreset, transitionNonce]);

  // Immediately yield cinematic flight when the user drags, zooms, or pans manually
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
      // Smooth damped cinematic fly-in/out
      const ease = 1 - Math.exp(-delta * 3.4);
      camera.position.lerp(desiredPos.current, ease);
      controls.target.lerp(desiredTarget.current, ease);

      const posDist = camera.position.distanceTo(desiredPos.current);
      const tgtDist = controls.target.distanceTo(desiredTarget.current);
      if (posDist < 0.18 && tgtDist < 0.12) {
        camera.position.copy(desiredPos.current);
        controls.target.copy(desiredTarget.current);
        isTransitioning.current = false;
      }
    }

    // Prevent camera from ever dipping beneath the ocean or local island terrain
    const groundY = Math.max(0, getTerrainHeight(camera.position.x, camera.position.z));
    const minSafeY = groundY + 1.8;
    if (camera.position.y < minSafeY) {
      camera.position.y = THREE.MathUtils.lerp(camera.position.y, minSafeY, 0.35);
    }

    controls.update();
  });

  const isCloseMode = Boolean(selectedPlot && cameraPreset !== "overview");

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.06}
      rotateSpeed={0.68}
      zoomSpeed={0.85}
      panSpeed={0.7}
      autoRotate={autoRotate && !isTransitioning.current}
      autoRotateSpeed={isCloseMode ? 0.65 : 0.28}
      minDistance={isCloseMode ? 9 : 22}
      maxDistance={isCloseMode ? 85 : 175}
      minPolarAngle={0.14}
      maxPolarAngle={Math.PI / 2 - 0.045}
      target={ISLAND_OVERVIEW_CAMERA.target}
    />
  );
}
