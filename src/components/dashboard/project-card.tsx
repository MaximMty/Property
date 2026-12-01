"use client";

import Link from "next/link";
import { Calendar, MapPin, User } from "lucide-react";
import type { Project } from "@/types/database";
import { PROJECT_STATUS_META } from "@/lib/constants";
import { formatDate } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";

interface ProjectCardProps {
  project: Project;
}

const FALLBACK_IMAGE =
  "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80";

export function ProjectCard({ project }: ProjectCardProps) {
  const statusMeta = PROJECT_STATUS_META[project.status] ?? PROJECT_STATUS_META.planning;
  const progress = Math.round(Number(project.progress_percent) || 0);

  return (
    <Link href={`/projects/${project.id}`} className="group block">
      <Card className="overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-card-hover">
        <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-100">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={project.cover_image_url || FALLBACK_IMAGE}
            alt={project.name}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent" />

          <div className="absolute left-3 top-3 flex flex-wrap items-center gap-1.5">
            <Badge className={`border ${statusMeta.badgeClass} backdrop-blur-sm`}>
              <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`} />
              {statusMeta.label}
            </Badge>
            {project.is_demo && (
              <Badge variant="demo" className="backdrop-blur-sm">
                Demo Data
              </Badge>
            )}
          </div>

          <div className="absolute bottom-3 left-3 right-3 text-white">
            <p className="text-[11px] font-medium text-slate-200">
              {project.current_phase_name || "Planning"}
            </p>
            <h3 className="truncate font-display text-lg font-semibold leading-tight">
              {project.name}
            </h3>
          </div>
        </div>

        <div className="space-y-4 p-5">
          <div className="space-y-1.5 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span className="truncate">{project.location}</span>
            </div>
            <div className="flex items-center gap-2">
              <User className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span className="truncate">
                Client: <strong className="font-medium text-slate-800">{project.client?.full_name || "Unassigned"}</strong>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span>Est. Completion: {formatDate(project.expected_completion_date)}</span>
            </div>
          </div>

          <div className="space-y-1.5 pt-1 border-t border-slate-100">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-500">Construction Progress</span>
              <span className="font-semibold text-slate-900">{progress}%</span>
            </div>
            <Progress value={progress} />
          </div>
        </div>
      </Card>
    </Link>
  );
}
