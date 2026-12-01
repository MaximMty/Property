import type {
  CameraStatus,
  PhaseStatus,
  ProjectStatus,
  ReportStatus,
  RoomStatus,
  TaskStatus,
  UserRole,
} from "@/types/database";

export const DEFAULT_CONSTRUCTION_PHASES = [
  "Planning and preparation",
  "Foundation",
  "Structural construction",
  "Roofing",
  "Electrical and plumbing",
  "Walls and plastering",
  "Flooring",
  "Painting",
  "Interior and furniture",
  "Final inspection",
  "Handover",
] as const;

export const DEFAULT_ROOM_CHECKLIST_TEMPLATES = [
  "Foundation and structure",
  "Wall construction",
  "Electrical installation",
  "Plumbing installation",
  "Wall plastering",
  "Flooring",
  "Ceiling",
  "Painting",
  "Doors and windows",
  "Lighting",
  "Furniture installation",
  "Final inspection",
] as const;

export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: "Super Admin",
  project_manager: "Project Manager",
  site_worker: "Site Worker",
  client: "Property Owner",
};

export const PROJECT_STATUS_META: Record<
  ProjectStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  planning: {
    label: "Planning",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
    dotClass: "bg-slate-400",
  },
  under_construction: {
    label: "Under Construction",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    dotClass: "bg-amber-500",
  },
  delayed: {
    label: "Delayed",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
    dotClass: "bg-rose-500",
  },
  completed: {
    label: "Completed",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dotClass: "bg-emerald-500",
  },
  on_hold: {
    label: "On Hold",
    badgeClass: "bg-slate-100 text-slate-600 border-slate-200",
    dotClass: "bg-slate-400",
  },
};

export const PHASE_STATUS_META: Record<
  PhaseStatus,
  { label: string; badgeClass: string }
> = {
  not_started: {
    label: "Not Started",
    badgeClass: "bg-slate-100 text-slate-600 border-slate-200",
  },
  in_progress: {
    label: "In Progress",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  completed: {
    label: "Completed",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  delayed: {
    label: "Delayed",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
  },
};

export const ROOM_STATUS_META: Record<
  RoomStatus,
  { label: string; badgeClass: string; hex: string; dotClass: string }
> = {
  not_started: {
    label: "Not Started",
    badgeClass: "bg-slate-100 text-slate-600 border-slate-200",
    hex: "#94A3B8",
    dotClass: "bg-slate-400",
  },
  in_progress: {
    label: "In Progress",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    hex: "#D97706",
    dotClass: "bg-amber-500",
  },
  completed: {
    label: "Completed",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    hex: "#059669",
    dotClass: "bg-emerald-500",
  },
  delayed: {
    label: "Delayed",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
    hex: "#DC2626",
    dotClass: "bg-rose-500",
  },
  requires_inspection: {
    label: "Requires Inspection",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
    hex: "#2563EB",
    dotClass: "bg-blue-500",
  },
};

export const TASK_STATUS_META: Record<
  TaskStatus,
  { label: string; badgeClass: string }
> = {
  not_started: {
    label: "Not Started",
    badgeClass: "bg-slate-100 text-slate-600 border-slate-200",
  },
  in_progress: {
    label: "In Progress",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  completed: {
    label: "Completed",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  blocked: {
    label: "Blocked",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
  },
};

export const REPORT_STATUS_META: Record<
  ReportStatus,
  { label: string; badgeClass: string }
> = {
  pending_review: {
    label: "Pending Review",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  approved: {
    label: "Approved",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  revision_requested: {
    label: "Revision Requested",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
  },
};

export const CAMERA_STATUS_META: Record<
  CameraStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  online: {
    label: "Online",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dotClass: "bg-emerald-500",
  },
  offline: {
    label: "Offline",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
    dotClass: "bg-rose-500",
  },
  maintenance: {
    label: "Maintenance",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    dotClass: "bg-amber-500",
  },
  unconfigured: {
    label: "Not Configured",
    badgeClass: "bg-slate-100 text-slate-600 border-slate-200",
    dotClass: "bg-slate-400",
  },
};
