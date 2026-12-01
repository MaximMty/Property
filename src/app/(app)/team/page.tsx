"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Shield, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { useApp } from "@/components/providers/app-provider";
import { canManageProject, canManageUsers } from "@/lib/auth/permissions";
import { ROLE_LABELS } from "@/lib/constants";
import { getInitials } from "@/lib/utils";
import type { Profile, UserRole } from "@/types/database";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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

export default function TeamPage() {
  const queryClient = useQueryClient();
  const { profile } = useApp();
  const isSuperAdmin = canManageUsers(profile.role);
  const canViewTeam = canManageProject(profile.role);

  const [createOpen, setCreateOpen] = React.useState(false);
  const [creating, setCreating] = React.useState(false);
  const [fullName, setFullName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [role, setRole] = React.useState<UserRole>("site_worker");
  const [jobTitle, setJobTitle] = React.useState("");

  const query = useQuery({
    queryKey: ["team-users"],
    enabled: canViewTeam,
    queryFn: async () => {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data as Profile[]) ?? [];
    },
  });

  if (!canViewTeam) {
    return (
      <EmptyState
        icon={<Shield className="h-6 w-6" />}
        title="Restricted Area"
        description="Team and user role administration is available only to Project Managers and Super Admins."
      />
    );
  }

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: fullName.trim(),
          email: email.trim(),
          password,
          role,
          job_title: jobTitle.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Unable to create user.");
        return;
      }
      toast.success(`Created ${ROLE_LABELS[role]} account for ${fullName}.`);
      setFullName("");
      setEmail("");
      setPassword("");
      setJobTitle("");
      setCreateOpen(false);
      queryClient.invalidateQueries({ queryKey: ["team-users"] });
    } finally {
      setCreating(false);
    }
  };

  const handleRoleUpdate = async (userId: string, nextRole: UserRole) => {
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: userId, role: nextRole }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast.error(json.error || "Role update failed.");
      return;
    }
    toast.success("User role updated.");
    queryClient.invalidateQueries({ queryKey: ["team-users"] });
  };

  if (query.isLoading) {
    return <Skeleton className="h-96 w-full rounded-2xl" />;
  }

  const users = query.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
            Team &amp; User Directory
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage platform roles across Super Admins, Project Managers, Site Workers, and Property
            Owners.
          </p>
        </div>

        {isSuperAdmin && (
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger asChild>
              <Button>
                <UserPlus className="h-4 w-4" />
                Provision User
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Create BuildView User Account</DialogTitle>
                <DialogDescription>
                  Provisions a confirmed Supabase Auth user and profile with the chosen role.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleCreateUser} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="u-name">Full Name *</Label>
                  <Input
                    id="u-name"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="u-email">Email *</Label>
                  <Input
                    id="u-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="u-pw">Temporary Password (min 8 chars) *</Label>
                  <Input
                    id="u-pw"
                    type="password"
                    minLength={8}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Role *</Label>
                    <Select value={role} onValueChange={(v) => setRole(v as UserRole)}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="super_admin">Super Admin</SelectItem>
                        <SelectItem value="project_manager">Project Manager</SelectItem>
                        <SelectItem value="site_worker">Site Worker</SelectItem>
                        <SelectItem value="client">Property Owner</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="u-title">Job Title</Label>
                    <Input
                      id="u-title"
                      placeholder="e.g. Site Foreman"
                      value={jobTitle}
                      onChange={(e) => setJobTitle(e.target.value)}
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={creating}>
                    {creating && <Loader2 className="h-4 w-4 animate-spin" />}
                    Create User
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-4.5 w-4.5 text-slate-600" />
            Platform Users ({users.length})
          </CardTitle>
          <CardDescription>
            Assign users to individual projects inside each project&apos;s Team &amp; Access tab.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80">
            {users.map((u) => (
              <div
                key={u.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white">
                    {getInitials(u.full_name)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {u.full_name}
                      </p>
                      {u.is_demo && <Badge variant="demo">Demo</Badge>}
                    </div>
                    <p className="truncate text-xs text-slate-500">
                      {u.email}
                      {u.job_title ? ` · ${u.job_title}` : ""}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {isSuperAdmin && u.id !== profile.id ? (
                    <Select
                      value={u.role}
                      onValueChange={(v) => handleRoleUpdate(u.id, v as UserRole)}
                    >
                      <SelectTrigger className="h-8 w-44 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="super_admin">Super Admin</SelectItem>
                        <SelectItem value="project_manager">Project Manager</SelectItem>
                        <SelectItem value="site_worker">Site Worker</SelectItem>
                        <SelectItem value="client">Property Owner</SelectItem>
                      </SelectContent>
                    </Select>
                  ) : (
                    <Badge variant="secondary">{ROLE_LABELS[u.role]}</Badge>
                  )}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
