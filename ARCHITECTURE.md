# BuildView – Architecture & Security Overview

## 1. System Architecture

BuildView follows a clean, modular Next.js App Router + Supabase architecture:

- **Server Layouts & Middleware (`src/middleware.ts`, `src/app/(app)/layout.tsx`)**: Refreshes Supabase SSR sessions on every request, redirects unauthenticated users to `/login`, and loads the authenticated user's `profile`, authorized `projects`, and `notifications` server-side.
- **Client State & Realtime (`src/components/providers/app-provider.tsx`)**: Maintains active project selection across all pages and subscribes to Supabase Realtime channels (`notifications`, `projects`, `room_tasks`) to keep UI views synchronized live.
- **Database Triggers (`supabase/migrations/0001_initial_schema.sql`)**:
  - `recalculate_room_and_project_progress()`: Automatically calculates `rooms.progress_percent = completed_tasks / total_tasks * 100`, updates room status, and aggregates `projects.progress_percent` whenever tasks change.
  - `audit_approved_daily_report()`: Blocks non-managers from altering approved daily reports and writes an immutable JSON diff to `report_audit_logs` on any authorized amendment.
  - `handle_new_user()`: Automatically creates a `profiles` row on Supabase Auth signup.

## 2. Security & Row Level Security (RLS)

All 19 PostgreSQL tables enforce RLS via `supabase/migrations/0002_rls_policies.sql`:

- **Client Isolation**: `public.has_project_access(project_id)` grants read access **only** if the user is a `super_admin`, the project's `client_id` / `project_manager_id`, or listed in `project_members`. Clients are additionally restricted to:
  - `daily_reports.status = 'approved'`
  - `project_media.is_client_visible = true`
  - `cameras.is_client_visible = true`
- **CCTV Credential Isolation**:
  - Client-readable `public.cameras` stores only metadata and browser-safe gateway URLs (`hls` / `webrtc`).
  - Raw RTSP URLs and camera credentials belong exclusively in `public.camera_credentials`, which denies all direct client `SELECT`/`INSERT`/`UPDATE`/`DELETE` via RLS (`USING (false)`).
  - Playback is negotiated through the authenticated server route `GET /api/cameras/[id]/stream`, which verifies project access via RLS and blocks raw `rtsp://` strings from ever reaching the browser.
- **Storage Isolation**: Storage bucket policies (`construction-media`, `models-3d`, `aerial-maps`) enforce `<project_id>/...` path prefixes checked against `has_project_access()`, `is_project_worker_or_manager()`, and `can_manage_project()`.

## 3. Future Extensibility

The relational schema and `projects.metadata` JSONB extension point are designed to support future modules cleanly without breaking migrations:

- **Villa Booking & Availability**: Add `bookings`, `availability_blocks`, and `rate_plans` referencing `projects(id)`.
- **Payments & Construction Milestones**: Add `payment_milestones` and `client_invoices` referencing `projects(id)` and `construction_phases(id)`.
- **Contractors & Suppliers**: Add `vendors` and `purchase_orders` linked to `organizations(id)` and `room_tasks(id)`.
- **AI Progress & Automated Drone Comparisons**: `aerial_images` already preserves historical captures (`captured_at`, `is_active`), ready for orthographic diffing and vision-based completion scoring.
- **Post-Handover Property Maintenance**: Extend `rooms` and `room_tasks` patterns with a `maintenance_tickets` table linked to `projects(id)` and `rooms(id)`.
