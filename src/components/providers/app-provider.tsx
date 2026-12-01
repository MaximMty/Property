"use client";

import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import type { Notification, Profile, Project } from "@/types/database";

interface AppContextValue {
  profile: Profile;
  projects: Project[];
  activeProjectId: string | null;
  activeProject: Project | null;
  setActiveProjectId: (id: string) => void;
  refreshProjects: () => Promise<void>;
  notifications: Notification[];
  unreadCount: number;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
}

const AppContext = React.createContext<AppContextValue | null>(null);

interface AppProviderProps {
  initialProfile: Profile;
  initialProjects: Project[];
  initialNotifications: Notification[];
  children: React.ReactNode;
}

export function AppProvider({
  initialProfile,
  initialProjects,
  initialNotifications,
  children,
}: AppProviderProps) {
  const queryClient = useQueryClient();
  const [profile] = React.useState<Profile>(initialProfile);
  const [projects, setProjects] = React.useState<Project[]>(initialProjects);
  const [notifications, setNotifications] =
    React.useState<Notification[]>(initialNotifications);
  const [searchQuery, setSearchQuery] = React.useState("");

  const [activeProjectId, setActiveProjectIdState] = React.useState<string | null>(() => {
    if (initialProjects.length === 0) return null;
    return initialProjects[0].id;
  });

  // Restore last selected project from localStorage if still accessible
  React.useEffect(() => {
    if (projects.length === 0) {
      setActiveProjectIdState(null);
      return;
    }
    const saved = window.localStorage.getItem("buildview:activeProjectId");
    if (saved && projects.some((p) => p.id === saved)) {
      setActiveProjectIdState(saved);
    } else if (!activeProjectId || !projects.some((p) => p.id === activeProjectId)) {
      setActiveProjectIdState(projects[0].id);
    }
  }, [projects, activeProjectId]);

  const setActiveProjectId = React.useCallback((id: string) => {
    setActiveProjectIdState(id);
    window.localStorage.setItem("buildview:activeProjectId", id);
  }, []);

  const refreshProjects = React.useCallback(async () => {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("projects")
      .select(
        `*,
        client:profiles!projects_client_id_fkey(id, full_name, email, avatar_url),
        project_manager:profiles!projects_project_manager_id_fkey(id, full_name, email, avatar_url)`
      )
      .order("created_at", { ascending: false });

    if (!error && data) {
      setProjects(data as Project[]);
    }
  }, []);

  // Live Supabase Realtime subscription for notifications & project progress updates
  React.useEffect(() => {
    let supabase;
    try {
      supabase = createClient();
    } catch {
      return;
    }

    const channel = supabase
      .channel(`buildview-live-${profile.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${profile.id}`,
        },
        (payload) => {
          const incoming = payload.new as Notification;
          setNotifications((prev) => [incoming, ...prev]);
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "projects",
        },
        () => {
          refreshProjects();
          queryClient.invalidateQueries({ queryKey: ["projects"] });
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "room_tasks",
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ["rooms"] });
          queryClient.invalidateQueries({ queryKey: ["room-tasks"] });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile.id, queryClient, refreshProjects]);

  const markNotificationRead = React.useCallback(async (id: string) => {
    const supabase = createClient();
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
    );
    await supabase
      .from("notifications")
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq("id", id);
  }, []);

  const markAllNotificationsRead = React.useCallback(async () => {
    const supabase = createClient();
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    await supabase
      .from("notifications")
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq("user_id", profile.id)
      .eq("is_read", false);
  }, [profile.id]);

  const activeProject = React.useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? null,
    [projects, activeProjectId]
  );

  const unreadCount = React.useMemo(
    () => notifications.filter((n) => !n.is_read).length,
    [notifications]
  );

  return (
    <AppContext.Provider
      value={{
        profile,
        projects,
        activeProjectId,
        activeProject,
        setActiveProjectId,
        refreshProjects,
        notifications,
        unreadCount,
        markNotificationRead,
        markAllNotificationsRead,
        searchQuery,
        setSearchQuery,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = React.useContext(AppContext);
  if (!ctx) {
    throw new Error("useApp must be used inside AppProvider");
  }
  return ctx;
}
