"use client";

import * as React from "react";
import { Loader2, Save, ShieldCheck, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { useApp } from "@/components/providers/app-provider";
import { ROLE_LABELS } from "@/lib/constants";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";

export default function SettingsPage() {
  const { profile } = useApp();
  const [fullName, setFullName] = React.useState(profile.full_name);
  const [phone, setPhone] = React.useState(profile.phone || "");
  const [jobTitle, setJobTitle] = React.useState(profile.job_title || "");
  const [saving, setSaving] = React.useState(false);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("profiles")
        .update({
          full_name: fullName.trim(),
          phone: phone.trim() || null,
          job_title: jobTitle.trim() || null,
        })
        .eq("id", profile.id);

      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success("Profile updated.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Settings
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage your account profile, security posture, and BuildView platform configuration.
        </p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Personal Profile</CardTitle>
              <CardDescription>
                Update your contact information displayed on reports and project rosters.
              </CardDescription>
            </div>
            <Badge variant="secondary">{ROLE_LABELS[profile.role]}</Badge>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="set-name">Full Name</Label>
                <Input
                  id="set-name"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="set-email">Email</Label>
                <Input id="set-email" disabled value={profile.email} className="bg-slate-50" />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="set-phone">Phone / WhatsApp</Label>
                <Input
                  id="set-phone"
                  placeholder="+62 ..."
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="set-title">Title / Role Description</Label>
                <Input
                  id="set-title"
                  placeholder="e.g. Senior Project Manager"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                />
              </div>
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={saving}>
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Save Changes
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="grid gap-5 md:grid-cols-2">
        <Card className="p-6 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <ShieldCheck className="h-4.5 w-4.5 text-emerald-600" />
            Security &amp; Client Isolation
          </div>
          <p className="text-xs leading-relaxed text-slate-600">
            All project, room, media, report, and camera queries are protected by PostgreSQL Row
            Level Security (RLS). Property Owners can only query projects explicitly assigned to
            them, and raw CCTV RTSP credentials are strictly isolated server-side.
          </p>
        </Card>

        <Card className="p-6 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Sparkles className="h-4.5 w-4.5 text-slate-700" />
            Extensible Architecture Roadmap
          </div>
          <p className="text-xs leading-relaxed text-slate-600">
            BuildView&apos;s relational schema is prepared for future modules including villa
            booking &amp; reservation calendars, milestone invoicing, contractor/supplier portals,
            automated drone comparisons, and post-handover maintenance.
          </p>
        </Card>
      </div>
    </div>
  );
}
