"use client";

import * as React from "react";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { useApp } from "@/components/providers/app-provider";
import { DEFAULT_CONSTRUCTION_PHASES } from "@/lib/constants";
import type { Profile, ProjectStatus } from "@/types/database";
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

interface CreateProjectDialogProps {
  onCreated?: (projectId: string) => void;
  trigger?: React.ReactNode;
}

export function CreateProjectDialog({ onCreated, trigger }: CreateProjectDialogProps) {
  const { profile, refreshProjects, setActiveProjectId } = useApp();
  const [open, setOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [users, setUsers] = React.useState<Profile[]>([]);

  const [name, setName] = React.useState("");
  const [propertyName, setPropertyName] = React.useState("");
  const [location, setLocation] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [clientId, setClientId] = React.useState<string>("none");
  const [managerId, setManagerId] = React.useState<string>(profile.id);
  const [status, setStatus] = React.useState<ProjectStatus>("planning");
  const [startDate, setStartDate] = React.useState("");
  const [expectedCompletionDate, setExpectedCompletionDate] = React.useState("");
  const [coverImageUrl, setCoverImageUrl] = React.useState("");

  React.useEffect(() => {
    if (!open) return;
    const supabase = createClient();
    supabase
      .from("profiles")
      .select("*")
      .order("full_name", { ascending: true })
      .then(({ data }) => {
        if (data) setUsers(data as Profile[]);
      });
  }, [open]);

  const clients = users.filter((u) => u.role === "client");
  const managers = users.filter(
    (u) => u.role === "project_manager" || u.role === "super_admin"
  );

  const resetForm = () => {
    setName("");
    setPropertyName("");
    setLocation("");
    setDescription("");
    setClientId("none");
    setManagerId(profile.id);
    setStatus("planning");
    setStartDate("");
    setExpectedCompletionDate("");
    setCoverImageUrl("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !propertyName.trim() || !location.trim()) {
      toast.error("Please fill in project name, property name, and location.");
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const resolvedClient = clientId !== "none" ? clientId : null;
      const resolvedManager = managerId !== "none" ? managerId : profile.id;

      const { data: project, error } = await supabase
        .from("projects")
        .insert({
          organization_id: profile.organization_id,
          name: name.trim(),
          property_name: propertyName.trim(),
          location: location.trim(),
          description: description.trim() || null,
          client_id: resolvedClient,
          project_manager_id: resolvedManager,
          status,
          start_date: startDate || null,
          expected_completion_date: expectedCompletionDate || null,
          cover_image_url: coverImageUrl.trim() || null,
          current_phase_name: DEFAULT_CONSTRUCTION_PHASES[0],
          created_by: profile.id,
          is_demo: false,
        })
        .select()
        .single();

      if (error || !project) {
        toast.error(error?.message || "Failed to create project.");
        return;
      }

      // Seed default 11 construction phases
      const phaseRows = DEFAULT_CONSTRUCTION_PHASES.map((phaseName, idx) => ({
        project_id: project.id,
        name: phaseName,
        sort_order: idx + 1,
        status: idx === 0 ? "in_progress" : "not_started",
      }));
      await supabase.from("construction_phases").insert(phaseRows);

      // Register project members
      const memberRows: Array<{
        project_id: string;
        user_id: string;
        member_role: string;
        assigned_by: string;
      }> = [
        {
          project_id: project.id,
          user_id: resolvedManager,
          member_role: "project_manager",
          assigned_by: profile.id,
        },
      ];

      if (resolvedClient && resolvedClient !== resolvedManager) {
        memberRows.push({
          project_id: project.id,
          user_id: resolvedClient,
          member_role: "client",
          assigned_by: profile.id,
        });
      }

      await supabase.from("project_members").upsert(memberRows, {
        onConflict: "project_id,user_id",
      });

      await supabase.from("activity_logs").insert({
        project_id: project.id,
        actor_id: profile.id,
        entity_type: "project",
        entity_id: project.id,
        action: "created",
        summary: `${profile.full_name} created project ${project.name}`,
      });

      await refreshProjects();
      setActiveProjectId(project.id);
      toast.success(`Project "${project.name}" created with 11 default phases.`);
      resetForm();
      setOpen(false);
      onCreated?.(project.id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to create project");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button>
            <Plus className="h-4 w-4" />
            New Project
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Create Construction Project</DialogTitle>
          <DialogDescription>
            Launch a new development workspace. BuildView automatically provisions the 11 standard
            construction phases, which you can customize anytime.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="proj-name">Project Name *</Label>
              <Input
                id="proj-name"
                required
                placeholder="e.g. Villa Horizon – Canggu"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="prop-name">Property Name *</Label>
              <Input
                id="prop-name"
                required
                placeholder="e.g. Horizon Residence Plot 4"
                value={propertyName}
                onChange={(e) => setPropertyName(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="location">Location *</Label>
              <Input
                id="location"
                required
                placeholder="e.g. Canggu, Bali, Indonesia"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select value={status} onValueChange={(v) => setStatus(v as ProjectStatus)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="planning">Planning</SelectItem>
                  <SelectItem value="under_construction">Under Construction</SelectItem>
                  <SelectItem value="delayed">Delayed</SelectItem>
                  <SelectItem value="on_hold">On Hold</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Property Owner (Client)</Label>
              <Select value={clientId} onValueChange={setClientId}>
                <SelectTrigger>
                  <SelectValue placeholder="Assign client" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Unassigned</SelectItem>
                  {clients.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.full_name} ({c.email})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Project Manager</Label>
              <Select value={managerId} onValueChange={setManagerId}>
                <SelectTrigger>
                  <SelectValue placeholder="Assign manager" />
                </SelectTrigger>
                <SelectContent>
                  {managers.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.full_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="start-date">Start Date</Label>
              <Input
                id="start-date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="end-date">Expected Completion</Label>
              <Input
                id="end-date"
                type="date"
                value={expectedCompletionDate}
                onChange={(e) => setExpectedCompletionDate(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cover-url">Cover Image URL (optional)</Label>
            <Input
              id="cover-url"
              type="url"
              placeholder="https://..."
              value={coverImageUrl}
              onChange={(e) => setCoverImageUrl(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="proj-desc">Architectural Summary</Label>
            <Textarea
              id="proj-desc"
              placeholder="Brief overview of villa specifications, land area, and key deliverables..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Create Project
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
