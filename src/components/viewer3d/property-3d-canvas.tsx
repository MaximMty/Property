"use client";

import * as React from "react";
import { Canvas, ThreeEvent } from "@react-three/fiber";
import { ContactShadows, Environment, Html, OrbitControls, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { Eye, Layers, RotateCcw } from "lucide-react";
import type { ModelRoomMapping, Room } from "@/types/database";
import { ROOM_STATUS_META } from "@/lib/constants";
import { Button } from "@/components/ui/button";

interface Property3DCanvasProps {
  modelUrl: string;
  rooms: Room[];
  mappings: ModelRoomMapping[];
  selectedRoomId: string | null;
  onSelectRoom: (roomId: string) => void;
  onMeshesDiscovered?: (meshNames: string[]) => void;
}

interface LoadedModelProps {
  modelUrl: string;
  roomByMesh: Map<string, Room>;
  selectedRoomId: string | null;
  colorMode: "status" | "architectural";
  showLabels: boolean;
  onSelectRoom: (roomId: string) => void;
  onMeshesDiscovered?: (meshNames: string[]) => void;
}

function LoadedArchitecturalModel({
  modelUrl,
  roomByMesh,
  selectedRoomId,
  colorMode,
  showLabels,
  onSelectRoom,
  onMeshesDiscovered,
}: LoadedModelProps) {
  const gltf = useGLTF(modelUrl);
  const [hoveredMesh, setHoveredMesh] = React.useState<string | null>(null);

  // Clone scene safely so materials can be tinted per-room without mutating cached GLTF
  const clonedScene = React.useMemo(() => {
    const clone = gltf.scene.clone(true);
    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        if (Array.isArray(mesh.material)) {
          mesh.material = mesh.material.map((m) => m.clone());
        } else if (mesh.material) {
          mesh.material = mesh.material.clone();
        }
        // Save original color for architectural mode
        const mat = mesh.material as THREE.MeshStandardMaterial;
        if (mat && mat.color && !mesh.userData.originalHex) {
          mesh.userData.originalHex = `#${mat.color.getHexString()}`;
        }
      }
    });
    return clone;
  }, [gltf.scene]);

  // Discover all mesh names & compute centroids for floating room labels
  const labelAnchors = React.useMemo(() => {
    const names: string[] = [];
    const anchors: Array<{ meshName: string; room: Room; position: [number, number, number] }> = [];
    const box = new THREE.Box3();
    const center = new THREE.Vector3();

    clonedScene.updateMatrixWorld(true);
    clonedScene.traverse((child) => {
      if ((child as THREE.Mesh).isMesh && child.name) {
        names.push(child.name);
        const mappedRoom = roomByMesh.get(child.name);
        if (mappedRoom) {
          box.setFromObject(child);
          box.getCenter(center);
          anchors.push({
            meshName: child.name,
            room: mappedRoom,
            position: [center.x, box.max.y + 0.55, center.z],
          });
        }
      }
    });

    return { names: Array.from(new Set(names)), anchors };
  }, [clonedScene, roomByMesh]);

  React.useEffect(() => {
    if (onMeshesDiscovered && labelAnchors.names.length > 0) {
      onMeshesDiscovered(labelAnchors.names);
    }
  }, [labelAnchors.names, onMeshesDiscovered]);

  // Apply room progress colors, hover state, and selection highlight
  React.useEffect(() => {
    clonedScene.traverse((child) => {
      if (!(child as THREE.Mesh).isMesh) return;
      const mesh = child as THREE.Mesh;
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (!mat || !mat.color) return;

      const room = roomByMesh.get(mesh.name);
      const isSelected = room && room.id === selectedRoomId;
      const isHovered = mesh.name === hoveredMesh;

      if (room && colorMode === "status") {
        const statusHex = ROOM_STATUS_META[room.status]?.hex || "#94A3B8";
        mat.color.set(statusHex);
      } else if (mesh.userData.originalHex) {
        mat.color.set(mesh.userData.originalHex);
      }

      if (mat.emissive) {
        if (isSelected) {
          mat.emissive.set("#0F172A");
          mat.emissiveIntensity = 0.35;
        } else if (isHovered && room) {
          mat.emissive.set("#334155");
          mat.emissiveIntensity = 0.22;
        } else {
          mat.emissive.set("#000000");
          mat.emissiveIntensity = 0;
        }
      }
    });
  }, [clonedScene, roomByMesh, selectedRoomId, hoveredMesh, colorMode]);

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    const meshName = e.object.name;
    const room = roomByMesh.get(meshName);
    if (room) {
      onSelectRoom(room.id);
    }
  };

  const handlePointerOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (roomByMesh.has(e.object.name)) {
      setHoveredMesh(e.object.name);
      document.body.style.cursor = "pointer";
    }
  };

  const handlePointerOut = () => {
    setHoveredMesh(null);
    document.body.style.cursor = "auto";
  };

  return (
    <group>
      <primitive
        object={clonedScene}
        onClick={handleClick}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
      />

      {showLabels &&
        labelAnchors.anchors.map(({ meshName, room, position }) => {
          const isSelected = room.id === selectedRoomId;
          const meta = ROOM_STATUS_META[room.status];
          return (
            <Html key={meshName} position={position} center distanceFactor={22}>
              <button
                type="button"
                onClick={(ev) => {
                  ev.stopPropagation();
                  onSelectRoom(room.id);
                }}
                className={`flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold shadow-md transition-all ${
                  isSelected
                    ? "scale-105 border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200/90 bg-white/95 text-slate-900 hover:bg-white"
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
                <span>{room.name}</span>
                <span className={isSelected ? "text-slate-300" : "text-slate-500"}>
                  {Math.round(Number(room.progress_percent) || 0)}%
                </span>
              </button>
            </Html>
          );
        })}
    </group>
  );
}

class ViewerErrorBoundary extends React.Component<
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
        <div className="flex h-full items-center justify-center p-8 text-center">
          <div className="max-w-sm space-y-2">
            <p className="text-sm font-semibold text-slate-900">Unable to load 3D model</p>
            <p className="text-xs text-slate-500">
              Ensure the uploaded file is a valid binary GLB or GLTF export from Blender and that
              its Storage bucket URL is accessible. ({this.state.message})
            </p>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function Property3DCanvas({
  modelUrl,
  rooms,
  mappings,
  selectedRoomId,
  onSelectRoom,
  onMeshesDiscovered,
}: Property3DCanvasProps) {
  const [colorMode, setColorMode] = React.useState<"status" | "architectural">("status");
  const [showLabels, setShowLabels] = React.useState(true);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const controlsRef = React.useRef<any>(null);

  const roomByMesh = React.useMemo(() => {
    const roomLookup = new Map(rooms.map((r) => [r.id, r]));
    const map = new Map<string, Room>();
    for (const m of mappings) {
      const r = roomLookup.get(m.room_id);
      if (r) map.set(m.mesh_name, r);
    }
    return map;
  }, [rooms, mappings]);

  const handleResetView = () => {
    if (controlsRef.current) {
      controlsRef.current.reset();
    }
  };

  return (
    <div className="relative h-[540px] w-full overflow-hidden rounded-2xl border border-slate-200/90 bg-gradient-to-b from-slate-100 to-slate-200/60 lg:h-[640px]">
      {/* Viewer Controls Overlay */}
      <div className="absolute left-3 top-3 z-10 flex flex-wrap items-center gap-2">
        <div className="flex rounded-xl border border-slate-200/80 bg-white/95 p-1 shadow-sm backdrop-blur-md">
          <button
            type="button"
            onClick={() => setColorMode("status")}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
              colorMode === "status"
                ? "bg-slate-900 text-white"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            Progress Status
          </button>
          <button
            type="button"
            onClick={() => setColorMode("architectural")}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
              colorMode === "architectural"
                ? "bg-slate-900 text-white"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Architectural
          </button>
        </div>

        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-8 bg-white/95 backdrop-blur-md"
          onClick={() => setShowLabels((v) => !v)}
        >
          <Eye className="h-3.5 w-3.5" />
          {showLabels ? "Hide Labels" : "Show Labels"}
        </Button>

        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-8 bg-white/95 backdrop-blur-md"
          onClick={handleResetView}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset View
        </Button>
      </div>

      {/* Status Legend */}
      <div className="absolute bottom-3 left-3 z-10 hidden flex-wrap items-center gap-3 rounded-xl border border-slate-200/80 bg-white/95 px-3.5 py-2 text-[11px] font-medium text-slate-700 shadow-sm backdrop-blur-md sm:flex">
        {Object.entries(ROOM_STATUS_META).map(([key, meta]) => (
          <span key={key} className="inline-flex items-center gap-1.5">
            <span className={`h-2.5 w-2.5 rounded-full ${meta.dotClass}`} />
            {meta.label}
          </span>
        ))}
      </div>

      {/* Interaction Hint */}
      <div className="absolute bottom-3 right-3 z-10 rounded-xl border border-slate-200/80 bg-white/90 px-3 py-1.5 text-[11px] text-slate-500 backdrop-blur-md">
        Drag to orbit · Scroll to zoom · Click any room to inspect
      </div>

      <ViewerErrorBoundary>
        <Canvas
          shadows
          dpr={[1, 2]}
          camera={{ position: [17, 13, 18], fov: 40, near: 0.1, far: 200 }}
        >
          <color attach="background" args={["#EEF2F6"]} />
          <ambientLight intensity={0.7} />
          <directionalLight
            position={[15, 22, 12]}
            intensity={1.25}
            castShadow
            shadow-mapSize={[1024, 1024]}
          />
          <directionalLight position={[-12, 10, -10]} intensity={0.4} />

          <React.Suspense
            fallback={
              <Html center>
                <div className="rounded-xl bg-white px-4 py-2 text-xs font-medium text-slate-700 shadow-md">
                  Loading 3D GLB model...
                </div>
              </Html>
            }
          >
            <LoadedArchitecturalModel
              modelUrl={modelUrl}
              roomByMesh={roomByMesh}
              selectedRoomId={selectedRoomId}
              colorMode={colorMode}
              showLabels={showLabels}
              onSelectRoom={onSelectRoom}
              onMeshesDiscovered={onMeshesDiscovered}
            />
            <Environment preset="city" />
          </React.Suspense>

          <ContactShadows
            position={[0, -0.36, 0]}
            opacity={0.35}
            scale={36}
            blur={2.2}
            far={15}
          />
          <gridHelper args={[36, 36, "#CBD5E1", "#E2E8F0"]} position={[0, -0.37, 0]} />

          <OrbitControls
            ref={controlsRef}
            enableDamping
            dampingFactor={0.07}
            minDistance={6}
            maxDistance={45}
            maxPolarAngle={Math.PI / 2 - 0.04}
          />
        </Canvas>
      </ViewerErrorBoundary>
    </div>
  );
}
