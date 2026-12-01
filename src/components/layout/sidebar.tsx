"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Box,
  Building2,
  ClipboardCheck,
  FileText,
  FolderKanban,
  HardHat,
  LayoutDashboard,
  Radar,
  Settings,
  Users,
  X,
} from "lucide-react";
import { SIDEBAR_NAV_ITEMS } from "@/lib/auth/permissions";
import { ROLE_LABELS } from "@/lib/constants";
import { cn, getInitials } from "@/lib/utils";
import { useApp } from "@/components/providers/app-provider";

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  overview: LayoutDashboard,
  projects: FolderKanban,
  construction: HardHat,
  viewer: Box,
  monitoring: Radar,
  reports: ClipboardCheck,
  team: Users,
  documents: FileText,
  settings: Settings,
};

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({ mobileOpen, onCloseMobile }: SidebarProps) {
  const pathname = usePathname();
  const { profile, activeProject } = useApp();

  const visibleItems = SIDEBAR_NAV_ITEMS.filter((item) =>
    item.roles.includes(profile.role)
  );

  const navContent = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200/80">
      {/* Brand header */}
      <div className="flex h-16 items-center justify-between border-b border-slate-100 px-5">
        <Link
          href="/overview"
          onClick={onCloseMobile}
          className="flex items-center gap-2.5"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white shadow-xs">
            <Building2 className="h-4.5 w-4.5" />
          </div>
          <div className="leading-tight">
            <span className="block font-display text-[15px] font-semibold tracking-tight text-slate-900">
              BuildView
            </span>
            <span className="block text-[11px] font-medium text-slate-400">
              {profile.role === "client" ? "Owner Portal" : "Construction OS"}
            </span>
          </div>
        </Link>
        <button
          onClick={onCloseMobile}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Active property quick context */}
      {activeProject && (
        <div className="mx-3 mt-4 rounded-xl border border-slate-200/80 bg-slate-50/80 px-3.5 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Active Property
            </span>
            {activeProject.is_demo && (
              <span className="rounded-full bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700 border border-indigo-200/70">
                Demo
              </span>
            )}
          </div>
          <p className="mt-0.5 truncate text-xs font-semibold text-slate-900">
            {activeProject.name}
          </p>
          <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
            <span className="truncate">{activeProject.current_phase_name || "Active"}</span>
            <span className="font-semibold text-slate-800">
              {Math.round(Number(activeProject.progress_percent) || 0)}%
            </span>
          </div>
        </div>
      )}

      {/* Navigation links */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {visibleItems.map((item) => {
          const Icon = ICONS[item.id] || LayoutDashboard;
          const isActive =
            pathname === item.href || pathname.startsWith(`${item.href}/`);

          return (
            <Link
              key={item.id}
              href={item.href}
              onClick={onCloseMobile}
              className={cn(
                "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all",
                isActive
                  ? "bg-slate-900 text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900"
              )}
            >
              <Icon
                className={cn(
                  "h-4 w-4 shrink-0 transition-colors",
                  isActive ? "text-white" : "text-slate-400 group-hover:text-slate-700"
                )}
              />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Profile footer */}
      <div className="border-t border-slate-100 p-3">
        <div className="flex items-center gap-3 rounded-xl px-2.5 py-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white">
            {getInitials(profile.full_name)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-slate-900">
              {profile.full_name}
            </p>
            <p className="truncate text-[11px] text-slate-500">
              {ROLE_LABELS[profile.role]}
            </p>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">{navContent}</aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-[2px]"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 w-72 max-w-[85vw]">{navContent}</div>
        </div>
      )}
    </>
  );
}
