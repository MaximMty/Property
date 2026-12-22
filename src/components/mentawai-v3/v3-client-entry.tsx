"use client";

import dynamic from "next/dynamic";
import { Building2, Satellite } from "lucide-react";

const V3MentawaiExperience = dynamic(
  () =>
    import("./v3-experience").then((mod) => mod.V3MentawaiExperience),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-screen w-screen flex-col items-center justify-center bg-[#061826] text-white">
        <div className="flex items-center gap-3.5">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-slate-950 shadow-lg">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <p className="font-display text-lg font-semibold tracking-tight">
              Pulau Karangmajat · Mentawai
            </p>
            <p className="flex items-center gap-1.5 text-xs text-cyan-200/85">
              <Satellite className="h-3.5 w-3.5 animate-pulse" />
              Initializing Real-World 3D Satellite Viewport...
            </p>
          </div>
        </div>
      </div>
    ),
  }
);

export function V3MentawaiClientEntry() {
  return <V3MentawaiExperience />;
}
