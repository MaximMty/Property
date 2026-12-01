"use client";

import * as React from "react";
import { AlertTriangle, FileText, Image as ImageIcon, Users, X } from "lucide-react";
import type {
  ConstructionPhase,
  DailyReport,
  Profile,
  ProjectMedia,
  Room,
  RoomTask,
} from "@/types/database";
import { ROOM_STATUS_META } from "@/lib/constants";
import { formatDate } from "@/lib/utils";
import { RoomChecklist } from "@/components/construction/room-checklist";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface RoomInspectorPanelProps {
  room: Room;
  tasks: RoomTask[];
  phases: ConstructionPhase[];
  workers: Profile[];
  photos: Array<{ id: string; url: string; caption: string | null; date: string }>;
  reports: DailyReport[];
  canManage: boolean;
  canUpdateStatus: boolean;
  currentUserId: string;
  currentUserName: string;
  onClose: () => void;
  onChanged: () => void;
}

export function RoomInspectorPanel({
  room,
  tasks,
  phases,
  workers,
  photos,
  reports,
  canManage,
  canUpdateStatus,
  currentUserId,
  currentUserName,
  onClose,
  onChanged,
}: RoomInspectorPanelProps) {
  const meta = ROOM_STATUS_META[room.status] ?? ROOM_STATUS_META.not_started;
  const completedTasks = tasks.filter((t) => t.status === "completed");
  const outstandingTasks = tasks.filter((t) => t.status !== "completed");
  const blockedTasks = tasks.filter((t) => t.status === "blocked");

  const assignedWorkers = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const t of tasks) {
      if (t.assigned_worker) {
        map.set(t.assigned_worker.id, t.assigned_worker.full_name);
      }
    }
    return Array.from(map.values());
  }, [tasks]);

  return (
    <Card className="flex h-full max-h-[640px] flex-col overflow-hidden border-slate-200/90 shadow-elevated">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate font-display text-lg font-semibold text-slate-900">
              {room.name}
            </h2>
            <Badge className={`border ${meta.badgeClass}`}>{meta.label}</Badge>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            {room.floor_level || "Main Level"}
            {room.area_sqm ? ` · ${room.area_sqm} m²` : ""} · {completedTasks.length} done /{" "}
            {outstandingTasks.length} remaining
          </p>
        </div>
        <Button size="icon" variant="ghost" onClick={onClose} className="h-8 w-8 shrink-0">
          <X className="h-4 w-4" />
        </Button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        {/* Assigned workers & notes */}
        <div className="grid gap-2.5 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
              <Users className="h-3.5 w-3.5" />
              Assigned Workers
            </p>
            <p className="mt-1 text-xs font-medium text-slate-800">
              {assignedWorkers.length > 0 ? assignedWorkers.join(", ") : "Not assigned yet"}
            </p>
          </div>
          <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
              <AlertTriangle className="h-3.5 w-3.5" />
              Active Issues
            </p>
            <p className="mt-1 text-xs font-medium text-slate-800">
              {blockedTasks.length > 0
                ? `${blockedTasks.length} blocked task(s)`
                : "No blockers reported"}
            </p>
          </div>
        </div>

        {room.notes && (
          <div className="rounded-xl border border-slate-100 bg-slate-50/60 px-3.5 py-2.5 text-xs text-slate-700">
            <span className="font-semibold text-slate-900">Room Notes: </span>
            {room.notes}
          </div>
        )}

        <Tabs defaultValue="checklist">
          <TabsList className="w-full grid grid-cols-3">
            <TabsTrigger value="checklist">Checklist ({tasks.length})</TabsTrigger>
            <TabsTrigger value="photos">Photos ({photos.length})</TabsTrigger>
            <TabsTrigger value="updates">Updates ({reports.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="checklist">
            <RoomChecklist
              room={room}
              tasks={tasks}
              phases={phases}
              workers={workers}
              canManage={canManage}
              canUpdateStatus={canUpdateStatus}
              currentUserId={currentUserId}
              currentUserName={currentUserName}
              onChanged={onChanged}
              compact
            />
          </TabsContent>

          <TabsContent value="photos">
            {photos.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center">
                <ImageIcon className="mx-auto h-6 w-6 text-slate-300" />
                <p className="mt-2 text-xs text-slate-500">
                  No photos uploaded for {room.name} yet.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {photos.map((photo) => (
                  <a
                    key={photo.id}
                    href={photo.url}
                    target="_blank"
                    rel="noreferrer"
                    className="group overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
                  >
                    <div className="aspect-[4/3] overflow-hidden">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={photo.url}
                        alt={photo.caption || room.name}
                        className="h-full w-full object-cover transition-transform group-hover:scale-105"
                      />
                    </div>
                    <div className="bg-white px-2.5 py-2">
                      <p className="truncate text-[11px] font-medium text-slate-800">
                        {photo.caption || "Room Photo"}
                      </p>
                      <p className="text-[10px] text-slate-400">{formatDate(photo.date)}</p>
                    </div>
                  </a>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="updates" className="space-y-3">
            {reports.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center">
                <FileText className="mx-auto h-6 w-6 text-slate-300" />
                <p className="mt-2 text-xs text-slate-500">
                  No daily reports linked to {room.name} yet.
                </p>
              </div>
            ) : (
              reports.map((report) => (
                <div
                  key={report.id}
                  className="rounded-xl border border-slate-200/80 bg-white p-3.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span className="font-semibold text-slate-800">
                      {report.author?.full_name || "Site Team"}
                    </span>
                    <span>{formatDate(report.report_date)}</span>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-700">{report.work_completed}</p>
                  {report.issues_encountered && (
                    <p className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-700">
                      Issue: {report.issues_encountered}
                    </p>
                  )}
                </div>
              ))
            )}
          </TabsContent>
        </Tabs>
      </div>
    </Card>
  );
}

// Helper type re-export for convenience
export type { ProjectMedia };
