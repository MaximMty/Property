import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";

/**
 * Secure CCTV Stream Session Endpoint
 * ---------------------------------------------------------------------------
 * 1. Verifies the authenticated user via Supabase SSR session.
 * 2. Relies on PostgreSQL RLS on `public.cameras` so clients can NEVER resolve
 *    a camera belonging to another client's project.
 * 3. Never returns raw RTSP URLs or camera passwords to the browser.
 * 4. Returns a browser-compatible HLS (.m3u8) or WebRTC gateway endpoint when
 *    configured, or an explicit offline/unconfigured payload otherwise.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const supabase = await createServerSupabaseClient();

  if (!supabase) {
    return NextResponse.json(
      {
        available: false,
        protocol: "none",
        playbackUrl: null,
        status: "unconfigured",
        message: "Supabase backend is not configured.",
      },
      { status: 503 }
    );
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: camera, error } = await supabase
    .from("cameras")
    .select("id, name, status, stream_protocol, playback_endpoint")
    .eq("id", id)
    .single();

  if (error || !camera) {
    return NextResponse.json(
      { error: "Camera not found or access denied" },
      { status: 404 }
    );
  }

  if (
    camera.status !== "online" ||
    camera.stream_protocol === "none" ||
    !camera.playback_endpoint
  ) {
    return NextResponse.json({
      available: false,
      protocol: "none",
      playbackUrl: null,
      status: camera.status,
      message:
        camera.status === "offline"
          ? "Camera is offline or awaiting site network connection."
          : camera.status === "maintenance"
          ? "Camera is currently in maintenance mode."
          : "No live HLS or WebRTC stream endpoint is configured for this camera.",
    });
  }

  // Guard against accidental RTSP exposure
  if (camera.playback_endpoint.toLowerCase().startsWith("rtsp://")) {
    return NextResponse.json({
      available: false,
      protocol: "none",
      playbackUrl: null,
      status: "unconfigured",
      message:
        "RTSP streams must be bridged through an HLS/WebRTC gateway (CCTV_GATEWAY_BASE_URL) and cannot be sent directly to the browser.",
    });
  }

  return NextResponse.json({
    available: true,
    protocol: camera.stream_protocol,
    playbackUrl: camera.playback_endpoint,
    status: camera.status,
    message: "Stream ready",
  });
}
