"use client";

import * as React from "react";
import { Box, Loader2, Upload } from "lucide-react";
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
import { Input, Label } from "@/components/ui/input";

interface ModelUploadDialogProps {
  projectId: string;
  currentUserId: string;
  onUploaded: () => void;
  trigger?: React.ReactNode;
}

export function ModelUploadDialog({
  projectId,
  currentUserId,
  onUploaded,
  trigger,
}: ModelUploadDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  const [version, setVersion] = React.useState("1.0");
  const [file, setFile] = React.useState<File | null>(null);
  const [uploading, setUploading] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      toast.error("Please choose a .glb or .gltf file exported from Blender.");
      return;
    }

    const lower = file.name.toLowerCase();
    if (!lower.endsWith(".glb") && !lower.endsWith(".gltf")) {
      toast.error(
        "Unsupported format. Please export your Blender scene as GLB or GLTF (.glb recommended)."
      );
      return;
    }

    setUploading(true);
    try {
      const supabase = createClient();
      const storagePath = `${projectId}/models/${Date.now()}-${sanitizeFileName(file.name)}`;

      const { error: uploadErr } = await supabase.storage
        .from("models-3d")
        .upload(storagePath, file, {
          contentType: lower.endsWith(".glb") ? "model/gltf-binary" : "model/gltf+json",
        });

      if (uploadErr) {
        toast.error(uploadErr.message);
        return;
      }

      const { data: pub } = supabase.storage.from("models-3d").getPublicUrl(storagePath);

      // Deactivate previous active models for this project
      await supabase
        .from("three_d_models")
        .update({ is_active: false })
        .eq("project_id", projectId);

      const { error: dbErr } = await supabase.from("three_d_models").insert({
        project_id: projectId,
        name: name.trim() || file.name.replace(/\.(glb|gltf)$/i, ""),
        version: version.trim() || "1.0",
        file_name: file.name,
        storage_path: storagePath,
        file_url: pub.publicUrl,
        file_size_bytes: file.size,
        is_active: true,
        uploaded_by: currentUserId,
      });

      if (dbErr) {
        toast.error(dbErr.message);
        return;
      }

      toast.success("3D model uploaded and activated! You can now map meshes to rooms.");
      setName("");
      setVersion("1.0");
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
        {trigger || (
          <Button size="sm">
            <Upload className="h-4 w-4" />
            Upload 3D Model
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Upload 3D Property Model (GLB / GLTF)</DialogTitle>
          <DialogDescription>
            Export your architectural model from Blender as a binary <strong>.glb</strong> file
            with clearly named room meshes (e.g. <code className="font-mono">Master_Bedroom</code>).
            Raw <code className="font-mono">.blend</code> files cannot render directly in browsers.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2 space-y-1.5">
              <Label htmlFor="model-name">Model Name *</Label>
              <Input
                id="model-name"
                required
                placeholder="e.g. Villa Serenity Architectural Rev 2"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="model-ver">Version</Label>
              <Input
                id="model-ver"
                placeholder="1.0"
                value={version}
                onChange={(e) => setVersion(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="model-file">GLB / GLTF File *</Label>
            <label
              htmlFor="model-file"
              className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-8 text-center transition-colors hover:bg-slate-100/70"
            >
              <Box className="h-7 w-7 text-slate-400" />
              <p className="mt-2 text-xs font-semibold text-slate-800">
                {file ? file.name : "Click to choose .glb or .gltf model"}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Max 100 MB · Stored securely in Supabase Storage (models-3d)
              </p>
              <input
                id="model-file"
                type="file"
                accept=".glb,.gltf"
                className="hidden"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </label>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={uploading || !file}>
              {uploading && <Loader2 className="h-4 w-4 animate-spin" />}
              Upload &amp; Activate
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
