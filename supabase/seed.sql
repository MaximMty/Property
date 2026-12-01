-- =============================================================================
-- BuildView – Demo Seed Script (Clearly Marked with is_demo = true)
-- Run in Supabase SQL Editor AFTER running migrations 0001, 0002, and 0003.
--
-- Creates:
--   - Organization: BuildView Developments
--   - Demo Users (Password for all demo accounts: BuildView2026!):
--       1. admin@buildview.demo      (super_admin)     – Elena Vance
--       2. pm@buildview.demo         (project_manager) – Marcus Chen
--       3. worker1@buildview.demo    (site_worker)     – Made Wijaya
--       4. worker2@buildview.demo    (site_worker)     – Putu Santoso
--       5. client@buildview.demo     (client)          – Henrik Lindqvist
--   - Demo Project: Villa Serenity – Bali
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

  -- 3. Demo Project: Villa Serenity – Bali
  INSERT INTO public.projects (
    id, organization_id, name, property_name, description,
    client_id, project_manager_id, location, address,
    start_date, expected_completion_date, status, current_phase_name,
    cover_image_url, is_demo, created_by
  )
  VALUES (
    v_project_id,
    v_org_id,
    'Villa Serenity – Bali',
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
    'Villa Serenity – Overhead Drone Survey (Week 26)',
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
    (v_project_id, v_aerial_id, 'CAM-02 Living Pavilion & Pool', 'South Courtyard Deck', 'PTZ Dome 360°', 'unconfigured', 'none', 54.0, 62.5, true, 'Overlooks infinity pool and main living pavilion.', true),
    (v_project_id, v_aerial_id, 'CAM-03 Upper Suite Roofline', 'East Architectural Mast', '4K Bullet Camera', 'offline', 'none', 76.0, 32.0, true, 'Camera installed; awaiting Starlink uplink switchover.', true);

  -- 10. Daily Construction Reports
  INSERT INTO public.daily_reports (id, project_id, report_date, author_id, phase_id, room_id, location_label, work_completed, work_planned, issues_encountered, materials_required, additional_notes, status, approved_by, approved_at, is_demo)
  VALUES
    (
      v_report1_id, v_project_id, CURRENT_DATE - 2, v_worker1_id, v_phase_flooring, v_room_master,
      'Master Bedroom – Upper Floor',
      'Completed laying and grouting honed natural stone flooring across the full 62 sqm master suite. Installed perimeter shadow-gap trims.',
      'Begin first primer coat on walls and prepare recessed drapery pockets.',
      NULL,
      '20L Dulux mineral matte white primer, masking film.',
      'Surface flatness checked with 2m straightedge — within 1.5mm tolerance.',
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
    (v_project_id, v_room_master, v_phase_plaster, v_worker1_id, 'Master Bedroom – Pre-Flooring Structural Shell', 'Raw concrete slab and electrical rough-in before travertine installation.', 'photo', 'demo/master-before.jpg', 'https://images.unsplash.com/photo-1503387762-592deb58ef4e?auto=format&fit=crop&w=1200&q=80', 'image/jpeg', true, false, true),
    (v_project_id, v_room_living, v_phase_plaster, v_worker1_id, 'Living Pavilion – Early Structural Framing', 'Concrete columns and roof beam pour prior to finishing.', 'photo', 'demo/living-before.jpg', 'https://images.unsplash.com/photo-1541888946425-d81bb19240f5?auto=format&fit=crop&w=1200&q=80', 'image/jpeg', true, false, true),
    (v_project_id, NULL, v_phase_flooring, v_pm_id, 'Villa Serenity – Architectural Floor Plans Rev 4', 'Approved CAD layout with updated lighting schedule.', 'plan', 'demo/floorplan-rev4.pdf', 'https://images.unsplash.com/photo-1503387837-b154d5074bd2?auto=format&fit=crop&w=1200&q=80', 'image/jpeg', false, false, true);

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
    (v_client_id, v_project_id, 'Master Bedroom flooring completed', 'New photos are available in your daily progress feed for Villa Serenity – Bali.', 'success', '/reports', false),
    (v_client_id, v_project_id, 'Living Room cove lighting tested', 'Marcus Chen approved yesterday''s site report with updated pavilion photos.', 'info', '/viewer', false),
    (v_pm_id, v_project_id, 'Daily report awaiting review', 'Made Wijaya submitted today''s report for Swimming Pool & Sun Deck.', 'warning', '/reports', false),
    (v_admin_id, v_project_id, 'Kitchen island slab delayed', 'Imported limestone island slab is awaiting port customs clearance (+4 days).', 'warning', '/construction', false);
END $$;
