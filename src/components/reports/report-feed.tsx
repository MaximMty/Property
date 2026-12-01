"use client";

import * as React from "react";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Lock,
  Package,
  RotateCcw,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import type { DailyReport } from "@/types/database";
import { REPORT_STATUS_META } from "@/lib/constants";
import { formatDate, formatRelativeTime } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface ReportFeedProps {
  reports: DailyReport[];
  canApprove: boolean;
  currentUserId: string;
  currentUserName: string;
  onChanged: () => void;
  onOpenImage?: (url: string, caption?: string | null) => void;
}

export function ReportFeed({
  reports,
  canApprove,
  currentUserId,
  currentUserName,
  onChanged,
  onOpenImage,
}: ReportFeedProps) {
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const handleReview = async (
    report: DailyReport,
    nextStatus: "approved" | "revision_requested"
  ) => {
    setBusyId(report.id);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("daily_reports")
        .update({
          status: nextStatus,
          approved_by: nextStatus === "approved" ? currentUserId : null,
          approved_at: nextStatus === "approved" ? new Date().toISOString() : null,
        })
        .eq("id", report.id);

      if (error) {
        toast.error(error.message);
        return;
      }

      await supabase.from("activity_logs").insert({
        project_id: report.project_id,
        actor_id: currentUserId,
        entity_type: "daily_report",
        entity_id: report.id,
        action: nextStatus,
        summary: `${currentUserName} ${
          nextStatus === "approved" ? "approved" : "requested revision on"
        } daily report from ${formatDate(report.report_date)}`,
      });

      toast.success(
        nextStatus === "approved"
          ? "Daily report approved and published to Client Portal."
          : "Revision requested from worker."
      );
      onChanged();
    } finally {
      setBusyId(null);
    }
  };

  if (reports.length === 0) {
    return (
      <Card className="p-10 text-center text-sm text-slate-500">
        No daily construction reports found for this project yet.
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {reports.map((report) => {
        const meta = REPORT_STATUS_META[report.status];
        const mediaList = report.report_media || [];

        return (
          <Card key={report.id} className="overflow-hidden p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-semibold text-slate-900">
                    {report.room?.name || report.location_label || "General Site Report"}
                  </h3>
                  <Badge className={`border ${meta.badgeClass}`}>{meta.label}</Badge>
                  {report.status === "approved" && (
                    <span
                      className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600"
                      title="Approved reports are locked from worker edits and audited on change"
                    >
                      <Lock className="h-2.5 w-2.5" />
                      Audit Locked
                    </span>
                  )}
                  {report.is_demo && <Badge variant="demo">Demo</Badge>}
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" />
                    {formatDate(report.report_date)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <User className="h-3.5 w-3.5" />
                    {report.author?.full_name || "Site Team"}
                  </span>
                  {report.phase?.name && <span>Phase: {report.phase.name}</span>}
                  <span className="text-slate-400">
                    Logged {formatRelativeTime(report.created_at)}
                  </span>
                </div>
              </div>

              {canApprove && report.status !== "approved" && (
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busyId === report.id}
                    onClick={() => handleReview(report, "revision_requested")}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Request Revision
                  </Button>
                  <Button
                    size="sm"
                    variant="success"
                    disabled={busyId === report.id}
                    onClick={() => handleReview(report, "approved")}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Approve Report
                  </Button>
                </div>
              )}
            </div>

            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <div className="space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Work Completed
                </p>
                <p className="text-sm leading-relaxed text-slate-800 whitespace-pre-line">
                  {report.work_completed}
                </p>
              </div>

              {report.work_planned && (
                <div className="space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Planned for Tomorrow
                  </p>
                  <p className="text-sm leading-relaxed text-slate-700 whitespace-pre-line">
                    {report.work_planned}
                  </p>
                </div>
              )}
            </div>

            {(report.issues_encountered || report.materials_required || report.additional_notes) && (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {report.issues_encountered && (
                  <div className="rounded-xl border border-rose-200/70 bg-rose-50/70 p-3 text-xs text-rose-900">
                    <div className="mb-1 flex items-center gap-1.5 font-semibold text-rose-700">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Issues Encountered
                    </div>
                    <p>{report.issues_encountered}</p>
                  </div>
                )}

                {report.materials_required && (
                  <div className="rounded-xl border border-amber-200/70 bg-amber-50/70 p-3 text-xs text-amber-950">
                    <div className="mb-1 flex items-center gap-1.5 font-semibold text-amber-800">
                      <Package className="h-3.5 w-3.5" />
                      Materials / Equipment Needed
                    </div>
                    <p>{report.materials_required}</p>
                  </div>
                )}

                {report.additional_notes && (
                  <div className="rounded-xl border border-slate-200/70 bg-slate-50/70 p-3 text-xs text-slate-700 sm:col-span-2">
                    <span className="font-semibold text-slate-900">Notes: </span>
                    {report.additional_notes}
                  </div>
                )}
              </div>
            )}

            {mediaList.length > 0 && (
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                {mediaList.map((media) =>
                  media.media_type === "video" ? (
                    <video
                      key={media.id}
                      src={media.public_url}
                      controls
                      className="aspect-video w-full rounded-xl border border-slate-200 bg-slate-900 object-cover"
                    />
                  ) : (
                    <button
                      key={media.id}
                      type="button"
                      onClick={() => onOpenImage?.(media.public_url, media.caption)}
                      className="group relative aspect-[4/3] overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={media.public_url}
                        alt={media.caption || "Construction progress photo"}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                      {(media.is_before_photo || media.is_after_photo) && (
                        <span className="absolute left-2 top-2 rounded-md bg-slate-950/75 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-white">
                          {media.is_before_photo ? "Before" : "After"}
                        </span>
                      )}
                    </button>
                  )
                )}
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}
