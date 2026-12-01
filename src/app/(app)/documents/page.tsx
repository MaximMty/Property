"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, FileText, Loader2, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { useApp } from "@/components/providers/app-provider";
import { canManageProject, canSubmitDailyReport } from "@/lib/auth/permissions";
import { formatBytes, formatDate, sanitizeFileName } from "@/lib/utils";
import type { MediaCategory, ProjectMedia } from "@/types/database";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmptyState, Skeleton } from "@/components/ui/empty-state";

export default function DocumentsPage() {
  const queryClient = useQueryClient();
  const { profile, activeProject, activeProjectId, searchQuery } = useApp();
  const canUpload = canSubmitDailyReport(profile.role);
  const canDelete = canManageProject(profile.role);

  const [categoryFilter, setCategoryFilter] = React.useState<MediaCategory | "all">("all");
  const [uploadOpen, setUploadOpen] = React.useState(false);
  const [title, setTitle] = React.useState("");
  const [category, setCategory] = React.useState<MediaCategory>("plan");
  const [clientVisible, setClientVisible] = React.useState(true);
  const [file, setFile] = React.useState<File | null>(null);
  const [uploading, setUploading] = React.useState(false);

  const query = useQuery({
    queryKey: ["project-documents", activeProjectId],
    enabled: Boolean(activeProjectId),
    queryFn: async () => {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("project_media")
        .select(
          "*, room:rooms(id, name), uploader:profiles!project_media_uploader_id_fkey(id, full_name)"
        )
        .eq("project_id", activeProjectId!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data as ProjectMedia[]) ?? [];
    },
  });

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !activeProjectId) return;

    setUploading(true);
    try {
      const supabase = createClient();
      const storagePath = `${activeProjectId}/documents/${Date.now()}-${sanitizeFileName(file.name)}`;
      const { error: upErr } = await supabase.storage
        .from("construction-media")
        .upload(storagePath, file);
      if (upErr) {
        toast.error(upErr.message);
        return;
      }

      const { data: pub } = supabase.storage
        .from("construction-media")
        .getPublicUrl(storagePath);

      const { error: dbErr } = await supabase.from("project_media").insert({
        project_id: activeProjectId,
        uploader_id: profile.id,
        title: title.trim() || file.name,
        category,
        storage_path: storagePath,
        public_url: pub.publicUrl,
        mime_type: file.type,
        file_size_bytes: file.size,
        is_client_visible: clientVisible,
      });

      if (dbErr) {
        toast.error(dbErr.message);
        return;
      }

      toast.success("File uploaded to project documents.");
      setTitle("");
      setFile(null);
      setUploadOpen(false);
      queryClient.invalidateQueries({ queryKey: ["project-documents", activeProjectId] });
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (item: ProjectMedia) => {
    if (!confirm(`Delete "${item.title}"?`)) return;
    const supabase = createClient();
    await supabase.storage.from("construction-media").remove([item.storage_path]);
    const { error } = await supabase.from("project_media").delete().eq("id", item.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Document deleted.");
    queryClient.invalidateQueries({ queryKey: ["project-documents", activeProjectId] });
  };

  if (!activeProject || !activeProjectId) {
    return (
      <EmptyState
        icon={<FileText className="h-6 w-6" />}
        title="No Active Project Selected"
        description="Select a project to access architectural plans, permits, and construction media."
      />
    );
  }

  if (query.isLoading) {
    return <Skeleton className="h-80 w-full rounded-2xl" />;
  }

  const items = (query.data ?? []).filter((item) => {
    if (categoryFilter !== "all" && item.category !== categoryFilter) return false;
    if (!searchQuery.trim()) return true;
    return item.title.toLowerCase().includes(searchQuery.toLowerCase());
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">
            {activeProject.name}
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight text-slate-900">
            Documents &amp; Plans
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Centralized vault for architectural drawings, construction photographs, and project
            files stored in Supabase Storage.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Select
            value={categoryFilter}
            onValueChange={(v) => setCategoryFilter(v as MediaCategory | "all")}
          >
            <SelectTrigger className="h-9 w-40 bg-white text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Categories</SelectItem>
              <SelectItem value="plan">Architectural Plans</SelectItem>
              <SelectItem value="document">Documents / PDFs</SelectItem>
              <SelectItem value="photo">Photos</SelectItem>
              <SelectItem value="video">Videos</SelectItem>
            </SelectContent>
          </Select>

          {canUpload && (
            <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
              <DialogTrigger asChild>
                <Button size="sm">
                  <Upload className="h-4 w-4" />
                  Upload File
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Upload Project Document or Media</DialogTitle>
                  <DialogDescription>
                    Files are saved in Supabase Storage under this project&apos;s access-controlled
                    prefix.
                  </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleUpload} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="doc-title">Title *</Label>
                    <Input
                      id="doc-title"
                      required
                      placeholder="e.g. Structural Blueprints Rev 5"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Category</Label>
                    <Select
                      value={category}
                      onValueChange={(v) => setCategory(v as MediaCategory)}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="plan">Architectural Plan</SelectItem>
                        <SelectItem value="document">Document / PDF</SelectItem>
                        <SelectItem value="photo">Construction Photo</SelectItem>
                        <SelectItem value="video">Site Video</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="doc-file">File *</Label>
                    <Input
                      id="doc-file"
                      type="file"
                      required
                      accept="image/*,video/*,.pdf"
                      onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                    />
                  </div>
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={clientVisible}
                      onChange={(e) => setClientVisible(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300"
                    />
                    Visible to Property Owner in Client Portal
                  </label>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setUploadOpen(false)}>
                      Cancel
                    </Button>
                    <Button type="submit" disabled={uploading || !file}>
                      {uploading && <Loader2 className="h-4 w-4 animate-spin" />}
                      Upload
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-6 w-6" />}
          title="No Documents Found"
          description="Upload architectural plans, permits, or site imagery to share securely with your team and clients."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => {
            const isImage = item.mime_type?.startsWith("image/") || item.category === "photo";
            return (
              <Card key={item.id} className="overflow-hidden flex flex-col">
                {isImage ? (
                  <div className="aspect-[16/10] bg-slate-100 overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.public_url}
                      alt={item.title}
                      className="h-full w-full object-cover"
                    />
                  </div>
                ) : (
                  <div className="flex aspect-[16/10] items-center justify-center bg-slate-50">
                    <FileText className="h-10 w-10 text-slate-300" />
                  </div>
                )}
                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="secondary" className="capitalize">
                        {item.category}
                      </Badge>
                      {item.is_demo && <Badge variant="demo">Demo</Badge>}
                    </div>
                    <h3 className="mt-2 truncate text-sm font-semibold text-slate-900">
                      {item.title}
                    </h3>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {formatDate(item.created_at)}
                      {item.file_size_bytes ? ` · ${formatBytes(item.file_size_bytes)}` : ""}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                    <a
                      href={item.public_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 hover:underline"
                    >
                      Open File
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                    {canDelete && (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-rose-600 hover:bg-rose-50"
                        onClick={() => handleDelete(item)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
