"use client";

import * as React from "react";
import { Loader2, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import type { Profile, ProjectMember, UserRole } from "@/types/database";
import { ROLE_LABELS } from "@/lib/constants";
import { getInitials } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface MemberManagerProps {
  projectId: string;
  members: ProjectMember[];
  allUsers: Profile[];
  canManage: boolean;
  currentUserId: string;
  onChanged: () => void;
}

export function MemberManager({
  projectId,
  members,
  allUsers,
  canManage,
  currentUserId,
  onChanged,
}: MemberManagerProps) {
  const [selectedUserId, setSelectedUserId] = React.useState("");
  const [selectedRole, setSelectedRole] = React.useState<UserRole>("site_worker");
  const [saving, setSaving] = React.useState(false);

  const memberIds = new Set(members.map((m) => m.user_id));
  const availableUsers = allUsers.filter((u) => !memberIds.has(u.id));

  const handleAssign = async () => {
    if (!selectedUserId) return;
    setSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.from("project_members").insert({
        project_id: projectId,
        user_id: selectedUserId,
        member_role: selectedRole,
        assigned_by: currentUserId,
      });

      if (error) {
        toast.error(error.message);
        return;
      }

      // If assigning a client or project_manager, also update primary project pointer if unset
      if (selectedRole === "client") {
        await supabase
          .from("projects")
          .update({ client_id: selectedUserId })
          .eq("id", projectId);
      } else if (selectedRole === "project_manager") {
        await supabase
          .from("projects")
          .update({ project_manager_id: selectedUserId })
          .eq("id", projectId);
      }

      setSelectedUserId("");
      toast.success("Member assigned to project.");
      onChanged();
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async (member: ProjectMember) => {
    const supabase = createClient();
    const { error } = await supabase
      .from("project_members")
      .delete()
      .eq("id", member.id);

    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Member removed from project.");
    onChanged();
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Assigned Team & Client Access</CardTitle>
        <CardDescription>
          Only users assigned here (plus Super Admins) can access this project under Supabase RLS.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {canManage && (
          <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:flex-row sm:items-center">
            <div className="flex-1">
              <Select value={selectedUserId} onValueChange={setSelectedUserId}>
                <SelectTrigger className="bg-white">
                  <SelectValue placeholder="Select user to assign..." />
                </SelectTrigger>
                <SelectContent>
                  {availableUsers.length === 0 ? (
                    <SelectItem value="_empty" disabled>
                      All organization users are already assigned
                    </SelectItem>
                  ) : (
                    availableUsers.map((u) => (
                      <SelectItem key={u.id} value={u.id}>
                        {u.full_name} ({ROLE_LABELS[u.role]})
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>
            <div className="sm:w-44">
              <Select
                value={selectedRole}
                onValueChange={(v) => setSelectedRole(v as UserRole)}
              >
                <SelectTrigger className="bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="project_manager">Project Manager</SelectItem>
                  <SelectItem value="site_worker">Site Worker</SelectItem>
                  <SelectItem value="client">Property Owner</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button
              onClick={handleAssign}
              disabled={saving || !selectedUserId || selectedUserId === "_empty"}
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <UserPlus className="h-4 w-4" />
              )}
              Assign
            </Button>
          </div>
        )}

        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80">
          {members.length === 0 ? (
            <p className="p-6 text-center text-xs text-slate-500">No members assigned yet.</p>
          ) : (
            members.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between gap-3 px-4 py-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white">
                    {getInitials(m.profile?.full_name)}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {m.profile?.full_name || "Unknown user"}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {m.profile?.email}
                      {m.profile?.job_title ? ` · ${m.profile.job_title}` : ""}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="secondary">{ROLE_LABELS[m.member_role]}</Badge>
                  {canManage && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 text-rose-600 hover:bg-rose-50"
                      onClick={() => handleRemove(m)}
                      title="Remove from project"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </CardContent>
    </Card>
  );
}
