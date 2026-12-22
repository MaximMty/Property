"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  Crosshair,
  ExternalLink,
  Home,
  Layers,
  MapPin,
  Navigation,
  Orbit,
  RotateCw,
  Ruler,
  Satellite,
  ShieldCheck,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  Waves,
  X,
} from "lucide-react";
import { formatDMS, getGoogleMapsUrl } from "@/lib/mentawai-v3/geo";
import {
  V3_LIGHTING_PRESETS,
  V3_STATUS_STYLE,
  type RealMentawaiPlot,
  type V3CameraPreset,
  type V3PlotStatus,
  type V3TimeOfDay,
} from "@/lib/mentawai-v3/plots";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export interface V3RealtorHudProps {
  plots: RealMentawaiPlot[];
  selectedPlot: RealMentawaiPlot | null;
  hoveredPlot: RealMentawaiPlot | null;
  statusFilter: V3PlotStatus | "all";
  onStatusFilterChange: (filter: V3PlotStatus | "all") => void;
  timeOfDay: V3TimeOfDay;
  onTimeOfDayChange: (tod: V3TimeOfDay) => void;
  cameraPreset: V3CameraPreset;
  onCameraPresetChange: (preset: V3CameraPreset) => void;
  autoRotate: boolean;
  onToggleAutoRotate: () => void;
  showVillaConcept: boolean;
  onToggleVillaConcept: () => void;
  showSurfBreaks: boolean;
  onToggleSurfBreaks: () => void;
  imageryTier: "loading" | "z15" | "z16" | "z18";
  cameraAltitudeM: number;
  selectedElevationM: number;
  onSelectPlot: (plotId: string) => void;
  onClearSelection: () => void;
  onOpenInquiry: (plot: RealMentawaiPlot) => void;
}

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

const numberFormatter = new Intl.NumberFormat("en-US");

const TIME_OF_DAY_OPTIONS: Array<{
  id: V3TimeOfDay;
  label: string;
  wib: string;
  icon: React.ComponentType<{ className?: string }>;
  activeIconClass: string;
}> = [
  {
    id: "morning",
    label: "Morning",
    wib: V3_LIGHTING_PRESETS.morning.localTime,
    icon: Sunrise,
    activeIconClass: "text-amber-300",
  },
  {
    id: "midday",
    label: "Midday",
    wib: V3_LIGHTING_PRESETS.midday.localTime,
    icon: Sun,
    activeIconClass: "text-sky-300",
  },
  {
    id: "sunset",
    label: "Sunset",
    wib: V3_LIGHTING_PRESETS.sunset.localTime,
    icon: Sunset,
    activeIconClass: "text-orange-300",
  },
];

const CAMERA_PRESET_OPTIONS: Array<{
  id: Exclude<V3CameraPreset, "overview">;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "plot-orbit", label: "360° Orbit", icon: Orbit },
  { id: "low-drone", label: "Low Drone", icon: Navigation },
  { id: "top-down", label: "Top-Down", icon: Layers },
];

const IMAGERY_TIER_META: Record<
  V3RealtorHudProps["imageryTier"],
  { label: string; shortLabel: string; dotClass: string; badgeClass: string }
> = {
  loading: {
    label: "Syncing Satellite…",
    shortLabel: "Syncing…",
    dotClass: "bg-amber-400 animate-pulse",
    badgeClass: "border-amber-200/80 bg-amber-50/90 text-amber-800",
  },
  z15: {
    label: "z15 Satellite",
    shortLabel: "z15 Base",
    dotClass: "bg-sky-500",
    badgeClass: "border-sky-200/80 bg-sky-50/90 text-sky-800",
  },
  z16: {
    label: "2K Satellite HD",
    shortLabel: "z16 HD",
    dotClass: "bg-emerald-500",
    badgeClass: "border-emerald-200/85 bg-emerald-50/90 text-emerald-800",
  },
  z18: {
    label: "Ultra-HD 0.6m/px",
    shortLabel: "Ultra-HD 0.6m/px",
    dotClass: "bg-emerald-400",
    badgeClass: "border-emerald-300/80 bg-slate-900 text-emerald-300",
  },
};

function getPrimaryActionLabel(status: V3PlotStatus): string {
  if (status === "reserved") return "Join Priority Waitlist";
  if (status === "sold") return "Inquire Comparable Plots";
  return "Reserve / Request Private Viewing";
}

function getPriceSublabel(status: V3PlotStatus): string {
  if (status === "reserved") return "Reserved · 14-Day Hold";
  if (status === "sold") return "Sold · Active BuildView";
  return "Guide Price (USD)";
}

export function V3RealtorHud({
  plots,
  selectedPlot,
  hoveredPlot,
  statusFilter,
  onStatusFilterChange,
  timeOfDay,
  onTimeOfDayChange,
  cameraPreset,
  onCameraPresetChange,
  autoRotate,
  onToggleAutoRotate,
  showVillaConcept,
  onToggleVillaConcept,
  showSurfBreaks,
  onToggleSurfBreaks,
  imageryTier,
  cameraAltitudeM,
  selectedElevationM,
  onSelectPlot,
  onClearSelection,
  onOpenInquiry,
}: V3RealtorHudProps) {
  // Preserve last selected plot briefly during slide-out transition
  const [renderedPlot, setRenderedPlot] = React.useState<RealMentawaiPlot | null>(
    selectedPlot
  );

  React.useEffect(() => {
    if (selectedPlot) {
      setRenderedPlot(selectedPlot);
    }
  }, [selectedPlot]);

  // Allow Esc key to return to Island Overview while respecting open dialogs & form inputs
  React.useEffect(() => {
    if (!selectedPlot) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const openDialog = document.querySelector('[role="dialog"][data-state="open"]');
      if (openDialog) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      onClearSelection();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedPlot, onClearSelection]);

  const statusCounts = React.useMemo(() => {
    const counts: Record<V3PlotStatus, number> = {
      available: 0,
      reserved: 0,
      sold: 0,
    };
    for (const p of plots) {
      counts[p.status] += 1;
    }
    return counts;
  }, [plots]);

  const filterPills = React.useMemo<
    Array<{
      id: V3PlotStatus | "all";
      label: string;
      count: number;
      dotClass?: string;
    }>
  >(
    () => [
      { id: "all", label: "All", count: plots.length },
      {
        id: "available",
        label: "Available",
        count: statusCounts.available,
        dotClass: V3_STATUS_STYLE.available.dotClass,
      },
      {
        id: "reserved",
        label: "Reserved",
        count: statusCounts.reserved,
        dotClass: V3_STATUS_STYLE.reserved.dotClass,
      },
      {
        id: "sold",
        label: "Sold",
        count: statusCounts.sold,
        dotClass: V3_STATUS_STYLE.sold.dotClass,
      },
    ],
    [plots.length, statusCounts]
  );

  // Navigation pool for Previous / Next parcel stepper
  const navigablePlots = React.useMemo(() => {
    if (statusFilter === "all") return plots;
    const filtered = plots.filter((p) => p.status === statusFilter);
    if (selectedPlot && filtered.some((p) => p.id === selectedPlot.id)) {
      return filtered;
    }
    return plots;
  }, [plots, statusFilter, selectedPlot]);

  const currentPlotIndex = React.useMemo(() => {
    if (!selectedPlot) return -1;
    return navigablePlots.findIndex((p) => p.id === selectedPlot.id);
  }, [navigablePlots, selectedPlot]);

  const handleStepPlot = React.useCallback(
    (direction: -1 | 1) => {
      if (navigablePlots.length === 0) return;
      const baseIndex = currentPlotIndex >= 0 ? currentPlotIndex : 0;
      const nextIndex =
        (baseIndex + direction + navigablePlots.length) % navigablePlots.length;
      const nextPlot = navigablePlots[nextIndex];
      if (nextPlot) {
        onSelectPlot(nextPlot.id);
      }
    },
    [navigablePlots, currentPlotIndex, onSelectPlot]
  );

  const drawerOpen = selectedPlot !== null;
  const drawerPlot = selectedPlot ?? renderedPlot;
  const imageryMeta = IMAGERY_TIER_META[imageryTier];
  const formattedAltitudeM = numberFormatter.format(
    Math.max(0, Math.round(Number.isFinite(cameraAltitudeM) ? cameraAltitudeM : 0))
  );
  const roundedSelectedElevation = Math.max(
    0,
    Math.round(Number.isFinite(selectedElevationM) ? selectedElevationM : 0)
  );
  const activeLightingMeta = V3_LIGHTING_PRESETS[timeOfDay];

  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none overflow-hidden">
      {/* ================================================================= */}
      {/* 1. TOP FLOATING ARCHITECTURAL GEOSPATIAL BAR                      */}
      {/* ================================================================= */}
      <header className="pointer-events-none fixed inset-x-3 top-3 z-30 flex flex-col gap-2 sm:inset-x-5 sm:top-4 xl:flex-row xl:items-center xl:justify-between">
        {/* Left Capsule: BuildView Mark + Pulau Karangmajat Identity + Nav Pills */}
        <div className="pointer-events-auto flex shrink-0 items-center justify-between gap-2 rounded-2xl border border-white/65 bg-white/[0.90] px-2.5 py-1.5 shadow-elevated backdrop-blur-xl sm:justify-start sm:gap-2.5 sm:px-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm ring-1 ring-slate-800/10">
              <Building2 className="h-4 w-4 text-emerald-300" />
            </div>
            <div className="min-w-0 leading-tight">
              <div className="flex items-center gap-1.5">
                <span className="truncate font-display text-sm font-semibold tracking-tight text-slate-900">
                  Pulau Karangmajat
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-semibold leading-none tracking-wide text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  Real 3D · v3
                </span>
              </div>
              <p className="truncate text-[11px] font-medium text-slate-500">
                Mentawai · West Sumatra
              </p>
            </div>
          </div>

          <div className="hidden h-6 w-px shrink-0 bg-slate-200/85 sm:block" />

          <nav
            className="flex shrink-0 items-center gap-1"
            aria-label="Primary BuildView navigation"
          >
            <div className="hidden items-center rounded-full border border-slate-200/85 bg-slate-100/85 p-0.5 sm:flex">
              <Link
                href="/"
                title="Classic Home (v1)"
                className="rounded-full px-2 py-1 text-[11px] font-semibold text-slate-600 transition-colors hover:bg-white hover:text-slate-900"
              >
                v1
              </Link>
              <Link
                href="/v2"
                title="Interactive 3D Island (v2)"
                className="rounded-full px-2 py-1 text-[11px] font-semibold text-slate-600 transition-colors hover:bg-white hover:text-slate-900"
              >
                v2
              </Link>
            </div>
            <Link
              href="/login"
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-slate-900 px-3 py-1.5 text-xs font-medium text-white shadow-sm transition-colors hover:bg-slate-800"
            >
              <span>Owner Portal</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-slate-300" />
            </Link>
          </nav>
        </div>

        {/* Center + Right Controls Row */}
        <div className="pointer-events-none flex flex-wrap items-center justify-between gap-2 xl:flex-1 xl:flex-nowrap xl:justify-between xl:pl-2">
          {/* Center Capsule: Availability Filter Pills + Surf Breaks Layer Toggle */}
          <div className="pointer-events-auto flex max-w-full items-center gap-0.5 overflow-x-auto rounded-2xl border border-white/65 bg-white/[0.90] p-1 shadow-elevated backdrop-blur-xl xl:mx-auto">
            <div
              role="group"
              aria-label="Filter parcels by availability"
              className="flex items-center gap-0.5"
            >
              {filterPills.map((pill) => {
                const active = statusFilter === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => onStatusFilterChange(pill.id)}
                    aria-pressed={active}
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1.5 rounded-xl px-2 py-1.5 text-xs font-medium transition-all",
                      active
                        ? "bg-slate-900 text-white shadow-sm"
                        : "text-slate-600 hover:bg-slate-900/[0.05] hover:text-slate-900"
                    )}
                  >
                    {pill.dotClass && (
                      <span
                        className={cn(
                          "h-2 w-2 shrink-0 rounded-full",
                          pill.dotClass,
                          active && "ring-2 ring-white/30"
                        )}
                      />
                    )}
                    <span>{pill.label}</span>
                    <span
                      className={cn(
                        "text-[11px] tabular-nums",
                        active ? "text-slate-300" : "text-slate-400"
                      )}
                    >
                      ({pill.count})
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mx-0.5 h-5 w-px shrink-0 bg-slate-200/90" />

            {/* Surf Breaks Layer Toggle */}
            <button
              type="button"
              onClick={onToggleSurfBreaks}
              aria-pressed={showSurfBreaks}
              title="Toggle Mentawai surf break beacons: Rifles, Kandui Left, 4 Bobs, Baby Kandui"
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-all",
                showSurfBreaks
                  ? "border-sky-200/90 bg-sky-50/95 text-sky-800 shadow-xs"
                  : "border-transparent text-slate-600 hover:bg-slate-900/[0.05] hover:text-slate-900"
              )}
            >
              <Waves
                className={cn(
                  "h-3.5 w-3.5 shrink-0",
                  showSurfBreaks ? "text-sky-600" : "text-slate-400"
                )}
              />
              <span>Surf Breaks</span>
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full transition-colors",
                  showSurfBreaks ? "bg-sky-500" : "bg-slate-300"
                )}
              />
            </button>
          </div>

          {/* Right Capsule: Equatorial Sun / Time-of-Day Switcher */}
          <div
            role="group"
            aria-label="Equatorial solar time of day"
            className="pointer-events-auto flex items-center gap-1 rounded-2xl border border-white/65 bg-white/[0.90] p-1.5 shadow-elevated backdrop-blur-xl"
          >
            {TIME_OF_DAY_OPTIONS.map((option) => {
              const Icon = option.icon;
              const active = timeOfDay === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => onTimeOfDayChange(option.id)}
                  aria-pressed={active}
                  title={`${option.label} · ${option.wib}`}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium transition-all",
                    active
                      ? "bg-slate-900 text-white shadow-sm"
                      : "text-slate-600 hover:bg-slate-900/[0.05] hover:text-slate-900"
                  )}
                >
                  <Icon
                    className={cn(
                      "h-3.5 w-3.5 shrink-0",
                      active ? option.activeIconClass : "text-slate-500"
                    )}
                  />
                  <span className="hidden sm:inline">{option.label}</span>
                </button>
              );
            })}
            <div className="mx-0.5 hidden h-5 w-px bg-slate-200/90 2xl:block" />
            <span
              className="hidden whitespace-nowrap px-2 font-mono text-[11px] font-medium tabular-nums text-slate-500 2xl:inline-block"
              title="West Indonesia Time (Mentawai Local Solar Time)"
            >
              {activeLightingMeta.localTime}
            </span>
          </div>
        </div>
      </header>

      {/* ================================================================= */}
      {/* 2. FLOATING HOVER CARD (Bottom-Center, hoveredPlot && !selected)  */}
      {/* ================================================================= */}
      {hoveredPlot && !selectedPlot && (
        <div
          className="pointer-events-none fixed bottom-[180px] left-1/2 z-20 w-[min(calc(100vw-1.5rem),440px)] -translate-x-1/2 transition-all duration-200 sm:bottom-[184px] 2xl:bottom-5"
          role="status"
          aria-live="polite"
        >
          <div className="overflow-hidden rounded-2xl border border-white/75 bg-white/[0.92] shadow-elevated backdrop-blur-xl">
            <div className="p-3.5">
              <div className="flex items-start justify-between gap-2.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex shrink-0 whitespace-nowrap items-center rounded-md bg-slate-900 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white">
                      {hoveredPlot.code}
                    </span>
                    <h3 className="truncate font-display text-sm font-semibold text-slate-900">
                      {hoveredPlot.name}
                    </h3>
                  </div>

                  {/* Verified Real GPS + Nearest Surf Break */}
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1 font-mono text-[10.5px] font-medium text-slate-600">
                      <Crosshair className="h-3 w-3 shrink-0 text-emerald-600" />
                      <span>
                        {formatDMS(
                          hoveredPlot.centerLatLon[0],
                          hoveredPlot.centerLatLon[1]
                        )}
                      </span>
                    </span>
                    <span className="text-slate-300">·</span>
                    <span className="inline-flex min-w-0 items-center gap-1 truncate">
                      <Waves className="h-3 w-3 shrink-0 text-sky-600" />
                      <span className="truncate font-medium text-slate-700">
                        {hoveredPlot.nearestSurfBreak}
                      </span>
                    </span>
                  </div>
                </div>

                <Badge
                  className={cn(
                    "shrink-0 border text-[11px]",
                    V3_STATUS_STYLE[hoveredPlot.status].badgeClass
                  )}
                >
                  <span
                    className={cn(
                      "h-1.5 w-1.5 rounded-full",
                      V3_STATUS_STYLE[hoveredPlot.status].dotClass
                    )}
                  />
                  {V3_STATUS_STYLE[hoveredPlot.status].label}
                </Badge>
              </div>

              <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-slate-200/75 bg-slate-50/85 px-3 py-2">
                <div>
                  <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                    Price USD
                  </p>
                  <p className="font-display text-sm font-semibold text-slate-900">
                    {currencyFormatter.format(hoveredPlot.priceUsd)}
                  </p>
                </div>
                <div className="h-6 w-px bg-slate-200/80" />
                <div>
                  <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                    Land Area
                  </p>
                  <p className="font-display text-sm font-semibold text-slate-900">
                    {numberFormatter.format(hoveredPlot.areaSqm)} m²
                  </p>
                </div>
                <div className="h-6 w-px bg-slate-200/80" />
                <div className="text-right">
                  <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                    Price / m²
                  </p>
                  <p className="font-display text-sm font-semibold text-slate-900">
                    {currencyFormatter.format(hoveredPlot.pricePerSqm)}/m²
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-slate-200/75 bg-slate-900/[0.035] px-3.5 py-2 text-[11px] font-semibold text-slate-700">
              <span className="truncate">Click to fly in · z18 Ultra-HD 360° →</span>
              <span className="ml-2 shrink-0 text-[10px] font-medium text-slate-400">
                {hoveredPlot.zone}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* 3. BOTTOM-LEFT GEOSPATIAL TELEMETRY & PARCEL STRIP                */}
      {/* ================================================================= */}
      {!selectedPlot ? (
        <div className="pointer-events-auto fixed bottom-3 left-3 right-3 z-20 sm:bottom-5 sm:left-5 sm:right-auto sm:w-auto sm:max-w-[560px]">
          <div className="rounded-2xl border border-white/65 bg-white/[0.90] p-3 shadow-elevated backdrop-blur-xl sm:p-3.5">
            {/* Compact Luxury Studio Island Card Header */}
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                  <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  <span className="truncate">
                    PULAU KARANGMAJAT · MENTAWAI ARCHIPELAGO
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold tracking-tight text-slate-900">
                    <Crosshair className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <span>1°54&apos;52&quot;S · 99°18&apos;09&quot;E</span>
                  </span>
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                      imageryMeta.badgeClass
                    )}
                  >
                    <span className={cn("h-1.5 w-1.5 rounded-full", imageryMeta.dotClass)} />
                    <span>{imageryMeta.label}</span>
                  </span>
                </div>
              </div>

              <span className="hidden shrink-0 rounded-full border border-emerald-200/90 bg-emerald-50/90 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 sm:inline-flex">
                {statusCounts.available} Available Now
              </span>
            </div>

            {/* Horizontal Scrollable Quick-Select Parcel Pills (KM-01 .. KM-07) */}
            <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {plots.map((plot) => {
                const statusStyle = V3_STATUS_STYLE[plot.status];
                const matchesFilter =
                  statusFilter === "all" || plot.status === statusFilter;
                const isHovered = hoveredPlot?.id === plot.id;

                return (
                  <button
                    key={plot.id}
                    type="button"
                    onClick={() => onSelectPlot(plot.id)}
                    title={`${plot.code} · ${plot.name} (${statusStyle.label})`}
                    className={cn(
                      "group inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-all",
                      isHovered
                        ? "border-slate-900 bg-slate-900 text-white shadow-sm"
                        : "border-slate-200/90 bg-white/95 text-slate-800 hover:border-slate-400 hover:bg-white hover:shadow-sm",
                      !matchesFilter && !isHovered && "opacity-40 hover:opacity-100"
                    )}
                  >
                    <span
                      className={cn(
                        "h-2 w-2 shrink-0 rounded-full",
                        statusStyle.dotClass,
                        isHovered && "ring-2 ring-white/40"
                      )}
                    />
                    <span className="whitespace-nowrap font-mono text-[11px] tracking-tight">
                      {plot.code}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Subtle Geospatial Attribution & Controls Metadata Line */}
            <div className="mt-2.5 flex items-center gap-1.5 border-t border-slate-200/70 pt-2 text-[10.5px] text-slate-500">
              <Compass className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span className="truncate">
                Drag to orbit · Scroll to zoom · Imagery © Esri, Maxar · DEM © AWS Open Data
              </span>
            </div>
          </div>
        </div>
      ) : (
        /* Selected Plot Floating Back, Stepper & Live Telemetry Cluster (Tablet & Desktop) */
        <div className="pointer-events-auto fixed bottom-5 left-5 z-20 hidden flex-col items-start gap-2 md:flex xl:flex-row xl:items-center">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClearSelection}
              className="inline-flex items-center gap-2 rounded-2xl border border-white/65 bg-white/[0.92] px-3.5 py-2.5 text-xs font-semibold text-slate-900 shadow-elevated backdrop-blur-xl transition-all hover:bg-white active:scale-[0.99]"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-slate-600" />
              <span>Back to Island</span>
              <kbd className="ml-0.5 rounded-md border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-500">
                Esc
              </kbd>
            </button>

            <div className="flex items-center rounded-2xl border border-white/65 bg-white/[0.92] p-1 shadow-elevated backdrop-blur-xl">
              <button
                type="button"
                onClick={() => handleStepPlot(-1)}
                aria-label="Previous parcel"
                title="Previous parcel"
                className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-700 transition-colors hover:bg-slate-900/[0.06] hover:text-slate-900"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="whitespace-nowrap px-2 font-mono text-[11px] font-semibold tabular-nums text-slate-700">
                {selectedPlot.code}
                <span className="mx-1.5 text-slate-300">·</span>
                {currentPlotIndex >= 0 ? currentPlotIndex + 1 : 1} of {navigablePlots.length}
              </span>
              <button
                type="button"
                onClick={() => handleStepPlot(1)}
                aria-label="Next parcel"
                title="Next parcel"
                className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-700 transition-colors hover:bg-slate-900/[0.06] hover:text-slate-900"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Live Compact Geospatial Telemetry Pill */}
          <div
            aria-label="Live drone altitude and satellite imagery tier"
            className="flex items-center gap-2 rounded-2xl border border-white/65 bg-white/[0.92] px-3 py-2 text-[11px] shadow-elevated backdrop-blur-xl"
          >
            <span className="inline-flex items-center gap-1.5 font-mono font-semibold tabular-nums text-slate-800">
              <Satellite className="h-3.5 w-3.5 shrink-0 text-slate-500" />
              <span>Alt {formattedAltitudeM}m</span>
            </span>
            <span className="h-3.5 w-px bg-slate-200/90" />
            <span
              className={cn(
                "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10.5px] font-semibold",
                imageryMeta.badgeClass
              )}
            >
              <span className={cn("h-1.5 w-1.5 rounded-full", imageryMeta.dotClass)} />
              <span>{imageryMeta.label}</span>
            </span>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* 4. RIGHT-SIDE LUXURY GEOSPATIAL REALTOR DRAWER                    */}
      {/* ================================================================= */}
      <aside
        aria-label="Selected Karangmajat parcel details"
        aria-hidden={!drawerOpen}
        className={cn(
          "fixed z-30 flex flex-col transition-all duration-300 ease-out",
          // Mobile: bottom sheet preserving upper 3D island canvas
          "inset-x-3 bottom-3 max-h-[64vh] w-auto",
          // Tablet & Desktop: architectural right-side glass drawer clearing header
          "sm:inset-x-auto sm:bottom-5 sm:right-5 sm:top-[132px] sm:max-h-none sm:w-[416px] sm:max-w-[calc(100vw-2.5rem)] xl:top-[84px]",
          drawerOpen
            ? "pointer-events-auto translate-y-0 opacity-100 sm:translate-x-0"
            : "pointer-events-none translate-y-8 opacity-0 sm:translate-y-0 sm:translate-x-[calc(100%+2rem)]"
        )}
      >
        {drawerPlot && (
          <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-3xl border border-white/75 bg-white/[0.93] shadow-elevated backdrop-blur-xl">
            {/* Compact Mobile Back + Stepper + Telemetry Strip (< md) */}
            <div className="flex items-center justify-between gap-2 border-b border-slate-200/75 bg-slate-50/85 px-4 py-2 md:hidden">
              <button
                type="button"
                onClick={onClearSelection}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to Island</span>
              </button>

              <div className="flex items-center gap-1.5">
                <span className="rounded-full border border-slate-200 bg-white px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-slate-600">
                  Alt {formattedAltitudeM}m
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleStepPlot(-1)}
                    aria-label="Previous parcel"
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <span className="px-1 font-mono text-[11px] font-medium tabular-nums text-slate-500">
                    {currentPlotIndex >= 0 ? currentPlotIndex + 1 : 1}/{navigablePlots.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleStepPlot(1)}
                    aria-label="Next parcel"
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Sticky Drawer Header */}
            <div className="shrink-0 border-b border-slate-200/75 px-5 pb-4 pt-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex shrink-0 whitespace-nowrap items-center rounded-full bg-slate-900 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-white">
                    {drawerPlot.code}
                  </span>
                  <Badge
                    className={cn(
                      "border",
                      V3_STATUS_STYLE[drawerPlot.status].badgeClass
                    )}
                  >
                    <span
                      className={cn(
                        "h-1.5 w-1.5 rounded-full",
                        V3_STATUS_STYLE[drawerPlot.status].dotClass
                      )}
                    />
                    {V3_STATUS_STYLE[drawerPlot.status].label}
                  </Badge>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                    <MapPin className="h-3 w-3 text-slate-400" />
                    {drawerPlot.zone}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={onClearSelection}
                  aria-label="Close parcel drawer"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200/80 bg-white/85 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <h2 className="mt-2.5 font-display text-xl font-semibold leading-snug tracking-tight text-slate-900">
                {drawerPlot.name}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                {drawerPlot.tagline}
              </p>
            </div>

            {/* Scrollable Geospatial Dossier Body */}
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {/* Real Location Verification Strip */}
              <div className="rounded-2xl border border-slate-200/85 bg-slate-900/[0.035] px-3.5 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                    Verified Real GPS · Pulau Karangmajat
                  </p>
                  <a
                    href={getGoogleMapsUrl(
                      drawerPlot.centerLatLon[0],
                      drawerPlot.centerLatLon[1],
                      18
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-slate-200/90 bg-white px-2 py-1 text-[10.5px] font-semibold text-slate-800 shadow-xs transition-all hover:border-slate-900 hover:bg-slate-900 hover:text-white"
                  >
                    <span>Verify on Google Maps</span>
                    <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                </div>
                <p className="mt-1.5 flex items-center gap-1.5 font-mono text-xs font-semibold tracking-tight text-slate-800">
                  <Crosshair className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  <span className="whitespace-nowrap">
                    {formatDMS(
                      drawerPlot.centerLatLon[0],
                      drawerPlot.centerLatLon[1]
                    )}
                  </span>
                </p>
              </div>

              {/* 2x2 Geospatial Architectural Metrics Grid */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl border border-slate-200/75 bg-slate-50/85 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Guide Price
                  </p>
                  <p className="mt-1 font-display text-lg font-semibold tracking-tight text-slate-900">
                    {currencyFormatter.format(drawerPlot.priceUsd)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {getPriceSublabel(drawerPlot.status)}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200/75 bg-slate-50/85 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Land Area
                  </p>
                  <p className="mt-1 font-display text-lg font-semibold tracking-tight text-slate-900">
                    {numberFormatter.format(drawerPlot.areaSqm)} m²
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {currencyFormatter.format(drawerPlot.pricePerSqm)} / m²
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200/75 bg-slate-50/85 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Real Elevation
                  </p>
                  <p className="mt-1 font-display text-lg font-semibold tabular-nums tracking-tight text-slate-900">
                    +{roundedSelectedElevation}m ASL
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    AWS DEM · Sea Level
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200/75 bg-slate-50/85 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Beach Frontage
                  </p>
                  <p className="mt-1 font-display text-lg font-semibold tracking-tight text-slate-900">
                    {drawerPlot.frontageM}m
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Coastline / Perimeter
                  </p>
                </div>
              </div>

              {/* 3D Drone & Concept Controls Card */}
              <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white/95 p-3.5 shadow-card">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    3D Drone &amp; Concept
                  </span>
                  <button
                    type="button"
                    onClick={onToggleAutoRotate}
                    aria-pressed={autoRotate}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-all",
                      autoRotate
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : "border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:text-slate-900"
                    )}
                  >
                    <RotateCw
                      className={cn(
                        "h-3 w-3",
                        autoRotate && "animate-spin text-emerald-600"
                      )}
                      style={autoRotate ? { animationDuration: "6s" } : undefined}
                    />
                    <span>Auto-Rotate</span>
                  </button>
                </div>

                {/* Segmented Drone Camera Presets */}
                <div
                  role="group"
                  aria-label="3D drone camera presets"
                  className="grid grid-cols-3 gap-1 rounded-xl border border-slate-200/70 bg-slate-100/85 p-1"
                >
                  {CAMERA_PRESET_OPTIONS.map((preset) => {
                    const Icon = preset.icon;
                    const active = cameraPreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => onCameraPresetChange(preset.id)}
                        aria-pressed={active}
                        className={cn(
                          "inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-all",
                          active
                            ? "bg-slate-900 text-white shadow-sm"
                            : "text-slate-600 hover:text-slate-900"
                        )}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{preset.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Accessible 3D Villa Concept Toggle */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={showVillaConcept}
                  onClick={onToggleVillaConcept}
                  className={cn(
                    "flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition-all",
                    showVillaConcept
                      ? "border-emerald-200/90 bg-emerald-50/75"
                      : "border-slate-200/80 bg-slate-50/75 hover:border-slate-300 hover:bg-slate-50"
                  )}
                >
                  <div className="flex items-start gap-2.5">
                    <div
                      className={cn(
                        "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-colors",
                        showVillaConcept
                          ? "bg-emerald-600 text-white shadow-sm"
                          : "border border-slate-200/80 bg-white text-slate-600"
                      )}
                    >
                      {drawerPlot.status === "sold" ? (
                        <Home className="h-4 w-4" />
                      ) : (
                        <Sparkles className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900">
                        {drawerPlot.status === "sold"
                          ? "Show Active BuildView Villa"
                          : "Preview 3D Villa Concept"}
                      </p>
                      <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                        {drawerPlot.status === "sold"
                          ? "Inspect the custom residence currently monitored on KM-07"
                          : "Place a scale tropical luxury villa & infinity pool on real terrain"}
                      </p>
                    </div>
                  </div>

                  {/* Crisp Switch Track */}
                  <span
                    aria-hidden="true"
                    className={cn(
                      "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors",
                      showVillaConcept ? "bg-emerald-600" : "bg-slate-300"
                    )}
                  >
                    <span
                      className={cn(
                        "inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform",
                        showVillaConcept ? "translate-x-6" : "translate-x-1"
                      )}
                    />
                  </span>
                </button>
              </div>

              {/* Property & Surf Dossier */}
              <div className="space-y-3">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Property &amp; Surf Dossier
                </h3>

                <div className="divide-y divide-slate-200/70 rounded-2xl border border-slate-200/75 bg-slate-50/75">
                  <div className="flex items-start gap-3 px-3.5 py-2.5">
                    <Waves className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Nearest World-Class Surf Break
                      </p>
                      <p className="mt-0.5 text-xs font-semibold text-slate-900">
                        {drawerPlot.nearestSurfBreak}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {drawerPlot.paddleDistance}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 px-3.5 py-2.5">
                    <Sunset className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Orientation &amp; Sunset Aspect
                      </p>
                      <p className="mt-0.5 text-xs font-medium text-slate-800">
                        {drawerPlot.sunsetAspect}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 px-3.5 py-2.5">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Legal Title Structure
                      </p>
                      <p className="mt-0.5 text-xs font-medium text-slate-800">
                        {drawerPlot.titleStructure}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 px-3.5 py-2.5">
                    <Ruler className="mt-0.5 h-4 w-4 shrink-0 text-slate-600" />
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Architectural Build Envelope
                      </p>
                      <p className="mt-0.5 text-xs font-medium text-slate-800">
                        {drawerPlot.buildEnvelope}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Full Architectural Description */}
                <p className="text-xs leading-relaxed text-slate-600">
                  {drawerPlot.description}
                </p>

                {/* Bulleted Highlights with Emerald Checkmarks */}
                <ul className="space-y-2 pt-0.5">
                  {drawerPlot.highlights.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2.5 text-xs leading-snug text-slate-700"
                    >
                      <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                        <Check className="h-2.5 w-2.5 stroke-[3]" />
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Sticky Footer Actions */}
            <div className="shrink-0 space-y-2 border-t border-slate-200/80 bg-white/95 px-5 py-3.5">
              <Button
                type="button"
                size="lg"
                onClick={() => onOpenInquiry(drawerPlot)}
                className="w-full rounded-xl"
              >
                <span>{getPrimaryActionLabel(drawerPlot.status)}</span>
                <ArrowRight className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                size="default"
                asChild
                className="w-full rounded-xl border-slate-200/90 bg-white/95 text-slate-700 hover:bg-slate-50"
              >
                <Link href="/login">
                  <Building2 className="h-3.5 w-3.5 text-slate-500" />
                  <span>Track Villa Build in BuildView</span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-slate-400" />
                </Link>
              </Button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
