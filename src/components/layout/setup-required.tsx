import { Building2, CheckCircle2, Database, KeyRound, ShieldCheck, Terminal } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export function SetupRequiredScreen() {
  return (
    <div className="min-h-screen bg-[#F8F9FB] px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl space-y-8">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-semibold tracking-tight text-slate-900">
                BuildView
              </span>
              <p className="text-xs text-slate-500">
                Property Development & Construction Management
              </p>
            </div>
          </div>
          <Badge variant="warning">Supabase Setup Required</Badge>
        </div>

        <Card className="overflow-hidden border-slate-200/90">
          <CardHeader className="border-b border-slate-100 bg-white pb-6">
            <CardTitle className="text-2xl font-semibold text-slate-900">
              Connect Your Supabase Backend
            </CardTitle>
            <CardDescription className="mt-1 text-sm leading-relaxed text-slate-600">
              BuildView uses real Supabase PostgreSQL, Authentication, Row Level Security, Storage,
              and Realtime — never silent local-only mock storage. Configure your environment
              variables to launch the full platform.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-6 pt-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <KeyRound className="h-4 w-4 text-slate-700" />
                  1. Configure Environment Variables
                </div>
                <p className="text-xs leading-relaxed text-slate-600">
                  Copy <code className="rounded bg-slate-200/70 px-1 py-0.5 font-mono">.env.example</code>{" "}
                  to <code className="rounded bg-slate-200/70 px-1 py-0.5 font-mono">.env.local</code>{" "}
                  and populate your Supabase URL, Anon Key, and Service Role Key.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Database className="h-4 w-4 text-slate-700" />
                  2. Run SQL Migrations
                </div>
                <p className="text-xs leading-relaxed text-slate-600">
                  Execute the 3 SQL migration files in{" "}
                  <code className="rounded bg-slate-200/70 px-1 py-0.5 font-mono">
                    supabase/migrations/
                  </code>{" "}
                  inside the Supabase SQL Editor to create tables, triggers, RLS, and Storage buckets.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  3. Seed Demo Data (Optional)
                </div>
                <p className="text-xs leading-relaxed text-slate-600">
                  Run <code className="rounded bg-slate-200/70 px-1 py-0.5 font-mono">supabase/seed.sql</code>{" "}
                  to populate <strong>Villa Serenity – Bali</strong>, 9 rooms, checklists, 3D GLB
                  mappings, aerial map, and demo accounts for all 4 roles.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <ShieldCheck className="h-4 w-4 text-slate-700" />
                  4. Restart Next.js Server
                </div>
                <p className="text-xs leading-relaxed text-slate-600">
                  Restart <code className="rounded bg-slate-200/70 px-1 py-0.5 font-mono">npm run dev</code>{" "}
                  and sign in at <code className="rounded bg-slate-200/70 px-1 py-0.5 font-mono">/login</code>{" "}
                  with full RLS-enforced multi-project access.
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-slate-900 p-4 text-xs text-slate-100">
              <div className="mb-2 flex items-center gap-2 font-medium text-slate-300">
                <Terminal className="h-3.5 w-3.5" />
                Required .env.local keys
              </div>
              <pre className="overflow-x-auto font-mono leading-relaxed text-emerald-300">
{`NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIs...
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIs...
NEXT_PUBLIC_APP_URL=http://localhost:3000`}
              </pre>
            </div>

            <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-4 text-xs text-indigo-950">
              <p className="font-semibold">Demo Credentials (after running supabase/seed.sql)</p>
              <div className="mt-2 grid gap-1.5 font-mono text-[11px] sm:grid-cols-2">
                <div>Super Admin: admin@buildview.demo</div>
                <div>Project Manager: pm@buildview.demo</div>
                <div>Site Worker 1: worker1@buildview.demo</div>
                <div>Client (Owner): client@buildview.demo</div>
              </div>
              <p className="mt-2 text-indigo-700">
                Password for seeded demo users: <code className="font-mono font-semibold">BuildView2026!</code>
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
