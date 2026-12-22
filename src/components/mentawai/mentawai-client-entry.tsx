"use client";

import dynamic from "next/dynamic";
import { Building2, Waves } from "lucide-react";

const MentawaiExperience = dynamic(
  () =>
    import("./mentawai-experience").then((mod) => mod.MentawaiExperience),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-screen w-screen flex-col items-center justify-center bg-[#061826] text-white">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-slate-950 shadow-lg">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <p className="font-display text-lg font-semibold tracking-tight">
              BuildView · Mentawai Estates
            </p>
            <p className="flex items-center gap-1.5 text-xs text-cyan-200/80">
              <Waves className="h-3.5 w-3.5 animate-pulse" />
              Initializing 3D Island Viewport...
            </p>
          </div>
        </div>
      </div>
    ),
  }
);

export function MentawaiClientEntry() {
  return <MentawaiExperience />;
}
