"use client";

import * as React from "react";
import { ArrowDown, ArrowUp, Check, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import type { ConstructionPhase, PhaseStatus } from "@/types/database";
import { PHASE_STATUS_META } from "@/lib/constants";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface PhaseManagerProps {
  projectId: string;
  phases: ConstructionPhase[];
  canManage: boolean;
  onChanged: () => void;
}

export function PhaseManager({
  projectId,
  phases,
  canManage,
  onChanged,
}: PhaseManagerProps) {
  const [newName, setNewName] = React.useState("");
  const [adding, setAdding] = React.useState(false);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editName, setEditName] = React.useState("");
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const sorted = React.useMemo(
    () => [...phases].sort((a, b) => a.sort_order - b.sort_order),
    [phases]
  );

  const syncCurrentProjectPhase = async (updatedList: ConstructionPhase[]) => {
    const active =
      updatedList.find((p) => p.status === "in_progress") ||
      updatedList.find((p) => p.status === "delayed") ||
      updatedList.find((p) => p.status === "not_started") ||
      updatedList[updatedList.length - 1];

    if (active) {
      const supabase = createClient();
      await supabase
        .from("projects")
        .update({ current_phase_name: active.name })
        .eq("id", projectId);
    }
  };

  const handleAddPhase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setAdding(true);
    try {
      const supabase = createClient();
      const nextOrder =
        sorted.length > 0 ? Math.max(...sorted.map((p) => p.sort_order)) + 1 : 1;
      const { error } = await supabase.from("construction_phases").insert({
        project_id: projectId,
        name: newName.trim(),
        sort_order: nextOrder,
        status: "not_started",
      });
      if (error) {
        toast.error(error.message);
        return;
      }
      setNewName("");
      toast.success("Construction phase added.");
      onChanged();
    } finally {
      setAdding(false);
    }
  };

  const handleStatusChange = async (phase: ConstructionPhase, status: PhaseStatus) => {
    setBusyId(phase.id);
    try {
      const supabase = createClient();
      const progress_percent =
        status === "completed" ? 100 : status === "not_started" ? 0 : Math.max(phase.progress_percent, 25);
      const { error } = await supabase
        .from("construction_phases")
        .update({
          status,
          progress_percent,
          completed_at: status === "completed" ? new Date().toISOString() : null,
        })
        .eq("id", phase.id);

      if (error) {
        toast.error(error.message);
        return;
      }

      const nextList = sorted.map((p) => (p.id === phase.id ? { ...p, status } : p));
      await syncCurrentProjectPhase(nextList);
      toast.success(`Phase "${phase.name}" updated.`);
      onChanged();
    } finally {
      setBusyId(null);
    }
  };

  const handleRename = async (phaseId: string) => {
    if (!editName.trim()) return;
    setBusyId(phaseId);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("construction_phases")
        .update({ name: editName.trim() })
        .eq("id", phaseId);
      if (error) {
        toast.error(error.message);
        return;
      }
      setEditingId(null);
      toast.success("Phase renamed.");
      onChanged();
    } finally {
      setBusyId(null);
    }
  };

  const handleReorder = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= sorted.length) return;

    const current = sorted[index];
    const swapWith = sorted[targetIdx];
    setBusyId(current.id);
    try {
      const supabase = createClient();
      await Promise.all([
        supabase
          .from("construction_phases")
          .update({ sort_order: swapWith.sort_order })
          .eq("id", current.id),
        supabase
          .from("construction_phases")
          .update({ sort_order: current.sort_order })
          .eq("id", swapWith.id),
      ]);
      onChanged();
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (phase: ConstructionPhase) => {
    if (!confirm(`Delete phase "${phase.name}"? Linked tasks will remain intact.`)) return;
    setBusyId(phase.id);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("construction_phases")
        .delete()
        .eq("id", phase.id);
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success("Phase removed.");
      onChanged();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <CardTitle>Construction Phases</CardTitle>
            <CardDescription>
              Configurable milestone sequence tracking build progress from preparation to handover.
            </CardDescription>
          </div>
          {canManage && (
            <form onSubmit={handleAddPhase} className="flex items-center gap-2">
              <Input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Add custom phase..."
                className="w-48 sm:w-56"
              />
              <Button type="submit" size="sm" disabled={adding || !newName.trim()}>
                {adding ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                Add
              </Button>
            </form>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-2">
        {sorted.map((phase, idx) => {
          const meta = PHASE_STATUS_META[phase.status];
          const isEditing = editingId === phase.id;

          return (
            <div
              key={phase.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-4 py-3 transition-colors hover:bg-slate-50/60"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-semibold text-slate-700">
                  {idx + 1}
                </span>

                {isEditing ? (
                  <div className="flex items-center gap-2 flex-1 max-w-sm">
                    <Input
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="h-8 text-xs"
                      autoFocus
                    />
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 text-emerald-600"
                      onClick={() => handleRename(phase.id)}
                    >
                      <Check className="h-4 w-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8"
                      onClick={() => setEditingId(null)}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ) : (
                  <span className="truncate text-sm font-medium text-slate-900">
                    {phase.name}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                {canManage ? (
                  <>
                    <Select
                      value={phase.status}
                      disabled={busyId === phase.id}
                      onValueChange={(val) => handleStatusChange(phase, val as PhaseStatus)}
                    >
                      <SelectTrigger className="h-8 w-36 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="not_started">Not Started</SelectItem>
                        <SelectItem value="in_progress">In Progress</SelectItem>
                        <SelectItem value="completed">Completed</SelectItem>
                        <SelectItem value="delayed">Delayed</SelectItem>
                      </SelectContent>
                    </Select>

                    <div className="flex items-center gap-0.5 border-l border-slate-200 pl-2">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        disabled={idx === 0 || busyId === phase.id}
                        onClick={() => handleReorder(idx, -1)}
                        title="Move up"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        disabled={idx === sorted.length - 1 || busyId === phase.id}
                        onClick={() => handleReorder(idx, 1)}
                        title="Move down"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        onClick={() => {
                          setEditingId(phase.id);
                          setEditName(phase.name);
                        }}
                        title="Rename"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                        onClick={() => handleDelete(phase)}
                        title="Delete phase"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </>
                ) : (
                  <Badge className={`border ${meta.badgeClass}`}>{meta.label}</Badge>
                )}
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
