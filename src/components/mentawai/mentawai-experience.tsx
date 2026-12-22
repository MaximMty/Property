"use client";

import * as React from "react";
import { Building2, Waves } from "lucide-react";
import {
  MENTAWAI_PLOTS,
  type CameraPreset,
  type MentawaiPlot,
  type PlotStatus,
  type TimeOfDay,
} from "@/lib/mentawai/plots";
import { MentawaiScene } from "./mentawai-scene";
import { RealtorHud } from "./realtor-hud";
import { PlotInquiryModal } from "./inquiry-modal";

export function MentawaiExperience() {
  const [sceneReady, setSceneReady] = React.useState(false);
  const [selectedPlotId, setSelectedPlotId] = React.useState<string | null>(null);
  const [hoveredPlotId, setHoveredPlotId] = React.useState<string | null>(null);
  const [statusFilter, setStatusFilter] = React.useState<PlotStatus | "all">("all");
  const [timeOfDay, setTimeOfDay] = React.useState<TimeOfDay>("midday");
  const [cameraPreset, setCameraPreset] = React.useState<CameraPreset>("overview");
  const [autoRotate, setAutoRotate] = React.useState(false);
  const [showVillaConcept, setShowVillaConcept] = React.useState(true);
  const [transitionNonce, setTransitionNonce] = React.useState(0);
  const [inquiryPlot, setInquiryPlot] = React.useState<MentawaiPlot | null>(null);

  const selectedPlot = React.useMemo(
    () => MENTAWAI_PLOTS.find((p) => p.id === selectedPlotId) ?? null,
    [selectedPlotId]
  );

  const hoveredPlot = React.useMemo(
    () => MENTAWAI_PLOTS.find((p) => p.id === hoveredPlotId) ?? null,
    [hoveredPlotId]
  );

  const handleSelectPlot = React.useCallback((plotId: string) => {
    setSelectedPlotId(plotId);
    setHoveredPlotId(null);
    setCameraPreset("plot-orbit");
    setAutoRotate(false);
    setTransitionNonce((n) => n + 1);
  }, []);

  const handleClearSelection = React.useCallback(() => {
    setSelectedPlotId(null);
    setCameraPreset("overview");
    setAutoRotate(false);
    setTransitionNonce((n) => n + 1);
  }, []);

  const handleCameraPresetChange = React.useCallback((preset: CameraPreset) => {
    setCameraPreset(preset);
    if (preset === "overview") {
      setSelectedPlotId(null);
      setAutoRotate(false);
    } else if (preset === "eye-level") {
      setAutoRotate(false);
    }
    setTransitionNonce((n) => n + 1);
  }, []);

  // Keyboard shortcuts for fluid realtor demos (arrows to cycle plots, V for villa, R for rotate)
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (inquiryPlot) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === "v" || e.key === "V") {
        if (selectedPlotId) setShowVillaConcept((v) => !v);
      } else if (e.key === "r" || e.key === "R") {
        setAutoRotate((v) => !v);
      } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        const filtered =
          statusFilter === "all"
            ? MENTAWAI_PLOTS
            : MENTAWAI_PLOTS.filter((p) => p.status === statusFilter);
        if (filtered.length === 0) return;

        const currentIdx = filtered.findIndex((p) => p.id === selectedPlotId);
        const dir = e.key === "ArrowRight" ? 1 : -1;
        const nextIdx =
          currentIdx === -1
            ? 0
            : (currentIdx + dir + filtered.length) % filtered.length;
        handleSelectPlot(filtered[nextIdx].id);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [inquiryPlot, selectedPlotId, statusFilter, handleSelectPlot]);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-slate-950">
      {/* Full-Bleed HD Interactive 3D Mentawai Island */}
      <MentawaiScene
        plots={MENTAWAI_PLOTS}
        selectedPlot={selectedPlot}
        hoveredPlotId={hoveredPlotId}
        statusFilter={statusFilter}
        timeOfDay={timeOfDay}
        cameraPreset={cameraPreset}
        autoRotate={autoRotate}
        showVillaConcept={showVillaConcept}
        transitionNonce={transitionNonce}
        onHoverPlot={setHoveredPlotId}
        onSelectPlot={handleSelectPlot}
        onReady={() => setSceneReady(true)}
      />

      {/* Luxury Architectural Realtor HUD */}
      <RealtorHud
        plots={MENTAWAI_PLOTS}
        selectedPlot={selectedPlot}
        hoveredPlot={hoveredPlot}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        timeOfDay={timeOfDay}
        onTimeOfDayChange={setTimeOfDay}
        cameraPreset={cameraPreset}
        onCameraPresetChange={handleCameraPresetChange}
        autoRotate={autoRotate}
        onToggleAutoRotate={() => setAutoRotate((v) => !v)}
        showVillaConcept={showVillaConcept}
        onToggleVillaConcept={() => setShowVillaConcept((v) => !v)}
        onSelectPlot={handleSelectPlot}
        onClearSelection={handleClearSelection}
        onOpenInquiry={(plot) => setInquiryPlot(plot)}
      />

      {/* Private Viewing / Plot Reservation Inquiry Modal */}
      <PlotInquiryModal
        open={Boolean(inquiryPlot)}
        onOpenChange={(open) => {
          if (!open) setInquiryPlot(null);
        }}
        plot={inquiryPlot}
      />

      {/* Refined Architectural Loading Veil (fades out cleanly once WebGL mounts) */}
      <div
        className={`pointer-events-none fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#061826] text-white transition-opacity duration-700 ${
          sceneReady ? "opacity-0" : "opacity-100"
        }`}
        aria-hidden={sceneReady}
      >
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-slate-950 shadow-lg">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <p className="font-display text-lg font-semibold tracking-tight">
              BuildView · Mentawai Estates
            </p>
            <p className="flex items-center gap-1.5 text-xs text-cyan-200/80">
              <Waves className="h-3.5 w-3.5 animate-pulse" />
              Preparing HD 3D Island Masterplan...
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
