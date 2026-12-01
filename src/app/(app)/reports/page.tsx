"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ClipboardCheck, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useApp } from "@/components/providers/app-provider";
import {
  canApproveDailyReport,
  canSubmitDailyReport,
} from "@/lib/auth/permissions";
import type {
  ConstructionPhase,
  DailyReport,
  ProjectMedia,
  Room,
} from "@/types/database";
import { DailyReportForm } from "@/components/reports/daily-report-form";
import { ReportFeed } from "@/components/reports/report-feed";
import {
  PhotoTimeline,
  type TimelinePhotoItem,
} from "@/components/reports/photo-timeline";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState, Skeleton } from "@/components/ui/empty-state";

export default function ReportsPage() {
  const queryClient = useQueryClient();
  const { profile, activeProject, activeProjectId, searchQuery } = useApp();
  const [lightboxImage, setLightboxImage] = React.useState<{
    url: string;
    caption?: string | null;
  } | null>(null);

  const canSubmit = canSubmitDailyReport(profile.role);
  const canApprove = canApproveDailyReport(profile.role);

  const query = useQuery({
    queryKey: ["daily-reports-and-media", activeProjectId],
    enabled: Boolean(activeProjectId),
    queryFn: async () => {
      const supabase = createClient();
      const [{ data: reports }, { data: phases }, { data: rooms }, { data: projectPhotos }] =
        await Promise.all([
          supabase
            .from("daily_reports")
            .select(
              `*,
              author:profiles!daily_reports_author_id_fkey(id, full_name, email, role, avatar_url),
              phase:construction_phases(id, name),
              room:rooms(id, name),
              report_media(*, room:rooms(id, name), phase:construction_phases(id, name), uploader:profiles!report_media_uploader_id_fkey(id, full_name))`
            )
            .eq("project_id", activeProjectId!)
            .order("report_date", { ascending: false })
            .order("created_at", { ascending: false }),
          supabase
            .from("construction_phases")
            .select("*")
            .eq("project_id", activeProjectId!)
            .order("sort_order", { ascending: true }),
          supabase
            .from("rooms")
            .select("*")
            .eq("project_id", activeProjectId!)
            .order("sort_order", { ascending: true }),
          supabase
            .from("project_media")
            .select(
              `*,
              room:rooms(id, name),
              phase:construction_phases(id, name),
              uploader:profiles!project_media_uploader_id_fkey(id, full_name)`
            )
            .eq("project_id", activeProjectId!)
            .eq("category", "photo")
            .order("created_at", { ascending: false }),
        ]);

      return {
        reports: (reports as DailyReport[] | null) ?? [],
        phases: (phases as ConstructionPhase[] | null) ?? [],
        rooms: (rooms as Room[] | null) ?? [],
        projectPhotos: (projectPhotos as ProjectMedia[] | null) ?? [],
      };
    },
  });

  const handleRefresh = () => {
    queryClient.invalidateQueries({
      queryKey: ["daily-reports-and-media", activeProjectId],
    });
  };

  if (!activeProject || !activeProjectId) {
    return (
      <EmptyState
        icon={<ClipboardCheck className="h-6 w-6" />}
        title="No Active Project Selected"
        description="Select a project to view daily construction reports and the visual photo timeline."
      />
    );
  }

  if (query.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-96 w-full rounded-2xl" />
      </div>
    );
  }

  const allReports = query.data?.reports ?? [];
  const filteredReports = allReports.filter((r) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      r.work_completed.toLowerCase().includes(q) ||
      (r.room?.name || "").toLowerCase().includes(q) ||
      (r.author?.full_name || "").toLowerCase().includes(q)
    );
  });

  // Combine report photos + project photos for the Visual Construction Timeline
  const timelinePhotos: TimelinePhotoItem[] = [];
  for (const r of allReports) {
    for (const m of r.report_media || []) {
      if (m.media_type !== "photo") continue;
      timelinePhotos.push({
        id: m.id,
        url: m.public_url,
        caption: m.caption || r.room?.name || "Daily Report Photo",
        date: m.taken_at || r.report_date,
        roomName: m.room?.name || r.room?.name || "Site Exterior",
        phaseName: m.phase?.name || r.phase?.name || "General Construction",
        workerName: m.uploader?.full_name || r.author?.full_name || "Site Team",
        isBefore: m.is_before_photo,
        isAfter: m.is_after_photo,
        isDemo: m.is_demo,
      });
    }
  }
  for (const pm of query.data?.projectPhotos ?? []) {
    timelinePhotos.push({
      id: pm.id,
      url: pm.public_url,
      caption: pm.title,
      date: pm.created_at,
      roomName: pm.room?.name || "Site Exterior",
      phaseName: pm.phase?.name || "General Construction",
      workerName: pm.uploader?.full_name || "Site Team",
      isBefore: pm.is_before_photo,
      isAfter: pm.is_after_photo,
      isDemo: pm.is_demo,
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">
          {activeProject.name}
        </p>
        <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight text-slate-900">
          Daily Reports &amp; Photo History
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          {profile.role === "client"
            ? "Browse verified construction logs, progress photos, and before-and-after milestones."
            : "Submit daily field logs with photos, review worker submissions, and explore visual construction history."}
        </p>
      </div>

      <Tabs defaultValue="feed">
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="feed">
            Activity Feed ({filteredReports.length})
          </TabsTrigger>
          {canSubmit && (
            <TabsTrigger value="submit">Submit Daily Report</TabsTrigger>
          )}
          <TabsTrigger value="timeline">
            Photo Timeline &amp; Before/After ({timelinePhotos.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="feed">
          <ReportFeed
            reports={filteredReports}
            canApprove={canApprove}
            currentUserId={profile.id}
            currentUserName={profile.full_name}
            onChanged={handleRefresh}
            onOpenImage={(url, caption) => setLightboxImage({ url, caption })}
          />
        </TabsContent>

        {canSubmit && (
          <TabsContent value="submit">
            <DailyReportForm
              projectId={activeProjectId}
              authorId={profile.id}
              authorName={profile.full_name}
              phases={query.data?.phases ?? []}
              rooms={query.data?.rooms ?? []}
              onSubmitted={handleRefresh}
            />
          </TabsContent>
        )}

        <TabsContent value="timeline">
          <PhotoTimeline photos={timelinePhotos} />
        </TabsContent>
      </Tabs>

      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-5xl overflow-hidden rounded-2xl bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setLightboxImage(null)}
              className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-slate-950/70 text-white hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={lightboxImage.url}
              alt={lightboxImage.caption || "Construction photo"}
              className="max-h-[82vh] w-full object-contain"
            />
            {lightboxImage.caption && (
              <div className="bg-slate-950 px-5 py-3 text-xs text-slate-200">
                {lightboxImage.caption}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
