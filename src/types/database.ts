export type UserRole = "super_admin" | "project_manager" | "site_worker" | "client";

export type ProjectStatus =
  | "planning"
  | "under_construction"
  | "delayed"
  | "completed"
  | "on_hold";

export type PhaseStatus = "not_started" | "in_progress" | "completed" | "delayed";

export type RoomStatus =
  | "not_started"
  | "in_progress"
  | "completed"
  | "delayed"
  | "requires_inspection";

export type TaskStatus = "not_started" | "in_progress" | "completed" | "blocked";

export type ReportStatus = "pending_review" | "approved" | "revision_requested";

export type CameraStatus = "online" | "offline" | "maintenance" | "unconfigured";

export type StreamProtocol = "hls" | "webrtc" | "none";

export type MediaCategory = "photo" | "video" | "document" | "plan" | "before_after";

export interface Organization {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  website: string | null;
  country: string | null;
  settings: Record<string, unknown>;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
}

export interface Profile {
  id: string;
  organization_id: string | null;
  full_name: string;
  email: string;
  phone: string | null;
  avatar_url: string | null;
  role: UserRole;
  job_title: string | null;
  is_active: boolean;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
}

export interface Project {
  id: string;
  organization_id: string | null;
  name: string;
  property_name: string;
  description: string | null;
  client_id: string | null;
  project_manager_id: string | null;
  location: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  start_date: string | null;
  expected_completion_date: string | null;
  actual_completion_date: string | null;
  status: ProjectStatus;
  progress_percent: number;
  current_phase_name: string | null;
  cover_image_url: string | null;
  metadata: Record<string, unknown>;
  is_demo: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  // Joined fields
  client?: Pick<Profile, "id" | "full_name" | "email" | "avatar_url"> | null;
  project_manager?: Pick<Profile, "id" | "full_name" | "email" | "avatar_url"> | null;
}

export interface ProjectMember {
  id: string;
  project_id: string;
  user_id: string;
  member_role: UserRole;
  assigned_by: string | null;
  created_at: string;
  profile?: Profile;
}

export interface ConstructionPhase {
  id: string;
  project_id: string;
  name: string;
  description: string | null;
  sort_order: number;
  status: PhaseStatus;
  progress_percent: number;
  start_date: string | null;
  target_end_date: string | null;
  completed_at: string | null;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
}

export interface Room {
  id: string;
  project_id: string;
  name: string;
  floor_level: string | null;
  room_type: string | null;
  area_sqm: number | null;
  status: RoomStatus;
  progress_percent: number;
  notes: string | null;
  sort_order: number;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
  room_tasks?: RoomTask[];
}

export interface RoomTask {
  id: string;
  room_id: string;
  project_id: string;
  phase_id: string | null;
  title: string;
  description: string | null;
  status: TaskStatus;
  assigned_worker_id: string | null;
  start_date: string | null;
  due_date: string | null;
  completed_at: string | null;
  notes: string | null;
  sort_order: number;
  is_demo: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  assigned_worker?: Pick<Profile, "id" | "full_name" | "email" | "avatar_url"> | null;
  phase?: Pick<ConstructionPhase, "id" | "name"> | null;
}

export interface DailyReport {
  id: string;
  project_id: string;
  report_date: string;
  author_id: string;
  phase_id: string | null;
  room_id: string | null;
  location_label: string | null;
  work_completed: string;
  work_planned: string | null;
  issues_encountered: string | null;
  materials_required: string | null;
  additional_notes: string | null;
  status: ReportStatus;
  approved_by: string | null;
  approved_at: string | null;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
  author?: Pick<Profile, "id" | "full_name" | "email" | "role" | "avatar_url"> | null;
  approver?: Pick<Profile, "id" | "full_name" | "email"> | null;
  phase?: Pick<ConstructionPhase, "id" | "name"> | null;
  room?: Pick<Room, "id" | "name"> | null;
  report_media?: ReportMedia[];
}

export interface ReportMedia {
  id: string;
  report_id: string;
  project_id: string;
  room_id: string | null;
  phase_id: string | null;
  uploader_id: string | null;
  media_type: "photo" | "video";
  storage_path: string;
  public_url: string;
  caption: string | null;
  taken_at: string;
  is_before_photo: boolean;
  is_after_photo: boolean;
  is_demo: boolean;
  created_at: string;
  room?: Pick<Room, "id" | "name"> | null;
  phase?: Pick<ConstructionPhase, "id" | "name"> | null;
  uploader?: Pick<Profile, "id" | "full_name"> | null;
}

export interface ProjectMedia {
  id: string;
  project_id: string;
  room_id: string | null;
  task_id: string | null;
  phase_id: string | null;
  uploader_id: string | null;
  title: string;
  description: string | null;
  category: MediaCategory;
  storage_path: string;
  public_url: string;
  mime_type: string | null;
  file_size_bytes: number | null;
  is_before_photo: boolean;
  is_after_photo: boolean;
  is_client_visible: boolean;
  is_demo: boolean;
  created_at: string;
  room?: Pick<Room, "id" | "name"> | null;
  phase?: Pick<ConstructionPhase, "id" | "name"> | null;
  uploader?: Pick<Profile, "id" | "full_name"> | null;
}

export interface ThreeDModel {
  id: string;
  project_id: string;
  name: string;
  version: string;
  file_name: string;
  storage_path: string;
  file_url: string;
  file_size_bytes: number | null;
  is_active: boolean;
  mesh_names: string[];
  camera_position: { x: number; y: number; z: number } | null;
  uploaded_by: string | null;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
}

export interface ModelRoomMapping {
  id: string;
  model_id: string;
  project_id: string;
  room_id: string;
  mesh_name: string;
  display_label: string | null;
  created_at: string;
  updated_at: string;
  room?: Room | null;
}

export interface AerialImage {
  id: string;
  project_id: string;
  title: string;
  image_type: "drone" | "overhead" | "site_plan";
  storage_path: string;
  image_url: string;
  width_px: number | null;
  height_px: number | null;
  captured_at: string;
  is_active: boolean;
  uploaded_by: string | null;
  notes: string | null;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
}

export interface Camera {
  id: string;
  project_id: string;
  aerial_image_id: string | null;
  name: string;
  location_label: string;
  camera_type: string;
  status: CameraStatus;
  stream_protocol: StreamProtocol;
  playback_endpoint: string | null;
  marker_x: number | null;
  marker_y: number | null;
  last_connected_at: string | null;
  is_client_visible: boolean;
  notes: string | null;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
}

export interface Notification {
  id: string;
  user_id: string;
  project_id: string | null;
  title: string;
  body: string;
  notification_type: string;
  link_url: string | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export interface ActivityLog {
  id: string;
  project_id: string | null;
  actor_id: string | null;
  entity_type: string;
  entity_id: string | null;
  action: string;
  summary: string;
  metadata: Record<string, unknown>;
  is_demo: boolean;
  created_at: string;
  actor?: Pick<Profile, "id" | "full_name" | "avatar_url" | "role"> | null;
  project?: Pick<Project, "id" | "name"> | null;
}
