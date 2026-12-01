"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Building2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useApp } from "@/components/providers/app-provider";
import { canCreateProject } from "@/lib/auth/permissions";
import type { ActivityLog, DailyReport, Room, RoomTask } from "@/types/database";
import { StatsGrid } from "@/components/dashboard/stats-grid";
import { ProjectCard } from "@/components/dashboard/project-card";
import { ActivityFeed } from "@/components/dashboard/activity-feed";
import { ClientPortalHome } from "@/components/dashboard/client-portal-home";
import { CreateProjectDialog } from "@/components/projects/create-project-dialog";
import { EmptyState, Skeleton } from "@/components/ui/empty-state";

export default function OverviewPage() {
  const { profile, projects, activeProject, searchQuery } = useApp();

  // Client portal data query (only runs for clients)
  const clientQuery = useQuery({
    queryKey: ["client-portal", activeProject?.id],
    enabled: profile.role === "client" && Boolean(activeProject?.id),
    queryFn: async () => {
      const supabase = createClient();
      const projectId = activeProject!.id;

      const [{ data: rooms }, { data: tasks }, { data: reports }] = await Promise.all([
        supabase
          .from("rooms")
          .select("*")
          .eq("project_id", projectId)
          .order("sort_order", { ascending: true }),
        supabase
          .from("room_tasks")
          .select("*, room:rooms(name)")
          .eq("project_id", projectId)
          .neq("status", "completed")
          .order("sort_order", { ascending: true }),
        supabase
          .from("daily_reports")
          .select("*, room:rooms(id, name), author:profiles!daily_reports_author_id_fkey(id, full_name, email, role, avatar_url)")
          .eq("project_id", projectId)
          .eq("status", "approved")
          .order("report_date", { ascending: false })
          .limit(6),
      ]);

      const outstandingTasks = ((tasks as Array<RoomTask & { room?: { name: string } }> | null) ?? []).map(
        (t) => ({ ...t, room_name: t.room?.name || "General" })
      );

      return {
        rooms: (rooms as Room[] | null) ?? [],
        outstandingTasks,
        approvedReports: (reports as DailyReport[] | null) ?? [],
      };
    },
  });

  // Internal management dashboard query (runs for super_admin, project_manager, site_worker)
  const internalQuery = useQuery({
    queryKey: ["internal-overview", projects.map((p) => p.id).join(",")],
    enabled: profile.role !== "client",
    queryFn: async () => {
      const supabase = createClient();
      const [{ data: activities }, { data: workers }] = await Promise.all([
        supabase
          .from("activity_logs")
          .select(
            "*, actor:profiles!activity_logs_actor_id_fkey(id, full_name, avatar_url, role), project:projects(id, name)"
          )
          .order("created_at", { ascending: false })
          .limit(12),
        supabase
          .from("project_members")
          .select("user_id")
          .eq("member_role", "site_worker"),
      ]);

      const uniqueWorkers = new Set((workers ?? []).map((w) => w.user_id));

      return {
        activities: (activities as ActivityLog[] | null) ?? [],
        workerCount: uniqueWorkers.size,
      };
    },
  });

  if (profile.role === "client") {
    if (clientQuery.isLoading) {
      return (
        <div className="space-y-6">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-80 w-full rounded-2xl" />
        </div>
      );
    }

    return (
      <ClientPortalHome
        profile={profile}
        project={activeProject}
        rooms={clientQuery.data?.rooms ?? []}
        outstandingTasks={clientQuery.data?.outstandingTasks ?? []}
        approvedReports={clientQuery.data?.approvedReports ?? []}
      />
    );
  }

  const filteredProjects = projects.filter((p) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      p.name.toLowerCase().includes(q) ||
      p.location.toLowerCase().includes(q) ||
      (p.client?.full_name || "").toLowerCase().includes(q)
    );
  });

  const totalActive = projects.filter((p) => p.status !== "completed").length;
  const underConstruction = projects.filter(
    (p) => p.status === "under_construction"
  ).length;
  const delayedProjects = projects.filter((p) => p.status === "delayed").length;
  const averageCompletion =
    projects.length > 0
      ? projects.reduce((sum, p) => sum + (Number(p.progress_percent) || 0), 0) /
        projects.length
      : 0;

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">
            Construction Portfolio
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            Overview
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Monitor live progress, construction phases, site crews, and client milestones across
            your developments.
          </p>
        </div>

        {canCreateProject(profile.role) && <CreateProjectDialog />}
      </div>

      <StatsGrid
        totalActive={totalActive}
        underConstruction={underConstruction}
        averageCompletion={averageCompletion}
        delayedProjects={delayedProjects}
        totalWorkers={internalQuery.data?.workerCount ?? 0}
      />

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Active Developments ({filteredProjects.length})
            </h2>
          </div>

          {filteredProjects.length === 0 ? (
            <EmptyState
              icon={<Building2 className="h-6 w-6" />}
              title="No construction projects yet"
              description="Create your first villa or property development project to start tracking rooms, checklists, 3D models, and daily reports."
              action={canCreateProject(profile.role) ? <CreateProjectDialog /> : undefined}
            />
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              {filteredProjects.map((project) => (
                <ProjectCard key={project.id} project={project} />
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-4">
          <ActivityFeed activities={internalQuery.data?.activities ?? []} />
        </div>
      </div>
    </div>
  );
}
