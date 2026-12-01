-- =============================================================================
-- BuildView – Migration 0002: Strict Role-Based Row Level Security (RLS)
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
