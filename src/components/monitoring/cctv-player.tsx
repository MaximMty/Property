"use client";

import * as React from "react";
import Hls from "hls.js";
import { AlertCircle, Camera as CameraIcon, Radio, ShieldCheck, WifiOff } from "lucide-react";
import type { Camera } from "@/types/database";
import { CAMERA_STATUS_META } from "@/lib/constants";
import { formatRelativeTime } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface StreamSessionResponse {
  available: boolean;
  protocol: "hls" | "webrtc" | "none";
  playbackUrl: string | null;
  status: Camera["status"];
  message: string;
}

interface CctvPlayerProps {
  camera: Camera;
}

export function CctvPlayer({ camera }: CctvPlayerProps) {
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const [session, setSession] = React.useState<StreamSessionResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [playbackError, setPlaybackError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    setLoading(true);
    setPlaybackError(null);

    fetch(`/api/cameras/${camera.id}/stream`, { cache: "no-store" })
      .then((res) => res.json())
      .then((data: StreamSessionResponse) => {
        if (active) setSession(data);
      })
      .catch(() => {
        if (active) {
          setSession({
            available: false,
            protocol: "none",
            playbackUrl: null,
            status: camera.status,
            message: "Unable to reach the BuildView secure stream gateway.",
          });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [camera.id, camera.status, camera.playback_endpoint, camera.stream_protocol]);

  // Attach HLS.js or native HLS playback when a real browser-safe HLS stream URL is returned
  React.useEffect(() => {
    if (!session?.available || !session.playbackUrl || session.protocol !== "hls") return;
    const video = videoRef.current;
    if (!video) return;

    let hls: Hls | null = null;

    if (Hls.isSupported()) {
      hls = new Hls({ enableWorker: true, lowLatencyMode: true });
      hls.loadSource(session.playbackUrl);
      hls.attachMedia(video);
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (data.fatal) {
          setPlaybackError("HLS stream connection interrupted or unreachable.");
        }
      });
    } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = session.playbackUrl;
    } else {
      setPlaybackError("This browser does not support HLS video playback.");
    }

    return () => {
      if (hls) hls.destroy();
    };
  }, [session]);

  const meta = CAMERA_STATUS_META[camera.status] ?? CAMERA_STATUS_META.unconfigured;

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-slate-900">{camera.name}</h3>
            <Badge className={`border ${meta.badgeClass}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
              {meta.label}
            </Badge>
          </div>
          <p className="text-xs text-slate-500">
            {camera.location_label} · {camera.camera_type}
          </p>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
          <span>Credentials isolated server-side</span>
        </div>
      </div>

      {/* Video Surface or Honest Offline/Unconfigured State */}
      <div className="relative aspect-video w-full bg-slate-950 flex items-center justify-center">
        {loading ? (
          <div className="flex flex-col items-center gap-2 text-slate-400">
            <Radio className="h-6 w-6 animate-pulse" />
            <p className="text-xs">Negotiating secure stream session...</p>
          </div>
        ) : session?.available && session.playbackUrl && !playbackError ? (
          session.protocol === "hls" ? (
            <video
              ref={videoRef}
              controls
              autoPlay
              muted
              playsInline
              className="h-full w-full object-contain"
            />
          ) : (
            <div className="flex flex-col items-center gap-2 px-6 text-center text-slate-300">
              <Radio className="h-7 w-7 text-emerald-400" />
              <p className="text-sm font-semibold text-white">WebRTC WHEP Endpoint Ready</p>
              <p className="max-w-md text-xs text-slate-400">
                Signaling endpoint verified via secure gateway. Attach your WHEP/MediaMTX peer
                connection for sub-second live playback.
              </p>
            </div>
          )
        ) : (
          <div className="flex max-w-md flex-col items-center gap-3 px-6 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 text-slate-300">
              {playbackError ? (
                <AlertCircle className="h-6 w-6 text-rose-400" />
              ) : camera.status === "offline" ? (
                <WifiOff className="h-6 w-6 text-rose-400" />
              ) : (
                <CameraIcon className="h-6 w-6 text-slate-400" />
              )}
            </div>
            <div>
              <p className="text-sm font-semibold text-white">
                {playbackError
                  ? "Stream Connection Failed"
                  : camera.status === "offline"
                  ? "Camera Currently Offline"
                  : camera.status === "maintenance"
                  ? "Camera Under Maintenance"
                  : "Live Stream Not Configured"}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                {playbackError ||
                  session?.message ||
                  "No real HLS or WebRTC feed is configured for this camera yet. BuildView never displays simulated footage as a live CCTV camera."}
              </p>
            </div>
            {camera.notes && (
              <p className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-[11px] text-slate-300">
                {camera.notes}
              </p>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-5 py-2.5 text-[11px] text-slate-500">
        <span>
          Protocol:{" "}
          <strong className="uppercase text-slate-700">
            {camera.stream_protocol === "none" ? "Unassigned" : camera.stream_protocol}
          </strong>
        </span>
        <span>
          Last connection:{" "}
          {camera.last_connected_at ? formatRelativeTime(camera.last_connected_at) : "Never connected"}
        </span>
      </div>
    </Card>
  );
}
