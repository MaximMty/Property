"use client";

import dynamic from "next/dynamic";
import { ArchipelagoMark } from "./v3-glyphs";

const V3MentawaiExperience = dynamic(
  () =>
    import("./v3-experience").then((mod) => mod.V3MentawaiExperience),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-dvh w-screen flex-col items-center justify-center bg-[#0B171D] text-[#F8F6F1]">
        <div className="flex flex-col items-center gap-4 text-center">
          <ArchipelagoMark className="h-8 w-8 text-[#F8F6F1]/85" />
          <div className="space-y-1.5">
            <p className="font-[family-name:var(--font-editorial)] text-2xl font-normal tracking-[0.02em] text-[#F8F6F1]">
              Pulau Karangmajat
            </p>
            <p className="text-[10px] font-medium uppercase tracking-[0.26em] text-[#F8F6F1]/55">
              MENTAWAI ARCHIPELAGO · WEST SUMATRA
            </p>
          </div>
          <div className="mt-1 h-px w-12 bg-[#F8F6F1]/20" />
        </div>
      </div>
    ),
  }
);

export function V3MentawaiClientEntry() {
  return <V3MentawaiExperience />;
}
