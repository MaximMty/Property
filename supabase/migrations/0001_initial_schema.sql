-- =============================================================================
-- BuildView – Migration 0001: Initial Relational Schema, Indexes & Triggers
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- -----------------------------------------------------------------------------
-- Enums
-- -----------------------------------------------------------------------------
CREATE TYPE public.user_role AS ENUM (
  'super_admin',
  'project_manager',
  'site_worker',
  'client'
);

CREATE TYPE public.project_status AS ENUM (
  'planning',
  'under_construction',
  'delayed',
  'completed',
  'on_hold'
);

CREATE TYPE public.phase_status AS ENUM (
  'not_started',
  'in_progress',
  'completed',
  'delayed'
);

CREATE TYPE public.room_status AS ENUM (
  'not_started',
  'in_progress',
  'completed',
  'delayed',
  'requires_inspection'
);

CREATE TYPE public.task_status AS ENUM (
  'not_started',
  'in_progress',
  'completed',
  'blocked'
);

CREATE TYPE public.report_status AS ENUM (
  'pending_review',
  'approved',
  'revision_requested'
);

CREATE TYPE public.camera_status AS ENUM (
  'online',
  'offline',
  'maintenance',
  'unconfigured'
);

CREATE TYPE public.stream_protocol AS ENUM (
  'hls',
  'webrtc',
  'none'
);

CREATE TYPE public.media_category AS ENUM (
  'photo',
  'video',
  'document',
  'plan',
  'before_after'
);

-- -----------------------------------------------------------------------------
-- Organizations
-- -----------------------------------------------------------------------------
CREATE TABLE public.organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  logo_url TEXT,
  website TEXT,
  country TEXT,
  settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_demo BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- Profiles (linked to auth.users)
-- -----------------------------------------------------------------------------
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  avatar_url TEXT,
  role public.user_role NOT NULL DEFAULT 'client',
  job_title TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  is_demo BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_profiles_org ON public.profiles(organization_id);
CREATE INDEX idx_profiles_role ON public.profiles(role);

-- -----------------------------------------------------------------------------
-- Projects
-- -----------------------------------------------------------------------------
CREATE TABLE public.projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  property_name TEXT NOT NULL,
  description TEXT,
  client_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  project_manager_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  location TEXT NOT NULL,
  address TEXT,
  latitude NUMERIC(9, 6),
  longitude NUMERIC(9, 6),
  start_date DATE,
  expected_completion_date DATE,
  actual_completion_date DATE,
  status public.project_status NOT NULL DEFAULT 'planning',
  progress_percent NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (progress_percent >= 0 AND progress_percent <= 100),
  current_phase_name TEXT,
  cover_image_url TEXT,
  -- Extensible metadata for future modules (booking, financial milestones, drone telemetry)
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_demo BOOLEAN NOT NULL DEFAULT false,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_projects_org ON public.projects(organization_id);
CREATE INDEX idx_projects_client ON public.projects(client_id);
CREATE INDEX idx_projects_pm ON public.projects(project_manager_id);
CREATE INDEX idx_projects_status ON public.projects(status);

-- -----------------------------------------------------------------------------
-- Project Members (explicit access & worker assignments)
-- -----------------------------------------------------------------------------
CREATE TABLE public.project_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  member_role public.user_role NOT NULL,
  assigned_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (project_id, user_id)
);

CREATE INDEX idx_project_members_project ON public.project_members(project_id);
CREATE INDEX idx_project_members_user ON public.project_members(user_id);

-- -----------------------------------------------------------------------------
-- Construction Phases (configurable per project)
-- -----------------------------------------------------------------------------
CREATE TABLE public.construction_phases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  status public.phase_status NOT NULL DEFAULT 'not_started',
  progress_percent NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (progress_percent >= 0 AND progress_percent <= 100),
  start_date DATE,
  target_end_date DATE,
  completed_at TIMESTAMPTZ,
  is_demo BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_phases_project_order ON public.construction_phases(project_id, sort_order);

-- -----------------------------------------------------------------------------
-- Rooms (linked to 3D model meshes via model_room_mappings)
-- -----------------------------------------------------------------------------
CREATE TABLE public.rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  floor_level TEXT DEFAULT 'Ground Floor',
  room_type TEXT DEFAULT 'interior',
  area_sqm NUMERIC(8, 2),
  status public.room_status NOT NULL DEFAULT 'not_started',
  progress_percent NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (progress_percent >= 0 AND progress_percent <= 100),
  notes TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_demo BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_rooms_project ON public.rooms(project_id, sort_order);

-- -----------------------------------------------------------------------------
-- Room Construction Checklist Tasks
-- -----------------------------------------------------------------------------
CREATE TABLE public.room_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  phase_id UUID REFERENCES public.construction_phases(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  status public.task_status NOT NULL DEFAULT 'not_started',
  assigned_worker_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  start_date DATE,
  due_date DATE,
  completed_at TIMESTAMPTZ,
  notes TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_demo BOOLEAN NOT NULL DEFAULT false,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_room_tasks_room ON public.room_tasks(room_id, sort_order);
CREATE INDEX idx_room_tasks_project ON public.room_tasks(project_id);
CREATE INDEX idx_room_tasks_worker ON public.room_tasks(assigned_worker_id);
CREATE INDEX idx_room_tasks_status ON public.room_tasks(status);

-- -----------------------------------------------------------------------------
-- Task Assignments (supports multi-worker assignment per task)
-- -----------------------------------------------------------------------------
CREATE TABLE public.task_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES public.room_tasks(id) ON DELETE CASCADE,
  worker_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  assigned_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (task_id, worker_id)
);

CREATE INDEX idx_task_assignments_task ON public.task_assignments(task_id);
CREATE INDEX idx_task_assignments_worker ON public.task_assignments(worker_id);

-- -----------------------------------------------------------------------------
-- Daily Construction Reports
-- -----------------------------------------------------------------------------
CREATE TABLE public.daily_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  report_date DATE NOT NULL DEFAULT CURRENT_DATE,
  author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  phase_id UUID REFERENCES public.construction_phases(id) ON DELETE SET NULL,
  room_id UUID REFERENCES public.rooms(id) ON DELETE SET NULL,
  location_label TEXT,
  work_completed TEXT NOT NULL,
  work_planned TEXT,
  issues_encountered TEXT,
  materials_required TEXT,
  additional_notes TEXT,
  status public.report_status NOT NULL DEFAULT 'pending_review',
  approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  is_demo BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_daily_reports_project_date ON public.daily_reports(project_id, report_date DESC);
CREATE INDEX idx_daily_reports_status ON public.daily_reports(status);
CREATE INDEX idx_daily_reports_author ON public.daily_reports(author_id);

-- -----------------------------------------------------------------------------
-- Report Audit Logs (immutable trail for changes to approved daily reports)
-- -----------------------------------------------------------------------------
CREATE TABLE public.report_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES public.daily_reports(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  changed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  previous_values JSONB,
  new_values JSONB,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_report_audit_report ON public.report_audit_logs(report_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- Report Media (photos & videos attached to daily reports)
-- -----------------------------------------------------------------------------
CREATE TABLE public.report_media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES public.daily_reports(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  room_id UUID REFERENCES public.rooms(id) ON DELETE SET NULL,
  phase_id UUID REFERENCES public.construction_phases(id) ON DELETE SET NULL,
  uploader_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  media_type TEXT NOT NULL CHECK (media_type IN ('photo', 'video')),
  storage_path TEXT NOT NULL,
  public_url TEXT NOT NULL,
  caption TEXT,
  taken_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  is_before_photo BOOLEAN NOT NULL DEFAULT false,
  is_after_photo BOOLEAN NOT NULL DEFAULT false,
  is_demo BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_report_media_report ON public.report_media(report_id);
CREATE INDEX idx_report_media_project ON public.report_media(project_id, taken_at DESC);
CREATE INDEX idx_report_media_room ON public.report_media(room_id);

-- -----------------------------------------------------------------------------
-- Project Media & Documents (room photos, task photos, architectural plans, PDFs)
-- -----------------------------------------------------------------------------
CREATE TABLE public.project_media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  room_id UUID REFERENCES public.rooms(id) ON DELETE SET NULL,
  task_id UUID REFERENCES public.room_tasks(id) ON DELETE SET NULL,
  phase_id UUID REFERENCES public.construction_phases(id) ON DELETE SET NULL,
  uploader_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  category public.media_category NOT NULL DEFAULT 'photo',
  storage_path TEXT NOT NULL,
  public_url TEXT NOT NULL,
  mime_type TEXT,
  file_size_bytes BIGINT,
  is_before_photo BOOLEAN NOT NULL DEFAULT false,
  is_after_photo BOOLEAN NOT NULL DEFAULT false,
  is_client_visible BOOLEAN NOT NULL DEFAULT true,
  is_demo BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_project_media_project ON public.project_media(project_id, created_at DESC);
CREATE INDEX idx_project_media_room ON public.project_media(room_id);
CREATE INDEX idx_project_media_task ON public.project_media(task_id);
CREATE INDEX idx_project_media_category ON public.project_media(category);

-- -----------------------------------------------------------------------------
-- 3D Models (GLB / GLTF stored in Supabase Storage)
-- -----------------------------------------------------------------------------
CREATE TABLE public.three_d_models (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  version TEXT NOT NULL DEFAULT '1.0',
  file_name TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  file_url TEXT NOT NULL,
  file_size_bytes BIGINT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  mesh_names TEXT[] NOT NULL DEFAULT '{}'::text[],
  camera_position JSONB DEFAULT '{"x": 16, "y": 12, "z": 16}'::jsonb,
  uploaded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_demo BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_three_d_models_project ON public.three_d_models(project_id, is_active);

-- -----------------------------------------------------------------------------
-- 3D Model Mesh-to-Room Mappings
-- -----------------------------------------------------------------------------
CREATE TABLE public.model_room_mappings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  model_id UUID NOT NULL REFERENCES public.three_d_models(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  mesh_name TEXT NOT NULL,
  display_label TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (model_id, mesh_name)
);

CREATE INDEX idx_model_room_mappings_model ON public.model_room_mappings(model_id);
CREATE INDEX idx_model_room_mappings_room ON public.model_room_mappings(room_id);

-- -----------------------------------------------------------------------------
-- Aerial Site Images (drone photos, overhead shots, architectural site plans)
-- -----------------------------------------------------------------------------
CREATE TABLE public.aerial_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  image_type TEXT NOT NULL DEFAULT 'drone' CHECK (image_type IN ('drone', 'overhead', 'site_plan')),
  storage_path TEXT NOT NULL,
  image_url TEXT NOT NULL,
  width_px INTEGER,
  height_px INTEGER,
  captured_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  is_active BOOLEAN NOT NULL DEFAULT true,
  uploaded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  notes TEXT,
  is_demo BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_aerial_images_project ON public.aerial_images(project_id, is_active);

-- -----------------------------------------------------------------------------
-- CCTV Cameras (client-safe metadata; NO RTSP credentials stored here)
-- -----------------------------------------------------------------------------
CREATE TABLE public.cameras (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  aerial_image_id UUID REFERENCES public.aerial_images(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  location_label TEXT NOT NULL,
  camera_type TEXT NOT NULL DEFAULT 'Fixed Outdoor',
  status public.camera_status NOT NULL DEFAULT 'unconfigured',
  stream_protocol public.stream_protocol NOT NULL DEFAULT 'none',
  -- Only browser-safe public/tokenized HLS or WebRTC endpoint metadata (never raw RTSP with credentials)
  playback_endpoint TEXT,
  marker_x NUMERIC(5, 2) CHECK (marker_x >= 0 AND marker_x <= 100),
  marker_y NUMERIC(5, 2) CHECK (marker_y >= 0 AND marker_y <= 100),
  last_connected_at TIMESTAMPTZ,
  is_client_visible BOOLEAN NOT NULL DEFAULT true,
  notes TEXT,
  is_demo BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_cameras_project ON public.cameras(project_id);
CREATE INDEX idx_cameras_aerial ON public.cameras(aerial_image_id);

-- -----------------------------------------------------------------------------
-- Camera Private Credentials (server-only table; blocked from frontend via RLS)
-- -----------------------------------------------------------------------------
CREATE TABLE public.camera_credentials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  camera_id UUID NOT NULL UNIQUE REFERENCES public.cameras(id) ON DELETE CASCADE,
  rtsp_source_url TEXT,
  gateway_stream_path TEXT,
  auth_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- Notifications
-- -----------------------------------------------------------------------------
CREATE TABLE public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  notification_type TEXT NOT NULL DEFAULT 'info',
  link_url TEXT,
  is_read BOOLEAN NOT NULL DEFAULT false,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_notifications_user_unread ON public.notifications(user_id, is_read, created_at DESC);

-- -----------------------------------------------------------------------------
-- Activity Logs
-- -----------------------------------------------------------------------------
CREATE TABLE public.activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  action TEXT NOT NULL,
  summary TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_demo BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_activity_logs_project ON public.activity_logs(project_id, created_at DESC);
CREATE INDEX idx_activity_logs_created ON public.activity_logs(created_at DESC);

-- =============================================================================
-- Triggers & Automation Functions
-- =============================================================================

-- Auto-update updated_at timestamp
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_organizations_updated_at BEFORE UPDATE ON public.organizations FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_projects_updated_at BEFORE UPDATE ON public.projects FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_phases_updated_at BEFORE UPDATE ON public.construction_phases FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_rooms_updated_at BEFORE UPDATE ON public.rooms FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_room_tasks_updated_at BEFORE UPDATE ON public.room_tasks FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_daily_reports_updated_at BEFORE UPDATE ON public.daily_reports FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_three_d_models_updated_at BEFORE UPDATE ON public.three_d_models FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_model_room_mappings_updated_at BEFORE UPDATE ON public.model_room_mappings FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_aerial_images_updated_at BEFORE UPDATE ON public.aerial_images FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_cameras_updated_at BEFORE UPDATE ON public.cameras FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_camera_credentials_updated_at BEFORE UPDATE ON public.camera_credentials FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Auto-create profile when a new Supabase Auth user signs up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role public.user_role := 'client';
BEGIN
  IF NEW.raw_user_meta_data ? 'role' THEN
    BEGIN
      v_role := (NEW.raw_user_meta_data->>'role')::public.user_role;
    EXCEPTION WHEN invalid_text_representation THEN
      v_role := 'client';
    END;
  END IF;

  INSERT INTO public.profiles (id, full_name, email, role)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(NEW.raw_user_meta_data->>'full_name', ''), split_part(NEW.email, '@', 1)),
    NEW.email,
    v_role
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Auto-recalculate room progress & project overall progress whenever tasks change
CREATE OR REPLACE FUNCTION public.recalculate_room_and_project_progress()
RETURNS TRIGGER
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_room_id UUID;
  v_project_id UUID;
  v_total_tasks INTEGER;
  v_completed_tasks INTEGER;
  v_blocked_tasks INTEGER;
  v_in_progress_tasks INTEGER;
  v_room_progress NUMERIC(5,2);
  v_current_room_status public.room_status;
  v_new_room_status public.room_status;
  v_project_progress NUMERIC(5,2);
BEGIN
  v_room_id := COALESCE(NEW.room_id, OLD.room_id);
  v_project_id := COALESCE(NEW.project_id, OLD.project_id);

  IF v_room_id IS NOT NULL THEN
    SELECT
      COUNT(*),
      COUNT(*) FILTER (WHERE status = 'completed'),
      COUNT(*) FILTER (WHERE status = 'blocked'),
      COUNT(*) FILTER (WHERE status = 'in_progress')
    INTO v_total_tasks, v_completed_tasks, v_blocked_tasks, v_in_progress_tasks
    FROM public.room_tasks
    WHERE room_id = v_room_id;

    IF v_total_tasks > 0 THEN
      v_room_progress := ROUND((v_completed_tasks::numeric / v_total_tasks::numeric) * 100, 2);
    ELSE
      v_room_progress := 0;
    END IF;

    SELECT status INTO v_current_room_status FROM public.rooms WHERE id = v_room_id;

    -- Preserve explicit 'requires_inspection' unless all tasks are not complete; otherwise derive cleanly
    IF v_total_tasks = 0 THEN
      v_new_room_status := 'not_started';
    ELSIF v_completed_tasks = v_total_tasks THEN
      v_new_room_status := CASE WHEN v_current_room_status = 'requires_inspection' THEN 'requires_inspection' ELSE 'completed' END;
    ELSIF v_blocked_tasks > 0 THEN
      v_new_room_status := 'delayed';
    ELSIF v_completed_tasks > 0 OR v_in_progress_tasks > 0 THEN
      v_new_room_status := CASE WHEN v_current_room_status = 'requires_inspection' THEN 'requires_inspection' ELSE 'in_progress' END;
    ELSE
      v_new_room_status := 'not_started';
    END IF;

    UPDATE public.rooms
    SET progress_percent = v_room_progress,
        status = v_new_room_status
    WHERE id = v_room_id;
  END IF;

  IF v_project_id IS NOT NULL THEN
    SELECT
      COALESCE(
        ROUND(
          (COUNT(*) FILTER (WHERE status = 'completed')::numeric / NULLIF(COUNT(*), 0)::numeric) * 100,
          2
        ),
        0
      )
    INTO v_project_progress
    FROM public.room_tasks
    WHERE project_id = v_project_id;

    UPDATE public.projects
    SET progress_percent = v_project_progress
    WHERE id = v_project_id;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_room_tasks_progress
  AFTER INSERT OR UPDATE OF status, room_id OR DELETE ON public.room_tasks
  FOR EACH ROW EXECUTE FUNCTION public.recalculate_room_and_project_progress();

-- Protect approved daily reports & write immutable audit log on authorized changes
CREATE OR REPLACE FUNCTION public.audit_approved_daily_report()
RETURNS TRIGGER
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_role public.user_role;
BEGIN
  IF OLD.status = 'approved' THEN
    SELECT role INTO v_actor_role FROM public.profiles WHERE id = auth.uid();

    IF v_actor_role NOT IN ('super_admin', 'project_manager') THEN
      RAISE EXCEPTION 'Approved daily reports cannot be modified by non-managers.';
    END IF;

    INSERT INTO public.report_audit_logs (
      report_id,
      project_id,
      changed_by,
      action,
      previous_values,
      new_values
    ) VALUES (
      OLD.id,
      OLD.project_id,
      auth.uid(),
      'approved_report_amended',
      to_jsonb(OLD),
      to_jsonb(NEW)
    );
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_daily_reports_audit
  BEFORE UPDATE ON public.daily_reports
  FOR EACH ROW EXECUTE FUNCTION public.audit_approved_daily_report();

-- Seed default 11 construction phases helper for newly created projects
CREATE OR REPLACE FUNCTION public.seed_default_phases_for_project(p_project_id UUID)
RETURNS VOID
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.construction_phases (project_id, name, sort_order, status)
  VALUES
    (p_project_id, 'Planning and preparation', 1, 'not_started'),
    (p_project_id, 'Foundation', 2, 'not_started'),
    (p_project_id, 'Structural construction', 3, 'not_started'),
    (p_project_id, 'Roofing', 4, 'not_started'),
    (p_project_id, 'Electrical and plumbing', 5, 'not_started'),
    (p_project_id, 'Walls and plastering', 6, 'not_started'),
    (p_project_id, 'Flooring', 7, 'not_started'),
    (p_project_id, 'Painting', 8, 'not_started'),
    (p_project_id, 'Interior and furniture', 9, 'not_started'),
    (p_project_id, 'Final inspection', 10, 'not_started'),
    (p_project_id, 'Handover', 11, 'not_started');
END;
$$ LANGUAGE plpgsql;
