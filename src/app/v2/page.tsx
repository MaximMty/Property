import type { Metadata } from "next";
import { MentawaiClientEntry } from "@/components/mentawai/mentawai-client-entry";

export const metadata: Metadata = {
  title: "BuildView v2 – Mentawai Islands 3D Land & Oceanfront Estates",
  description:
    "Explore Mentawai oceanfront, turquoise lagoon, and cliffside land plots in interactive 3D. Hover to highlight available parcels, click to fly in, inspect 360° views, and preview luxury villa concepts.",
};

export default function HomePageV2() {
  return <MentawaiClientEntry />;
}
