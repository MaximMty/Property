"use client";

import * as React from "react";
import { Columns2, Image as ImageIcon, Maximize2, X } from "lucide-react";
import { formatDate } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export interface TimelinePhotoItem {
  id: string;
  url: string;
  caption: string;
  date: string;
  roomName: string;
  phaseName: string;
  workerName: string;
  isBefore: boolean;
  isAfter: boolean;
  isDemo: boolean;
}

interface PhotoTimelineProps {
  photos: TimelinePhotoItem[];
}

export function PhotoTimeline({ photos }: PhotoTimelineProps) {
  const [groupBy, setGroupBy] = React.useState<"date" | "phase" | "room" | "worker">("date");
  const [lightbox, setLightbox] = React.useState<TimelinePhotoItem | null>(null);

  // Before / After comparison state
  const [beforeId, setBeforeId] = React.useState<string>("");
  const [afterId, setAfterId] = React.useState<string>("");
  const [sliderPos, setSliderPos] = React.useState<number>(50);

  React.useEffect(() => {
    if (photos.length < 2) return;
    const defaultBefore = photos.find((p) => p.isBefore) || photos[photos.length - 1];
    const defaultAfter =
      photos.find((p) => p.isAfter && p.id !== defaultBefore.id) || photos[0];
    if (!beforeId) setBeforeId(defaultBefore.id);
    if (!afterId) setAfterId(defaultAfter.id);
  }, [photos, beforeId, afterId]);

  const beforePhoto = photos.find((p) => p.id === beforeId);
  const afterPhoto = photos.find((p) => p.id === afterId);

  const grouped = React.useMemo(() => {
    const map = new Map<string, TimelinePhotoItem[]>();
    for (const item of photos) {
      let key = "";
      if (groupBy === "date") key = formatDate(item.date, "MMMM d, yyyy");
      else if (groupBy === "phase") key = item.phaseName || "General Phase";
      else if (groupBy === "room") key = item.roomName || "Site Exterior";
      else key = item.workerName || "Site Team";

      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(item);
    }
    return Array.from(map.entries());
  }, [photos, groupBy]);

  if (photos.length === 0) {
    return (
      <Card className="p-10 text-center">
        <ImageIcon className="mx-auto h-8 w-8 text-slate-300" />
        <p className="mt-3 text-sm font-medium text-slate-700">No construction photos yet</p>
        <p className="mt-1 text-xs text-slate-500">
          Photos uploaded via daily reports or room checklists will populate this visual timeline.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Before & After Comparison Card */}
      {photos.length >= 2 && beforePhoto && afterPhoto && (
        <Card>
          <CardHeader>
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Columns2 className="h-4.5 w-4.5 text-slate-700" />
                  Before &amp; After Construction Comparison
                </CardTitle>
                <CardDescription>
                  Drag the slider to compare historical milestones side by side.
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Select value={beforeId} onValueChange={setBeforeId}>
                  <SelectTrigger className="h-8 w-44 text-xs">
                    <SelectValue placeholder="Before photo" />
                  </SelectTrigger>
                  <SelectContent>
                    {photos.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        Before: {p.roomName} ({formatDate(p.date, "MMM d")})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={afterId} onValueChange={setAfterId}>
                  <SelectTrigger className="h-8 w-44 text-xs">
                    <SelectValue placeholder="After photo" />
                  </SelectTrigger>
                  <SelectContent>
                    {photos.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        After: {p.roomName} ({formatDate(p.date, "MMM d")})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="relative aspect-[16/9] max-h-[440px] w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-900 select-none">
              {/* After layer (full) */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={afterPhoto.url}
                alt={afterPhoto.caption}
                className="h-full w-full object-cover"
              />
              {/* Before layer (clipped) */}
              <div
                className="absolute inset-0 overflow-hidden"
                style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={beforePhoto.url}
                  alt={beforePhoto.caption}
                  className="h-full w-full object-cover"
                />
              </div>

              {/* Divider handle */}
              <div
                className="pointer-events-none absolute bottom-0 top-0 w-0.5 bg-white shadow-lg"
                style={{ left: `${sliderPos}%` }}
              >
                <div className="absolute left-1/2 top-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-slate-900 shadow-md text-xs font-bold">
                  ⇄
                </div>
              </div>

              <span className="absolute left-3 top-3 rounded-lg bg-slate-950/75 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">
                Before · {formatDate(beforePhoto.date)}
              </span>
              <span className="absolute right-3 top-3 rounded-lg bg-emerald-700/85 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">
                After · {formatDate(afterPhoto.date)}
              </span>

              <input
                type="range"
                min={0}
                max={100}
                value={sliderPos}
                onChange={(e) => setSliderPos(Number(e.target.value))}
                aria-label="Before and after comparison slider"
                className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
              />
            </div>
          </CardContent>
        </Card>
      )}

      {/* Grouping Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Visual Construction History</h3>
          <p className="text-xs text-slate-500">{photos.length} recorded site photographs</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-slate-500">Group by:</span>
          <Select
            value={groupBy}
            onValueChange={(v) => setGroupBy(v as "date" | "phase" | "room" | "worker")}
          >
            <SelectTrigger className="h-8 w-36 bg-white text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="date">Date</SelectItem>
              <SelectItem value="phase">Construction Phase</SelectItem>
              <SelectItem value="room">Room</SelectItem>
              <SelectItem value="worker">Worker</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Grouped Gallery */}
      <div className="space-y-6">
        {grouped.map(([groupLabel, items]) => (
          <div key={groupLabel} className="space-y-3">
            <div className="flex items-center gap-2">
              <h4 className="text-sm font-semibold text-slate-800">{groupLabel}</h4>
              <Badge variant="secondary">{items.length}</Badge>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setLightbox(item)}
                  className="group overflow-hidden rounded-2xl border border-slate-200/80 bg-white text-left shadow-card transition-all hover:-translate-y-0.5 hover:shadow-card-hover"
                >
                  <div className="relative aspect-[16/10] overflow-hidden bg-slate-100">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.url}
                      alt={item.caption}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    <div className="absolute right-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-lg bg-slate-950/60 text-white opacity-0 transition-opacity group-hover:opacity-100">
                      <Maximize2 className="h-3.5 w-3.5" />
                    </div>
                    {(item.isBefore || item.isAfter) && (
                      <span className="absolute left-2.5 top-2.5 rounded-md bg-slate-950/75 px-2 py-0.5 text-[10px] font-semibold uppercase text-white">
                        {item.isBefore ? "Before" : "After"}
                      </span>
                    )}
                  </div>
                  <div className="p-3.5">
                    <p className="truncate text-xs font-semibold text-slate-900">{item.caption}</p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      {item.roomName} · {item.phaseName} · {formatDate(item.date)}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Fullscreen Lightbox */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm"
          onClick={() => setLightbox(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-5xl overflow-hidden rounded-2xl bg-slate-900 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setLightbox(null)}
              className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-slate-950/70 text-white hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={lightbox.url}
              alt={lightbox.caption}
              className="max-h-[78vh] w-full object-contain"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950 px-5 py-3.5 text-white">
              <div>
                <p className="text-sm font-semibold">{lightbox.caption}</p>
                <p className="text-xs text-slate-400">
                  {lightbox.roomName} · {lightbox.phaseName} · Uploaded by {lightbox.workerName}
                </p>
              </div>
              <span className="text-xs text-slate-400">{formatDate(lightbox.date)}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
