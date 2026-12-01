"use client";

import {
  AlertTriangle,
  Building2,
  HardHat,
  TrendingUp,
  Users,
} from "lucide-react";
import { Card } from "@/components/ui/card";

interface StatsGridProps {
  totalActive: number;
  underConstruction: number;
  averageCompletion: number;
  delayedProjects: number;
  totalWorkers: number;
}

export function StatsGrid({
  totalActive,
  underConstruction,
  averageCompletion,
  delayedProjects,
  totalWorkers,
}: StatsGridProps) {
  const stats = [
    {
      label: "Active Projects",
      value: totalActive,
      sub: "Portfolio total",
      icon: Building2,
      tone: "text-slate-900 bg-slate-100",
    },
    {
      label: "Under Construction",
      value: underConstruction,
      sub: "Active build sites",
      icon: HardHat,
      tone: "text-amber-700 bg-amber-50",
    },
    {
      label: "Avg. Completion",
      value: `${Math.round(averageCompletion)}%`,
      sub: "Across all rooms",
      icon: TrendingUp,
      tone: "text-emerald-700 bg-emerald-50",
    },
    {
      label: "Projects Delayed",
      value: delayedProjects,
      sub: delayedProjects > 0 ? "Needs attention" : "All on schedule",
      icon: AlertTriangle,
      tone: delayedProjects > 0 ? "text-rose-700 bg-rose-50" : "text-slate-600 bg-slate-100",
    },
    {
      label: "Workers Assigned",
      value: totalWorkers,
      sub: "Field & specialist crew",
      icon: Users,
      tone: "text-blue-700 bg-blue-50",
    },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
      {stats.map((item) => (
        <Card key={item.label} className="p-5 transition-shadow hover:shadow-card-hover">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">{item.label}</p>
              <p className="mt-2 font-display text-2xl font-semibold tracking-tight text-slate-900">
                {item.value}
              </p>
              <p className="mt-1 text-[11px] text-slate-400">{item.sub}</p>
            </div>
            <div
              className={`flex h-9 w-9 items-center justify-center rounded-xl ${item.tone}`}
            >
              <item.icon className="h-4.5 w-4.5" />
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}
