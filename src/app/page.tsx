import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  Box,
  Building2,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Map,
  ShieldCheck,
} from "lucide-react";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const configured = isSupabaseConfigured();

  if (configured) {
    const supabase = await createServerSupabaseClient();
    if (supabase) {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        redirect("/overview");
      }
    }
  }

  return (
    <div className="min-h-screen bg-[#F8F9FB] text-slate-900">
      {/* Top Bar */}
      <header className="border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white shadow-xs">
              <Building2 className="h-4.5 w-4.5" />
            </div>
            <span className="font-display text-lg font-semibold tracking-tight text-slate-900">
              BuildView
            </span>
          </div>
          <div className="flex items-center gap-3">
            {!configured && (
              <Badge variant="warning" className="hidden sm:inline-flex">
                Supabase Setup Pending
              </Badge>
            )}
            <Button variant="ghost" asChild>
              <Link href="/login">Sign in</Link>
            </Button>
            <Button asChild>
              <Link href={configured ? "/signup" : "/overview"}>
                {configured ? "Get Started" : "Setup Guide"}
              </Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="mx-auto max-w-6xl px-4 pb-16 pt-14 sm:px-6 lg:pt-20">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-6">
            <Badge variant="outline" className="px-3 py-1 text-xs text-slate-700">
              Luxury Property Development & Construction OS
            </Badge>
            <h1 className="font-display text-4xl font-semibold leading-[1.12] tracking-tight text-slate-900 sm:text-5xl">
              See your property being built, room by room, from anywhere in the world.
            </h1>
            <p className="text-base leading-relaxed text-slate-600">
              BuildView unifies developers, project managers, site teams, and international villa
              owners in one transparent architectural workspace — complete with interactive 3D
              models, live checklists, verified daily reports, and aerial CCTV monitoring.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button size="lg" asChild>
                <Link href="/login">
                  Open BuildView Portal
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button size="lg" variant="outline" asChild>
                <Link href="/signup">Create Account</Link>
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                Row-Level Client Isolation
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Real-Time Progress Sync
              </span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-3xl border border-slate-200/90 bg-white p-3 shadow-elevated">
              <div className="relative aspect-[16/11] overflow-hidden rounded-2xl bg-slate-900">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&w=1400&q=85"
                  alt="Villa Serenity – Bali luxury residence"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/15 to-transparent" />
                <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between gap-4 text-white">
                  <div>
                    <p className="text-[11px] font-medium uppercase tracking-wider text-slate-200">
                      Featured Development
                    </p>
                    <p className="font-display text-lg font-semibold">
                      Villa Serenity – Bali
                    </p>
                    <p className="text-xs text-slate-200">Uluwatu · Phase 7: Flooring</p>
                  </div>
                  <div className="rounded-xl bg-white/15 px-3 py-2 text-right backdrop-blur-md border border-white/20">
                    <p className="text-[10px] uppercase tracking-wider text-slate-200">
                      Progress
                    </p>
                    <p className="text-lg font-semibold leading-tight">72%</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Core Capabilities */}
        <div className="mt-20 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: Box,
              title: "Interactive 3D Viewer",
              desc: "Upload Blender GLB/GLTF exports, map meshes to database rooms, and inspect checklists in 3D.",
            },
            {
              icon: ClipboardCheck,
              title: "Room Checklists & Reports",
              desc: "Automatic room and project completion tracking backed by photo-verified daily site logs.",
            },
            {
              icon: Map,
              title: "Aerial Site Monitoring",
              desc: "Interactive drone & architectural site plans with clickable CCTV camera markers.",
            },
            {
              icon: Camera,
              title: "Secure CCTV & Portal",
              desc: "Browser-safe HLS/WebRTC streams with server-side credential protection and dedicated client portal.",
            },
          ].map((feature) => (
            <div
              key={feature.title}
              className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card"
            >
              <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-800">
                <feature.icon className="h-5 w-5" />
              </div>
              <h3 className="text-sm font-semibold text-slate-900">{feature.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{feature.desc}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
