"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  Building,
  CheckCheck,
  LogOut,
  Menu,
  Search,
  Settings,
} from "lucide-react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { createClient } from "@/lib/supabase/client";
import { useApp } from "@/components/providers/app-provider";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ROLE_LABELS } from "@/lib/constants";
import { cn, formatRelativeTime, getInitials } from "@/lib/utils";

interface TopbarProps {
  onOpenMobileNav: () => void;
}

export function Topbar({ onOpenMobileNav }: TopbarProps) {
  const router = useRouter();
  const {
    profile,
    projects,
    activeProjectId,
    setActiveProjectId,
    notifications,
    unreadCount,
    markNotificationRead,
    markAllNotificationsRead,
    searchQuery,
    setSearchQuery,
  } = useApp();

  const handleSignOut = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur-md sm:px-6">
      {/* Left: mobile menu + project selector */}
      <div className="flex items-center gap-3 min-w-0">
        <Button
          variant="ghost"
          size="icon"
          className="lg:hidden shrink-0"
          onClick={onOpenMobileNav}
          aria-label="Open navigation"
        >
          <Menu className="h-5 w-5" />
        </Button>

        {projects.length > 0 ? (
          <div className="w-48 sm:w-64">
            <Select
              value={activeProjectId ?? undefined}
              onValueChange={(val) => setActiveProjectId(val)}
            >
              <SelectTrigger className="h-9 rounded-xl border-slate-200 bg-slate-50/70 text-xs sm:text-sm font-medium">
                <div className="flex items-center gap-2 truncate">
                  <Building className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <SelectValue placeholder="Select project" />
                </div>
              </SelectTrigger>
              <SelectContent>
                {projects.map((project) => (
                  <SelectItem key={project.id} value={project.id}>
                    <div className="flex items-center gap-2">
                      <span className="truncate">{project.name}</span>
                      {project.is_demo && (
                        <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700">
                          Demo
                        </span>
                      )}
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : (
          <span className="text-xs font-medium text-slate-500">No projects assigned</span>
        )}
      </div>

      {/* Center/Right: search + notifications + profile */}
      <div className="flex items-center gap-2 sm:gap-3">
        <div className="relative hidden md:block w-56 lg:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search rooms, tasks, reports..."
            className="h-9 rounded-xl border-slate-200 bg-slate-50/70 pl-9 text-xs"
          />
        </div>

        {/* Notifications dropdown */}
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="relative rounded-xl"
              aria-label="Notifications"
            >
              <Bell className="h-4.5 w-4.5 text-slate-600" />
              {unreadCount > 0 && (
                <span className="absolute right-1.5 top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-semibold text-white">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </Button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              align="end"
              sideOffset={8}
              className="z-50 w-80 sm:w-96 rounded-2xl border border-slate-200 bg-white p-0 shadow-elevated overflow-hidden"
            >
              <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                <div>
                  <h4 className="text-sm font-semibold text-slate-900">Notifications</h4>
                  <p className="text-[11px] text-slate-500">
                    {unreadCount} unread update{unreadCount === 1 ? "" : "s"}
                  </p>
                </div>
                {unreadCount > 0 && (
                  <button
                    onClick={markAllNotificationsRead}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    Mark all read
                  </button>
                )}
              </div>

              <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                {notifications.length === 0 ? (
                  <div className="px-4 py-8 text-center text-xs text-slate-500">
                    You&apos;re all caught up. Live construction updates will appear here.
                  </div>
                ) : (
                  notifications.slice(0, 12).map((n) => (
                    <button
                      key={n.id}
                      onClick={() => {
                        if (!n.is_read) markNotificationRead(n.id);
                        if (n.link_url) router.push(n.link_url);
                      }}
                      className={cn(
                        "flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50",
                        !n.is_read && "bg-slate-50/80"
                      )}
                    >
                      <span
                        className={cn(
                          "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                          n.is_read ? "bg-slate-200" : "bg-emerald-500"
                        )}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-900">{n.title}</p>
                        <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">{n.body}</p>
                        <p className="mt-1 text-[10px] text-slate-400">
                          {formatRelativeTime(n.created_at)}
                        </p>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>

        {/* User profile dropdown */}
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <button className="flex items-center gap-2.5 rounded-xl border border-slate-200/80 bg-white px-2 py-1.5 text-left transition-colors hover:bg-slate-50">
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900 text-[11px] font-semibold text-white">
                {getInitials(profile.full_name)}
              </div>
              <div className="hidden sm:block leading-tight pr-1">
                <p className="text-xs font-semibold text-slate-900">{profile.full_name}</p>
                <p className="text-[10px] text-slate-500">{ROLE_LABELS[profile.role]}</p>
              </div>
            </button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              align="end"
              sideOffset={8}
              className="z-50 w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-elevated"
            >
              <div className="border-b border-slate-100 px-2.5 py-2 mb-1">
                <p className="text-xs font-semibold text-slate-900">{profile.full_name}</p>
                <p className="truncate text-[11px] text-slate-500">{profile.email}</p>
              </div>
              <DropdownMenu.Item
                onSelect={() => router.push("/settings")}
                className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 outline-none hover:bg-slate-100"
              >
                <Settings className="h-3.5 w-3.5" />
                Account Settings
              </DropdownMenu.Item>
              <DropdownMenu.Item
                onSelect={handleSignOut}
                className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-rose-600 outline-none hover:bg-rose-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>
    </header>
  );
}
