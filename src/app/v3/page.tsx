import type { Metadata } from "next";
import { V3MentawaiClientEntry } from "@/components/mentawai-v3/v3-client-entry";

export const metadata: Metadata = {
  title: "BuildView v3 – Pulau Karangmajat (Mentawai) Real 3D Satellite Land Explorer",
  description:
    "Explore real high-resolution 3D satellite imagery & elevation of Pulau Karangmajat (Kandui & Rifles) in the Mentawai Islands. Hover and click real oceanfront parcels to fly in, orbit 360° in Ultra-HD, and verify GPS coordinates on Google Maps.",
};

export default function HomePageV3() {
  return <V3MentawaiClientEntry />;
}
