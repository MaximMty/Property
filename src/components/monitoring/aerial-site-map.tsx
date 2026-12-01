"use client";

import * as React from "react";
import {
  Camera as CameraIcon,
  Crosshair,
  Maximize2,
  Minimize2,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { AerialImage, Camera } from "@/types/database";
import { CAMERA_STATUS_META } from "@/lib/constants";
import { formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface AerialSiteMapProps {
  aerialImage: AerialImage;
  cameras: Camera[];
  selectedCameraId: string | null;
  placementMode: boolean;
  onTogglePlacementMode: () => void;
  onSelectCamera: (camera: Camera) => void;
  onPlaceMarker: (coords: { x: number; y: number }) => void;
  canManage: boolean;
}

export function AerialSiteMap({
  aerialImage,
  cameras,
  selectedCameraId,
  placementMode,
  onTogglePlacementMode,
  onSelectCamera,
  onPlaceMarker,
  canManage,
}: AerialSiteMapProps) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = React.useState(1);
  const [pan, setPan] = React.useState({ x: 0, y: 0 });
  const [dragging, setDragging] = React.useState(false);
  const dragStart = React.useRef({ x: 0, y: 0, panX: 0, panY: 0 });
  const [isFullscreen, setIsFullscreen] = React.useState(false);

  const handleReset = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const toggleFullscreen = async () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      await containerRef.current.requestFullscreen();
      setIsFullscreen(true);
    } else {
      await document.exitFullscreen();
      setIsFullscreen(false);
    }
  };

  React.useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (placementMode) return;
    setDragging(true);
    dragStart.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!dragging) return;
    setPan({
      x: dragStart.current.panX + (e.clientX - dragStart.current.x),
      y: dragStart.current.panY + (e.clientY - dragStart.current.y),
    });
  };

  const handleMouseUp = () => setDragging(false);

  const handleImageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!placementMode) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Number((((e.clientX - rect.left) / rect.width) * 100).toFixed(2));
    const y = Number((((e.clientY - rect.top) / rect.height) * 100).toFixed(2));
    onPlaceMarker({ x: Math.max(0, Math.min(100, x)), y: Math.max(0, Math.min(100, y)) });
  };

  const mappedCameras = cameras.filter(
    (c) => c.marker_x !== null && c.marker_y !== null
  );

  return (
    <div
      ref={containerRef}
      className="relative flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-slate-950 shadow-card"
    >
      {/* Top Floating Bar */}
      <div className="z-20 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-slate-950/90 px-4 py-3 text-white backdrop-blur-md">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="truncate text-sm font-semibold">{aerialImage.title}</h3>
            <Badge variant="outline" className="border-white/20 bg-white/10 text-white capitalize">
              {aerialImage.image_type.replace("_", " ")}
            </Badge>
          </div>
          <p className="text-[11px] text-slate-400">
            Last updated: {formatDate(aerialImage.captured_at, "MMM d, yyyy 'at' h:mm a")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {canManage && (
            <Button
              size="sm"
              variant={placementMode ? "destructive" : "secondary"}
              className="h-8 text-xs"
              onClick={onTogglePlacementMode}
            >
              <Crosshair className="h-3.5 w-3.5" />
              {placementMode ? "Click Map to Place Camera..." : "Place Camera Marker"}
            </Button>
          )}
          <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8 text-white hover:bg-white/10 hover:text-white"
            onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
            title="Zoom in"
          >
            <ZoomIn className="h-4 w-4" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8 text-white hover:bg-white/10 hover:text-white"
            onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))))}
            title="Zoom out"
          >
            <ZoomOut className="h-4 w-4" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8 text-white hover:bg-white/10 hover:text-white"
            onClick={handleReset}
            title="Reset zoom & pan"
          >
            <RotateCcw className="h-4 w-4" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8 text-white hover:bg-white/10 hover:text-white"
            onClick={toggleFullscreen}
            title="Toggle fullscreen"
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </Button>
        </div>
      </div>

      {/* Interactive Aerial Canvas */}
      <div
        className={`relative h-[460px] w-full overflow-hidden bg-slate-900 select-none ${
          isFullscreen ? "flex-1 h-auto" : "lg:h-[540px]"
        } ${placementMode ? "cursor-crosshair" : dragging ? "cursor-grabbing" : "cursor-grab"}`}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      >
        <div
          className="relative h-full w-full flex items-center justify-center transition-transform duration-75"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          }}
        >
          <div className="relative inline-block max-h-full max-w-full" onClick={handleImageClick}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={aerialImage.image_url}
              alt={aerialImage.title}
              draggable={false}
              className="max-h-[540px] w-auto object-contain"
            />

            {/* Camera Markers */}
            {mappedCameras.map((cam) => {
              const meta = CAMERA_STATUS_META[cam.status];
              const isSelected = cam.id === selectedCameraId;
              return (
                <button
                  key={cam.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectCamera(cam);
                  }}
                  style={{
                    left: `${cam.marker_x}%`,
                    top: `${cam.marker_y}%`,
                  }}
                  className="group absolute -translate-x-1/2 -translate-y-1/2 focus:outline-none"
                  title={`${cam.name} (${meta.label})`}
                >
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-full border-2 shadow-lg transition-transform ${
                      isSelected
                        ? "scale-125 border-white bg-slate-900 text-white ring-4 ring-white/30"
                        : "border-white bg-slate-900/90 text-white hover:scale-110"
                    }`}
                  >
                    <CameraIcon className="h-4 w-4" />
                  </span>
                  <span
                    className={`absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-white ${meta.dotClass}`}
                  />
                  <span className="pointer-events-none absolute left-1/2 top-11 -translate-x-1/2 whitespace-nowrap rounded-lg bg-slate-950/90 px-2.5 py-1 text-[11px] font-medium text-white opacity-95 shadow-md">
                    {cam.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Camera Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-slate-950 px-4 py-2.5 text-[11px] text-slate-300">
        <div className="flex flex-wrap items-center gap-4">
          <span className="font-semibold text-white">Camera Legend:</span>
          {Object.entries(CAMERA_STATUS_META).map(([key, meta]) => (
            <span key={key} className="inline-flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
              {meta.label}
            </span>
          ))}
        </div>
        <span className="text-slate-400">
          {mappedCameras.length} marker{mappedCameras.length === 1 ? "" : "s"} placed · Zoom{" "}
          {Math.round(zoom * 100)}%
        </span>
      </div>
    </div>
  );
}
