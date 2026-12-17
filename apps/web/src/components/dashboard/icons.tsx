import type { SVGProps } from "react";

/**
 * Jeu d'icônes homogène (trait 1,7 px, grille 24) pour les tableaux de bord.
 * Aucune dépendance externe : les tracés sont locaux et cohérents entre rôles.
 */
export type IconName =
  | "dashboard"
  | "analytics"
  | "places"
  | "reports"
  | "content"
  | "ads"
  | "professionals"
  | "delegates"
  | "supervision"
  | "permissions"
  | "maintenance"
  | "account"
  | "workspace"
  | "territory"
  | "team"
  | "missions"
  | "applications"
  | "catalog"
  | "menu"
  | "close"
  | "chevronLeft"
  | "chevronRight"
  | "chevronDown"
  | "logout"
  | "search"
  | "refresh"
  | "plus"
  | "check"
  | "x"
  | "alert"
  | "clock"
  | "shield"
  | "mapPin"
  | "building"
  | "users"
  | "chart"
  | "settings"
  | "arrowRight"
  | "external"
  | "filter"
  | "download"
  | "inbox"
  | "clipboard"
  | "star"
  | "layers"
  | "photo"
  | "phone"
  | "mail"
  | "globe"
  | "edit"
  | "trash"
  | "lock"
  | "info"
  | "calendar"
  | "eye";

const PATHS: Record<IconName, string[]> = {
  dashboard: ["M4 4h7v7H4z", "M13 4h7v4h-7z", "M13 10h7v10h-7z", "M4 13h7v7H4z"],
  analytics: ["M4 20V10", "M10 20V4", "M16 20v-7", "M22 20H2"],
  places: ["M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11z", "M12 10.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4z"],
  reports: ["M5 3h14v18l-7-4-7 4z", "M9 8h6", "M9 12h6"],
  content: ["M4 5h16", "M4 10h16", "M4 15h10", "M4 20h7"],
  ads: ["M3 10v4a1 1 0 0 0 1 1h2l5 4V5L6 9H4a1 1 0 0 0-1 1z", "M15 8a4 4 0 0 1 0 8", "M18 5a8 8 0 0 1 0 14"],
  professionals: ["M4 21V8l8-4 8 4v13", "M9 21v-6h6v6", "M8 10h.01", "M16 10h.01"],
  delegates: ["M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z", "M9 12l2 2 4-4"],
  supervision: ["M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z", "M12 8v4", "M12 15h.01"],
  permissions: ["M7 11V7a5 5 0 0 1 10 0v4", "M5 11h14v10H5z", "M12 15v3"],
  maintenance: ["M14.7 6.3a4 4 0 0 0-5.4 5.4L4 17v3h3l5.3-5.3a4 4 0 0 0 5.4-5.4l-2.1 2.1-2.5-2.5z"],
  account: ["M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z", "M4 21a8 8 0 0 1 16 0"],
  workspace: ["M3 9l9-6 9 6", "M5 9v11h14V9", "M9 20v-6h6v6"],
  territory: ["M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z", "M9 3v15", "M15 6v15"],
  team: ["M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z", "M2 20a7 7 0 0 1 14 0", "M17 11a3 3 0 1 0 0-6", "M18 14a5 5 0 0 1 4 6"],
  missions: ["M9 11l3 3 8-8", "M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9"],
  applications: ["M8 3h8a2 2 0 0 1 2 2v16l-6-4-6 4V5a2 2 0 0 1 2-2z", "M9 8h6", "M9 12h6"],
  catalog: ["M4 5a2 2 0 0 1 2-2h12v18H6a2 2 0 0 1-2-2z", "M8 7h8", "M8 11h8", "M8 15h5"],
  menu: ["M4 6h16", "M4 12h16", "M4 18h16"],
  close: ["M6 6l12 12", "M18 6L6 18"],
  chevronLeft: ["M15 6l-6 6 6 6"],
  chevronRight: ["M9 6l6 6-6 6"],
  chevronDown: ["M6 9l6 6 6-6"],
  logout: ["M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4", "M16 17l5-5-5-5", "M21 12H9"],
  search: ["M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z", "M21 21l-4.3-4.3"],
  refresh: ["M20 11a8 8 0 0 0-14-5l-3 3", "M4 4v5h5", "M4 13a8 8 0 0 0 14 5l3-3", "M20 20v-5h-5"],
  plus: ["M12 5v14", "M5 12h14"],
  check: ["M4 12l5 5L20 6"],
  x: ["M6 6l12 12", "M18 6L6 18"],
  alert: ["M12 3l10 18H2z", "M12 9v5", "M12 17h.01"],
  clock: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z", "M12 7v5l3 2"],
  shield: ["M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z"],
  mapPin: ["M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11z", "M12 10.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4z"],
  building: ["M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16", "M16 9h3a2 2 0 0 1 2 2v10", "M8 7h4", "M8 11h4", "M8 15h4", "M2 21h20"],
  users: ["M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z", "M2 20a7 7 0 0 1 14 0", "M17 11a3 3 0 1 0 0-6", "M18 14a5 5 0 0 1 4 6"],
  chart: ["M4 19h16", "M7 16V9", "M12 16V5", "M17 16v-4"],
  settings: ["M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z", "M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1A1.7 1.7 0 0 0 7 19.4a1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 15a1.7 1.7 0 0 0-1.6-1H1a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 3 9a1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 9 3a1.7 1.7 0 0 0 1-1.6V1a2 2 0 1 1 4 0v.1A1.7 1.7 0 0 0 15 3a1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1A1.7 1.7 0 0 0 21 9a1.7 1.7 0 0 0 1.6 1H23a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"],
  arrowRight: ["M5 12h14", "M13 6l6 6-6 6"],
  external: ["M14 4h6v6", "M20 4l-9 9", "M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"],
  filter: ["M3 5h18l-7 8v6l-4 2v-8z"],
  download: ["M12 3v12", "M7 10l5 5 5-5", "M5 21h14"],
  inbox: ["M4 13l2-8h12l2 8v6H4z", "M4 13h5l1 2h4l1-2h5"],
  clipboard: ["M9 4h6v3H9z", "M9 5H7a2 2 0 0 0-2 2v13h14V7a2 2 0 0 0-2-2h-2", "M9 11h6", "M9 15h4"],
  star: ["M12 3l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.8 6.2 20.9l1.1-6.5L2.6 9.8l6.5-.9z"],
  layers: ["M12 3l9 5-9 5-9-5z", "M3 13l9 5 9-5", "M3 17l9 5 9-5"],
  photo: ["M4 5h16v14H4z", "M8 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4z", "M4 17l5-5 4 4 3-3 4 4"],
  phone: ["M5 4h4l2 5-3 2a12 12 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 6a2 2 0 0 1 2-2z"],
  mail: ["M3 6h18v12H3z", "M3 7l9 6 9-6"],
  globe: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z", "M3 12h18", "M12 3a15 15 0 0 1 0 18", "M12 3a15 15 0 0 0 0 18"],
  edit: ["M4 20h4l11-11-4-4L4 16z", "M14 5l4 4"],
  trash: ["M4 7h16", "M9 7V4h6v3", "M6 7l1 14h10l1-14", "M10 11v6", "M14 11v6"],
  lock: ["M7 11V7a5 5 0 0 1 10 0v4", "M5 11h14v10H5z"],
  info: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z", "M12 11v5", "M12 8h.01"],
  calendar: ["M4 6h16v15H4z", "M8 3v5", "M16 3v5", "M4 11h16"],
  eye: ["M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z", "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"],
};

export function Icon({ name, size = 20, className, ...props }: { name: IconName } & SVGProps<SVGSVGElement> & { size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
      {...props}
    >
      {PATHS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
