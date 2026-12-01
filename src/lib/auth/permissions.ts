import type { UserRole } from "@/types/database";

export interface NavItemConfig {
  id: string;
  label: string;
  href: string;
  roles: UserRole[];
}

export const SIDEBAR_NAV_ITEMS: NavItemConfig[] = [
  {
    id: "overview",
    label: "Overview",
    href: "/overview",
    roles: ["super_admin", "project_manager", "site_worker", "client"],
  },
  {
    id: "projects",
    label: "Projects",
    href: "/projects",
    roles: ["super_admin", "project_manager", "site_worker"],
  },
  {
    id: "construction",
    label: "Construction",
    href: "/construction",
    roles: ["super_admin", "project_manager", "site_worker", "client"],
  },
  {
    id: "viewer",
    label: "3D Property Viewer",
    href: "/viewer",
    roles: ["super_admin", "project_manager", "site_worker", "client"],
  },
  {
    id: "monitoring",
    label: "Site Monitoring",
    href: "/monitoring",
    roles: ["super_admin", "project_manager", "client"],
  },
  {
    id: "reports",
    label: "Daily Reports",
    href: "/reports",
    roles: ["super_admin", "project_manager", "site_worker", "client"],
  },
  {
    id: "team",
    label: "Team",
    href: "/team",
    roles: ["super_admin", "project_manager"],
  },
  {
    id: "documents",
    label: "Documents",
    href: "/documents",
    roles: ["super_admin", "project_manager", "site_worker", "client"],
  },
  {
    id: "settings",
    label: "Settings",
    href: "/settings",
    roles: ["super_admin", "project_manager", "site_worker", "client"],
  },
];

export function canCreateProject(role: UserRole | undefined | null): boolean {
  return role === "super_admin" || role === "project_manager";
}

export function canManageProject(role: UserRole | undefined | null): boolean {
  return role === "super_admin" || role === "project_manager";
}

export function canUpdateTaskStatus(role: UserRole | undefined | null): boolean {
  return role === "super_admin" || role === "project_manager" || role === "site_worker";
}

export function canSubmitDailyReport(role: UserRole | undefined | null): boolean {
  return role === "super_admin" || role === "project_manager" || role === "site_worker";
}

export function canApproveDailyReport(role: UserRole | undefined | null): boolean {
  return role === "super_admin" || role === "project_manager";
}

export function canManageUsers(role: UserRole | undefined | null): boolean {
  return role === "super_admin";
}

export function canAccessRoute(role: UserRole, pathname: string): boolean {
  const matched = SIDEBAR_NAV_ITEMS.find(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`)
  );
  if (!matched) return true;
  return matched.roles.includes(role);
}
