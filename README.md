# BuildView – Property Development & Construction Management Platform

> **"See your property being built, room by room, from anywhere in the world."**

BuildView is a full-stack SaaS platform built for luxury villa developers, construction firms, project managers, site teams, and international property owners.

---

## Key Capabilities

- **Role-Based Access & Client Isolation**: Four roles (`super_admin`, `project_manager`, `site_worker`, `client`) enforced across Next.js route guards and PostgreSQL Row Level Security (RLS). Clients can only ever access their assigned property.
- **Executive & Project Dashboards**: Portfolio KPIs, live activity feed, configurable 11-phase construction timelines (create, edit, reorder, delete), and team assignment.
- **Interactive 3D Property Viewer (Three.js + React Three Fiber + Drei)**:
  - Upload Blender `.glb` / `.gltf` exports to Supabase Storage (`models-3d`).
  - Automatic mesh discovery and visual **Mesh-to-Room Mapping** interface.
  - Orbit, zoom, pan, progress-color overlays, room labels, and click-to-inspect side panel showing checklists, assigned workers, photos, and reports.
  - Includes a ready-to-use generated architectural demo model at `public/demo/villa-serenity.glb`.
- **Room-by-Room Checklists**: Task status management (`not_started`, `in_progress`, `completed`, `blocked`), worker assignment, task photo uploads, and automatic room + project progress recalculation via PostgreSQL triggers.
- **Daily Construction Reports & Photo Timeline**: Mobile-friendly worker report form with multi-photo/video upload, PM approval workflow, immutable audit trail for approved reports (`report_audit_logs`), grouped visual timeline (by date, phase, room, or worker), **Before & After** comparison slider, and lightbox gallery.
- **Site Monitoring – Aerial View & Secure CCTV**: Interactive zoom/pan/fullscreen aerial maps, PM clickable camera marker placement, browser-compatible HLS (`hls.js`) and WebRTC playback via `/api/cameras/[id]/stream`, with RTSP credentials strictly isolated server-side.
- **Dedicated Client Portal**: Simplified luxury property owner experience with hero progress card, room-by-room status, approved updates, outstanding items, and one-click access to 3D, Aerial View, and CCTV.

---

## Tech Stack

- **Frontend**: Next.js 15 (App Router), TypeScript, Tailwind CSS, Radix UI / shadcn-style primitives, Lucide React, TanStack React Query, Sonner
- **3D Engine**: Three.js, `@react-three/fiber`, `@react-three/drei` (GLB/GLTF)
- **Video**: `hls.js` + WebRTC-ready architecture
- **Backend**: Supabase (PostgreSQL, Auth, Storage, Realtime, Row Level Security)
- **Deployment**: Vercel + Supabase Hosted

---

## Quick Start & Supabase Setup

BuildView connects directly to a real Supabase project (it does **not** silently fall back to local mock storage).

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env.local` and add your Supabase project keys:

```bash
cp .env.example .env.local
```

Required variables:

| Variable | Visibility | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public | Supabase anon/publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only | Super Admin user provisioning (`/api/admin/users`) & private CCTV credentials |
| `NEXT_PUBLIC_APP_URL` | Public | Auth callback base URL (`http://localhost:3000` locally) |

### 3. Run Database Migrations

Open your **Supabase Dashboard → SQL Editor** and execute the migrations in order:

1. `supabase/migrations/0001_initial_schema.sql` – Tables, enums, indexes, auto-progress triggers, audit-log trigger
2. `supabase/migrations/0002_rls_policies.sql` – Strict Row Level Security policies for all 4 roles
3. `supabase/migrations/0003_storage_and_realtime.sql` – Storage buckets (`construction-media`, `models-3d`, `aerial-maps`), storage RLS, and Realtime publications

### 4. Seed Demo Data (Optional)

Run `supabase/seed.sql` in the Supabase SQL Editor to populate clearly badged demo data (`is_demo = true`):

- Organization: **BuildView Developments**
- Project: **Villa Serenity – Bali** (9 rooms, 11 phases, checklists, reports, aerial map, camera markers, and 3D GLB mappings)
- Demo Users (Password: `BuildView2026!`):
  - `admin@buildview.demo` – Super Admin (Elena Vance)
  - `pm@buildview.demo` – Project Manager (Marcus Chen)
  - `worker1@buildview.demo` – Site Worker (Made Wijaya)
  - `worker2@buildview.demo` – Site Worker (Putu Santoso)
  - `client@buildview.demo` – Property Owner (Henrik Lindqvist)

### 5. Run Locally

```bash
npm run dev
```

Visit [http://localhost:3000](http://localhost:3000).

To regenerate the sample architectural GLB file (`public/demo/villa-serenity.glb`):

```bash
npm run generate:demo-glb
```

---

## Blender → BuildView 3D Model Workflow

1. In Blender, name each room volume/object clearly (e.g., `Living_Room`, `Master_Bedroom`, `Swimming_Pool`).
2. Export via **File → Export → glTF 2.0 (.glb/.gltf)** using **glTF Binary (.glb)** format.
3. In BuildView, go to **3D Property Viewer → Upload 3D Model** (Project Manager or Super Admin).
4. Click **Map 3D Meshes** to link each discovered mesh name to its database room record.

---

## Deploying to Vercel

1. Push this repository to GitHub / GitLab / Bitbucket.
2. Import the repository in **Vercel**.
3. Configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `NEXT_PUBLIC_APP_URL` in Vercel Project Settings → Environment Variables.
4. Add your production URL (`https://your-domain.vercel.app/auth/callback`) to **Supabase Dashboard → Authentication → URL Configuration → Redirect URLs**.
5. Deploy!
