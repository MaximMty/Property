"use client";

import * as React from "react";
import { Image as ImageIcon, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { sanitizeFileName } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface AerialUploadDialogProps {
  projectId: string;
  currentUserId: string;
  onUploaded: () => void;
}

export function AerialUploadDialog({
  projectId,
  currentUserId,
  onUploaded,
}: AerialUploadDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [title, setTitle] = React.useState("");
  const [imageType, setImageType] = React.useState<"drone" | "overhead" | "site_plan">("drone");
  const [notes, setNotes] = React.useState("");
  const [file, setFile] = React.useState<File | null>(null);
  const [uploading, setUploading] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      toast.error("Please choose an aerial photograph or site plan image.");
      return;
    }

    setUploading(true);
    try {
      const supabase = createClient();
      const storagePath = `${projectId}/aerial/${Date.now()}-${sanitizeFileName(file.name)}`;

      const { error: uploadErr } = await supabase.storage
        .from("aerial-maps")
        .upload(storagePath, file);

      if (uploadErr) {
        toast.error(uploadErr.message);
        return;
      }

      const { data: pub } = supabase.storage.from("aerial-maps").getPublicUrl(storagePath);

      await supabase
        .from("aerial_images")
        .update({ is_active: false })
        .eq("project_id", projectId);

      const { error: dbErr } = await supabase.from("aerial_images").insert({
        project_id: projectId,
        title: title.trim() || file.name,
        image_type: imageType,
        storage_path: storagePath,
        image_url: pub.publicUrl,
        is_active: true,
        uploaded_by: currentUserId,
        notes: notes.trim() || null,
      });

      if (dbErr) {
        toast.error(dbErr.message);
        return;
      }

      toast.success("Aerial site map uploaded and set as active.");
      setTitle("");
      setNotes("");
      setFile(null);
      setOpen(false);
      onUploaded();
    } finally {
      setUploading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Upload className="h-4 w-4" />
          Upload Aerial View
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Upload Aerial Site Map</DialogTitle>
          <DialogDescription>
            Upload a drone photograph, overhead site shot, or architectural site plan. Existing
            historical aerial images are preserved for future progress comparisons.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="aerial-title">Title *</Label>
            <Input
              id="aerial-title"
              required
              placeholder="e.g. Drone Survey – Week 28"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label>Map Type</Label>
            <Select
              value={imageType}
              onValueChange={(v) => setImageType(v as "drone" | "overhead" | "site_plan")}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="drone">Drone Photograph</SelectItem>
                <SelectItem value="overhead">Overhead Site Photograph</SelectItem>
                <SelectItem value="site_plan">Architectural Site Plan</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="aerial-file">Image File *</Label>
            <label
              htmlFor="aerial-file"
              className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-6 text-center hover:bg-slate-100/70"
            >
              <ImageIcon className="h-6 w-6 text-slate-400" />
              <p className="mt-2 text-xs font-semibold text-slate-800">
                {file ? file.name : "Choose JPG, PNG, or WebP aerial image"}
              </p>
              <input
                id="aerial-file"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </label>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="aerial-notes">Capture Notes</Label>
            <Textarea
              id="aerial-notes"
              rows={2}
              placeholder="Altitude, drone model, weather conditions..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={uploading || !file}>
              {uploading && <Loader2 className="h-4 w-4 animate-spin" />}
              Upload Aerial View
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
