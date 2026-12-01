import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

const createUserSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  full_name: z.string().min(2),
  role: z.enum(["super_admin", "project_manager", "site_worker", "client"]),
  job_title: z.string().optional(),
});

const updateRoleSchema = z.object({
  user_id: z.string().uuid(),
  role: z.enum(["super_admin", "project_manager", "site_worker", "client"]),
  is_active: z.boolean().optional(),
});

async function assertSuperAdmin() {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { error: "Supabase not configured", status: 503 as const };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized", status: 401 as const };

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, organization_id")
    .eq("id", user.id)
    .single();

  if (!profile || profile.role !== "super_admin") {
    return { error: "Forbidden: Super Admin access required", status: 403 as const };
  }

  return { supabase, user, organizationId: profile.organization_id };
}

export async function POST(request: Request) {
  const auth = await assertSuperAdmin();
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json(
      {
        error:
          "SUPABASE_SERVICE_ROLE_KEY is not configured on the server. Add it to .env.local to provision new user accounts directly.",
      },
      { status: 503 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid input" },
      { status: 400 }
    );
  }

  const { email, password, full_name, role, job_title } = parsed.data;
  const { data: created, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name, role },
  });

  if (error || !created.user) {
    return NextResponse.json(
      { error: error?.message || "Unable to create user" },
      { status: 400 }
    );
  }

  await admin
    .from("profiles")
    .upsert({
      id: created.user.id,
      organization_id: auth.organizationId,
      full_name,
      email,
      role,
      job_title: job_title || null,
      is_active: true,
    });

  return NextResponse.json({ id: created.user.id, email, full_name, role }, { status: 201 });
}

export async function PATCH(request: Request) {
  const auth = await assertSuperAdmin();
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = updateRoleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }

  const { user_id, role, is_active } = parsed.data;
  const updateData: Record<string, unknown> = { role };
  if (typeof is_active === "boolean") updateData.is_active = is_active;

  const { error } = await auth.supabase
    .from("profiles")
    .update(updateData)
    .eq("id", user_id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
