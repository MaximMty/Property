"use client";

import * as React from "react";
import Link from "next/link";
import { formatDMS, getGoogleMapsUrl } from "@/lib/mentawai-v3/geo";
import {
  type RealMentawaiPlot,
  type V3CameraPreset,
  type V3PlotStatus,
  type V3TimeOfDay,
} from "@/lib/mentawai-v3/plots";
import { cn } from "@/lib/utils";
import {
  ArchipelagoMark,
  ArrowLeftGlyph,
  ArrowUpRightGlyph,
  CheckHairlineGlyph,
  ChevronLeftGlyph,
  ChevronRightGlyph,
  ChevronUpGlyph,
  CloseGlyph,
  MapControlsGlyph,
  VillaPlanGlyph,
} from "./v3-glyphs";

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

const EDITORIAL_SERIF = "font-[family-name:var(--font-editorial)]";

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

const numberFormatter = new Intl.NumberFormat("en-US");

const STATUS_META: Record<
  V3PlotStatus,
  {
    label: string;
    textClass: string;
    dotClass: string;
  }
> = {
  available: {
    label: "Available",
    textClass: "text-[#1F6E4A]",
    dotClass: "bg-[#1F6E4A]",
  },
  reserved: {
    label: "Reserved",
    textClass: "text-[#A16207]",
    dotClass: "bg-[#A16207]",
  },
  sold: {
    label: "Sold",
    textClass: "text-[#78716C]",
    dotClass: "bg-[#78716C]",
  },
};

const LIGHT_OPTIONS: Array<{ id: V3TimeOfDay; label: string }> = [
  { id: "morning", label: "Morning" },
  { id: "midday", label: "Midday" },
  { id: "sunset", label: "Sunset" },
];

const VIEWPOINT_OPTIONS: Array<{
  id: Exclude<V3CameraPreset, "overview">;
  label: string;
}> = [
  { id: "plot-orbit", label: "360° Orbit" },
  { id: "low-drone", label: "Low Drone" },
  { id: "top-down", label: "Top-Down" },
];

function getPrimaryCtaLabel(status: V3PlotStatus): string {
  if (status === "reserved") return "Join Priority Waitlist";
  if (status === "sold") return "Inquire Comparable Land";
  return "Request Private Dossier";
}

function getPriceSublabel(status: V3PlotStatus): string {
  if (status === "reserved") return "14-day buyer hold";
  if (status === "sold") return "Sold · active build";
  return "USD guide";
}

function formatConciseBreak(breakName: string): string {
  const lower = breakName.toLowerCase();
  if (lower.includes("rifles")) return "Rifles reef";
  if (lower.includes("kandui left")) return "Kandui Left";
  if (lower.includes("baby kandui")) return "Baby Kandui";
  if (lower.includes("4 bobs")) return "4 Bobs reef";
  if (lower.includes("all 4")) return "All 4 breaks";
  return breakName;
}

interface DossierContentProps {
  plot: RealMentawaiPlot;
  elevationM: number;
  cameraPreset: V3CameraPreset;
  onCameraPresetChange: (preset: V3CameraPreset) => void;
  autoRotate: boolean;
  onToggleAutoRotate: () => void;
  showVillaConcept: boolean;
  onToggleVillaConcept: () => void;
  variant: "desktop" | "mobile";
}

function EditorialDossierBody({
  plot,
  elevationM,
  cameraPreset,
  onCameraPresetChange,
  autoRotate,
  onToggleAutoRotate,
  showVillaConcept,
  onToggleVillaConcept,
  variant,
}: DossierContentProps) {
  const coordinatesDms = formatDMS(plot.centerLatLon[0], plot.centerLatLon[1]);
  const mapsUrl = getGoogleMapsUrl(
    plot.centerLatLon[0],
    plot.centerLatLon[1],
    18
  );

  const villaOffSublabel =
    variant === "mobile"
      ? "Optional · Visualize architectural footprint on this parcel"
      : "Off · Pure land view";

  return (
    <div className="space-y-5">
      {/* Flat 2x2 Hairline Architectural Metrics Ledger */}
      <div className="grid grid-cols-2 border-y border-stone-900/10">
        <div className="border-b border-r border-stone-900/10 py-3 pr-3">
          <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">
            Guide Price
          </p>
          <p className="mt-1 text-[17px] font-medium tabular-nums tracking-[-0.01em] text-[#161614]">
            {currencyFormatter.format(plot.priceUsd)}
          </p>
          <p className="mt-0.5 text-[11px] text-stone-500">
            {getPriceSublabel(plot.status)}
          </p>
        </div>

        <div className="border-b border-stone-900/10 py-3 pl-3.5">
          <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">
            Land Area
          </p>
          <p className="mt-1 text-[17px] font-medium tabular-nums tracking-[-0.01em] text-[#161614]">
            {numberFormatter.format(plot.areaSqm)} m²
          </p>
          <p className="mt-0.5 text-[11px] tabular-nums text-stone-500">
            {currencyFormatter.format(plot.pricePerSqm)} / m²
          </p>
        </div>

        <div className="border-r border-stone-900/10 py-3 pr-3">
          <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">
            Elevation
          </p>
          <p className="mt-1 text-[17px] font-medium tabular-nums tracking-[-0.01em] text-[#161614]">
            +{elevationM}m
          </p>
          <p className="mt-0.5 text-[11px] text-stone-500">Above sea level</p>
        </div>

        <div className="py-3 pl-3.5">
          <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">
            Frontage
          </p>
          <p className="mt-1 text-[17px] font-medium tabular-nums tracking-[-0.01em] text-[#161614]">
            {plot.frontageM}m
          </p>
          <p className="mt-0.5 text-[11px] text-stone-500">{plot.zone}</p>
        </div>
      </div>

      {/* Compact 1-Row Viewpoint Control */}
      <div>
        <p className="mb-2 text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">
          Viewpoint
        </p>
        <div
          role="group"
          aria-label="Parcel camera viewpoint"
          className="grid grid-cols-4 divide-x divide-stone-900/10 overflow-hidden rounded-md border border-stone-900/[0.12]"
        >
          {VIEWPOINT_OPTIONS.map((option) => {
            const active = cameraPreset === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => onCameraPresetChange(option.id)}
                aria-pressed={active}
                className={cn(
                  "px-1.5 py-2 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-[#161614]/40",
                  active
                    ? "bg-[#161614] text-[#F8F6F1]"
                    : "bg-transparent text-stone-600 hover:bg-stone-900/[0.04] hover:text-[#161614]"
                )}
              >
                <span className="block truncate">{option.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={onToggleAutoRotate}
            aria-pressed={autoRotate}
            className={cn(
              "px-1.5 py-2 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-[#161614]/40",
              autoRotate
                ? "bg-[#161614] text-[#F8F6F1]"
                : "bg-transparent text-stone-600 hover:bg-stone-900/[0.04] hover:text-[#161614]"
            )}
          >
            Auto
          </button>
        </div>
      </div>

      {/* Understated Hairline Optional Villa Concept Overlay Row */}
      <button
        type="button"
        role="switch"
        aria-checked={showVillaConcept}
        onClick={onToggleVillaConcept}
        className="flex w-full items-center justify-between gap-3 border-y border-stone-900/10 py-3 text-left transition-colors hover:bg-stone-900/[0.025] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#161614]/35"
      >
        <div className="flex min-w-0 items-start gap-2.5">
          <VillaPlanGlyph className="mt-0.5 h-4 w-4 shrink-0 text-[#161614]/75" />
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#161614]">
              Villa Concept Overlay
            </p>
            <p className="mt-0.5 text-[11px] leading-snug text-stone-500">
              {showVillaConcept
                ? "On · Architectural preview"
                : villaOffSublabel}
            </p>
          </div>
        </div>

        <span
          aria-hidden="true"
          className={cn(
            "relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full transition-colors",
            showVillaConcept ? "bg-[#161614]" : "bg-stone-900/15"
          )}
        >
          <span
            className={cn(
              "inline-block h-3.5 w-3.5 rounded-full bg-[#F8F6F1] transition-transform",
              showVillaConcept ? "translate-x-[15px]" : "translate-x-[2px]"
            )}
          />
        </span>
      </button>

      {/* Hairline Dossier Ledger */}
      <div>
        <p className="mb-2 text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">
          Dossier
        </p>

        <dl className="divide-y divide-stone-900/10 border-y border-stone-900/10 text-xs">
          <div className="py-2.5">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[11px] text-stone-500">Coordinates</dt>
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[11px] font-medium text-[#161614] underline decoration-stone-900/25 underline-offset-4 transition-colors hover:decoration-[#161614]"
              >
                <span>Google Maps</span>
                <ArrowUpRightGlyph className="h-3 w-3" />
              </a>
            </div>
            <dd className="mt-1 whitespace-nowrap font-mono text-[11px] tabular-nums text-[#161614]">
              {coordinatesDms}
            </dd>
          </div>

          <div className="flex items-start justify-between gap-4 py-2.5">
            <dt className="w-[74px] shrink-0 text-[11px] text-stone-500">
              Surf Break
            </dt>
            <dd className="min-w-0 flex-1 text-right">
              <p className="font-medium text-[#161614]">
                {plot.nearestSurfBreak}
              </p>
              <p className="mt-0.5 text-[11px] leading-snug text-stone-500">
                {plot.paddleDistance}
              </p>
            </dd>
          </div>

          <div className="flex items-start justify-between gap-4 py-2.5">
            <dt className="w-[74px] shrink-0 text-[11px] text-stone-500">
              Exposure
            </dt>
            <dd className="min-w-0 flex-1 text-right leading-snug text-[#161614]">
              {plot.sunsetAspect}
            </dd>
          </div>

          <div className="flex items-start justify-between gap-4 py-2.5">
            <dt className="w-[74px] shrink-0 text-[11px] text-stone-500">
              Tenure
            </dt>
            <dd className="min-w-0 flex-1 text-right leading-snug text-[#161614]">
              {plot.titleStructure}
            </dd>
          </div>

          <div className="flex items-start justify-between gap-4 py-2.5">
            <dt className="w-[74px] shrink-0 text-[11px] text-stone-500">
              Envelope
            </dt>
            <dd className="min-w-0 flex-1 text-right leading-snug text-[#161614]">
              {plot.buildEnvelope}
            </dd>
          </div>
        </dl>
      </div>

      {/* Quiet Architectural Narrative + Hairline Em-Dash Notes */}
      <div className="space-y-3 pb-1">
        <p className="text-xs leading-[1.65] text-stone-600">
          {plot.description}
        </p>

        <ul className="space-y-1.5 border-t border-stone-900/10 pt-3">
          {plot.highlights.map((item) => (
            <li
              key={item}
              className="flex items-start gap-2.5 text-xs leading-relaxed text-stone-700"
            >
              <span
                aria-hidden="true"
                className="shrink-0 select-none text-stone-400"
              >
                —
              </span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function V3RealtorHud(props: V3RealtorHudProps) {
  const {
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
    selectedElevationM,
    onSelectPlot,
    onClearSelection,
    onOpenInquiry,
  } = props;

  // Preserve last selected plot briefly during desktop rail exit animation
  const [renderedPlot, setRenderedPlot] = React.useState<RealMentawaiPlot | null>(
    selectedPlot
  );
  const [mobileFilterOpen, setMobileFilterOpen] = React.useState(false);
  const [mobileSheetExpanded, setMobileSheetExpanded] = React.useState(false);
  const [desktopPanelCollapsed, setDesktopPanelCollapsed] = React.useState(false);

  const touchStartYRef = React.useRef<number | null>(null);
  const desktopScrollRef = React.useRef<HTMLDivElement | null>(null);
  const mobileScrollRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (selectedPlot) {
      setRenderedPlot(selectedPlot);
      setMobileFilterOpen(false);
    } else {
      setDesktopPanelCollapsed(false);
    }
  }, [selectedPlot]);

  // Mobile sheet ALWAYS resets to peek detent whenever the selected parcel changes
  React.useEffect(() => {
    setMobileSheetExpanded(false);
    if (desktopScrollRef.current) {
      desktopScrollRef.current.scrollTop = 0;
    }
    if (mobileScrollRef.current) {
      mobileScrollRef.current.scrollTop = 0;
    }
  }, [selectedPlot?.id]);

  // Escape key returns to Island Overview (respecting open dialogs & form inputs)
  React.useEffect(() => {
    if (!selectedPlot && !mobileFilterOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const openDialog = document.querySelector(
        '[role="dialog"][data-state="open"]'
      );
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
      if (mobileFilterOpen) {
        setMobileFilterOpen(false);
        return;
      }
      if (selectedPlot) {
        onClearSelection();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedPlot, mobileFilterOpen, onClearSelection]);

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

  const filterTabs = React.useMemo<
    Array<{
      id: V3PlotStatus | "all";
      label: string;
      count: number;
    }>
  >(
    () => [
      { id: "all", label: "All", count: plots.length },
      { id: "available", label: "Available", count: statusCounts.available },
      { id: "reserved", label: "Reserved", count: statusCounts.reserved },
      { id: "sold", label: "Sold", count: statusCounts.sold },
    ],
    [plots.length, statusCounts]
  );

  const activeMobileFilterCount =
    (statusFilter !== "all" ? 1 : 0) + (!showSurfBreaks ? 1 : 0);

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

  const handleSheetTouchStart = React.useCallback(
    (e: React.TouchEvent<HTMLElement>) => {
      touchStartYRef.current = e.touches[0]?.clientY ?? null;
    },
    []
  );

  const handleSheetTouchEnd = React.useCallback(
    (e: React.TouchEvent<HTMLElement>) => {
      if (touchStartYRef.current === null) return;
      const endY = e.changedTouches[0]?.clientY;
      const startY = touchStartYRef.current;
      touchStartYRef.current = null;
      if (typeof endY !== "number") return;

      const deltaY = startY - endY;
      if (deltaY > 36) {
        setMobileSheetExpanded(true);
      } else if (deltaY < -36) {
        setMobileSheetExpanded(false);
      }
    },
    []
  );

  const roundedElevation = Math.max(
    0,
    Math.round(Number.isFinite(selectedElevationM) ? selectedElevationM : 0)
  );

  const drawerOpen = selectedPlot !== null;
  const drawerPlot = selectedPlot ?? renderedPlot;
  const showDesktopRail = drawerOpen && !desktopPanelCollapsed;
  const displayIndex = currentPlotIndex >= 0 ? currentPlotIndex + 1 : 1;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none overflow-hidden text-[#161614]">
      {/* ================================================================= */}
      {/* 1. MOBILE OVERVIEW (< 1024px, !selectedPlot)                      */}
      {/*    Single 44px top bar + Filter popover + slim 44px bottom strip  */}
      {/* ================================================================= */}
      {!selectedPlot && (
        <>
          {mobileFilterOpen && (
            <button
              type="button"
              aria-label="Close filter menu"
              onClick={() => setMobileFilterOpen(false)}
              className="pointer-events-auto fixed inset-0 z-20 bg-stone-950/10 lg:hidden"
            />
          )}

          <header className="pointer-events-none fixed inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-30 lg:hidden">
            <div className="pointer-events-auto flex h-11 items-center justify-between gap-2 rounded-lg border border-stone-900/[0.12] bg-[#F8F6F1]/[0.94] px-3 shadow-[0_6px_24px_rgba(22,22,20,0.10)] backdrop-blur-md">
              <div className="flex items-center gap-2">
                <ArchipelagoMark className="h-4 w-4 shrink-0 text-[#161614]" />
                <span
                  className={cn(
                    EDITORIAL_SERIF,
                    "whitespace-nowrap text-base font-semibold leading-none tracking-[-0.01em] text-[#161614]"
                  )}
                >
                  Pulau Karangmajat
                </span>
              </div>

              <button
                type="button"
                onClick={() => setMobileFilterOpen((open) => !open)}
                aria-expanded={mobileFilterOpen}
                aria-controls="v3-mobile-filter-popover"
                className={cn(
                  "inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#161614]/40",
                  mobileFilterOpen
                    ? "border-[#161614] bg-[#161614] text-[#F8F6F1]"
                    : "border-stone-900/[0.12] bg-transparent text-[#161614] hover:bg-stone-900/[0.04]"
                )}
              >
                {mobileFilterOpen ? (
                  <CloseGlyph className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <MapControlsGlyph className="h-3.5 w-3.5 shrink-0" />
                )}
                <span>Filter</span>
                {activeMobileFilterCount > 0 && (
                  <span
                    className={cn(
                      "inline-flex h-4 min-w-[16px] items-center justify-center rounded-sm px-1 text-[10px] font-medium tabular-nums",
                      mobileFilterOpen
                        ? "bg-[#F8F6F1] text-[#161614]"
                        : "bg-[#161614] text-[#F8F6F1]"
                    )}
                  >
                    {activeMobileFilterCount}
                  </span>
                )}
              </button>
            </div>

            {/* Floating Architectural Filter Popover */}
            {mobileFilterOpen && (
              <div
                id="v3-mobile-filter-popover"
                role="region"
                aria-label="Island filter and map controls"
                className="pointer-events-auto mt-2 divide-y divide-stone-900/10 rounded-lg border border-stone-900/[0.12] bg-[#F8F6F1]/[0.96] shadow-[0_16px_44px_rgba(22,22,20,0.16)] backdrop-blur-md"
              >
                {/* Availability */}
                <div className="p-3.5">
                  <p className="mb-2 text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">
                    Availability
                  </p>
                  <div
                    role="group"
                    aria-label="Filter parcels by availability"
                    className="grid grid-cols-2 gap-1.5"
                  >
                    {filterTabs.map((tab) => {
                      const active = statusFilter === tab.id;
                      const statusColor =
                        tab.id !== "all" ? STATUS_META[tab.id].textClass : "";
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => onStatusFilterChange(tab.id)}
                          aria-pressed={active}
                          className={cn(
                            "flex items-center justify-between rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors",
                            active
                              ? "border-[#161614] bg-[#161614] text-[#F8F6F1]"
                              : "border-stone-900/10 bg-transparent text-[#161614] hover:bg-stone-900/[0.04]"
                          )}
                        >
                          <span className={cn(!active && statusColor)}>
                            {tab.label}
                          </span>
                          <span
                            className={cn(
                              "text-[11px] tabular-nums",
                              active ? "text-[#F8F6F1]/70" : "text-stone-400"
                            )}
                          >
                            {tab.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Light */}
                <div className="p-3.5">
                  <p className="mb-2 text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">
                    Light
                  </p>
                  <div
                    role="group"
                    aria-label="Island lighting"
                    className="grid grid-cols-3 divide-x divide-stone-900/10 overflow-hidden rounded-md border border-stone-900/[0.12]"
                  >
                    {LIGHT_OPTIONS.map((option) => {
                      const active = timeOfDay === option.id;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => onTimeOfDayChange(option.id)}
                          aria-pressed={active}
                          className={cn(
                            "py-1.5 text-xs font-medium transition-colors",
                            active
                              ? "bg-[#161614] text-[#F8F6F1]"
                              : "text-stone-600 hover:bg-stone-900/[0.04] hover:text-[#161614]"
                          )}
                        >
                          {option.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Surf Breaks Toggle */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={showSurfBreaks}
                  onClick={onToggleSurfBreaks}
                  className="flex w-full items-center justify-between px-3.5 py-3 text-left transition-colors hover:bg-stone-900/[0.025]"
                >
                  <div>
                    <p className="text-xs font-medium text-[#161614]">
                      Surf Breaks
                    </p>
                    <p className="text-[11px] text-stone-500">
                      Rifles · Kandui Left · 4 Bobs · Baby Kandui
                    </p>
                  </div>
                  <span
                    aria-hidden="true"
                    className={cn(
                      "relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full transition-colors",
                      showSurfBreaks ? "bg-[#161614]" : "bg-stone-900/15"
                    )}
                  >
                    <span
                      className={cn(
                        "inline-block h-3.5 w-3.5 rounded-full bg-[#F8F6F1] transition-transform",
                        showSurfBreaks
                          ? "translate-x-[15px]"
                          : "translate-x-[2px]"
                      )}
                    />
                  </span>
                </button>

                {/* Subtle Navigation Links */}
                <div className="flex items-center justify-between px-3.5 py-2.5 text-xs">
                  <div className="flex items-center gap-3 text-stone-500">
                    <Link
                      href="/"
                      className="transition-colors hover:text-[#161614]"
                    >
                      v1
                    </Link>
                    <span aria-hidden="true" className="text-stone-300">
                      /
                    </span>
                    <Link
                      href="/v2"
                      className="transition-colors hover:text-[#161614]"
                    >
                      v2
                    </Link>
                  </div>

                  <Link
                    href="/login"
                    className="inline-flex items-center gap-1 font-medium text-[#161614] transition-opacity hover:opacity-70"
                  >
                    <span>Owner Portal</span>
                    <ArrowUpRightGlyph className="h-3 w-3" />
                  </Link>
                </div>
              </div>
            )}
          </header>

          {/* Compact Single-Row Mobile Bottom Parcel Strip (~44px) */}
          <nav
            aria-label="Select Karangmajat parcel"
            className="pointer-events-auto fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 flex h-11 items-center rounded-lg border border-stone-900/[0.12] bg-[#F8F6F1]/[0.94] px-1.5 shadow-[0_6px_24px_rgba(22,22,20,0.10)] backdrop-blur-md lg:hidden"
          >
            <div className="flex w-full items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {plots.map((plot) => {
                const statusMeta = STATUS_META[plot.status];
                const matches =
                  statusFilter === "all" || plot.status === statusFilter;
                return (
                  <button
                    key={plot.id}
                    type="button"
                    onClick={() => onSelectPlot(plot.id)}
                    aria-label={`${plot.code} ${plot.name} (${statusMeta.label})`}
                    className={cn(
                      "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-[11.5px] font-medium tabular-nums tracking-[0.02em] text-[#161614] transition-all hover:bg-stone-900/[0.06] active:bg-[#161614] active:text-[#F8F6F1]",
                      !matches && "opacity-35"
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "h-1.5 w-1.5 shrink-0 rounded-full",
                        statusMeta.dotClass
                      )}
                    />
                    <span className="whitespace-nowrap">{plot.code}</span>
                  </button>
                );
              })}
            </div>
          </nav>
        </>
      )}

      {/* ================================================================= */}
      {/* 2. MOBILE SELECTED-PLOT (< 1024px, selectedPlot !== null)         */}
      {/*    Minimal 38px top bar + Apple-Maps-style 2-detent peek sheet    */}
      {/* ================================================================= */}
      {selectedPlot && (
        <>
          {/* Minimal Floating Top Bar (~38px) */}
          <div className="pointer-events-none fixed inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-30 flex items-center justify-between gap-2 lg:hidden">
            <button
              type="button"
              onClick={onClearSelection}
              className="pointer-events-auto inline-flex h-[38px] items-center gap-1.5 rounded-lg border border-stone-900/[0.12] bg-[#F8F6F1]/[0.94] px-3 text-xs font-medium text-[#161614] shadow-[0_6px_20px_rgba(22,22,20,0.10)] backdrop-blur-md transition-colors active:bg-stone-900/[0.08]"
            >
              <ArrowLeftGlyph className="h-3.5 w-3.5 text-stone-700" />
              <span>Island</span>
            </button>

            <div className="pointer-events-auto inline-flex h-[38px] items-center divide-x divide-stone-900/10 rounded-lg border border-stone-900/[0.12] bg-[#F8F6F1]/[0.94] shadow-[0_6px_20px_rgba(22,22,20,0.10)] backdrop-blur-md">
              <button
                type="button"
                onClick={() => handleStepPlot(-1)}
                aria-label="Previous parcel"
                className="flex h-full w-9 items-center justify-center text-[#161614] transition-colors active:bg-stone-900/[0.08]"
              >
                <ChevronLeftGlyph className="h-3.5 w-3.5" />
              </button>
              <span className="whitespace-nowrap px-2.5 text-[11px] font-medium tabular-nums text-stone-600">
                {displayIndex} / {navigablePlots.length}
              </span>
              <button
                type="button"
                onClick={() => handleStepPlot(1)}
                aria-label="Next parcel"
                className="flex h-full w-9 items-center justify-center text-[#161614] transition-colors active:bg-stone-900/[0.08]"
              >
                <ChevronRightGlyph className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* 2-Detent Collapsible Bottom Sheet (Always opens in Peek State) */}
          <aside
            aria-label={`${selectedPlot.name} parcel sheet`}
            className={cn(
              "pointer-events-auto fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 flex flex-col overflow-hidden rounded-lg border border-stone-900/[0.12] bg-[#F8F6F1]/[0.96] shadow-[0_14px_40px_rgba(22,22,20,0.18)] backdrop-blur-md transition-[max-height] duration-300 ease-out lg:hidden",
              mobileSheetExpanded ? "max-h-[76dvh]" : "max-h-[164px]"
            )}
          >
            {!mobileSheetExpanded ? (
              /* PEEK STATE (~148px-160px, >74% viewport open for 360° orbit) */
              <div
                onTouchStart={handleSheetTouchStart}
                onTouchEnd={handleSheetTouchEnd}
                className="flex flex-col"
              >
                {/* Tappable Handle + Editorial Peek Summary */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => setMobileSheetExpanded(true)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setMobileSheetExpanded(true);
                    }
                  }}
                  aria-expanded={false}
                  aria-label="Expand parcel dossier"
                  className="w-full cursor-pointer px-3.5 pb-2 pt-2 text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-[#161614]/35"
                >
                  <span
                    aria-hidden="true"
                    className="mx-auto mb-2 block h-1 w-9 rounded-full bg-stone-900/20"
                  />

                  <div className="flex items-baseline justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-[10.5px] font-medium">
                        <span className="tabular-nums tracking-[0.06em] text-stone-500">
                          {selectedPlot.code}
                        </span>
                        <span aria-hidden="true" className="text-stone-300">
                          ·
                        </span>
                        <span className={STATUS_META[selectedPlot.status].textClass}>
                          {STATUS_META[selectedPlot.status].label}
                        </span>
                      </div>
                      <h2
                        className={cn(
                          EDITORIAL_SERIF,
                          "mt-0.5 truncate text-[21px] font-medium leading-[1.12] tracking-[-0.01em] text-[#161614]"
                        )}
                      >
                        {selectedPlot.name}
                      </h2>
                    </div>

                    <p className="shrink-0 text-[15px] font-medium tabular-nums tracking-[-0.01em] text-[#161614]">
                      {currencyFormatter.format(selectedPlot.priceUsd)}
                    </p>
                  </div>

                  <p className="mt-1 truncate text-[11.5px] tabular-nums text-stone-500">
                    {numberFormatter.format(selectedPlot.areaSqm)} m² ·{" "}
                    {selectedPlot.frontageM}m frontage ·{" "}
                    {formatConciseBreak(selectedPlot.nearestSurfBreak)}
                  </p>
                </div>

                {/* Slim Dual Action Row */}
                <div className="grid grid-cols-2 gap-2 px-3.5 pb-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setMobileSheetExpanded(true)}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-stone-900/15 bg-transparent text-xs font-medium text-[#161614] transition-colors active:bg-stone-900/[0.06]"
                  >
                    <span>Dossier</span>
                    <ChevronUpGlyph className="h-3.5 w-3.5 text-stone-600" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenInquiry(selectedPlot)}
                    className="inline-flex h-9 items-center justify-center rounded-md bg-[#161614] text-xs font-medium text-[#F8F6F1] transition-colors active:bg-[#2A2925]"
                  >
                    Inquire
                  </button>
                </div>
              </div>
            ) : (
              /* EXPANDED STATE (max-h-[76dvh] with scrollable editorial dossier) */
              <>
                <div
                  onTouchStart={handleSheetTouchStart}
                  onTouchEnd={handleSheetTouchEnd}
                  className="shrink-0 border-b border-stone-900/10 px-4 pb-3 pt-2"
                >
                  <button
                    type="button"
                    onClick={() => setMobileSheetExpanded(false)}
                    aria-label="Minimize parcel sheet"
                    className="mx-auto mb-2 flex w-20 justify-center py-0.5"
                  >
                    <span className="h-1 w-9 rounded-full bg-stone-900/20" />
                  </button>

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5 text-[10.5px] font-medium">
                      <span className="tabular-nums tracking-[0.06em] text-stone-500">
                        {selectedPlot.code}
                      </span>
                      <span aria-hidden="true" className="text-stone-300">
                        ·
                      </span>
                      <span className={STATUS_META[selectedPlot.status].textClass}>
                        {STATUS_META[selectedPlot.status].label}
                      </span>
                      <span aria-hidden="true" className="text-stone-300">
                        ·
                      </span>
                      <span className="truncate text-stone-500">
                        {selectedPlot.zone}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setMobileSheetExpanded(false)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-stone-600 transition-colors hover:text-[#161614]"
                    >
                      <span>Minimize</span>
                      <ChevronUpGlyph className="h-3 w-3 rotate-180" />
                    </button>
                  </div>

                  <h2
                    className={cn(
                      EDITORIAL_SERIF,
                      "mt-1 text-[24px] font-medium leading-[1.12] tracking-[-0.01em] text-[#161614]"
                    )}
                  >
                    {selectedPlot.name}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-stone-500">
                    {selectedPlot.tagline}
                  </p>
                </div>

                <div
                  ref={mobileScrollRef}
                  className="min-h-0 flex-1 overflow-y-auto px-4 py-3.5"
                >
                  <EditorialDossierBody
                    plot={selectedPlot}
                    elevationM={roundedElevation}
                    cameraPreset={cameraPreset}
                    onCameraPresetChange={onCameraPresetChange}
                    autoRotate={autoRotate}
                    onToggleAutoRotate={onToggleAutoRotate}
                    showVillaConcept={showVillaConcept}
                    onToggleVillaConcept={onToggleVillaConcept}
                    variant="mobile"
                  />
                </div>

                <div className="shrink-0 border-t border-stone-900/10 bg-[#F8F6F1]/[0.96] px-4 py-3">
                  <button
                    type="button"
                    onClick={() => onOpenInquiry(selectedPlot)}
                    className="flex h-10 w-full items-center justify-center rounded-md bg-[#161614] text-xs font-medium tracking-[0.02em] text-[#F8F6F1] transition-colors active:bg-[#2A2925]"
                  >
                    {getPrimaryCtaLabel(selectedPlot.status)}
                  </button>
                  <div className="mt-2 flex justify-center">
                    <Link
                      href="/login"
                      className="inline-flex items-center gap-1 text-[11px] text-stone-500 transition-colors hover:text-[#161614]"
                    >
                      <span>Track Construction in BuildView</span>
                      <ArrowUpRightGlyph className="h-3 w-3" />
                    </Link>
                  </div>
                </div>
              </>
            )}
          </aside>
        </>
      )}

      {/* ================================================================= */}
      {/* 3. DESKTOP SINGLE-ROW QUIET TOP BAR (>= 1024px)                   */}
      {/* ================================================================= */}
      <header className="pointer-events-none fixed inset-x-5 top-4 z-30 hidden h-11 items-center justify-between gap-3 lg:flex">
        {/* Left: Editorial Brand + Quiet Links */}
        <div className="pointer-events-auto flex h-11 shrink-0 items-center gap-3 rounded-lg border border-stone-900/[0.12] bg-[#F8F6F1]/[0.92] px-3.5 shadow-[0_6px_24px_rgba(22,22,20,0.08)] backdrop-blur-md">
          <div className="flex items-center gap-2">
            <ArchipelagoMark className="h-[18px] w-[18px] shrink-0 text-[#161614]" />
            <span
              className={cn(
                EDITORIAL_SERIF,
                "whitespace-nowrap text-[17px] font-semibold leading-none tracking-[-0.01em] text-[#161614]"
              )}
            >
              Pulau Karangmajat
            </span>
          </div>

          <div aria-hidden="true" className="h-4 w-px bg-stone-900/[0.14]" />

          <nav
            aria-label="Primary BuildView navigation"
            className="flex items-center gap-3 text-xs"
          >
            <Link
              href="/"
              className="text-stone-500 transition-colors hover:text-[#161614]"
            >
              v1
            </Link>
            <Link
              href="/v2"
              className="text-stone-500 transition-colors hover:text-[#161614]"
            >
              v2
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center gap-1 whitespace-nowrap font-medium text-[#161614] transition-opacity hover:opacity-70"
            >
              <span>Owner Portal</span>
              <ArrowUpRightGlyph className="h-3 w-3" />
            </Link>
          </nav>
        </div>

        {/* Center: Flat Availability Tabs + Surf Breaks (Overview only) */}
        <div
          aria-hidden={drawerOpen}
          className={cn(
            "flex h-11 items-center rounded-lg border border-stone-900/[0.12] bg-[#F8F6F1]/[0.92] px-1.5 shadow-[0_6px_24px_rgba(22,22,20,0.08)] backdrop-blur-md transition-all duration-200",
            drawerOpen
              ? "pointer-events-none invisible -translate-y-1 opacity-0"
              : "pointer-events-auto visible translate-y-0 opacity-100"
          )}
        >
          <div
            role="group"
            aria-label="Filter parcels by availability"
            className="flex items-center gap-0.5"
          >
            {filterTabs.map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onStatusFilterChange(tab.id)}
                  aria-pressed={active}
                  className={cn(
                    "inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#161614]/40",
                    active
                      ? "bg-[#161614] text-[#F8F6F1]"
                      : "text-stone-600 hover:bg-stone-900/[0.04] hover:text-[#161614]"
                  )}
                >
                  <span>{tab.label}</span>
                  <span
                    className={cn(
                      "text-[11px] tabular-nums",
                      active ? "text-[#F8F6F1]/70" : "text-stone-400"
                    )}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div
            aria-hidden="true"
            className="mx-1.5 h-4 w-px shrink-0 bg-stone-900/[0.14]"
          />

          <button
            type="button"
            onClick={onToggleSurfBreaks}
            aria-pressed={showSurfBreaks}
            className={cn(
              "inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#161614]/40",
              showSurfBreaks
                ? "text-[#161614] underline decoration-[#161614] decoration-[1.5px] underline-offset-[6px]"
                : "text-stone-400 hover:text-stone-700"
            )}
          >
            {showSurfBreaks && (
              <CheckHairlineGlyph className="h-3 w-3 shrink-0 text-[#161614]" />
            )}
            <span>Surf Breaks</span>
          </button>
        </div>

        {/* Right: Minimalist Light Switcher */}
        <div
          role="group"
          aria-label="Island lighting"
          className="pointer-events-auto flex h-11 shrink-0 items-center gap-0.5 rounded-lg border border-stone-900/[0.12] bg-[#F8F6F1]/[0.92] px-1.5 shadow-[0_6px_24px_rgba(22,22,20,0.08)] backdrop-blur-md"
        >
          {LIGHT_OPTIONS.map((option) => {
            const active = timeOfDay === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => onTimeOfDayChange(option.id)}
                aria-pressed={active}
                className={cn(
                  "h-8 whitespace-nowrap rounded-md px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#161614]/40",
                  active
                    ? "bg-[#161614] text-[#F8F6F1]"
                    : "text-stone-600 hover:bg-stone-900/[0.04] hover:text-[#161614]"
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* ================================================================= */}
      {/* 4. DESKTOP OVERVIEW BOTTOM BAR & ATTRIBUTION (>= 1024px)          */}
      {/* ================================================================= */}
      {!selectedPlot && (
        <>
          {/* Ultra-Slim Single-Row Parcel Index (h-10) */}
          <nav
            aria-label="Quick parcel index"
            className="pointer-events-auto fixed bottom-5 left-5 z-20 hidden h-10 items-center gap-0.5 rounded-lg border border-stone-900/[0.12] bg-[#F8F6F1]/[0.92] px-1.5 shadow-[0_6px_24px_rgba(22,22,20,0.08)] backdrop-blur-md lg:flex"
          >
            {plots.map((plot) => {
              const statusMeta = STATUS_META[plot.status];
              const matches =
                statusFilter === "all" || plot.status === statusFilter;
              const isHovered = hoveredPlot?.id === plot.id;

              return (
                <button
                  key={plot.id}
                  type="button"
                  onClick={() => onSelectPlot(plot.id)}
                  title={`${plot.code} · ${plot.name} (${statusMeta.label})`}
                  className={cn(
                    "inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md px-1.5 text-[11px] font-medium tabular-nums tracking-[0.02em] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#161614]/40 2xl:px-2",
                    isHovered
                      ? "bg-[#161614] text-[#F8F6F1]"
                      : "text-[#161614] hover:bg-stone-900/[0.06]",
                    !matches && !isHovered && "opacity-35 hover:opacity-100"
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "h-1.5 w-1.5 shrink-0 rounded-full",
                      statusMeta.dotClass
                    )}
                  />
                  <span className="whitespace-nowrap">{plot.code}</span>
                </button>
              );
            })}
          </nav>

          {/* Whisper-Quiet Single-Line Attribution */}
          <p className="pointer-events-none fixed bottom-5 right-5 z-20 hidden rounded-md bg-[#0B1D2A]/45 px-2.5 py-1 text-[10.5px] tabular-nums tracking-[0.02em] text-[#F8F6F1]/80 backdrop-blur-sm lg:block">
            1°54&apos;52&quot;S 99°18&apos;09&quot;E · Imagery © Esri, Maxar
          </p>
        </>
      )}

      {/* ================================================================= */}
      {/* 5. DESKTOP HOVER PREVIEW BAR (hidden lg:block, never on mobile!)  */}
      {/* ================================================================= */}
      {hoveredPlot && !selectedPlot && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed bottom-[68px] left-1/2 z-20 hidden w-[420px] -translate-x-1/2 xl:bottom-5 lg:block"
        >
          <div className="overflow-hidden rounded-lg border border-stone-900/[0.12] bg-[#F8F6F1]/[0.94] shadow-[0_12px_36px_rgba(22,22,20,0.14)] backdrop-blur-md">
            <div className="flex items-baseline justify-between gap-4 px-4 pb-2.5 pt-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-[10.5px] font-medium">
                  <span className="tabular-nums tracking-[0.06em] text-stone-500">
                    {hoveredPlot.code}
                  </span>
                  <span aria-hidden="true" className="text-stone-300">
                    ·
                  </span>
                  <span className={STATUS_META[hoveredPlot.status].textClass}>
                    {STATUS_META[hoveredPlot.status].label}
                  </span>
                </div>
                <h3
                  className={cn(
                    EDITORIAL_SERIF,
                    "mt-0.5 truncate text-[20px] font-medium leading-tight tracking-[-0.01em] text-[#161614]"
                  )}
                >
                  {hoveredPlot.name}
                </h3>
              </div>

              <div className="shrink-0 text-right">
                <p className="text-sm font-medium tabular-nums text-[#161614]">
                  {currencyFormatter.format(hoveredPlot.priceUsd)}
                </p>
                <p className="text-[11px] tabular-nums text-stone-500">
                  {numberFormatter.format(hoveredPlot.areaSqm)} m²
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-stone-900/10 px-4 py-1.5 text-[11px]">
              <span className="truncate text-stone-500">
                {hoveredPlot.nearestSurfBreak}
              </span>
              <span className="shrink-0 font-medium text-[#161614]">
                Click to inspect land →
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* 6. DESKTOP COLLAPSED-PANEL FLOATING CONTROLS (>= 1024px)          */}
      {/* ================================================================= */}
      {selectedPlot && desktopPanelCollapsed && (
        <div className="pointer-events-none fixed inset-x-5 top-[72px] z-30 hidden items-center justify-between lg:flex">
          <button
            type="button"
            onClick={onClearSelection}
            className="pointer-events-auto inline-flex h-9 items-center gap-1.5 rounded-lg border border-stone-900/[0.12] bg-[#F8F6F1]/[0.94] px-3 text-xs font-medium text-[#161614] shadow-[0_6px_20px_rgba(22,22,20,0.10)] backdrop-blur-md transition-colors hover:bg-[#F8F6F1]"
          >
            <ArrowLeftGlyph className="h-3.5 w-3.5 text-stone-700" />
            <span>Island</span>
          </button>

          <button
            type="button"
            onClick={() => setDesktopPanelCollapsed(false)}
            className="pointer-events-auto inline-flex h-9 items-center gap-2 rounded-lg border border-stone-900/[0.12] bg-[#F8F6F1]/[0.94] px-3.5 text-xs font-medium text-[#161614] shadow-[0_6px_20px_rgba(22,22,20,0.10)] backdrop-blur-md transition-colors hover:bg-[#F8F6F1]"
          >
            <span className="tabular-nums text-stone-500">
              {selectedPlot.code}
            </span>
            <span aria-hidden="true" className="text-stone-300">
              ·
            </span>
            <span>Show Dossier</span>
          </button>
        </div>
      )}

      {/* ================================================================= */}
      {/* 7. DESKTOP SELECTED-PLOT RIGHT ARCHITECTURAL RAIL (>= 1024px)     */}
      {/* ================================================================= */}
      <aside
        aria-label="Selected Karangmajat parcel dossier"
        aria-hidden={!showDesktopRail}
        className={cn(
          "fixed bottom-5 right-5 top-[72px] z-30 hidden w-[376px] flex-col transition-all duration-300 ease-out lg:flex",
          showDesktopRail
            ? "pointer-events-auto visible translate-x-0 opacity-100"
            : "pointer-events-none invisible translate-x-[calc(100%+2rem)] opacity-0"
        )}
      >
        {drawerPlot && (
          <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-lg border border-stone-900/[0.12] bg-[#F8F6F1]/[0.94] shadow-[0_14px_44px_rgba(22,22,20,0.14)] backdrop-blur-md">
            {/* Harmonious Rail Navigation Bar */}
            <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-stone-900/10 px-4">
              <button
                type="button"
                onClick={onClearSelection}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-700 transition-colors hover:text-[#161614] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#161614]/40"
              >
                <ArrowLeftGlyph className="h-3.5 w-3.5" />
                <span>Island</span>
              </button>

              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => handleStepPlot(-1)}
                  aria-label="Previous parcel"
                  title="Previous parcel"
                  className="flex h-7 w-7 items-center justify-center rounded-md text-stone-600 transition-colors hover:bg-stone-900/[0.06] hover:text-[#161614]"
                >
                  <ChevronLeftGlyph className="h-3.5 w-3.5" />
                </button>
                <span className="whitespace-nowrap px-1.5 text-[11px] font-medium tabular-nums text-stone-500">
                  {displayIndex} / {navigablePlots.length}
                </span>
                <button
                  type="button"
                  onClick={() => handleStepPlot(1)}
                  aria-label="Next parcel"
                  title="Next parcel"
                  className="flex h-7 w-7 items-center justify-center rounded-md text-stone-600 transition-colors hover:bg-stone-900/[0.06] hover:text-[#161614]"
                >
                  <ChevronRightGlyph className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setDesktopPanelCollapsed(true)}
                  className="rounded-md px-1.5 py-1 text-[11px] font-medium text-stone-500 transition-colors hover:bg-stone-900/[0.05] hover:text-[#161614]"
                >
                  Hide Panel
                </button>
                <span
                  aria-hidden="true"
                  className="h-3.5 w-px bg-stone-900/[0.12]"
                />
                <button
                  type="button"
                  onClick={onClearSelection}
                  aria-label="Close parcel dossier"
                  title="Return to island overview (Esc)"
                  className="flex h-7 w-7 items-center justify-center rounded-md text-stone-500 transition-colors hover:bg-stone-900/[0.06] hover:text-[#161614]"
                >
                  <CloseGlyph className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Editorial Parcel Heading */}
            <div className="shrink-0 border-b border-stone-900/10 px-5 py-4">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium">
                <span className="tabular-nums tracking-[0.06em] text-stone-500">
                  {drawerPlot.code}
                </span>
                <span aria-hidden="true" className="text-stone-300">
                  ·
                </span>
                <span className={STATUS_META[drawerPlot.status].textClass}>
                  {STATUS_META[drawerPlot.status].label}
                </span>
                <span aria-hidden="true" className="text-stone-300">
                  ·
                </span>
                <span className="text-stone-500">{drawerPlot.zone}</span>
              </div>

              <h2
                className={cn(
                  EDITORIAL_SERIF,
                  "mt-1.5 text-[26px] font-medium leading-[1.12] tracking-[-0.01em] text-[#161614]"
                )}
              >
                {drawerPlot.name}
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-stone-500">
                {drawerPlot.tagline}
              </p>
            </div>

            {/* Scrollable Flat Hairline Dossier Body */}
            <div
              ref={desktopScrollRef}
              className="min-h-0 flex-1 overflow-y-auto px-5 py-4"
            >
              <EditorialDossierBody
                plot={drawerPlot}
                elevationM={roundedElevation}
                cameraPreset={cameraPreset}
                onCameraPresetChange={onCameraPresetChange}
                autoRotate={autoRotate}
                onToggleAutoRotate={onToggleAutoRotate}
                showVillaConcept={showVillaConcept}
                onToggleVillaConcept={onToggleVillaConcept}
                variant="desktop"
              />
            </div>

            {/* Clean Editorial Footer */}
            <div className="shrink-0 border-t border-stone-900/10 bg-[#F8F6F1]/[0.96] px-5 py-3.5">
              <button
                type="button"
                onClick={() => onOpenInquiry(drawerPlot)}
                className="flex h-10 w-full items-center justify-center rounded-md bg-[#161614] text-xs font-medium tracking-[0.03em] text-[#F8F6F1] transition-colors hover:bg-[#2A2925] active:scale-[0.995] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#161614]/50 focus-visible:ring-offset-1"
              >
                {getPrimaryCtaLabel(drawerPlot.status)}
              </button>

              <div className="mt-2.5 flex justify-center">
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1 text-[11px] text-stone-500 transition-colors hover:text-[#161614]"
                >
                  <span>Track Construction in BuildView</span>
                  <ArrowUpRightGlyph className="h-3 w-3" />
                </Link>
              </div>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
