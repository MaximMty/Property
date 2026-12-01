"use client";

import * as React from "react";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Circle,
  Clock,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import type {
  ConstructionPhase,
  Profile,
  Room,
  RoomStatus,
  RoomTask,
  TaskStatus,
} from "@/types/database";
import { ROOM_STATUS_META, TASK_STATUS_META } from "@/lib/constants";
import { formatDate, sanitizeFileName } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface RoomChecklistProps {
  room: Room;
  tasks: RoomTask[];
  phases: ConstructionPhase[];
  workers: Profile[];
  canManage: boolean;
  canUpdateStatus: boolean;
  currentUserId: string;
  currentUserName: string;
  onChanged: () => void;
  compact?: boolean;
}

function TaskStatusIcon({ status }: { status: TaskStatus }) {
  if (status === "completed")
    return <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />;
  if (status === "in_progress")
    return <Clock className="h-4 w-4 shrink-0 text-amber-600" />;
  if (status === "blocked")
    return <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />;
  return <Circle className="h-4 w-4 shrink-0 text-slate-300" />;
}

export function RoomChecklist({
  room,
  tasks,
  phases,
  workers,
  canManage,
  canUpdateStatus,
  currentUserId,
  currentUserName,
  onChanged,
  compact = false,
}: RoomChecklistProps) {
  const [newTaskTitle, setNewTaskTitle] = React.useState("");
  const [newTaskWorker, setNewTaskWorker] = React.useState("unassigned");
  const [newTaskPhase, setNewTaskPhase] = React.useState("none");
  const [adding, setAdding] = React.useState(false);
  const [busyTaskId, setBusyTaskId] = React.useState<string | null>(null);
  const [uploadingTaskId, setUploadingTaskId] = React.useState<string | null>(null);

  const sortedTasks = React.useMemo(
    () => [...tasks].sort((a, b) => a.sort_order - b.sort_order),
    [tasks]
  );

  const completedCount = sortedTasks.filter((t) => t.status === "completed").length;
  const computedProgress =
    sortedTasks.length > 0
      ? Math.round((completedCount / sortedTasks.length) * 100)
      : Math.round(Number(room.progress_percent) || 0);

  const roomMeta = ROOM_STATUS_META[room.status] ?? ROOM_STATUS_META.not_started;

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    setAdding(true);

    try {
      const supabase = createClient();
      const nextOrder =
        sortedTasks.length > 0
          ? Math.max(...sortedTasks.map((t) => t.sort_order)) + 1
          : 1;

      const { error } = await supabase.from("room_tasks").insert({
        room_id: room.id,
        project_id: room.project_id,
        phase_id: newTaskPhase !== "none" ? newTaskPhase : null,
        title: newTaskTitle.trim(),
        assigned_worker_id: newTaskWorker !== "unassigned" ? newTaskWorker : null,
        status: "not_started",
        sort_order: nextOrder,
        created_by: currentUserId,
      });

      if (error) {
        toast.error(error.message);
        return;
      }

      setNewTaskTitle("");
      toast.success("Checklist item added.");
      onChanged();
    } finally {
      setAdding(false);
    }
  };

  const handleStatusChange = async (task: RoomTask, status: TaskStatus) => {
    setBusyTaskId(task.id);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("room_tasks")
        .update({
          status,
          completed_at: status === "completed" ? new Date().toISOString() : null,
        })
        .eq("id", task.id);

      if (error) {
        toast.error(error.message);
        return;
      }

      await supabase.from("activity_logs").insert({
        project_id: room.project_id,
        actor_id: currentUserId,
        entity_type: "room_task",
        entity_id: task.id,
        action: status,
        summary: `${currentUserName} marked "${task.title}" in ${room.name} as ${TASK_STATUS_META[status].label}`,
      });

      toast.success(`Updated "${task.title}"`);
      onChanged();
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleWorkerAssign = async (task: RoomTask, workerId: string) => {
    setBusyTaskId(task.id);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("room_tasks")
        .update({
          assigned_worker_id: workerId === "unassigned" ? null : workerId,
        })
        .eq("id", task.id);
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success("Worker assignment updated.");
      onChanged();
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleRoomStatusOverride = async (status: RoomStatus) => {
    const supabase = createClient();
    const { error } = await supabase
      .from("rooms")
      .update({ status })
      .eq("id", room.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(`Room status set to ${ROOM_STATUS_META[status].label}`);
    onChanged();
  };

  const handleUploadTaskPhoto = async (task: RoomTask, file: File) => {
    setUploadingTaskId(task.id);
    try {
      const supabase = createClient();
      const path = `${room.project_id}/tasks/${task.id}-${Date.now()}-${sanitizeFileName(file.name)}`;
      const { error: uploadErr } = await supabase.storage
        .from("construction-media")
        .upload(path, file);

      if (uploadErr) {
        toast.error(uploadErr.message);
        return;
      }

      const { data: pub } = supabase.storage.from("construction-media").getPublicUrl(path);

      const { error: dbErr } = await supabase.from("project_media").insert({
        project_id: room.project_id,
        room_id: room.id,
        task_id: task.id,
        phase_id: task.phase_id,
        uploader_id: currentUserId,
        title: `${room.name} – ${task.title}`,
        category: "photo",
        storage_path: path,
        public_url: pub.publicUrl,
        mime_type: file.type,
        file_size_bytes: file.size,
      });

      if (dbErr) {
        toast.error(dbErr.message);
        return;
      }

      await supabase.from("activity_logs").insert({
        project_id: room.project_id,
        actor_id: currentUserId,
        entity_type: "project_media",
        entity_id: task.id,
        action: "uploaded",
        summary: `${currentUserName} uploaded a construction photo for ${task.title} in ${room.name}`,
      });

      toast.success("Construction photo uploaded.");
      onChanged();
    } finally {
      setUploadingTaskId(null);
    }
  };

  const handleDeleteTask = async (task: RoomTask) => {
    const supabase = createClient();
    const { error } = await supabase.from("room_tasks").delete().eq("id", task.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Checklist item removed.");
    onChanged();
  };

  return (
    <div className="space-y-4">
      {/* Room Header & Auto Progress */}
      <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-semibold text-slate-900">{room.name}</h3>
              <Badge className={`border ${roomMeta.badgeClass}`}>{roomMeta.label}</Badge>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              {completedCount} of {sortedTasks.length} checklist items completed
              {room.floor_level ? ` · ${room.floor_level}` : ""}
              {room.area_sqm ? ` · ${room.area_sqm} m²` : ""}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {canManage && !compact && (
              <Select
                value={room.status}
                onValueChange={(v) => handleRoomStatusOverride(v as RoomStatus)}
              >
                <SelectTrigger className="h-8 w-44 bg-white text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="not_started">Not Started</SelectItem>
                  <SelectItem value="in_progress">In Progress</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="delayed">Delayed</SelectItem>
                  <SelectItem value="requires_inspection">Requires Inspection</SelectItem>
                </SelectContent>
              </Select>
            )}
            <span className="font-display text-xl font-semibold text-slate-900">
              {computedProgress}%
            </span>
          </div>
        </div>
        <Progress value={computedProgress} className="mt-3 h-2" />
      </div>

      {/* Add Task Form (Managers Only) */}
      {canManage && (
        <form
          onSubmit={handleAddTask}
          className="flex flex-col gap-2 rounded-xl border border-slate-200/80 bg-white p-3 sm:flex-row sm:items-end"
        >
          <div className="flex-1 space-y-1">
            <Label htmlFor={`new-task-${room.id}`}>Add Checklist Item</Label>
            <Input
              id={`new-task-${room.id}`}
              placeholder="e.g. Install acoustic ceiling panels"
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
            />
          </div>
          {!compact && workers.length > 0 && (
            <div className="sm:w-40 space-y-1">
              <Label>Assign Worker</Label>
              <Select value={newTaskWorker} onValueChange={setNewTaskWorker}>
                <SelectTrigger className="text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="unassigned">Unassigned</SelectItem>
                  {workers.map((w) => (
                    <SelectItem key={w.id} value={w.id}>
                      {w.full_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          {!compact && phases.length > 0 && (
            <div className="sm:w-44 space-y-1">
              <Label>Phase</Label>
              <Select value={newTaskPhase} onValueChange={setNewTaskPhase}>
                <SelectTrigger className="text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No phase</SelectItem>
                  {phases.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <Button type="submit" size="sm" disabled={adding || !newTaskTitle.trim()}>
            {adding ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
            Add
          </Button>
        </form>
      )}

      {/* Checklist Items */}
      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80 bg-white">
        {sortedTasks.length === 0 ? (
          <p className="p-6 text-center text-xs text-slate-500">
            No checklist items for this room yet.
          </p>
        ) : (
          sortedTasks.map((task) => {
            const meta = TASK_STATUS_META[task.status];
            return (
              <div
                key={task.id}
                className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <button
                    type="button"
                    disabled={!canUpdateStatus || busyTaskId === task.id}
                    onClick={() =>
                      handleStatusChange(
                        task,
                        task.status === "completed" ? "in_progress" : "completed"
                      )
                    }
                    className="mt-0.5 transition-transform hover:scale-110 disabled:cursor-default disabled:hover:scale-100"
                    title={
                      canUpdateStatus
                        ? "Toggle task completion"
                        : "Read-only client view"
                    }
                  >
                    <TaskStatusIcon status={task.status} />
                  </button>

                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-sm font-medium ${
                        task.status === "completed"
                          ? "text-slate-500 line-through"
                          : "text-slate-900"
                      }`}
                    >
                      {task.title}
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                      {task.assigned_worker?.full_name && (
                        <span>Worker: {task.assigned_worker.full_name}</span>
                      )}
                      {task.completed_at && (
                        <span className="text-emerald-700">
                          Completed {formatDate(task.completed_at)}
                        </span>
                      )}
                      {task.notes && (
                        <span className="text-rose-600 font-medium">Note: {task.notes}</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pl-7 sm:pl-0">
                  {canUpdateStatus ? (
                    <>
                      <Select
                        value={task.status}
                        disabled={busyTaskId === task.id}
                        onValueChange={(v) => handleStatusChange(task, v as TaskStatus)}
                      >
                        <SelectTrigger className="h-8 w-32 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="not_started">Not Started</SelectItem>
                          <SelectItem value="in_progress">In Progress</SelectItem>
                          <SelectItem value="completed">Completed</SelectItem>
                          <SelectItem value="blocked">Blocked</SelectItem>
                        </SelectContent>
                      </Select>

                      {canManage && !compact && workers.length > 0 && (
                        <Select
                          value={task.assigned_worker_id || "unassigned"}
                          disabled={busyTaskId === task.id}
                          onValueChange={(v) => handleWorkerAssign(task, v)}
                        >
                          <SelectTrigger className="h-8 w-36 text-xs">
                            <SelectValue placeholder="Worker" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="unassigned">Unassigned</SelectItem>
                            {workers.map((w) => (
                              <SelectItem key={w.id} value={w.id}>
                                {w.full_name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}

                      <label
                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                        title="Upload task photo"
                      >
                        {uploadingTaskId === task.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Camera className="h-3.5 w-3.5" />
                        )}
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleUploadTaskPhoto(task, f);
                            e.target.value = "";
                          }}
                        />
                      </label>

                      {canManage && (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-rose-600 hover:bg-rose-50"
                          onClick={() => handleDeleteTask(task)}
                          title="Delete item"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </>
                  ) : (
                    <Badge className={`border ${meta.badgeClass}`}>{meta.label}</Badge>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
