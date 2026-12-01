export interface SupabaseEnvStatus {
  configured: boolean;
  url: string | null;
  anonKey: string | null;
  hasServiceRole: boolean;
}

export function getSupabaseEnvStatus(): SupabaseEnvStatus {
  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    process.env.SUPABASE_URL?.trim() ||
    null;

  // Support both classic anon key and newer Supabase publishable key naming
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.SUPABASE_PUBLISHABLE_KEY?.trim() ||
    null;

  // Support both classic service_role key and newer Supabase secret key naming
  const serviceRole =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.SUPABASE_SECRET_KEY?.trim() ||
    null;

  const isValidUrl =
    Boolean(url) &&
    !url!.includes("your-project-ref") &&
    (url!.startsWith("https://") || url!.startsWith("http://"));

  const isValidKey =
    Boolean(anonKey) &&
    !anonKey!.includes("your-supabase-anon-key") &&
    !anonKey!.includes("•");

  const isValidSecret =
    Boolean(serviceRole) &&
    !serviceRole!.includes("your-supabase-service-role-key") &&
    !serviceRole!.includes("•");

  return {
    configured: isValidUrl && isValidKey,
    url: isValidUrl ? url : null,
    anonKey: isValidKey ? anonKey : null,
    hasServiceRole: isValidSecret,
  };
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseEnvStatus().configured;
}
