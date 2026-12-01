import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { SetupRequiredScreen } from "@/components/layout/setup-required";
import { AppProvider } from "@/components/providers/app-provider";
import { AppShell } from "@/components/layout/app-shell";
import type { Notification, Profile, Project } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function AuthenticatedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (!isSupabaseConfigured()) {
    return <SetupRequiredScreen />;
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return <SetupRequiredScreen />;
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profileData } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  // Fallback profile object if trigger has not finished yet
  const profile: Profile = (profileData as Profile | null) ?? {
    id: user.id,
    organization_id: null,
    full_name:
      (user.user_metadata?.full_name as string | undefined) ||
      user.email?.split("@")[0] ||
      "BuildView User",
    email: user.email || "",
    phone: null,
    avatar_url: null,
    role: "client",
    job_title: null,
    is_active: true,
    is_demo: false,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const [{ data: projectsData }, { data: notificationsData }] = await Promise.all([
    supabase
      .from("projects")
      .select(
        `*,
        client:profiles!projects_client_id_fkey(id, full_name, email, avatar_url),
        project_manager:profiles!projects_project_manager_id_fkey(id, full_name, email, avatar_url)`
      )
      .order("created_at", { ascending: false }),
    supabase
      .from("notifications")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(25),
  ]);

  return (
    <AppProvider
      initialProfile={profile}
      initialProjects={(projectsData as Project[] | null) ?? []}
      initialNotifications={(notificationsData as Notification[] | null) ?? []}
    >
      <AppShell>{children}</AppShell>
    </AppProvider>
  );
}
