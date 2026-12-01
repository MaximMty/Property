"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Box, Info } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useApp } from "@/components/providers/app-provider";
import { canManageProject, canUpdateTaskStatus } from "@/lib/auth/permissions";
import { ROOM_STATUS_META } from "@/lib/constants";
import type {
  ConstructionPhase,
  DailyReport,
  ModelRoomMapping,
  Profile,
  ProjectMedia,
  ProjectMember,
  ReportMedia,
  Room,
  RoomTask,
  ThreeDModel,
} from "@/types/database";
import { RoomInspectorPanel } from "@/components/viewer3d/room-inspector-panel";
import { ModelUploadDialog } from "@/components/viewer3d/model-upload-dialog";
import { MeshMappingDialog } from "@/components/viewer3d/mesh-mapping-dialog";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/empty-state";

const Property3DCanvas = dynamic(
  () =>
    import("@/components/viewer3d/property-3d-canvas").then(
      (mod) => mod.Property3DCanvas
    ),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[540px] items-center justify-center rounded-2xl border border-slate-200 bg-slate-100 text-xs font-medium text-slate-500 lg:h-[640px]">
        Initializing Three.js WebGL Viewport...
      </div>
    ),
  }
);

function ViewerContent() {
  const searchParams = useSearchParams();
  const initialRoomParam = searchParams.get("room");
  const queryClient = useQueryClient();
  const { profile, activeProject, activeProjectId, refreshProjects } = useApp();

  const [selectedRoomId, setSelectedRoomId] = React.useState<string | null>(
    initialRoomParam
  );
  const [discoveredMeshes, setDiscoveredMeshes] = React.useState<string[]>([]);

  const canManage = canManageProject(profile.role);
  const canUpdateTasks = canUpdateTaskStatus(profile.role);

  const query = useQuery({
    queryKey: ["viewer-3d", activeProjectId],
    enabled: Boolean(activeProjectId),
    queryFn: async () => {
      const supabase = createClient();
      const [
        { data: models },
        { data: rooms },
        { data: tasks },
        { data: phases },
        { data: members },
        { data: projectMedia },
        { data: reportMedia },
        { data: reports },
      ] = await Promise.all([
        supabase
          .from("three_d_models")
          .select("*")
          .eq("project_id", activeProjectId!)
          .order("is_active", { ascending: false })
          .order("created_at", { ascending: false }),
        supabase
          .from("rooms")
          .select("*")
          .eq("project_id", activeProjectId!)
          .order("sort_order", { ascending: true }),
        supabase
          .from("room_tasks")
          .select(
            `*,
            assigned_worker:profiles!room_tasks_assigned_worker_id_fkey(id, full_name, email, avatar_url),
            phase:construction_phases(id, name)`
          )
          .eq("project_id", activeProjectId!)
          .order("sort_order", { ascending: true }),
        supabase
          .from("construction_phases")
          .select("*")
          .eq("project_id", activeProjectId!)
          .order("sort_order", { ascending: true }),
        supabase
          .from("project_members")
          .select("*, profile:profiles!project_members_user_id_fkey(*)")
          .eq("project_id", activeProjectId!),
        supabase
          .from("project_media")
          .select("*")
          .eq("project_id", activeProjectId!)
          .eq("category", "photo")
          .order("created_at", { ascending: false }),
        supabase
          .from("report_media")
          .select("*")
          .eq("project_id", activeProjectId!)
          .eq("media_type", "photo")
          .order("taken_at", { ascending: false }),
        supabase
          .from("daily_reports")
          .select(
            "*, author:profiles!daily_reports_author_id_fkey(id, full_name, email, role, avatar_url)"
          )
          .eq("project_id", activeProjectId!)
          .order("report_date", { ascending: false }),
      ]);

      const activeModel = ((models as ThreeDModel[] | null) ?? [])[0] ?? null;

      let mappings: ModelRoomMapping[] = [];
      if (activeModel) {
        const { data: mappingRows } = await supabase
          .from("model_room_mappings")
          .select("*")
          .eq("model_id", activeModel.id);
        mappings = (mappingRows as ModelRoomMapping[] | null) ?? [];
      }

      return {
        activeModel,
        mappings,
        rooms: (rooms as Room[] | null) ?? [],
        tasks: (tasks as RoomTask[] | null) ?? [],
        phases: (phases as ConstructionPhase[] | null) ?? [],
        workers: ((members as ProjectMember[] | null) ?? [])
          .filter(
            (m) =>
              m.profile &&
              (m.member_role === "site_worker" || m.member_role === "project_manager")
          )
          .map((m) => m.profile as Profile),
        projectMedia: (projectMedia as ProjectMedia[] | null) ?? [],
        reportMedia: (reportMedia as ReportMedia[] | null) ?? [],
        reports: (reports as DailyReport[] | null) ?? [],
      };
    },
  });

  const handleRefresh = () => {
    queryClient.invalidateQueries({ queryKey: ["viewer-3d", activeProjectId] });
    refreshProjects();
  };

  if (!activeProject || !activeProjectId) {
    return (
      <EmptyState
        icon={<Box className="h-6 w-6" />}
        title="No Property Selected"
        description="Select a project from the top bar to inspect its interactive 3D architectural model."
      />
    );
  }

  if (query.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-[580px] w-full rounded-2xl" />
      </div>
    );
  }

  const activeModel = query.data?.activeModel ?? null;
  const mappings = query.data?.mappings ?? [];
  const rooms = query.data?.rooms ?? [];
  const tasks = query.data?.tasks ?? [];
  const phases = query.data?.phases ?? [];
  const workers = query.data?.workers ?? [];
  const projectMedia = query.data?.projectMedia ?? [];
  const reportMedia = query.data?.reportMedia ?? [];
  const reports = query.data?.reports ?? [];

  const selectedRoom = rooms.find((r) => r.id === selectedRoomId) ?? null;

  const selectedRoomPhotos = selectedRoom
    ? [
        ...reportMedia
          .filter((m) => m.room_id === selectedRoom.id)
          .map((m) => ({
            id: m.id,
            url: m.public_url,
            caption: m.caption,
            date: m.taken_at,
          })),
        ...projectMedia
          .filter((m) => m.room_id === selectedRoom.id)
          .map((m) => ({
            id: m.id,
            url: m.public_url,
            caption: m.title,
            date: m.created_at,
          })),
      ]
    : [];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="flex items-center gap-2">
            <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">
              {activeProject.name}
            </p>
            {activeModel?.is_demo && <Badge variant="demo">Demo GLB Model</Badge>}
          </div>
          <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight text-slate-900">
            Interactive 3D Property Viewer
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Orbit, zoom, and click individual rooms in 3D to inspect live progress, checklists,
            assigned workers, and site photos.
          </p>
        </div>

        {canManage && (
          <div className="flex flex-wrap items-center gap-2">
            {activeModel && (
              <MeshMappingDialog
                model={activeModel}
                discoveredMeshes={discoveredMeshes}
                rooms={rooms}
                existingMappings={mappings}
                onSaved={handleRefresh}
              />
            )}
            <ModelUploadDialog
              projectId={activeProjectId}
              currentUserId={profile.id}
              onUploaded={handleRefresh}
            />
          </div>
        )}
      </div>

      {/* Room Quick-Selector Strip */}
      {rooms.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {rooms.map((room) => {
            const meta = ROOM_STATUS_META[room.status] ?? ROOM_STATUS_META.not_started;
            const isSelected = room.id === selectedRoomId;
            return (
              <button
                key={room.id}
                type="button"
                onClick={() => setSelectedRoomId(isSelected ? null : room.id)}
                className={`inline-flex shrink-0 items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium transition-all ${
                  isSelected
                    ? "border-slate-900 bg-slate-900 text-white shadow-xs"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
                <span>{room.name}</span>
                <span className={isSelected ? "text-slate-300" : "text-slate-400"}>
                  {Math.round(Number(room.progress_percent) || 0)}%
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Main 3D Viewport + Side Inspector */}
      {!activeModel ? (
        <Card className="p-10">
          <EmptyState
            icon={<Box className="h-7 w-7" />}
            title="No 3D Property Model Uploaded Yet"
            description="Export your architectural model from Blender as a binary GLB (.glb) or GLTF (.gltf) file with named room meshes, then upload it here to enable interactive room-by-room 3D inspection."
            action={
              canManage ? (
                <ModelUploadDialog
                  projectId={activeProjectId}
                  currentUserId={profile.id}
                  onUploaded={handleRefresh}
                />
              ) : (
                <p className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                  <Info className="h-4 w-4" />
                  Your project manager will upload the 3D model shortly.
                </p>
              )
            }
          />
        </Card>
      ) : (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className={selectedRoom ? "lg:col-span-7 xl:col-span-8" : "lg:col-span-12"}>
            <Property3DCanvas
              modelUrl={activeModel.file_url}
              rooms={rooms}
              mappings={mappings}
              selectedRoomId={selectedRoomId}
              onSelectRoom={(id) => setSelectedRoomId(id)}
              onMeshesDiscovered={setDiscoveredMeshes}
            />
          </div>

          {selectedRoom && (
            <div className="lg:col-span-5 xl:col-span-4">
              <RoomInspectorPanel
                room={selectedRoom}
                tasks={tasks.filter((t) => t.room_id === selectedRoom.id)}
                phases={phases}
                workers={workers}
                photos={selectedRoomPhotos}
                reports={reports.filter((r) => r.room_id === selectedRoom.id)}
                canManage={canManage}
                canUpdateStatus={canUpdateTasks}
                currentUserId={profile.id}
                currentUserName={profile.full_name}
                onClose={() => setSelectedRoomId(null)}
                onChanged={handleRefresh}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function ViewerPage() {
  return (
    <React.Suspense
      fallback={<Skeleton className="h-[600px] w-full rounded-2xl" />}
    >
      <ViewerContent />
    </React.Suspense>
  );
}
