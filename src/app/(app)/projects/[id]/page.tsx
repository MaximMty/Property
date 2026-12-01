"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Box,
  Calendar,
  MapPin,
  Radar,
  User,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useApp } from "@/components/providers/app-provider";
import { canManageProject, canUpdateTaskStatus } from "@/lib/auth/permissions";
import { PROJECT_STATUS_META, ROOM_STATUS_META } from "@/lib/constants";
import { formatDate } from "@/lib/utils";
import type {
  ActivityLog,
  ConstructionPhase,
  Profile,
  Project,
  ProjectMember,
  Room,
  RoomTask,
} from "@/types/database";
import { PhaseManager } from "@/components/projects/phase-manager";
import { MemberManager } from "@/components/projects/member-manager";
import { CreateRoomDialog } from "@/components/construction/create-room-dialog";
import { RoomChecklist } from "@/components/construction/room-checklist";
import { ActivityFeed } from "@/components/dashboard/activity-feed";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/empty-state";

export default function ProjectDetailPage() {
  const params = useParams<{ id: string }>();
  const projectId = params.id;
  const queryClient = useQueryClient();
  const { profile, setActiveProjectId, refreshProjects } = useApp();
  const [selectedRoomId, setSelectedRoomId] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (projectId) setActiveProjectId(projectId);
  }, [projectId, setActiveProjectId]);

  const canManage = canManageProject(profile.role);
  const canUpdateTasks = canUpdateTaskStatus(profile.role);

  const detailQuery = useQuery({
    queryKey: ["project-detail", projectId],
    queryFn: async () => {
      const supabase = createClient();
      const [
        { data: project, error: projErr },
        { data: phases },
        { data: rooms },
        { data: tasks },
        { data: members },
        { data: allUsers },
        { data: activities },
      ] = await Promise.all([
        supabase
          .from("projects")
          .select(
            `*,
            client:profiles!projects_client_id_fkey(id, full_name, email, avatar_url),
            project_manager:profiles!projects_project_manager_id_fkey(id, full_name, email, avatar_url)`
          )
          .eq("id", projectId)
          .single(),
        supabase
          .from("construction_phases")
          .select("*")
          .eq("project_id", projectId)
          .order("sort_order", { ascending: true }),
        supabase
          .from("rooms")
          .select("*")
          .eq("project_id", projectId)
          .order("sort_order", { ascending: true }),
        supabase
          .from("room_tasks")
          .select(
            `*,
            assigned_worker:profiles!room_tasks_assigned_worker_id_fkey(id, full_name, email, avatar_url),
            phase:construction_phases(id, name)`
          )
          .eq("project_id", projectId)
          .order("sort_order", { ascending: true }),
        supabase
          .from("project_members")
          .select("*, profile:profiles!project_members_user_id_fkey(*)")
          .eq("project_id", projectId),
        canManage
          ? supabase.from("profiles").select("*").order("full_name", { ascending: true })
          : Promise.resolve({ data: [] }),
        supabase
          .from("activity_logs")
          .select(
            "*, actor:profiles!activity_logs_actor_id_fkey(id, full_name, avatar_url, role)"
          )
          .eq("project_id", projectId)
          .order("created_at", { ascending: false })
          .limit(20),
      ]);

      if (projErr) throw projErr;

      return {
        project: project as Project,
        phases: (phases as ConstructionPhase[] | null) ?? [],
        rooms: (rooms as Room[] | null) ?? [],
        tasks: (tasks as RoomTask[] | null) ?? [],
        members: (members as ProjectMember[] | null) ?? [],
        allUsers: (allUsers as Profile[] | null) ?? [],
        activities: (activities as ActivityLog[] | null) ?? [],
      };
    },
  });

  const handleRefresh = () => {
    queryClient.invalidateQueries({ queryKey: ["project-detail", projectId] });
    refreshProjects();
  };

  if (detailQuery.isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-56 w-full rounded-2xl" />
        <Skeleton className="h-96 w-full rounded-2xl" />
      </div>
    );
  }

  if (detailQuery.isError || !detailQuery.data?.project) {
    return (
      <Card className="p-10 text-center">
        <p className="text-sm font-semibold text-slate-900">Project not found or access denied</p>
        <p className="mt-1 text-xs text-slate-500">
          You may only view projects explicitly assigned to your BuildView account.
        </p>
        <Button asChild className="mt-4" variant="outline">
          <Link href="/overview">Back to Overview</Link>
        </Button>
      </Card>
    );
  }

  const { project, phases, rooms, tasks, members, allUsers, activities } = detailQuery.data;
  const statusMeta = PROJECT_STATUS_META[project.status] ?? PROJECT_STATUS_META.planning;
  const progress = Math.round(Number(project.progress_percent) || 0);
  const activeRoom = rooms.find((r) => r.id === selectedRoomId) || rooms[0] || null;
  const workers = members
    .filter((m) => m.profile && (m.member_role === "site_worker" || m.member_role === "project_manager"))
    .map((m) => m.profile!);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <Link
          href="/projects"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          All Projects
        </Link>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" asChild>
            <Link href="/monitoring">
              <Radar className="h-3.5 w-3.5" />
              Site Monitoring
            </Link>
          </Button>
          <Button size="sm" asChild>
            <Link href="/viewer">
              <Box className="h-3.5 w-3.5" />
              Open 3D Viewer
            </Link>
          </Button>
        </div>
      </div>

      {/* Project Hero Banner */}
      <Card className="overflow-hidden">
        <div className="grid lg:grid-cols-12">
          <div className="relative min-h-[200px] lg:col-span-5 bg-slate-900">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={
                project.cover_image_url ||
                "https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&w=1400&q=85"
              }
              alt={project.name}
              className="h-full w-full object-cover"
            />
            <div className="absolute left-4 top-4 flex items-center gap-1.5">
              <Badge className={`border ${statusMeta.badgeClass} backdrop-blur-sm`}>
                <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`} />
                {statusMeta.label}
              </Badge>
              {project.is_demo && <Badge variant="demo">Demo Data</Badge>}
            </div>
          </div>

          <div className="flex flex-col justify-between p-6 lg:col-span-7">
            <div className="space-y-3">
              <div>
                <h1 className="font-display text-2xl font-semibold text-slate-900">
                  {project.name}
                </h1>
                <p className="mt-1 text-sm text-slate-500">{project.description}</p>
              </div>

              <div className="grid gap-3 pt-1 text-xs text-slate-600 sm:grid-cols-3">
                <div className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" />
                  <span className="truncate">{project.location}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <User className="h-3.5 w-3.5 text-slate-400" />
                  <span className="truncate">
                    Client: <strong>{project.client?.full_name || "Unassigned"}</strong>
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-slate-400" />
                  <span>Target: {formatDate(project.expected_completion_date)}</span>
                </div>
              </div>
            </div>

            <div className="mt-5 space-y-2 border-t border-slate-100 pt-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-500">
                  Overall Completion · Current Phase:{" "}
                  <strong className="text-slate-900">
                    {project.current_phase_name || "Planning"}
                  </strong>
                </span>
                <span className="font-display text-base font-semibold text-slate-900">
                  {progress}%
                </span>
              </div>
              <Progress value={progress} className="h-2.5" />
            </div>
          </div>
        </div>
      </Card>

      {/* Project Workspace Tabs */}
      <Tabs defaultValue="phases">
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="phases">Phases ({phases.length})</TabsTrigger>
          <TabsTrigger value="rooms">Rooms &amp; Checklists ({rooms.length})</TabsTrigger>
          <TabsTrigger value="team">Team &amp; Access ({members.length})</TabsTrigger>
          <TabsTrigger value="activity">Activity ({activities.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="phases">
          <PhaseManager
            projectId={projectId}
            phases={phases}
            canManage={canManage}
            onChanged={handleRefresh}
          />
        </TabsContent>

        <TabsContent value="rooms" className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Room-by-Room Checklists
              </h2>
              <p className="text-xs text-slate-500">
                Progress updates automatically when checklist items are marked completed.
              </p>
            </div>
            {canManage && (
              <CreateRoomDialog
                projectId={projectId}
                currentUserId={profile.id}
                onCreated={handleRefresh}
              />
            )}
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-2 lg:col-span-4">
              {rooms.map((room) => {
                const meta = ROOM_STATUS_META[room.status];
                const isSelected = activeRoom?.id === room.id;
                return (
                  <button
                    key={room.id}
                    type="button"
                    onClick={() => setSelectedRoomId(room.id)}
                    className={`w-full rounded-xl border p-3.5 text-left transition-all ${
                      isSelected
                        ? "border-slate-900 bg-slate-900 text-white shadow-sm"
                        : "border-slate-200/80 bg-white hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-semibold">{room.name}</span>
                      <span className="text-xs font-semibold">
                        {Math.round(Number(room.progress_percent) || 0)}%
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px]">
                      <span className={isSelected ? "text-slate-300" : "text-slate-500"}>
                        {room.floor_level || "Main"}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
                        {meta.label}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="lg:col-span-8">
              {activeRoom ? (
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle>{activeRoom.name} Checklist</CardTitle>
                  </CardHeader>
                  <CardContent>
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
                  </CardContent>
                </Card>
              ) : (
                <Card className="p-10 text-center text-xs text-slate-500">
                  Add rooms to begin tracking room-level construction checklists.
                </Card>
              )}
            </div>
          </div>
        </TabsContent>

        <TabsContent value="team">
          <MemberManager
            projectId={projectId}
            members={members}
            allUsers={allUsers}
            canManage={canManage}
            currentUserId={profile.id}
            onChanged={handleRefresh}
          />
        </TabsContent>

        <TabsContent value="activity">
          <ActivityFeed activities={activities} title="Project Activity Log" />
        </TabsContent>
      </Tabs>
    </div>
  );
}
