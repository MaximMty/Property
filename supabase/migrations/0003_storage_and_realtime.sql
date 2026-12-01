-- =============================================================================
-- BuildView – Migration 0003: Supabase Storage Buckets & Realtime Publications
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
