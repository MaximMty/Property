"use client";

import Link from "next/link";
import {
  ArrowUpRight,
  Box,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  FileText,
  MapPin,
  Radar,
} from "lucide-react";
import type { DailyReport, Profile, Project, Room, RoomTask } from "@/types/database";
import { ROOM_STATUS_META } from "@/lib/constants";
import { formatDate } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

interface ClientPortalHomeProps {
  profile: Profile;
  project: Project | null;
  rooms: Room[];
  outstandingTasks: (RoomTask & { room_name?: string })[];
  approvedReports: DailyReport[];
}

export function ClientPortalHome({
  profile,
  project,
  rooms,
  outstandingTasks,
  approvedReports,
}: ClientPortalHomeProps) {
  if (!project) {
    return (
      <EmptyState
        icon={<Box className="h-6 w-6" />}
        title="No Property Assigned Yet"
        description="Your property developer has not linked a residence to your BuildView owner account yet. Once assigned, your live construction dashboard will appear here."
      />
    );
  }

  const progress = Math.round(Number(project.progress_percent) || 0);
  const completedRooms = rooms.filter((r) => r.status === "completed").length;

  return (
    <div className="space-y-8">
      {/* Welcome Banner */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">
            Property Owner Portal
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            Welcome back, {profile.full_name.split(" ")[0]}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            See your property being built, room by room, from anywhere in the world.
          </p>
        </div>
        {project.is_demo && <Badge variant="demo">Demo Residence</Badge>}
      </div>

      {/* Hero Property Card */}
      <Card className="overflow-hidden border-slate-200/90 shadow-elevated">
        <div className="grid lg:grid-cols-12">
          <div className="relative min-h-[260px] lg:col-span-7 bg-slate-900">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={
                project.cover_image_url ||
                "https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&w=1600&q=85"
              }
              alt={project.property_name}
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent" />
            <div className="absolute bottom-5 left-5 right-5 text-white">
              <div className="flex items-center gap-1.5 text-xs text-slate-200">
                <MapPin className="h-3.5 w-3.5" />
                {project.location}
              </div>
              <h2 className="mt-1 font-display text-2xl font-semibold sm:text-3xl">
                {project.property_name}
              </h2>
            </div>
          </div>

          <div className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-5 bg-white">
            <div className="space-y-5">
              <div>
                <div className="flex items-baseline justify-between">
                  <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
                    Overall Progress
                  </span>
                  <span className="font-display text-3xl font-semibold text-slate-900">
                    {progress}%
                  </span>
                </div>
                <Progress value={progress} className="mt-2.5 h-2.5" />
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                  <p className="text-[11px] font-medium text-slate-500">Current Phase</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    {project.current_phase_name || "In Progress"}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                  <p className="text-[11px] font-medium text-slate-500">Est. Completion</p>
                  <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                    <Calendar className="h-3.5 w-3.5 text-slate-400" />
                    {formatDate(project.expected_completion_date)}
                  </p>
                </div>
              </div>

              <p className="text-xs leading-relaxed text-slate-600">
                {project.description ||
                  "Monitor real-time room checklists, 3D architectural progress, verified daily site reports, and security cameras."}
              </p>
            </div>

            <div className="mt-6 flex flex-wrap gap-2.5 pt-4 border-t border-slate-100">
              <Button asChild className="flex-1">
                <Link href="/viewer">
                  <Box className="h-4 w-4" />
                  Explore 3D Property
                </Link>
              </Button>
              <Button variant="outline" asChild>
                <Link href="/monitoring">
                  <Camera className="h-4 w-4" />
                  CCTV & Aerial
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </Card>

      {/* Quick Access Tiles */}
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          {
            href: "/viewer",
            icon: Box,
            title: "Interactive 3D Model",
            subtitle: `Click any of your ${rooms.length} rooms to inspect progress & checklists`,
          },
          {
            href: "/monitoring",
            icon: Radar,
            title: "Aerial Site View",
            subtitle: "Overhead drone photography & interactive camera map",
          },
          {
            href: "/monitoring?tab=cctv",
            icon: Camera,
            title: "Site CCTV Cameras",
            subtitle: "Check live camera availability across your property",
          },
        ].map((tile) => (
          <Link key={tile.title} href={tile.href} className="group block">
            <Card className="p-5 transition-all hover:-translate-y-0.5 hover:shadow-card-hover">
              <div className="flex items-start justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white">
                  <tile.icon className="h-5 w-5" />
                </div>
                <ArrowUpRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-slate-900" />
              </div>
              <h3 className="mt-4 text-sm font-semibold text-slate-900">{tile.title}</h3>
              <p className="mt-1 text-xs text-slate-500">{tile.subtitle}</p>
            </Card>
          </Link>
        ))}
      </div>

      {/* Room-by-room Snapshot + Updates & Outstanding */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <div>
                <CardTitle>Room-by-Room Progress</CardTitle>
                <p className="mt-0.5 text-xs text-slate-500">
                  {completedRooms} of {rooms.length} spaces completed
                </p>
              </div>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/construction">View Checklists</Link>
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              {rooms.map((room) => {
                const meta = ROOM_STATUS_META[room.status];
                return (
                  <Link
                    key={room.id}
                    href={`/viewer?room=${room.id}`}
                    className="block rounded-xl border border-slate-100 bg-slate-50/50 p-3.5 transition-colors hover:bg-slate-50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{room.name}</p>
                        <p className="text-[11px] text-slate-500">
                          {room.floor_level || "Main Level"}
                          {room.area_sqm ? ` · ${room.area_sqm} m²` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <Badge className={`border ${meta.badgeClass}`}>{meta.label}</Badge>
                        <span className="w-10 text-right text-xs font-semibold text-slate-900">
                          {Math.round(Number(room.progress_percent) || 0)}%
                        </span>
                      </div>
                    </div>
                    <Progress value={room.progress_percent} className="mt-2.5 h-1.5" />
                  </Link>
                );
              })}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6 lg:col-span-5">
          {/* Approved Construction Updates */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <CardTitle>Recent Approved Updates</CardTitle>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/reports">All Reports</Link>
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {approvedReports.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  Approved daily site reports will appear here as your project manager publishes
                  them.
                </p>
              ) : (
                approvedReports.slice(0, 4).map((report) => (
                  <div
                    key={report.id}
                    className="rounded-xl border border-slate-100 p-3.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                        <FileText className="h-3.5 w-3.5 text-emerald-600" />
                        {report.room?.name || report.location_label || "Site Update"}
                      </span>
                      <span>{formatDate(report.report_date)}</span>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-700">
                      {report.work_completed}
                    </p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          {/* Outstanding Construction Items */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle>Outstanding Items</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {outstandingTasks.length === 0 ? (
                <div className="flex items-center gap-2 py-4 text-xs text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" />
                  All checklist items are currently completed!
                </div>
              ) : (
                outstandingTasks.slice(0, 6).map((task) => (
                  <div
                    key={task.id}
                    className="flex items-start justify-between gap-2 rounded-xl border border-slate-100 px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-800">
                        {task.title}
                      </p>
                      <p className="text-[11px] text-slate-500">{task.room_name}</p>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-amber-700">
                      <Clock className="h-3 w-3" />
                      {task.status === "blocked" ? "Delayed" : task.status.replace("_", " ")}
                    </span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
