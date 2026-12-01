"use client";

import * as React from "react";
import { Link2, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import type { ModelRoomMapping, Room, ThreeDModel } from "@/types/database";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface MeshMappingDialogProps {
  model: ThreeDModel;
  discoveredMeshes: string[];
  rooms: Room[];
  existingMappings: ModelRoomMapping[];
  onSaved: () => void;
}

export function MeshMappingDialog({
  model,
  discoveredMeshes,
  rooms,
  existingMappings,
  onSaved,
}: MeshMappingDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [draft, setDraft] = React.useState<Record<string, string>>({});

  const allMeshNames = React.useMemo(() => {
    const combined = new Set<string>([
      ...discoveredMeshes,
      ...(model.mesh_names || []),
      ...existingMappings.map((m) => m.mesh_name),
    ]);
    return Array.from(combined).sort();
  }, [discoveredMeshes, model.mesh_names, existingMappings]);

  React.useEffect(() => {
    if (!open) return;
    const initial: Record<string, string> = {};
    for (const m of existingMappings) {
      initial[m.mesh_name] = m.room_id;
    }
    setDraft(initial);
  }, [open, existingMappings]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const supabase = createClient();

      // Persist discovered mesh names on model record
      if (allMeshNames.length > 0) {
        await supabase
          .from("three_d_models")
          .update({ mesh_names: allMeshNames })
          .eq("id", model.id);
      }

      // Replace mappings cleanly
      await supabase.from("model_room_mappings").delete().eq("model_id", model.id);

      const rows = Object.entries(draft)
        .filter(([, roomId]) => roomId && roomId !== "unmapped")
        .map(([meshName, roomId]) => {
          const room = rooms.find((r) => r.id === roomId);
          return {
            model_id: model.id,
            project_id: model.project_id,
            room_id: roomId,
            mesh_name: meshName,
            display_label: room?.name || meshName,
          };
        });

      if (rows.length > 0) {
        const { error } = await supabase.from("model_room_mappings").insert(rows);
        if (error) {
          toast.error(error.message);
          return;
        }
      }

      toast.success(`Saved ${rows.length} mesh-to-room mapping(s).`);
      setOpen(false);
      onSaved();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Link2 className="h-4 w-4" />
          Map 3D Meshes ({existingMappings.length})
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Map 3D Model Meshes to Database Rooms</DialogTitle>
          <DialogDescription>
            Associate each named mesh from <strong>{model.file_name}</strong> with its
            corresponding room record so clicking it opens live checklists and progress.
          </DialogDescription>
        </DialogHeader>

        {allMeshNames.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">
            Waiting for 3D viewer to inspect meshes in the active GLB file...
          </p>
        ) : (
          <div className="max-h-[400px] space-y-2.5 overflow-y-auto pr-1">
            {allMeshNames.map((meshName) => (
              <div
                key={meshName}
                className="flex flex-col gap-2 rounded-xl border border-slate-200/80 bg-slate-50/60 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <code className="truncate font-mono text-xs font-semibold text-slate-800">
                  {meshName}
                </code>
                <div className="sm:w-56">
                  <Select
                    value={draft[meshName] || "unmapped"}
                    onValueChange={(val) =>
                      setDraft((prev) => ({ ...prev, [meshName]: val }))
                    }
                  >
                    <SelectTrigger className="h-8 bg-white text-xs">
                      <SelectValue placeholder="Not mapped" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="unmapped">— Architectural / Unmapped —</SelectItem>
                      {rooms.map((room) => (
                        <SelectItem key={room.id} value={room.id}>
                          {room.name} ({room.floor_level || "Main"})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            ))}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            Save Mappings
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
