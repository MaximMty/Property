"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Box, HardHat } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useApp } from "@/components/providers/app-provider";
import { canManageProject, canUpdateTaskStatus } from "@/lib/auth/permissions";
import { ROOM_STATUS_META } from "@/lib/constants";
import type { ConstructionPhase, Profile, ProjectMember, Room, RoomTask } from "@/types/database";
import { CreateRoomDialog } from "@/components/construction/create-room-dialog";
import { RoomChecklist } from "@/components/construction/room-checklist";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { EmptyState, Skeleton } from "@/components/ui/empty-state";

export default function ConstructionPage() {
  const queryClient = useQueryClient();
  const { profile, activeProject, activeProjectId, refreshProjects, searchQuery } = useApp();
  const [selectedRoomId, setSelectedRoomId] = React.useState<string | null>(null);

  const canManage = canManageProject(profile.role);
  const canUpdateTasks = canUpdateTaskStatus(profile.role);

  const query = useQuery({
    queryKey: ["construction-rooms", activeProjectId],
    enabled: Boolean(activeProjectId),
    queryFn: async () => {
      const supabase = createClient();
      const [{ data: rooms }, { data: tasks }, { data: phases }, { data: members }] =
        await Promise.all([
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
        ]);

      return {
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
      };
    },
  });

  const handleRefresh = () => {
    queryClient.invalidateQueries({ queryKey: ["construction-rooms", activeProjectId] });
    refreshProjects();
  };

  if (!activeProject || !activeProjectId) {
    return (
      <EmptyState
        icon={<HardHat className="h-6 w-6" />}
        title="No Active Project Selected"
        description="Select or create a construction project to manage room-by-room checklists."
      />
    );
  }

  if (query.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <div className="grid gap-6 lg:grid-cols-12">
          <Skeleton className="h-96 lg:col-span-4" />
          <Skeleton className="h-96 lg:col-span-8" />
        </div>
      </div>
    );
  }

  const rooms = (query.data?.rooms ?? []).filter((r) =>
    !searchQuery.trim()
      ? true
      : r.name.toLowerCase().includes(searchQuery.toLowerCase())
  );
  const tasks = query.data?.tasks ?? [];
  const phases = query.data?.phases ?? [];
  const workers = query.data?.workers ?? [];

  const activeRoom = rooms.find((r) => r.id === selectedRoomId) || rooms[0] || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">
            {activeProject.name}
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight text-slate-900">
            Room Construction Checklists
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Track room-by-room tasks, worker assignments, and automatic completion percentages.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" asChild>
            <Link href="/viewer">
              <Box className="h-4 w-4" />
              Inspect in 3D
            </Link>
          </Button>
          {canManage && (
            <CreateRoomDialog
              projectId={activeProjectId}
              currentUserId={profile.id}
              onCreated={handleRefresh}
            />
          )}
        </div>
      </div>

      {rooms.length === 0 ? (
        <EmptyState
          icon={<HardHat className="h-6 w-6" />}
          title="No Rooms Defined Yet"
          description="Create rooms for this property so your team can update checklists and link them to your 3D model."
          action={
            canManage ? (
              <CreateRoomDialog
                projectId={activeProjectId}
                currentUserId={profile.id}
                onCreated={handleRefresh}
              />
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Room selector list */}
          <div className="space-y-2.5 lg:col-span-4">
            {rooms.map((room) => {
              const meta = ROOM_STATUS_META[room.status] ?? ROOM_STATUS_META.not_started;
              const isSelected = activeRoom?.id === room.id;
              const roomTasks = tasks.filter((t) => t.room_id === room.id);
              const done = roomTasks.filter((t) => t.status === "completed").length;

              return (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => setSelectedRoomId(room.id)}
                  className={`w-full rounded-2xl border p-4 text-left transition-all ${
                    isSelected
                      ? "border-slate-900 bg-slate-900 text-white shadow-card-hover"
                      : "border-slate-200/80 bg-white hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="truncate text-sm font-semibold">{room.name}</h3>
                    <span className="text-xs font-semibold">
                      {Math.round(Number(room.progress_percent) || 0)}%
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px]">
                    <span className={isSelected ? "text-slate-300" : "text-slate-500"}>
                      {done}/{roomTasks.length} tasks · {room.floor_level || "Main"}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
                      {meta.label}
                    </span>
                  </div>
                  <Progress
                    value={room.progress_percent}
                    className={`mt-2.5 h-1.5 ${isSelected ? "bg-white/20" : ""}`}
                    indicatorClassName={isSelected ? "bg-emerald-400" : undefined}
                  />
                </button>
              );
            })}
          </div>

          {/* Active room checklist */}
          <div className="lg:col-span-8">
            {activeRoom && (
              <Card className="p-5 sm:p-6">
                <RoomChecklist
                  room={activeRoom}
                  tasks={tasks.filter((t) => t.room_id === activeRoom.id)}
                  phases={phases}
                  workers={workers}
                  canManage={canManage}
                  canUpdateStatus={canUpdateTasks}
                  currentUserId={profile.id}
                  currentUserName={profile.full_name}
                  onChanged={handleRefresh}
                />
              </Card>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
