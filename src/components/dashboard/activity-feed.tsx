"use client";

import { Activity, AlertCircle, CheckCircle2, FileText, Image as ImageIcon } from "lucide-react";
import type { ActivityLog } from "@/types/database";
import { formatRelativeTime } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface ActivityFeedProps {
  activities: ActivityLog[];
  title?: string;
}

function getIcon(action: string, entityType: string) {
  if (action === "blocked" || action === "issue_reported") {
    return <AlertCircle className="h-4 w-4 text-rose-600" />;
  }
  if (action === "completed" || action === "approved") {
    return <CheckCircle2 className="h-4 w-4 text-emerald-600" />;
  }
  if (entityType.includes("media") || action === "uploaded") {
    return <ImageIcon className="h-4 w-4 text-blue-600" />;
  }
  if (entityType === "daily_report") {
    return <FileText className="h-4 w-4 text-amber-600" />;
  }
  return <Activity className="h-4 w-4 text-slate-500" />;
}

export function ActivityFeed({ activities, title = "Recent Activity" }: ActivityFeedProps) {
  return (
    <Card className="h-full">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle>{title}</CardTitle>
          <span className="text-xs text-slate-400">Live updates</span>
        </div>
      </CardHeader>
      <CardContent>
        {activities.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-500">
            No activity recorded yet. Updates appear automatically as rooms, tasks, and reports
            change.
          </p>
        ) : (
          <div className="space-y-4">
            {activities.map((item) => (
              <div key={item.id} className="flex items-start gap-3">
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-50 border border-slate-200/70">
                  {getIcon(item.action, item.entity_type)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium leading-relaxed text-slate-800">
                    {item.summary}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                    <span>{formatRelativeTime(item.created_at)}</span>
                    {item.project?.name && (
                      <>
                        <span>·</span>
                        <span className="truncate text-slate-500">{item.project.name}</span>
                      </>
                    )}
                    {item.is_demo && (
                      <Badge variant="demo" className="px-1.5 py-0 text-[10px]">
                        Demo
                      </Badge>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
