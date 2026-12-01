-- =============================================================================
-- BuildView â€“ Migration 0001: Initial Relational Schema, Indexes & Triggers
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


-- =============================================================================
-- BuildView â€“ Migration 0002: Strict Role-Based Row Level Security (RLS)
-- Guarantees clients can ONLY access projects explicitly assigned to them.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Helper Security Functions (SECURITY DEFINER to avoid recursive RLS lookups)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS public.user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'super_admin' AND is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.has_project_access(p_project_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.is_super_admin()
    OR EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = p_project_id
        AND (p.client_id = auth.uid() OR p.project_manager_id = auth.uid())
    )
    OR EXISTS (
      SELECT 1 FROM public.project_members pm
      WHERE pm.project_id = p_project_id AND pm.user_id = auth.uid()
    );
$$;

CREATE OR REPLACE FUNCTION public.can_manage_project(p_project_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.is_super_admin()
    OR EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = p_project_id AND p.project_manager_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.project_members pm
      WHERE pm.project_id = p_project_id
        AND pm.user_id = auth.uid()
        AND pm.member_role IN ('super_admin', 'project_manager')
    );
$$;

CREATE OR REPLACE FUNCTION public.is_project_worker_or_manager(p_project_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.can_manage_project(p_project_id)
    OR EXISTS (
      SELECT 1 FROM public.project_members pm
      WHERE pm.project_id = p_project_id
        AND pm.user_id = auth.uid()
        AND pm.member_role = 'site_worker'
    );
$$;

-- -----------------------------------------------------------------------------
-- Enable RLS on ALL tables
-- -----------------------------------------------------------------------------
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.construction_phases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.three_d_models ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.model_room_mappings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aerial_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cameras ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.camera_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- Organizations Policies
-- -----------------------------------------------------------------------------
CREATE POLICY "Users can view their own organization or all if super_admin"
  ON public.organizations FOR SELECT
  USING (
    public.is_super_admin()
    OR id IN (SELECT organization_id FROM public.profiles WHERE id = auth.uid())
  );

CREATE POLICY "Super admins manage organizations"
  ON public.organizations FOR ALL
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- -----------------------------------------------------------------------------
-- Profiles Policies
-- -----------------------------------------------------------------------------
CREATE POLICY "Users can view own profile, teammates on shared projects, or all for admins/PMs"
  ON public.profiles FOR SELECT
  USING (
    id = auth.uid()
    OR public.current_user_role() IN ('super_admin', 'project_manager')
    OR EXISTS (
      SELECT 1
      FROM public.project_members pm1
      JOIN public.project_members pm2 ON pm1.project_id = pm2.project_id
      WHERE pm1.user_id = auth.uid() AND pm2.user_id = profiles.id
    )
    OR EXISTS (
      SELECT 1 FROM public.projects p
      WHERE (p.client_id = auth.uid() OR p.project_manager_id = auth.uid())
        AND (p.project_manager_id = profiles.id OR p.client_id = profiles.id)
    )
  );

CREATE POLICY "Users can update own non-role profile fields"
  ON public.profiles FOR UPDATE
  USING (id = auth.uid() OR public.is_super_admin())
  WITH CHECK (
    public.is_super_admin()
    OR (id = auth.uid() AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid()))
  );

CREATE POLICY "Super admins can insert profiles"
  ON public.profiles FOR INSERT
  WITH CHECK (public.is_super_admin() OR id = auth.uid());

-- -----------------------------------------------------------------------------
-- Projects Policies
-- -----------------------------------------------------------------------------
CREATE POLICY "Users view only projects they have access to"
  ON public.projects FOR SELECT
  USING (public.has_project_access(id));

CREATE POLICY "Super admins and project managers can create projects"
  ON public.projects FOR INSERT
  WITH CHECK (public.current_user_role() IN ('super_admin', 'project_manager'));

CREATE POLICY "Super admins and assigned project managers can update projects"
  ON public.projects FOR UPDATE
  USING (public.can_manage_project(id))
  WITH CHECK (public.can_manage_project(id));

CREATE POLICY "Only super admins can delete projects"
  ON public.projects FOR DELETE
  USING (public.is_super_admin());

-- -----------------------------------------------------------------------------
-- Project Members Policies
-- -----------------------------------------------------------------------------
CREATE POLICY "Project participants can view project members"
  ON public.project_members FOR SELECT
  USING (public.has_project_access(project_id));

CREATE POLICY "Managers can add/update/remove project members"
  ON public.project_members FOR ALL
  USING (public.can_manage_project(project_id))
  WITH CHECK (public.can_manage_project(project_id));

-- -----------------------------------------------------------------------------
-- Construction Phases Policies
-- -----------------------------------------------------------------------------
CREATE POLICY "Project participants can view construction phases"
  ON public.construction_phases FOR SELECT
  USING (public.has_project_access(project_id));

CREATE POLICY "Managers manage construction phases"
  ON public.construction_phases FOR ALL
  USING (public.can_manage_project(project_id))
  WITH CHECK (public.can_manage_project(project_id));

-- -----------------------------------------------------------------------------
-- Rooms Policies
-- -----------------------------------------------------------------------------
CREATE POLICY "Project participants can view rooms"
  ON public.rooms FOR SELECT
  USING (public.has_project_access(project_id));

CREATE POLICY "Managers manage rooms"
  ON public.rooms FOR ALL
  USING (public.can_manage_project(project_id))
  WITH CHECK (public.can_manage_project(project_id));

-- -----------------------------------------------------------------------------
-- Room Tasks Policies
-- -----------------------------------------------------------------------------
CREATE POLICY "Project participants can view room tasks"
  ON public.room_tasks FOR SELECT
  USING (public.has_project_access(project_id));

CREATE POLICY "Managers can create and delete room tasks"
  ON public.room_tasks FOR INSERT
  WITH CHECK (public.can_manage_project(project_id));

CREATE POLICY "Managers can delete room tasks"
  ON public.room_tasks FOR DELETE
  USING (public.can_manage_project(project_id));

CREATE POLICY "Managers and assigned site workers can update room tasks"
  ON public.room_tasks FOR UPDATE
  USING (public.is_project_worker_or_manager(project_id))
  WITH CHECK (public.is_project_worker_or_manager(project_id));

-- -----------------------------------------------------------------------------
-- Task Assignments Policies
-- -----------------------------------------------------------------------------
CREATE POLICY "Project participants can view task assignments"
  ON public.task_assignments FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.room_tasks rt
      WHERE rt.id = task_assignments.task_id AND public.has_project_access(rt.project_id)
    )
  );

CREATE POLICY "Managers manage task assignments"
  ON public.task_assignments FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.room_tasks rt
      WHERE rt.id = task_assignments.task_id AND public.can_manage_project(rt.project_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.room_tasks rt
      WHERE rt.id = task_assignments.task_id AND public.can_manage_project(rt.project_id)
    )
  );

-- -----------------------------------------------------------------------------
-- Daily Reports Policies (Clients see ONLY approved reports!)
-- -----------------------------------------------------------------------------
CREATE POLICY "Internal project members view all project reports; clients view approved reports only"
  ON public.daily_reports FOR SELECT
  USING (
    public.has_project_access(project_id)
    AND (
      public.current_user_role() <> 'client'
      OR status = 'approved'
    )
  );

CREATE POLICY "Workers and managers can submit daily reports"
  ON public.daily_reports FOR INSERT
  WITH CHECK (
    public.is_project_worker_or_manager(project_id)
    AND author_id = auth.uid()
  );

CREATE POLICY "Authors can edit unapproved reports; managers can review/approve/amend"
  ON public.daily_reports FOR UPDATE
  USING (
    public.can_manage_project(project_id)
    OR (author_id = auth.uid() AND status <> 'approved')
  )
  WITH CHECK (
    public.can_manage_project(project_id)
    OR (author_id = auth.uid() AND status <> 'approved')
  );

CREATE POLICY "Managers can delete unapproved reports or super_admin any"
  ON public.daily_reports FOR DELETE
  USING (
    public.is_super_admin()
    OR (public.can_manage_project(project_id) AND status <> 'approved')
  );

-- -----------------------------------------------------------------------------
-- Report Audit Logs Policies
-- -----------------------------------------------------------------------------
CREATE POLICY "Managers and admins view report audit logs"
  ON public.report_audit_logs FOR SELECT
  USING (public.can_manage_project(project_id));

-- -----------------------------------------------------------------------------
-- Report Media Policies
-- -----------------------------------------------------------------------------
CREATE POLICY "View report media following report visibility"
  ON public.report_media FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.daily_reports dr
      WHERE dr.id = report_media.report_id
        AND public.has_project_access(dr.project_id)
        AND (public.current_user_role() <> 'client' OR dr.status = 'approved')
    )
  );

CREATE POLICY "Workers and managers upload report media"
  ON public.report_media FOR INSERT
  WITH CHECK (public.is_project_worker_or_manager(project_id));

CREATE POLICY "Managers delete report media"
  ON public.report_media FOR DELETE
  USING (public.can_manage_project(project_id));

-- -----------------------------------------------------------------------------
-- Project Media & Documents Policies
-- -----------------------------------------------------------------------------
CREATE POLICY "Project participants view project media"
  ON public.project_media FOR SELECT
  USING (
    public.has_project_access(project_id)
    AND (public.current_user_role() <> 'client' OR is_client_visible = true)
  );

CREATE POLICY "Workers and managers upload project media"
  ON public.project_media FOR INSERT
  WITH CHECK (public.is_project_worker_or_manager(project_id));

CREATE POLICY "Managers update and delete project media"
  ON public.project_media FOR UPDATE
  USING (public.can_manage_project(project_id));

CREATE POLICY "Managers delete project media"
  ON public.project_media FOR DELETE
  USING (public.can_manage_project(project_id));

-- -----------------------------------------------------------------------------
-- 3D Models & Mesh Mappings Policies
-- -----------------------------------------------------------------------------
CREATE POLICY "Project participants view 3D models"
  ON public.three_d_models FOR SELECT
  USING (public.has_project_access(project_id));

CREATE POLICY "Managers manage 3D models"
  ON public.three_d_models FOR ALL
  USING (public.can_manage_project(project_id))
  WITH CHECK (public.can_manage_project(project_id));

CREATE POLICY "Project participants view model room mappings"
  ON public.model_room_mappings FOR SELECT
  USING (public.has_project_access(project_id));

CREATE POLICY "Managers manage model room mappings"
  ON public.model_room_mappings FOR ALL
  USING (public.can_manage_project(project_id))
  WITH CHECK (public.can_manage_project(project_id));

-- -----------------------------------------------------------------------------
-- Aerial Images Policies
-- -----------------------------------------------------------------------------
CREATE POLICY "Project participants view aerial images"
  ON public.aerial_images FOR SELECT
  USING (public.has_project_access(project_id));

CREATE POLICY "Managers manage aerial images"
  ON public.aerial_images FOR ALL
  USING (public.can_manage_project(project_id))
  WITH CHECK (public.can_manage_project(project_id));

-- -----------------------------------------------------------------------------
-- Cameras & Private Camera Credentials Policies
-- -----------------------------------------------------------------------------
CREATE POLICY "Project participants view cameras (clients only client-visible)"
  ON public.cameras FOR SELECT
  USING (
    public.has_project_access(project_id)
    AND (public.current_user_role() <> 'client' OR is_client_visible = true)
  );

CREATE POLICY "Managers manage cameras"
  ON public.cameras FOR ALL
  USING (public.can_manage_project(project_id))
  WITH CHECK (public.can_manage_project(project_id));

-- CRITICAL SECURITY POLICY: camera_credentials is NEVER readable by browser roles.
-- Only backend API routes using SUPABASE_SERVICE_ROLE_KEY may access RTSP credentials.
CREATE POLICY "Deny direct client reads on camera_credentials"
  ON public.camera_credentials FOR SELECT
  USING (false);

CREATE POLICY "Deny direct client writes on camera_credentials"
  ON public.camera_credentials FOR ALL
  USING (false)
  WITH CHECK (false);

-- -----------------------------------------------------------------------------
-- Notifications Policies
-- -----------------------------------------------------------------------------
CREATE POLICY "Users view and update only their own notifications"
  ON public.notifications FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "Users can mark own notifications read"
  ON public.notifications FOR UPDATE
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Project workers and managers can create project notifications"
  ON public.notifications FOR INSERT
  WITH CHECK (
    project_id IS NULL
    OR public.is_project_worker_or_manager(project_id)
  );

-- -----------------------------------------------------------------------------
-- Activity Logs Policies
-- -----------------------------------------------------------------------------
CREATE POLICY "Project participants view activity logs"
  ON public.activity_logs FOR SELECT
  USING (
    project_id IS NULL AND public.is_super_admin()
    OR (project_id IS NOT NULL AND public.has_project_access(project_id))
  );

CREATE POLICY "Authenticated project members can log activity"
  ON public.activity_logs FOR INSERT
  WITH CHECK (
    actor_id = auth.uid()
    AND (project_id IS NULL OR public.has_project_access(project_id))
  );


-- =============================================================================
-- BuildView â€“ Migration 0003: Supabase Storage Buckets & Realtime Publications
-- =============================================================================

-- Create dedicated storage buckets
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'construction-media',
    'construction-media',
    true,
    52428800, -- 50 MB
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'video/mp4', 'video/quicktime', 'video/webm', 'application/pdf']
  ),
  (
    'models-3d',
    'models-3d',
    true,
    104857600, -- 100 MB
    ARRAY['model/gltf-binary', 'model/gltf+json', 'application/octet-stream']
  ),
  (
    'aerial-maps',
    'aerial-maps',
    true,
    52428800, -- 50 MB
    ARRAY['image/jpeg', 'image/png', 'image/webp']
  )
ON CONFLICT (id) DO NOTHING;

-- Storage RLS Policies (object paths follow convention: <project_id>/<filename>)
CREATE POLICY "Project participants read construction-media"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'construction-media'
    AND (
      auth.role() = 'authenticated'
      AND (
        split_part(name, '/', 1) ~ '^[0-9a-fA-F-]{36}$'
        AND public.has_project_access(split_part(name, '/', 1)::uuid)
      )
    )
  );

CREATE POLICY "Workers and managers upload construction-media"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'construction-media'
    AND auth.role() = 'authenticated'
    AND split_part(name, '/', 1) ~ '^[0-9a-fA-F-]{36}$'
    AND public.is_project_worker_or_manager(split_part(name, '/', 1)::uuid)
  );

CREATE POLICY "Managers delete construction-media"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'construction-media'
    AND auth.role() = 'authenticated'
    AND split_part(name, '/', 1) ~ '^[0-9a-fA-F-]{36}$'
    AND public.can_manage_project(split_part(name, '/', 1)::uuid)
  );

CREATE POLICY "Project participants read models-3d"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'models-3d'
    AND auth.role() = 'authenticated'
    AND split_part(name, '/', 1) ~ '^[0-9a-fA-F-]{36}$'
    AND public.has_project_access(split_part(name, '/', 1)::uuid)
  );

CREATE POLICY "Managers upload models-3d"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'models-3d'
    AND auth.role() = 'authenticated'
    AND split_part(name, '/', 1) ~ '^[0-9a-fA-F-]{36}$'
    AND public.can_manage_project(split_part(name, '/', 1)::uuid)
  );

CREATE POLICY "Managers delete models-3d"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'models-3d'
    AND auth.role() = 'authenticated'
    AND split_part(name, '/', 1) ~ '^[0-9a-fA-F-]{36}$'
    AND public.can_manage_project(split_part(name, '/', 1)::uuid)
  );

CREATE POLICY "Project participants read aerial-maps"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'aerial-maps'
    AND auth.role() = 'authenticated'
    AND split_part(name, '/', 1) ~ '^[0-9a-fA-F-]{36}$'
    AND public.has_project_access(split_part(name, '/', 1)::uuid)
  );

CREATE POLICY "Managers upload aerial-maps"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'aerial-maps'
    AND auth.role() = 'authenticated'
    AND split_part(name, '/', 1) ~ '^[0-9a-fA-F-]{36}$'
    AND public.can_manage_project(split_part(name, '/', 1)::uuid)
  );

CREATE POLICY "Managers delete aerial-maps"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'aerial-maps'
    AND auth.role() = 'authenticated'
    AND split_part(name, '/', 1) ~ '^[0-9a-fA-F-]{36}$'
    AND public.can_manage_project(split_part(name, '/', 1)::uuid)
  );

-- Enable Supabase Realtime on live tables
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.projects;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.rooms;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.room_tasks;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.daily_reports;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.activity_logs;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;


-- =============================================================================
-- BuildView â€“ Demo Seed Script (Clearly Marked with is_demo = true)
-- Run in Supabase SQL Editor AFTER running migrations 0001, 0002, and 0003.
--
-- Creates:
--   - Organization: BuildView Developments
--   - Demo Users (Password for all demo accounts: BuildView2026!):
--       1. admin@buildview.demo      (super_admin)     â€“ Elena Vance
--       2. pm@buildview.demo         (project_manager) â€“ Marcus Chen
--       3. worker1@buildview.demo    (site_worker)     â€“ Made Wijaya
--       4. worker2@buildview.demo    (site_worker)     â€“ Putu Santoso
--       5. client@buildview.demo     (client)          â€“ Henrik Lindqvist
--   - Demo Project: Villa Serenity â€“ Bali
--   - 11 Construction Phases
--   - 9 Rooms with realistic checklists & auto-calculated progress
--   - Sample Daily Reports, Construction Media, Aerial Map, Cameras & 3D Model
-- =============================================================================

DO $$
DECLARE
  v_org_id UUID := '10000000-0000-4000-8000-000000000001';
  v_admin_id UUID := '20000000-0000-4000-8000-000000000001';
  v_pm_id UUID := '20000000-0000-4000-8000-000000000002';
  v_worker1_id UUID := '20000000-0000-4000-8000-000000000003';
  v_worker2_id UUID := '20000000-0000-4000-8000-000000000004';
  v_client_id UUID := '20000000-0000-4000-8000-000000000005';
  v_project_id UUID := '30000000-0000-4000-8000-000000000001';

  v_phase_elec UUID := '40000000-0000-4000-8000-000000000005';
  v_phase_plaster UUID := '40000000-0000-4000-8000-000000000006';
  v_phase_flooring UUID := '40000000-0000-4000-8000-000000000007';

  v_room_living UUID := '50000000-0000-4000-8000-000000000001';
  v_room_master UUID := '50000000-0000-4000-8000-000000000002';
  v_room_bed2 UUID := '50000000-0000-4000-8000-000000000003';
  v_room_bed3 UUID := '50000000-0000-4000-8000-000000000004';
  v_room_kitchen UUID := '50000000-0000-4000-8000-000000000005';
  v_room_bath1 UUID := '50000000-0000-4000-8000-000000000006';
  v_room_bath2 UUID := '50000000-0000-4000-8000-000000000007';
  v_room_pool UUID := '50000000-0000-4000-8000-000000000008';
  v_room_garden UUID := '50000000-0000-4000-8000-000000000009';

  v_model_id UUID := '60000000-0000-4000-8000-000000000001';
  v_aerial_id UUID := '70000000-0000-4000-8000-000000000001';
  v_report1_id UUID := '80000000-0000-4000-8000-000000000001';
  v_report2_id UUID := '80000000-0000-4000-8000-000000000002';
  v_report3_id UUID := '80000000-0000-4000-8000-000000000003';
  v_pw_hash TEXT := crypt('BuildView2026!', gen_salt('bf'));
BEGIN
  -- 1. Organization
  INSERT INTO public.organizations (id, name, slug, website, country, is_demo)
  VALUES (v_org_id, 'BuildView Developments', 'buildview-developments', 'https://buildview.example', 'Indonesia', true)
  ON CONFLICT (id) DO NOTHING;

  -- 2. Demo Auth Users (Supabase auth.users + auth.identities)
  INSERT INTO auth.users (
    id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  )
  VALUES
    (v_admin_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin@buildview.demo', v_pw_hash, now(), '', '', '', '', '{"provider":"email","providers":["email"]}', '{"full_name":"Elena Vance","role":"super_admin"}', now(), now()),
    (v_pm_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pm@buildview.demo', v_pw_hash, now(), '', '', '', '', '{"provider":"email","providers":["email"]}', '{"full_name":"Marcus Chen","role":"project_manager"}', now(), now()),
    (v_worker1_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'worker1@buildview.demo', v_pw_hash, now(), '', '', '', '', '{"provider":"email","providers":["email"]}', '{"full_name":"Made Wijaya","role":"site_worker"}', now(), now()),
    (v_worker2_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'worker2@buildview.demo', v_pw_hash, now(), '', '', '', '', '{"provider":"email","providers":["email"]}', '{"full_name":"Putu Santoso","role":"site_worker"}', now(), now()),
    (v_client_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'client@buildview.demo', v_pw_hash, now(), '', '', '', '', '{"provider":"email","providers":["email"]}', '{"full_name":"Henrik Lindqvist","role":"client"}', now(), now())
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  VALUES
    (v_admin_id, v_admin_id, 'admin@buildview.demo', jsonb_build_object('sub', v_admin_id::text, 'email', 'admin@buildview.demo'), 'email', now(), now(), now()),
    (v_pm_id, v_pm_id, 'pm@buildview.demo', jsonb_build_object('sub', v_pm_id::text, 'email', 'pm@buildview.demo'), 'email', now(), now(), now()),
    (v_worker1_id, v_worker1_id, 'worker1@buildview.demo', jsonb_build_object('sub', v_worker1_id::text, 'email', 'worker1@buildview.demo'), 'email', now(), now(), now()),
    (v_worker2_id, v_worker2_id, 'worker2@buildview.demo', jsonb_build_object('sub', v_worker2_id::text, 'email', 'worker2@buildview.demo'), 'email', now(), now(), now()),
    (v_client_id, v_client_id, 'client@buildview.demo', jsonb_build_object('sub', v_client_id::text, 'email', 'client@buildview.demo'), 'email', now(), now(), now())
  ON CONFLICT DO NOTHING;

  -- Ensure profiles have organization, job titles, and is_demo flags
  INSERT INTO public.profiles (id, organization_id, full_name, email, role, job_title, is_demo)
  VALUES
    (v_admin_id, v_org_id, 'Elena Vance', 'admin@buildview.demo', 'super_admin', 'Managing Director', true),
    (v_pm_id, v_org_id, 'Marcus Chen', 'pm@buildview.demo', 'project_manager', 'Senior Project Manager', true),
    (v_worker1_id, v_org_id, 'Made Wijaya', 'worker1@buildview.demo', 'site_worker', 'Lead Site Foreman', true),
    (v_worker2_id, v_org_id, 'Putu Santoso', 'worker2@buildview.demo', 'site_worker', 'MEP & Finishing Specialist', true),
    (v_client_id, v_org_id, 'Henrik Lindqvist', 'client@buildview.demo', 'client', 'Property Owner', true)
  ON CONFLICT (id) DO UPDATE SET
    organization_id = EXCLUDED.organization_id,
    full_name = EXCLUDED.full_name,
    role = EXCLUDED.role,
    job_title = EXCLUDED.job_title,
    is_demo = true;

  -- 3. Demo Project: Villa Serenity â€“ Bali
  INSERT INTO public.projects (
    id, organization_id, name, property_name, description,
    client_id, project_manager_id, location, address,
    start_date, expected_completion_date, status, current_phase_name,
    cover_image_url, is_demo, created_by
  )
  VALUES (
    v_project_id,
    v_org_id,
    'Villa Serenity â€“ Bali',
    'Villa Serenity Residence',
    'A 480 sqm contemporary tropical luxury residence featuring infinity pool, travertine stone living pavilion, three en-suite bedrooms, and lush landscaped courtyard in Uluwatu, Bali.',
    v_client_id,
    v_pm_id,
    'Uluwatu, Bali, Indonesia',
    'Jl. Pantai Suluban No. 18, Pecatu, Uluwatu, Bali 80361',
    CURRENT_DATE - INTERVAL '180 days',
    CURRENT_DATE + INTERVAL '95 days',
    'under_construction',
    'Flooring',
    'https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&w=1600&q=85',
    true,
    v_admin_id
  )
  ON CONFLICT (id) DO NOTHING;

  -- 4. Project Members
  INSERT INTO public.project_members (project_id, user_id, member_role, assigned_by)
  VALUES
    (v_project_id, v_pm_id, 'project_manager', v_admin_id),
    (v_project_id, v_worker1_id, 'site_worker', v_pm_id),
    (v_project_id, v_worker2_id, 'site_worker', v_pm_id),
    (v_project_id, v_client_id, 'client', v_admin_id)
  ON CONFLICT (project_id, user_id) DO NOTHING;

  -- 5. Construction Phases (11 default phases)
  INSERT INTO public.construction_phases (id, project_id, name, sort_order, status, progress_percent, is_demo)
  VALUES
    ('40000000-0000-4000-8000-000000000001', v_project_id, 'Planning and preparation', 1, 'completed', 100, true),
    ('40000000-0000-4000-8000-000000000002', v_project_id, 'Foundation', 2, 'completed', 100, true),
    ('40000000-0000-4000-8000-000000000003', v_project_id, 'Structural construction', 3, 'completed', 100, true),
    ('40000000-0000-4000-8000-000000000004', v_project_id, 'Roofing', 4, 'completed', 100, true),
    (v_phase_elec, v_project_id, 'Electrical and plumbing', 5, 'completed', 100, true),
    (v_phase_plaster, v_project_id, 'Walls and plastering', 6, 'completed', 100, true),
    (v_phase_flooring, v_project_id, 'Flooring', 7, 'in_progress', 65, true),
    ('40000000-0000-4000-8000-000000000008', v_project_id, 'Painting', 8, 'in_progress', 30, true),
    ('40000000-0000-4000-8000-000000000009', v_project_id, 'Interior and furniture', 9, 'not_started', 0, true),
    ('40000000-0000-4000-8000-000000000010', v_project_id, 'Final inspection', 10, 'not_started', 0, true),
    ('40000000-0000-4000-8000-000000000011', v_project_id, 'Handover', 11, 'not_started', 0, true)
  ON CONFLICT (id) DO NOTHING;

  -- 6. Rooms (9 demo rooms)
  INSERT INTO public.rooms (id, project_id, name, floor_level, room_type, area_sqm, notes, sort_order, is_demo)
  VALUES
    (v_room_living, v_project_id, 'Living Room', 'Ground Floor', 'living', 88, 'Double-height open living pavilion overlooking the infinity pool.', 1, true),
    (v_room_master, v_project_id, 'Master Bedroom', 'Upper Floor', 'bedroom', 62, 'Ocean-facing master suite with custom teak louvers.', 2, true),
    (v_room_bed2, v_project_id, 'Bedroom 2', 'Upper Floor', 'bedroom', 38, 'Guest suite with garden terrace.', 3, true),
    (v_room_bed3, v_project_id, 'Bedroom 3', 'Ground Floor', 'bedroom', 34, 'Poolside guest bedroom.', 4, true),
    (v_room_kitchen, v_project_id, 'Kitchen', 'Ground Floor', 'kitchen', 42, 'Bespoke limestone island and concealed pantry.', 5, true),
    (v_room_bath1, v_project_id, 'Bathroom 1', 'Upper Floor', 'bathroom', 24, 'Master en-suite with freestanding stone soaking tub.', 6, true),
    (v_room_bath2, v_project_id, 'Bathroom 2', 'Ground Floor', 'bathroom', 16, 'Guest bathroom with rain shower skylight.', 7, true),
    (v_room_pool, v_project_id, 'Swimming Pool', 'Exterior', 'pool', 72, '14m x 5m Sukabumi green stone infinity pool.', 8, true),
    (v_room_garden, v_project_id, 'Garden', 'Exterior', 'landscape', 165, 'Tropical frangipani courtyard and perimeter lighting.', 9, true)
  ON CONFLICT (id) DO NOTHING;

  -- 7. Room Checklists (triggers auto-calculate room & project progress!)
  -- Master Bedroom (8/12 completed = 66.67%)
  INSERT INTO public.room_tasks (room_id, project_id, phase_id, title, status, assigned_worker_id, completed_at, sort_order, is_demo)
  VALUES
    (v_room_master, v_project_id, v_phase_elec, 'Foundation and structure', 'completed', v_worker1_id, now() - interval '90 days', 1, true),
    (v_room_master, v_project_id, v_phase_plaster, 'Wall construction', 'completed', v_worker1_id, now() - interval '70 days', 2, true),
    (v_room_master, v_project_id, v_phase_elec, 'Electrical installation', 'completed', v_worker2_id, now() - interval '45 days', 3, true),
    (v_room_master, v_project_id, v_phase_elec, 'Plumbing installation', 'completed', v_worker2_id, now() - interval '40 days', 4, true),
    (v_room_master, v_project_id, v_phase_plaster, 'Wall plastering', 'completed', v_worker1_id, now() - interval '25 days', 5, true),
    (v_room_master, v_project_id, v_phase_flooring, 'Flooring', 'completed', v_worker1_id, now() - interval '4 days', 6, true),
    (v_room_master, v_project_id, v_phase_plaster, 'Ceiling', 'completed', v_worker1_id, now() - interval '12 days', 7, true),
    (v_room_master, v_project_id, v_phase_flooring, 'Painting', 'in_progress', v_worker2_id, NULL, 8, true),
    (v_room_master, v_project_id, v_phase_flooring, 'Doors and windows', 'completed', v_worker1_id, now() - interval '7 days', 9, true),
    (v_room_master, v_project_id, v_phase_elec, 'Lighting', 'in_progress', v_worker2_id, NULL, 10, true),
    (v_room_master, v_project_id, v_phase_flooring, 'Furniture installation', 'not_started', v_worker1_id, NULL, 11, true),
    (v_room_master, v_project_id, v_phase_flooring, 'Final inspection', 'not_started', v_worker1_id, NULL, 12, true);

  -- Living Room (7/8 completed = 87.5%)
  INSERT INTO public.room_tasks (room_id, project_id, phase_id, title, status, assigned_worker_id, completed_at, sort_order, is_demo)
  VALUES
    (v_room_living, v_project_id, v_phase_elec, 'Structural pavilion columns', 'completed', v_worker1_id, now() - interval '80 days', 1, true),
    (v_room_living, v_project_id, v_phase_elec, 'Concealed MEP & AC ducting', 'completed', v_worker2_id, now() - interval '42 days', 2, true),
    (v_room_living, v_project_id, v_phase_plaster, 'Limewash wall plastering', 'completed', v_worker1_id, now() - interval '21 days', 3, true),
    (v_room_living, v_project_id, v_phase_flooring, 'Honed travertine floor slabs', 'completed', v_worker1_id, now() - interval '8 days', 4, true),
    (v_room_living, v_project_id, v_phase_flooring, 'Teak slatted acoustic ceiling', 'completed', v_worker1_id, now() - interval '5 days', 5, true),
    (v_room_living, v_project_id, v_phase_flooring, 'Sliding aluminum glass doors', 'completed', v_worker2_id, now() - interval '3 days', 6, true),
    (v_room_living, v_project_id, v_phase_elec, 'Architectural cove lighting', 'completed', v_worker2_id, now() - interval '1 day', 7, true),
    (v_room_living, v_project_id, v_phase_flooring, 'Custom millwork & lounge furniture', 'in_progress', v_worker1_id, NULL, 8, true);

  -- Bedroom 2 (5/5 completed = 100% -> requires_inspection)
  INSERT INTO public.room_tasks (room_id, project_id, phase_id, title, status, assigned_worker_id, completed_at, sort_order, is_demo)
  VALUES
    (v_room_bed2, v_project_id, v_phase_elec, 'Electrical & AC rough-in', 'completed', v_worker2_id, now() - interval '35 days', 1, true),
    (v_room_bed2, v_project_id, v_phase_plaster, 'Wall plastering & skim coat', 'completed', v_worker1_id, now() - interval '20 days', 2, true),
    (v_room_bed2, v_project_id, v_phase_flooring, 'Engineered teak flooring', 'completed', v_worker1_id, now() - interval '10 days', 3, true),
    (v_room_bed2, v_project_id, v_phase_flooring, 'Two-coat mineral paint', 'completed', v_worker2_id, now() - interval '6 days', 4, true),
    (v_room_bed2, v_project_id, v_phase_elec, 'Recessed lighting & switches', 'completed', v_worker2_id, now() - interval '2 days', 5, true);

  -- Bedroom 3 (3/6 completed = 50%)
  INSERT INTO public.room_tasks (room_id, project_id, phase_id, title, status, assigned_worker_id, completed_at, sort_order, is_demo)
  VALUES
    (v_room_bed3, v_project_id, v_phase_elec, 'Wall framing & masonry', 'completed', v_worker1_id, now() - interval '55 days', 1, true),
    (v_room_bed3, v_project_id, v_phase_elec, 'Electrical rough-in', 'completed', v_worker2_id, now() - interval '30 days', 2, true),
    (v_room_bed3, v_project_id, v_phase_plaster, 'Wall plastering', 'completed', v_worker1_id, now() - interval '15 days', 3, true),
    (v_room_bed3, v_project_id, v_phase_flooring, 'Flooring installation', 'in_progress', v_worker1_id, NULL, 4, true),
    (v_room_bed3, v_project_id, v_phase_flooring, 'Painting', 'not_started', v_worker2_id, NULL, 5, true),
    (v_room_bed3, v_project_id, v_phase_flooring, 'Wardrobe millwork', 'not_started', v_worker1_id, NULL, 6, true);

  -- Kitchen (3/6 completed, 1 blocked -> delayed!)
  INSERT INTO public.room_tasks (room_id, project_id, phase_id, title, status, assigned_worker_id, notes, completed_at, sort_order, is_demo)
  VALUES
    (v_room_kitchen, v_project_id, v_phase_elec, 'Plumbing & gas rough-in', 'completed', v_worker2_id, NULL, now() - interval '40 days', 1, true),
    (v_room_kitchen, v_project_id, v_phase_plaster, 'Waterproof wall plastering', 'completed', v_worker1_id, NULL, now() - interval '24 days', 2, true),
    (v_room_kitchen, v_project_id, v_phase_flooring, 'Terrazzo floor pouring & honing', 'completed', v_worker1_id, NULL, now() - interval '9 days', 3, true),
    (v_room_kitchen, v_project_id, v_phase_flooring, 'Imported limestone island slab', 'blocked', v_worker1_id, 'Awaiting customs clearance at Benoa port (ETA +4 days).', NULL, 4, true),
    (v_room_kitchen, v_project_id, v_phase_flooring, 'Cabinetry & appliance fit-out', 'not_started', v_worker2_id, NULL, NULL, 5, true),
    (v_room_kitchen, v_project_id, v_phase_elec, 'Pendant & task lighting', 'not_started', v_worker2_id, NULL, NULL, 6, true);

  -- Bathroom 1 (4/5 completed = 80%)
  INSERT INTO public.room_tasks (room_id, project_id, phase_id, title, status, assigned_worker_id, completed_at, sort_order, is_demo)
  VALUES
    (v_room_bath1, v_project_id, v_phase_elec, 'Waterproofing membrane test', 'completed', v_worker2_id, now() - interval '30 days', 1, true),
    (v_room_bath1, v_project_id, v_phase_elec, 'Concealed brass mixer rough-in', 'completed', v_worker2_id, now() - interval '22 days', 2, true),
    (v_room_bath1, v_project_id, v_phase_flooring, 'Natural limestone wall cladding', 'completed', v_worker1_id, now() - interval '11 days', 3, true),
    (v_room_bath1, v_project_id, v_phase_flooring, 'Freestanding bathtub placement', 'completed', v_worker1_id, now() - interval '3 days', 4, true),
    (v_room_bath1, v_project_id, v_phase_flooring, 'Frameless glass shower enclosure', 'in_progress', v_worker2_id, NULL, 5, true);

  -- Bathroom 2 (2/4 completed = 50%)
  INSERT INTO public.room_tasks (room_id, project_id, phase_id, title, status, assigned_worker_id, completed_at, sort_order, is_demo)
  VALUES
    (v_room_bath2, v_project_id, v_phase_elec, 'Plumbing & waterproofing', 'completed', v_worker2_id, now() - interval '28 days', 1, true),
    (v_room_bath2, v_project_id, v_phase_flooring, 'Floor & wall tiling', 'completed', v_worker1_id, now() - interval '9 days', 2, true),
    (v_room_bath2, v_project_id, v_phase_flooring, 'Vanity & mirror installation', 'in_progress', v_worker2_id, NULL, 3, true),
    (v_room_bath2, v_project_id, v_phase_elec, 'Fixtures & pressure test', 'not_started', v_worker2_id, NULL, 4, true);

  -- Swimming Pool (4/5 completed = 80%)
  INSERT INTO public.room_tasks (room_id, project_id, phase_id, title, status, assigned_worker_id, completed_at, sort_order, is_demo)
  VALUES
    (v_room_pool, v_project_id, v_phase_elec, 'Reinforced concrete shell & waterproofing', 'completed', v_worker1_id, now() - interval '60 days', 1, true),
    (v_room_pool, v_project_id, v_phase_elec, 'Pump room filtration & salt chlorinator', 'completed', v_worker2_id, now() - interval '30 days', 2, true),
    (v_room_pool, v_project_id, v_phase_flooring, 'Green Sukabumi stone tiling', 'completed', v_worker1_id, now() - interval '10 days', 3, true),
    (v_room_pool, v_project_id, v_phase_flooring, 'Ironwood sun deck framing', 'completed', v_worker1_id, now() - interval '2 days', 4, true),
    (v_room_pool, v_project_id, v_phase_elec, 'Water fill, chemical balance & LED test', 'in_progress', v_worker2_id, NULL, 5, true);

  -- Garden (0/4 completed = 0% -> not_started)
  INSERT INTO public.room_tasks (room_id, project_id, phase_id, title, status, assigned_worker_id, sort_order, is_demo)
  VALUES
    (v_room_garden, v_project_id, v_phase_flooring, 'Topsoil grading & drainage', 'not_started', v_worker1_id, 1, true),
    (v_room_garden, v_project_id, v_phase_elec, 'Automatic drip irrigation lines', 'not_started', v_worker2_id, 2, true),
    (v_room_garden, v_project_id, v_phase_flooring, 'Frangipani & tropical planting', 'not_started', v_worker1_id, 3, true),
    (v_room_garden, v_project_id, v_phase_elec, 'Landscape pathway uplighting', 'not_started', v_worker2_id, 4, true);

  -- Mark Bedroom 2 explicitly as requires_inspection
  UPDATE public.rooms SET status = 'requires_inspection' WHERE id = v_room_bed2;

  -- 8. 3D Model record & Room-to-Mesh Mappings (matches generated /demo/villa-serenity.glb)
  INSERT INTO public.three_d_models (id, project_id, name, version, file_name, storage_path, file_url, is_active, mesh_names, uploaded_by, is_demo)
  VALUES (
    v_model_id,
    v_project_id,
    'Villa Serenity Architectural Massing v1.2',
    '1.2',
    'villa-serenity.glb',
    'demo/villa-serenity.glb',
    '/demo/villa-serenity.glb',
    true,
    ARRAY['Living_Room', 'Master_Bedroom', 'Bedroom_2', 'Bedroom_3', 'Kitchen', 'Bathroom_1', 'Bathroom_2', 'Swimming_Pool', 'Garden'],
    v_pm_id,
    true
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.model_room_mappings (model_id, project_id, room_id, mesh_name, display_label)
  VALUES
    (v_model_id, v_project_id, v_room_living, 'Living_Room', 'Living Room'),
    (v_model_id, v_project_id, v_room_master, 'Master_Bedroom', 'Master Bedroom'),
    (v_model_id, v_project_id, v_room_bed2, 'Bedroom_2', 'Bedroom 2'),
    (v_model_id, v_project_id, v_room_bed3, 'Bedroom_3', 'Bedroom 3'),
    (v_model_id, v_project_id, v_room_kitchen, 'Kitchen', 'Kitchen'),
    (v_model_id, v_project_id, v_room_bath1, 'Bathroom_1', 'Bathroom 1'),
    (v_model_id, v_project_id, v_room_bath2, 'Bathroom_2', 'Bathroom 2'),
    (v_model_id, v_project_id, v_room_pool, 'Swimming_Pool', 'Swimming Pool'),
    (v_model_id, v_project_id, v_room_garden, 'Garden', 'Garden')
  ON CONFLICT (model_id, mesh_name) DO NOTHING;

  -- 9. Aerial Site Image & Camera Markers
  INSERT INTO public.aerial_images (id, project_id, title, image_type, storage_path, image_url, captured_at, is_active, uploaded_by, notes, is_demo)
  VALUES (
    v_aerial_id,
    v_project_id,
    'Villa Serenity â€“ Overhead Drone Survey (Week 26)',
    'drone',
    'demo/aerial-uluwatu.jpg',
    'https://images.unsplash.com/photo-1580587771525-78b9dba3b914?auto=format&fit=crop&w=1800&q=85',
    now() - interval '2 days',
    true,
    v_pm_id,
    'DJI Mavic 3 Pro orthographic survey captured at 45m altitude.',
    true
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.cameras (project_id, aerial_image_id, name, location_label, camera_type, status, stream_protocol, marker_x, marker_y, is_client_visible, notes, is_demo)
  VALUES
    (v_project_id, v_aerial_id, 'CAM-01 Main Gate & Driveway', 'North Perimeter Entrance', '4K Fixed Outdoor', 'unconfigured', 'none', 18.5, 24.0, true, 'Configure an HLS or WebRTC gateway stream to enable live viewing.', true),
    (v_project_id, v_aerial_id, 'CAM-02 Living Pavilion & Pool', 'South Courtyard Deck', 'PTZ Dome 360Â°', 'unconfigured', 'none', 54.0, 62.5, true, 'Overlooks infinity pool and main living pavilion.', true),
    (v_project_id, v_aerial_id, 'CAM-03 Upper Suite Roofline', 'East Architectural Mast', '4K Bullet Camera', 'offline', 'none', 76.0, 32.0, true, 'Camera installed; awaiting Starlink uplink switchover.', true);

  -- 10. Daily Construction Reports
  INSERT INTO public.daily_reports (id, project_id, report_date, author_id, phase_id, room_id, location_label, work_completed, work_planned, issues_encountered, materials_required, additional_notes, status, approved_by, approved_at, is_demo)
  VALUES
    (
      v_report1_id, v_project_id, CURRENT_DATE - 2, v_worker1_id, v_phase_flooring, v_room_master,
      'Master Bedroom â€“ Upper Floor',
      'Completed laying and grouting honed natural stone flooring across the full 62 sqm master suite. Installed perimeter shadow-gap trims.',
      'Begin first primer coat on walls and prepare recessed drapery pockets.',
      NULL,
      '20L Dulux mineral matte white primer, masking film.',
      'Surface flatness checked with 2m straightedge â€” within 1.5mm tolerance.',
      'approved', v_pm_id, now() - interval '1 day', true
    ),
    (
      v_report2_id, v_project_id, CURRENT_DATE - 1, v_worker2_id, v_phase_elec, v_room_living,
      'Living Room Pavilion',
      'Completed architectural LED cove lighting installation and Lutron dimmer panel termination. Tested warm 2700K dimming scenes.',
      'Move to Master Bedroom recessed downlights and bedside reading sconces.',
      'Kitchen limestone island slab shipment delayed 4 days at port customs.',
      '12x IP65 warm LED pool-edge strip drivers.',
      'All living pavilion circuits passed insulation resistance testing.',
      'approved', v_pm_id, now() - interval '14 hours', true
    ),
    (
      v_report3_id, v_project_id, CURRENT_DATE, v_worker1_id, v_phase_flooring, v_room_pool,
      'Swimming Pool & Sun Deck',
      'Finished ironwood deck framing around infinity edge. Cleaned Sukabumi green tiles prior to initial fill.',
      'Begin pool water fill and pressure test circulation pumps.',
      'Light afternoon rain paused exterior wood oiling for 90 minutes.',
      'Teak marine-grade oil (15L) for final deck seal.',
      'Ready for PM walkthrough tomorrow morning.',
      'pending_review', NULL, NULL, true
    )
  ON CONFLICT (id) DO NOTHING;

  -- Sample Report Media & Construction Photos (Before/After ready)
  INSERT INTO public.report_media (report_id, project_id, room_id, phase_id, uploader_id, media_type, storage_path, public_url, caption, taken_at, is_before_photo, is_after_photo, is_demo)
  VALUES
    (v_report1_id, v_project_id, v_room_master, v_phase_flooring, v_worker1_id, 'photo', 'demo/master-floor-after.jpg', 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80', 'Master Bedroom finished honed stone flooring (After)', now() - interval '2 days', false, true, true),
    (v_report2_id, v_project_id, v_room_living, v_phase_elec, v_worker2_id, 'photo', 'demo/living-lighting.jpg', 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1200&q=80', 'Living Room architectural lighting test', now() - interval '1 day', false, true, true),
    (v_report3_id, v_project_id, v_room_pool, v_phase_flooring, v_worker1_id, 'photo', 'demo/pool-deck.jpg', 'https://images.unsplash.com/photo-1576013551627-0cc20b96c2a7?auto=format&fit=crop&w=1200&q=80', 'Infinity pool Sukabumi tiling and sun deck', now() - interval '3 hours', false, false, true);

  INSERT INTO public.project_media (project_id, room_id, phase_id, uploader_id, title, description, category, storage_path, public_url, mime_type, is_before_photo, is_after_photo, is_demo)
  VALUES
    (v_project_id, v_room_master, v_phase_plaster, v_worker1_id, 'Master Bedroom â€“ Pre-Flooring Structural Shell', 'Raw concrete slab and electrical rough-in before travertine installation.', 'photo', 'demo/master-before.jpg', 'https://images.unsplash.com/photo-1503387762-592deb58ef4e?auto=format&fit=crop&w=1200&q=80', 'image/jpeg', true, false, true),
    (v_project_id, v_room_living, v_phase_plaster, v_worker1_id, 'Living Pavilion â€“ Early Structural Framing', 'Concrete columns and roof beam pour prior to finishing.', 'photo', 'demo/living-before.jpg', 'https://images.unsplash.com/photo-1541888946425-d81bb19240f5?auto=format&fit=crop&w=1200&q=80', 'image/jpeg', true, false, true),
    (v_project_id, NULL, v_phase_flooring, v_pm_id, 'Villa Serenity â€“ Architectural Floor Plans Rev 4', 'Approved CAD layout with updated lighting schedule.', 'plan', 'demo/floorplan-rev4.pdf', 'https://images.unsplash.com/photo-1503387837-b154d5074bd2?auto=format&fit=crop&w=1200&q=80', 'image/jpeg', false, false, true);

  -- 11. Activity Logs & Notifications
  INSERT INTO public.activity_logs (project_id, actor_id, entity_type, action, summary, is_demo, created_at)
  VALUES
    (v_project_id, v_worker1_id, 'room_task', 'completed', 'Made Wijaya completed Flooring in Master Bedroom', true, now() - interval '2 days'),
    (v_project_id, v_pm_id, 'daily_report', 'approved', 'Marcus Chen approved daily construction report for Master Bedroom', true, now() - interval '1 day'),
    (v_project_id, v_worker2_id, 'room_task', 'completed', 'Putu Santoso completed Architectural cove lighting in Living Room', true, now() - interval '18 hours'),
    (v_project_id, v_worker2_id, 'room_task', 'blocked', 'Reported material delay on Imported limestone island slab in Kitchen', true, now() - interval '12 hours'),
    (v_project_id, v_worker1_id, 'daily_report', 'submitted', 'Made Wijaya submitted daily report for Swimming Pool & Sun Deck', true, now() - interval '3 hours');

  INSERT INTO public.notifications (user_id, project_id, title, body, notification_type, link_url, is_read)
  VALUES
    (v_client_id, v_project_id, 'Master Bedroom flooring completed', 'New photos are available in your daily progress feed for Villa Serenity â€“ Bali.', 'success', '/reports', false),
    (v_client_id, v_project_id, 'Living Room cove lighting tested', 'Marcus Chen approved yesterday''s site report with updated pavilion photos.', 'info', '/viewer', false),
    (v_pm_id, v_project_id, 'Daily report awaiting review', 'Made Wijaya submitted today''s report for Swimming Pool & Sun Deck.', 'warning', '/reports', false),
    (v_admin_id, v_project_id, 'Kitchen island slab delayed', 'Imported limestone island slab is awaiting port customs clearance (+4 days).', 'warning', '/construction', false);
END $$;

