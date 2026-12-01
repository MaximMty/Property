import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { getSupabaseEnvStatus } from "./env";

/**
 * Server-only admin client using SUPABASE_SERVICE_ROLE_KEY or SUPABASE_SECRET_KEY.
 * Strictly for protected server Route Handlers (Super Admin user creation,
 * secure CCTV credential resolution). Never import in client components.
 */
export function createAdminSupabaseClient() {
  const { configured, url, hasServiceRole } = getSupabaseEnvStatus();
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.SUPABASE_SECRET_KEY?.trim();

  if (!configured || !url || !hasServiceRole || !serviceKey) {
    return null;
  }

  return createSupabaseClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
