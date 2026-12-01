"use client";

import * as React from "react";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { DEFAULT_ROOM_CHECKLIST_TEMPLATES } from "@/lib/constants";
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

interface CreateRoomDialogProps {
  projectId: string;
  currentUserId: string;
  onCreated: () => void;
}

export function CreateRoomDialog({
  projectId,
  currentUserId,
  onCreated,
}: CreateRoomDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [name, setName] = React.useState("");
  const [floorLevel, setFloorLevel] = React.useState("Ground Floor");
  const [roomType, setRoomType] = React.useState("bedroom");
  const [areaSqm, setAreaSqm] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [includeDefaultTasks, setIncludeDefaultTasks] = React.useState(true);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);

    try {
      const supabase = createClient();
      const { data: room, error } = await supabase
        .from("rooms")
        .insert({
          project_id: projectId,
          name: name.trim(),
          floor_level: floorLevel,
          room_type: roomType,
          area_sqm: areaSqm ? Number(areaSqm) : null,
          notes: notes.trim() || null,
          status: "not_started",
        })
        .select()
        .single();

      if (error || !room) {
        toast.error(error?.message || "Failed to create room.");
        return;
      }

      if (includeDefaultTasks) {
        const rows = DEFAULT_ROOM_CHECKLIST_TEMPLATES.map((title, idx) => ({
          room_id: room.id,
          project_id: projectId,
          title,
          status: "not_started" as const,
          sort_order: idx + 1,
          created_by: currentUserId,
        }));
        await supabase.from("room_tasks").insert(rows);
      }

      toast.success(`Room "${room.name}" created.`);
      setName("");
      setAreaSqm("");
      setNotes("");
      setOpen(false);
      onCreated();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <Plus className="h-4 w-4" />
          Add Room
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add Construction Room / Zone</DialogTitle>
          <DialogDescription>
            Rooms can be mapped directly to meshes in your project&apos;s 3D GLB model.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="room-name">Room Name *</Label>
            <Input
              id="room-name"
              required
              placeholder="e.g. Master Bedroom, Pool Terrace"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Floor Level</Label>
              <Select value={floorLevel} onValueChange={setFloorLevel}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Basement">Basement</SelectItem>
                  <SelectItem value="Ground Floor">Ground Floor</SelectItem>
                  <SelectItem value="Upper Floor">Upper Floor</SelectItem>
                  <SelectItem value="Rooftop">Rooftop</SelectItem>
                  <SelectItem value="Exterior">Exterior</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Room Type</Label>
              <Select value={roomType} onValueChange={setRoomType}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="living">Living</SelectItem>
                  <SelectItem value="bedroom">Bedroom</SelectItem>
                  <SelectItem value="bathroom">Bathroom</SelectItem>
                  <SelectItem value="kitchen">Kitchen</SelectItem>
                  <SelectItem value="pool">Swimming Pool</SelectItem>
                  <SelectItem value="landscape">Garden / Exterior</SelectItem>
                  <SelectItem value="utility">Utility / Technical</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="room-area">Area (m²)</Label>
              <Input
                id="room-area"
                type="number"
                min="0"
                step="0.5"
                placeholder="48"
                value={areaSqm}
                onChange={(e) => setAreaSqm(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="room-notes">Specification Notes</Label>
            <Textarea
              id="room-notes"
              placeholder="Finishes, materials, or special architectural details..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={includeDefaultTasks}
              onChange={(e) => setIncludeDefaultTasks(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-slate-900"
            />
            <span>
              Pre-populate with the 12 standard construction checklist items (structure through
              final inspection)
            </span>
          </label>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Create Room
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
