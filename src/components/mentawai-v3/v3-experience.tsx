"use client";

import * as React from "react";
import * as THREE from "three";
import { Building2, Satellite } from "lucide-react";
import {
  createEmptyTerrainField,
  latLonToWorldXZ,
  loadKarangmajatBaseData,
  loadKarangmajatZ16Canvas,
  loadPlotUltraHdPatch,
  type PlotDetailPatch,
  type RealTerrainField,
} from "@/lib/mentawai-v3/geo";
import {
  KARANGMAJAT_PLOTS,
  type RealMentawaiPlot,
  type V3CameraPreset,
  type V3PlotStatus,
  type V3TimeOfDay,
} from "@/lib/mentawai-v3/plots";
import { V3Scene } from "./v3-scene";
import { V3RealtorHud } from "./v3-realtor-hud";
import { V3PlotInquiryModal } from "./v3-inquiry-modal";

export function V3MentawaiExperience() {
  const [canvasReady, setCanvasReady] = React.useState(false);
  const [baseLoaded, setBaseLoaded] = React.useState(false);
  const [imageryTier, setImageryTier] = React.useState<
    "loading" | "z15" | "z16" | "z18"
  >("loading");
  const [baseTier, setBaseTier] = React.useState<"loading" | "z15" | "z16">(
    "loading"
  );

  const [satelliteTexture, setSatelliteTexture] =
    React.useState<THREE.CanvasTexture | null>(null);
  const [maskTexture, setMaskTexture] = React.useState<THREE.DataTexture | null>(
    null
  );
  const [terrainField, setTerrainField] = React.useState<RealTerrainField>(() =>
    createEmptyTerrainField(256)
  );
  const [terrainVersion, setTerrainVersion] = React.useState(0);
  const [detailPatch, setDetailPatch] = React.useState<PlotDetailPatch | null>(
    null
  );

  const [selectedPlotId, setSelectedPlotId] = React.useState<string | null>(null);
  const [hoveredPlotId, setHoveredPlotId] = React.useState<string | null>(null);
  const [statusFilter, setStatusFilter] = React.useState<V3PlotStatus | "all">(
    "all"
  );
  const [timeOfDay, setTimeOfDay] = React.useState<V3TimeOfDay>("midday");
  const [cameraPreset, setCameraPreset] =
    React.useState<V3CameraPreset>("overview");
  const [autoRotate, setAutoRotate] = React.useState(false);
  const [showVillaConcept, setShowVillaConcept] = React.useState(true);
  const [showSurfBreaks, setShowSurfBreaks] = React.useState(true);
  const [transitionNonce, setTransitionNonce] = React.useState(0);
  const [cameraAltitudeM, setCameraAltitudeM] = React.useState(3080);
  const [inquiryPlot, setInquiryPlot] = React.useState<RealMentawaiPlot | null>(
    null
  );

  // Cache z18 ultra-HD plot patches in memory so switching plots is instant
  const detailCacheRef = React.useRef<Map<string, PlotDetailPatch>>(new Map());
  const satTexRef = React.useRef<THREE.CanvasTexture | null>(null);
  const maskTexRef = React.useRef<THREE.DataTexture | null>(null);

  const selectedPlot = React.useMemo(
    () => KARANGMAJAT_PLOTS.find((p) => p.id === selectedPlotId) ?? null,
    [selectedPlotId]
  );

  const hoveredPlot = React.useMemo(
    () => KARANGMAJAT_PLOTS.find((p) => p.id === hoveredPlotId) ?? null,
    [hoveredPlotId]
  );

  const selectedElevationM = React.useMemo(() => {
    if (!selectedPlot) return 0;
    const [wx, wz] = latLonToWorldXZ(
      selectedPlot.centerLatLon[0],
      selectedPlot.centerLatLon[1]
    );
    return Math.max(2, Math.round(terrainField.sampleMeters(wx, wz)));
  }, [selectedPlot, terrainField]);

  // Progressive real satellite + real AWS Terrarium DEM pipeline
  React.useEffect(() => {
    const controller = new AbortController();
    let mounted = true;

    async function init() {
      try {
        const { satelliteCanvas, maskTexture: maskTex, terrainField: field } =
          await loadKarangmajatBaseData();

        if (!mounted || controller.signal.aborted) {
          maskTex.dispose();
          return;
        }

        const tex = new THREE.CanvasTexture(satelliteCanvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 8;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.needsUpdate = true;

        satTexRef.current = tex;
        maskTexRef.current = maskTex;

        setSatelliteTexture(tex);
        setMaskTexture(maskTex);
        setTerrainField(field);
        setTerrainVersion((v) => v + 1);
        setBaseLoaded(true);
        setBaseTier("z15");
        setImageryTier((prev) => (prev === "z18" ? "z18" : "z15"));

        // Upgrade full island silently in background to z16 (2048x2048px 2K HD!)
        const z16Canvas = await loadKarangmajatZ16Canvas(controller.signal);
        if (!mounted || controller.signal.aborted || !z16Canvas) return;

        const hdTex = new THREE.CanvasTexture(z16Canvas);
        hdTex.colorSpace = THREE.SRGBColorSpace;
        hdTex.anisotropy = 8;
        hdTex.minFilter = THREE.LinearMipmapLinearFilter;
        hdTex.magFilter = THREE.LinearFilter;
        hdTex.needsUpdate = true;

        const prevTex = satTexRef.current;
        satTexRef.current = hdTex;
        setSatelliteTexture(hdTex);
        setBaseTier("z16");
        setImageryTier((prev) => (prev === "z18" ? "z18" : "z16"));
        if (prevTex) {
          // Dispose previous z15 texture cleanly on next tick after GPU swap
          window.setTimeout(() => prevTex.dispose(), 250);
        }
      } catch {
        // Ensure loading veil still lifts if a tile request fails offline
        if (mounted) setBaseLoaded(true);
      }
    }

    init();

    return () => {
      mounted = false;
      controller.abort();
      satTexRef.current?.dispose();
      maskTexRef.current?.dispose();
      detailCacheRef.current.forEach((patch) => patch.texture.dispose());
      detailCacheRef.current.clear();
    };
  }, []);

  // Load dynamic Zoom-18 (0.59m/px) Ultra-HD satellite detail patch when a plot is selected
  React.useEffect(() => {
    if (!selectedPlot) {
      setDetailPatch(null);
      setImageryTier(baseTier);
      return;
    }

    const cached = detailCacheRef.current.get(selectedPlot.id);
    if (cached) {
      setDetailPatch(cached);
      setImageryTier("z18");
      return;
    }

    const controller = new AbortController();
    let active = true;

    loadPlotUltraHdPatch(
      selectedPlot.centerLatLon[0],
      selectedPlot.centerLatLon[1],
      controller.signal
    ).then((patch) => {
      if (!active || controller.signal.aborted || !patch) return;
      detailCacheRef.current.set(selectedPlot.id, patch);
      setDetailPatch(patch);
      setImageryTier("z18");
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [selectedPlot, baseTier]);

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

  const handleCameraPresetChange = React.useCallback(
    (preset: V3CameraPreset) => {
      setCameraPreset(preset);
      if (preset === "overview") {
        setSelectedPlotId(null);
        setAutoRotate(false);
      } else if (preset === "low-drone") {
        setAutoRotate(false);
      }
      setTransitionNonce((n) => n + 1);
    },
    []
  );

  // Keyboard shortcuts for smooth realtor presentation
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
      } else if (e.key === "s" || e.key === "S") {
        setShowSurfBreaks((v) => !v);
      } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        const filtered =
          statusFilter === "all"
            ? KARANGMAJAT_PLOTS
            : KARANGMAJAT_PLOTS.filter((p) => p.status === statusFilter);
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

  const isReady = canvasReady && baseLoaded;

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#061826]">
      <V3Scene
        plots={KARANGMAJAT_PLOTS}
        selectedPlot={selectedPlot}
        hoveredPlotId={hoveredPlotId}
        statusFilter={statusFilter}
        timeOfDay={timeOfDay}
        cameraPreset={cameraPreset}
        autoRotate={autoRotate}
        showVillaConcept={showVillaConcept}
        showSurfBreaks={showSurfBreaks}
        transitionNonce={transitionNonce}
        satelliteTexture={satelliteTexture}
        maskTexture={maskTexture}
        terrainField={terrainField}
        terrainVersion={terrainVersion}
        detailPatch={detailPatch}
        onHoverPlot={setHoveredPlotId}
        onSelectPlot={handleSelectPlot}
        onAltitudeChange={setCameraAltitudeM}
        onCanvasReady={() => setCanvasReady(true)}
      />

      <V3RealtorHud
        plots={KARANGMAJAT_PLOTS}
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
        showSurfBreaks={showSurfBreaks}
        onToggleSurfBreaks={() => setShowSurfBreaks((v) => !v)}
        imageryTier={imageryTier}
        cameraAltitudeM={cameraAltitudeM}
        selectedElevationM={selectedElevationM}
        onSelectPlot={handleSelectPlot}
        onClearSelection={handleClearSelection}
        onOpenInquiry={(plot) => setInquiryPlot(plot)}
      />

      <V3PlotInquiryModal
        open={Boolean(inquiryPlot)}
        onOpenChange={(open) => {
          if (!open) setInquiryPlot(null);
        }}
        plot={inquiryPlot}
        elevationM={selectedElevationM}
      />

      {/* Refined Geospatial Loading Veil */}
      <div
        className={`pointer-events-none fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#061826] text-white transition-opacity duration-700 ${
          isReady ? "opacity-0" : "opacity-100"
        }`}
        aria-hidden={isReady}
      >
        <div className="flex items-center gap-3.5">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-slate-950 shadow-lg">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <p className="font-display text-lg font-semibold tracking-tight">
              Pulau Karangmajat · Mentawai
            </p>
            <p className="flex items-center gap-1.5 text-xs text-cyan-200/85">
              <Satellite className="h-3.5 w-3.5 animate-pulse" />
              Streaming Real Satellite Imagery &amp; 3D Elevation DEM...
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
