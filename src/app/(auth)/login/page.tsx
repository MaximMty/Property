"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, Loader2, Lock, Mail } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { SetupRequiredScreen } from "@/components/layout/setup-required";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [loading, setLoading] = React.useState(false);

  if (!isSupabaseConfigured()) {
    return <SetupRequiredScreen />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        toast.error(error.message);
        return;
      }

      toast.success("Welcome back to BuildView");
      router.push("/overview");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to sign in");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-[#F8F9FB]">
      {/* Left architectural panel */}
      <div className="relative hidden w-1/2 overflow-hidden bg-slate-900 lg:block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1600&q=85"
          alt="Luxury architectural residence"
          className="h-full w-full object-cover opacity-70"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/30 to-slate-950/20" />
        <div className="absolute inset-0 flex flex-col justify-between p-12 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-slate-900">
              <Building2 className="h-5 w-5" />
            </div>
            <span className="font-display text-xl font-semibold tracking-tight">
              BuildView
            </span>
          </div>
          <div className="max-w-md space-y-3">
            <p className="font-display text-3xl font-semibold leading-tight">
              See your property being built, room by room, from anywhere in the world.
            </p>
            <p className="text-sm text-slate-300">
              Real-time construction progress, interactive 3D villa models, verified site reports,
              and secure remote monitoring.
            </p>
          </div>
        </div>
      </div>

      {/* Right login form */}
      <div className="flex flex-1 items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          <div className="flex items-center gap-2.5 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white">
              <Building2 className="h-4.5 w-4.5" />
            </div>
            <span className="font-display text-lg font-semibold">BuildView</span>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-xl">Sign in to BuildView</CardTitle>
              <CardDescription>
                Access your assigned construction projects or property owner portal.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="email">Email address</Label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <Input
                      id="email"
                      type="email"
                      required
                      autoComplete="email"
                      placeholder="name@company.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="password">Password</Label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <Input
                      id="password"
                      type="password"
                      required
                      autoComplete="current-password"
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                </div>

                <Button type="submit" className="w-full" size="lg" disabled={loading}>
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  Sign in
                </Button>
              </form>

              <p className="mt-5 text-center text-xs text-slate-500">
                New to BuildView?{" "}
                <Link href="/signup" className="font-semibold text-slate-900 hover:underline">
                  Create an account
                </Link>
              </p>
            </CardContent>
          </Card>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 text-xs text-slate-600 shadow-xs">
            <p className="font-semibold text-slate-900">Seeded Demo Accounts</p>
            <p className="mt-1 text-[11px] text-slate-500">
              After running <code className="font-mono">supabase/seed.sql</code>, click any role to
              prefill credentials (password: <code className="font-mono">BuildView2026!</code>):
            </p>
            <div className="mt-2.5 grid grid-cols-2 gap-1.5">
              {[
                { label: "Super Admin", email: "admin@buildview.demo" },
                { label: "Project Manager", email: "pm@buildview.demo" },
                { label: "Site Worker", email: "worker1@buildview.demo" },
                { label: "Property Owner", email: "client@buildview.demo" },
              ].map((acct) => (
                <button
                  key={acct.email}
                  type="button"
                  onClick={() => {
                    setEmail(acct.email);
                    setPassword("BuildView2026!");
                  }}
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-left text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-50"
                >
                  {acct.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
