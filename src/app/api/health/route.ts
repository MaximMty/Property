import { NextResponse } from "next/server";
import { getSupabaseEnvStatus } from "@/lib/supabase/env";

export async function GET() {
  const env = getSupabaseEnvStatus();
  return NextResponse.json({
    service: "BuildView",
    status: "ok",
    supabaseConfigured: env.configured,
    serviceRoleConfigured: env.hasServiceRole,
    timestamp: new Date().toISOString(),
  });
}
