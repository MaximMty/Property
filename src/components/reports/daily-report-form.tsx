"use client";

import * as React from "react";
import { Camera, Loader2, Send, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import type { ConstructionPhase, Room } from "@/types/database";
import { sanitizeFileName } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface DailyReportFormProps {
  projectId: string;
  authorId: string;
  authorName: string;
  phases: ConstructionPhase[];
  rooms: Room[];
  onSubmitted: () => void;
}

export function DailyReportForm({
  projectId,
  authorId,
  authorName,
  phases,
  rooms,
  onSubmitted,
}: DailyReportFormProps) {
  const [reportDate, setReportDate] = React.useState(
    () => new Date().toISOString().split("T")[0]
  );
  const [phaseId, setPhaseId] = React.useState<string>("none");
  const [roomId, setRoomId] = React.useState<string>("none");
  const [locationLabel, setLocationLabel] = React.useState("");
  const [workCompleted, setWorkCompleted] = React.useState("");
  const [workPlanned, setWorkPlanned] = React.useState("");
  const [issuesEncountered, setIssuesEncountered] = React.useState("");
  const [materialsRequired, setMaterialsRequired] = React.useState("");
  const [additionalNotes, setAdditionalNotes] = React.useState("");
  const [files, setFiles] = React.useState<File[]>([]);
  const [photoTag, setPhotoTag] = React.useState<"standard" | "before" | "after">("standard");
  const [submitting, setSubmitting] = React.useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const incoming = Array.from(e.target.files || []);
    setFiles((prev) => [...prev, ...incoming]);
    e.target.value = "";
  };

  const removeFile = (idx: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workCompleted.trim()) {
      toast.error("Please describe the work completed today.");
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();
      const selectedRoom = rooms.find((r) => r.id === roomId);

      const { data: report, error } = await supabase
        .from("daily_reports")
        .insert({
          project_id: projectId,
          report_date: reportDate,
          author_id: authorId,
          phase_id: phaseId !== "none" ? phaseId : null,
          room_id: roomId !== "none" ? roomId : null,
          location_label: locationLabel.trim() || selectedRoom?.name || null,
          work_completed: workCompleted.trim(),
          work_planned: workPlanned.trim() || null,
          issues_encountered: issuesEncountered.trim() || null,
          materials_required: materialsRequired.trim() || null,
          additional_notes: additionalNotes.trim() || null,
          status: "pending_review",
        })
        .select()
        .single();

      if (error || !report) {
        toast.error(error?.message || "Failed to submit daily report.");
        return;
      }

      // Upload attached photos / videos directly to Supabase Storage
      for (const file of files) {
        const isVideo = file.type.startsWith("video/");
        const storagePath = `${projectId}/reports/${report.id}/${Date.now()}-${sanitizeFileName(file.name)}`;

        const { error: uploadErr } = await supabase.storage
          .from("construction-media")
          .upload(storagePath, file);

        if (uploadErr) {
          toast.error(`Upload failed for ${file.name}: ${uploadErr.message}`);
          continue;
        }

        const { data: pub } = supabase.storage
          .from("construction-media")
          .getPublicUrl(storagePath);

        await supabase.from("report_media").insert({
          report_id: report.id,
          project_id: projectId,
          room_id: roomId !== "none" ? roomId : null,
          phase_id: phaseId !== "none" ? phaseId : null,
          uploader_id: authorId,
          media_type: isVideo ? "video" : "photo",
          storage_path: storagePath,
          public_url: pub.publicUrl,
          caption: `${selectedRoom?.name || locationLabel || "Site"} (${reportDate})`,
          is_before_photo: photoTag === "before",
          is_after_photo: photoTag === "after",
        });
      }

      await supabase.from("activity_logs").insert({
        project_id: projectId,
        actor_id: authorId,
        entity_type: "daily_report",
        entity_id: report.id,
        action: issuesEncountered.trim() ? "issue_reported" : "submitted",
        summary: `${authorName} submitted a daily construction report${
          selectedRoom ? ` for ${selectedRoom.name}` : ""
        }${files.length > 0 ? ` with ${files.length} media file(s)` : ""}`,
      });

      toast.success("Daily construction report submitted for Project Manager review.");
      setWorkCompleted("");
      setWorkPlanned("");
      setIssuesEncountered("");
      setMaterialsRequired("");
      setAdditionalNotes("");
      setLocationLabel("");
      setFiles([]);
      onSubmitted();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Submit Daily Construction Report</CardTitle>
        <CardDescription>
          Mobile-friendly field log for site workers and managers. Reports require Project Manager
          approval before becoming visible in the Client Portal.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="rep-date">Report Date *</Label>
              <Input
                id="rep-date"
                type="date"
                required
                value={reportDate}
                onChange={(e) => setReportDate(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Construction Phase</Label>
              <Select value={phaseId} onValueChange={setPhaseId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select phase" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">General / Multiple</SelectItem>
                  {phases.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Room or Area</Label>
              <Select value={roomId} onValueChange={setRoomId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select room" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Whole Site / Exterior</SelectItem>
                  {rooms.map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      {r.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="loc-label">Specific Location (optional)</Label>
            <Input
              id="loc-label"
              placeholder="e.g. Master Bedroom east balcony / Pump room"
              value={locationLabel}
              onChange={(e) => setLocationLabel(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="work-done">Work Completed Today *</Label>
            <Textarea
              id="work-done"
              required
              rows={3}
              placeholder="Detail concrete milestones completed, installations finished, inspections passed..."
              value={workCompleted}
              onChange={(e) => setWorkCompleted(e.target.value)}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="work-next">Work Planned for Tomorrow</Label>
              <Textarea
                id="work-next"
                rows={2}
                placeholder="Next scheduled tasks..."
                value={workPlanned}
                onChange={(e) => setWorkPlanned(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="issues">Issues Encountered</Label>
              <Textarea
                id="issues"
                rows={2}
                placeholder="Weather delays, material shortages, structural blockers..."
                value={issuesEncountered}
                onChange={(e) => setIssuesEncountered(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="materials">Materials or Equipment Required</Label>
              <Input
                id="materials"
                placeholder="e.g. 20 bags tile adhesive, scaffolding tower"
                value={materialsRequired}
                onChange={(e) => setMaterialsRequired(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="extra-notes">Additional Notes</Label>
              <Input
                id="extra-notes"
                placeholder="Crew count, safety check, visitor notes..."
                value={additionalNotes}
                onChange={(e) => setAdditionalNotes(e.target.value)}
              />
            </div>
          </div>

          {/* Multi-photo / video uploader */}
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-700">
                <Camera className="h-4 w-4 text-slate-500" />
                Attach Photos & Videos (direct camera or gallery)
              </div>
              <div className="flex items-center gap-2">
                <Select
                  value={photoTag}
                  onValueChange={(v) => setPhotoTag(v as "standard" | "before" | "after")}
                >
                  <SelectTrigger className="h-8 w-36 bg-white text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="standard">Progress Media</SelectItem>
                    <SelectItem value="before">Tag as Before</SelectItem>
                    <SelectItem value="after">Tag as After</SelectItem>
                  </SelectContent>
                </Select>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800">
                  <Upload className="h-3.5 w-3.5" />
                  Select Files
                  <input
                    type="file"
                    multiple
                    accept="image/*,video/*"
                    className="hidden"
                    onChange={handleFileChange}
                  />
                </label>
              </div>
            </div>

            {files.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {files.map((file, idx) => (
                  <div
                    key={`${file.name}-${idx}`}
                    className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <span className="max-w-[180px] truncate text-slate-700">{file.name}</span>
                    <button
                      type="button"
                      onClick={() => removeFile(idx)}
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end">
            <Button type="submit" size="lg" disabled={submitting}>
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              Submit Daily Report
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
