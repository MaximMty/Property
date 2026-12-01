"use client";

import * as React from "react";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import type { Camera, CameraStatus, StreamProtocol } from "@/types/database";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface CameraConfigDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  aerialImageId: string | null;
  initialCoords?: { x: number; y: number } | null;
  editingCamera?: Camera | null;
  onSaved: () => void;
}

export function CameraConfigDialog({
  open,
  onOpenChange,
  projectId,
  aerialImageId,
  initialCoords,
  editingCamera,
  onSaved,
}: CameraConfigDialogProps) {
  const [name, setName] = React.useState("");
  const [locationLabel, setLocationLabel] = React.useState("");
  const [cameraType, setCameraType] = React.useState("4K Fixed Outdoor");
  const [status, setStatus] = React.useState<CameraStatus>("unconfigured");
  const [protocol, setProtocol] = React.useState<StreamProtocol>("none");
  const [playbackEndpoint, setPlaybackEndpoint] = React.useState("");
  const [markerX, setMarkerX] = React.useState<string>("");
  const [markerY, setMarkerY] = React.useState<string>("");
  const [isClientVisible, setIsClientVisible] = React.useState(true);
  const [notes, setNotes] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    if (editingCamera) {
      setName(editingCamera.name);
      setLocationLabel(editingCamera.location_label);
      setCameraType(editingCamera.camera_type);
      setStatus(editingCamera.status);
      setProtocol(editingCamera.stream_protocol);
      setPlaybackEndpoint(editingCamera.playback_endpoint || "");
      setMarkerX(editingCamera.marker_x !== null ? String(editingCamera.marker_x) : "");
      setMarkerY(editingCamera.marker_y !== null ? String(editingCamera.marker_y) : "");
      setIsClientVisible(editingCamera.is_client_visible);
      setNotes(editingCamera.notes || "");
    } else {
      setName("");
      setLocationLabel("");
      setCameraType("4K Fixed Outdoor");
      setStatus("unconfigured");
      setProtocol("none");
      setPlaybackEndpoint("");
      setMarkerX(initialCoords ? String(initialCoords.x) : "");
      setMarkerY(initialCoords ? String(initialCoords.y) : "");
      setIsClientVisible(true);
      setNotes("");
    }
  }, [open, editingCamera, initialCoords]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !locationLabel.trim()) {
      toast.error("Camera name and location are required.");
      return;
    }

    // Security check: reject raw RTSP URLs with credentials from being stored in client-readable field
    if (playbackEndpoint.trim().toLowerCase().startsWith("rtsp://")) {
      toast.error(
        "Raw RTSP URLs cannot be stored in the browser playback field. Configure an HLS (.m3u8) or WebRTC gateway URL instead."
      );
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const payload = {
        project_id: projectId,
        aerial_image_id: aerialImageId,
        name: name.trim(),
        location_label: locationLabel.trim(),
        camera_type: cameraType.trim(),
        status,
        stream_protocol: protocol,
        playback_endpoint: playbackEndpoint.trim() || null,
        marker_x: markerX !== "" ? Number(markerX) : null,
        marker_y: markerY !== "" ? Number(markerY) : null,
        is_client_visible: isClientVisible,
        notes: notes.trim() || null,
      };

      const { error } = editingCamera
        ? await supabase.from("cameras").update(payload).eq("id", editingCamera.id)
        : await supabase.from("cameras").insert(payload);

      if (error) {
        toast.error(error.message);
        return;
      }

      toast.success(editingCamera ? "Camera updated." : "Camera added to site monitoring.");
      onOpenChange(false);
      onSaved();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {editingCamera ? "Configure CCTV Camera" : "Add CCTV Camera Marker"}
          </DialogTitle>
          <DialogDescription>
            Configure browser-compatible HLS or WebRTC stream playback. Never enter RTSP passwords
            in frontend fields — use your backend media gateway.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="cam-name">Camera Name *</Label>
              <Input
                id="cam-name"
                required
                placeholder="e.g. CAM-04 Pool Courtyard"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cam-loc">Location *</Label>
              <Input
                id="cam-loc"
                required
                placeholder="e.g. South Terrace Mast"
                value={locationLabel}
                onChange={(e) => setLocationLabel(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="cam-type">Camera Type</Label>
              <Input
                id="cam-type"
                value={cameraType}
                onChange={(e) => setCameraType(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select value={status} onValueChange={(v) => setStatus(v as CameraStatus)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="online">Online</SelectItem>
                  <SelectItem value="offline">Offline</SelectItem>
                  <SelectItem value="maintenance">Maintenance</SelectItem>
                  <SelectItem value="unconfigured">Not Configured</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Stream Protocol</Label>
              <Select value={protocol} onValueChange={(v) => setProtocol(v as StreamProtocol)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  <SelectItem value="hls">HLS (.m3u8)</SelectItem>
                  <SelectItem value="webrtc">WebRTC (WHEP)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cam-url">Browser-Safe Stream URL (HLS / WebRTC Gateway)</Label>
            <Input
              id="cam-url"
              type="url"
              placeholder="https://stream-gateway.example/live/cam-01/index.m3u8"
              value={playbackEndpoint}
              onChange={(e) => setPlaybackEndpoint(e.target.value)}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="cam-x">Aerial Marker X (%)</Label>
              <Input
                id="cam-x"
                type="number"
                min="0"
                max="100"
                step="0.1"
                placeholder="0 – 100"
                value={markerX}
                onChange={(e) => setMarkerX(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cam-y">Aerial Marker Y (%)</Label>
              <Input
                id="cam-y"
                type="number"
                min="0"
                max="100"
                step="0.1"
                placeholder="0 – 100"
                value={markerY}
                onChange={(e) => setMarkerY(e.target.value)}
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={isClientVisible}
              onChange={(e) => setIsClientVisible(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300"
            />
            Visible to Property Owner in the Client Portal
          </label>

          <div className="space-y-1.5">
            <Label htmlFor="cam-notes">Notes</Label>
            <Textarea
              id="cam-notes"
              rows={2}
              placeholder="Installation status, field of view, network uplink notes..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              {editingCamera ? "Save Camera" : "Add Camera"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
