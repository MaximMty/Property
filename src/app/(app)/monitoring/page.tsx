"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera as CameraIcon, Pencil, Plus, Radar, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { useApp } from "@/components/providers/app-provider";
import { canManageProject } from "@/lib/auth/permissions";
import { CAMERA_STATUS_META } from "@/lib/constants";
import type { AerialImage, Camera } from "@/types/database";
import { AerialSiteMap } from "@/components/monitoring/aerial-site-map";
import { AerialUploadDialog } from "@/components/monitoring/aerial-upload-dialog";
import { CctvPlayer } from "@/components/monitoring/cctv-player";
import { CameraConfigDialog } from "@/components/monitoring/camera-config-dialog";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState, Skeleton } from "@/components/ui/empty-state";

function MonitoringContent() {
  const searchParams = useSearchParams();
  const initialTab = searchParams.get("tab") === "cctv" ? "cctv" : "aerial";
  const queryClient = useQueryClient();
  const { profile, activeProject, activeProjectId } = useApp();

  const canManage = canManageProject(profile.role);

  const [activeTab, setActiveTab] = React.useState(initialTab);
  const [selectedCameraId, setSelectedCameraId] = React.useState<string | null>(null);
  const [placementMode, setPlacementMode] = React.useState(false);
  const [cameraDialogOpen, setCameraDialogOpen] = React.useState(false);
  const [pendingCoords, setPendingCoords] = React.useState<{ x: number; y: number } | null>(null);
  const [editingCamera, setEditingCamera] = React.useState<Camera | null>(null);

  const query = useQuery({
    queryKey: ["site-monitoring", activeProjectId],
    enabled: Boolean(activeProjectId),
    queryFn: async () => {
      const supabase = createClient();
      const [{ data: aerials }, { data: cameras }] = await Promise.all([
        supabase
          .from("aerial_images")
          .select("*")
          .eq("project_id", activeProjectId!)
          .order("is_active", { ascending: false })
          .order("captured_at", { ascending: false }),
        supabase
          .from("cameras")
          .select("*")
          .eq("project_id", activeProjectId!)
          .order("name", { ascending: true }),
      ]);

      return {
        aerialImages: (aerials as AerialImage[] | null) ?? [],
        cameras: (cameras as Camera[] | null) ?? [],
      };
    },
  });

  const handleRefresh = () => {
    queryClient.invalidateQueries({ queryKey: ["site-monitoring", activeProjectId] });
  };

  const handleDeleteCamera = async (camera: Camera) => {
    if (!confirm(`Remove camera "${camera.name}"?`)) return;
    const supabase = createClient();
    const { error } = await supabase.from("cameras").delete().eq("id", camera.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    if (selectedCameraId === camera.id) setSelectedCameraId(null);
    toast.success("Camera removed.");
    handleRefresh();
  };

  if (!activeProject || !activeProjectId) {
    return (
      <EmptyState
        icon={<Radar className="h-6 w-6" />}
        title="No Active Property Selected"
        description="Select a project to inspect overhead aerial imagery and site CCTV cameras."
      />
    );
  }

  if (query.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-[520px] w-full rounded-2xl" />
      </div>
    );
  }

  const aerialImages = query.data?.aerialImages ?? [];
  const activeAerial = aerialImages[0] ?? null;
  const cameras = query.data?.cameras ?? [];
  const selectedCamera =
    cameras.find((c) => c.id === selectedCameraId) ?? cameras[0] ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">
            {activeProject.name}
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight text-slate-900">
            Site Monitoring &amp; CCTV
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Overhead aerial site map with interactive camera markers and secure browser-compatible
            HLS/WebRTC CCTV monitoring.
          </p>
        </div>

        {canManage && (
          <div className="flex flex-wrap items-center gap-2">
            <AerialUploadDialog
              projectId={activeProjectId}
              currentUserId={profile.id}
              onUploaded={handleRefresh}
            />
            <Button
              size="sm"
              onClick={() => {
                setEditingCamera(null);
                setPendingCoords(null);
                setCameraDialogOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Add Camera
            </Button>
          </div>
        )}
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="aerial">Aerial Site Map</TabsTrigger>
          <TabsTrigger value="cctv">CCTV Monitoring ({cameras.length})</TabsTrigger>
        </TabsList>

        {/* AERIAL VIEW TAB */}
        <TabsContent value="aerial" className="space-y-6">
          {!activeAerial ? (
            <EmptyState
              icon={<Radar className="h-7 w-7" />}
              title="No Aerial Site Image Uploaded"
              description="Upload a drone photograph, overhead site image, or architectural site plan to place interactive camera markers."
              action={
                canManage ? (
                  <AerialUploadDialog
                    projectId={activeProjectId}
                    currentUserId={profile.id}
                    onUploaded={handleRefresh}
                  />
                ) : undefined
              }
            />
          ) : (
            <div className="grid gap-6 lg:grid-cols-12">
              <div className={selectedCamera ? "lg:col-span-8" : "lg:col-span-12"}>
                <AerialSiteMap
                  aerialImage={activeAerial}
                  cameras={cameras}
                  selectedCameraId={selectedCamera?.id ?? null}
                  placementMode={placementMode}
                  onTogglePlacementMode={() => setPlacementMode((v) => !v)}
                  onSelectCamera={(cam) => setSelectedCameraId(cam.id)}
                  onPlaceMarker={(coords) => {
                    setPlacementMode(false);
                    setEditingCamera(null);
                    setPendingCoords(coords);
                    setCameraDialogOpen(true);
                  }}
                  canManage={canManage}
                />
              </div>

              {selectedCamera && (
                <div className="space-y-4 lg:col-span-4">
                  <CctvPlayer camera={selectedCamera} />

                  <Card className="p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                        Site Cameras ({cameras.length})
                      </p>
                      {canManage && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 text-xs"
                          onClick={() => {
                            setEditingCamera(selectedCamera);
                            setCameraDialogOpen(true);
                          }}
                        >
                          <Pencil className="h-3 w-3" />
                          Configure Selected
                        </Button>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      {cameras.map((cam) => {
                        const meta = CAMERA_STATUS_META[cam.status];
                        const active = cam.id === selectedCamera.id;
                        return (
                          <button
                            key={cam.id}
                            type="button"
                            onClick={() => setSelectedCameraId(cam.id)}
                            className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
                              active
                                ? "border-slate-900 bg-slate-900 text-white"
                                : "border-slate-200/80 bg-white text-slate-800 hover:bg-slate-50"
                            }`}
                          >
                            <span className="truncate font-medium">{cam.name}</span>
                            <span className="inline-flex shrink-0 items-center gap-1.5">
                              <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
                              {meta.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </Card>
                </div>
              )}
            </div>
          )}
        </TabsContent>

        {/* CCTV GRID TAB */}
        <TabsContent value="cctv" className="space-y-6">
          {cameras.length === 0 ? (
            <EmptyState
              icon={<CameraIcon className="h-7 w-7" />}
              title="No CCTV Cameras Configured"
              description="Add cameras to monitor your property remotely via browser-compatible HLS or WebRTC streams."
              action={
                canManage ? (
                  <Button
                    onClick={() => {
                      setEditingCamera(null);
                      setPendingCoords(null);
                      setCameraDialogOpen(true);
                    }}
                  >
                    <Plus className="h-4 w-4" />
                    Add First Camera
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="space-y-6">
              {selectedCamera && <CctvPlayer camera={selectedCamera} />}

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {cameras.map((cam) => {
                  const meta = CAMERA_STATUS_META[cam.status];
                  const isSelected = selectedCamera?.id === cam.id;
                  return (
                    <Card
                      key={cam.id}
                      className={`p-4 transition-all ${
                        isSelected ? "ring-2 ring-slate-900" : "hover:shadow-card-hover"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedCameraId(cam.id)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="flex items-center gap-2">
                            <CameraIcon className="h-4 w-4 shrink-0 text-slate-500" />
                            <h3 className="truncate text-sm font-semibold text-slate-900">
                              {cam.name}
                            </h3>
                          </div>
                          <p className="mt-1 text-xs text-slate-500">{cam.location_label}</p>
                        </button>
                        <Badge className={`border shrink-0 ${meta.badgeClass}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
                          {meta.label}
                        </Badge>
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                        <span className="text-[11px] text-slate-500">{cam.camera_type}</span>
                        <div className="flex items-center gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs"
                            onClick={() => setSelectedCameraId(cam.id)}
                          >
                            View Feed
                          </Button>
                          {canManage && (
                            <>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7"
                                onClick={() => {
                                  setEditingCamera(cam);
                                  setCameraDialogOpen(true);
                                }}
                                title="Edit camera"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 text-rose-600 hover:bg-rose-50"
                                onClick={() => handleDeleteCamera(cam)}
                                title="Delete camera"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            </div>
          )}
        </TabsContent>
      </Tabs>

      <CameraConfigDialog
        open={cameraDialogOpen}
        onOpenChange={setCameraDialogOpen}
        projectId={activeProjectId}
        aerialImageId={activeAerial?.id ?? null}
        initialCoords={pendingCoords}
        editingCamera={editingCamera}
        onSaved={handleRefresh}
      />
    </div>
  );
}

export default function MonitoringPage() {
  return (
    <React.Suspense fallback={<Skeleton className="h-[560px] w-full rounded-2xl" />}>
      <MonitoringContent />
    </React.Suspense>
  );
}
