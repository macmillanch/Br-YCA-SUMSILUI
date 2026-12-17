import type { Role } from "@/lib/types";

export type NavItem = { href: string; label: string };

/**
 * The bar under the masthead. Stitch drew ten entries; these are the ones this
 * repository actually serves, in the same order and with the same names where
 * the route means the same thing — the office-bearers and the membership
 * register are two different pages here, so they read as two different links.
 */
export const PUBLIC_NAV: readonly NavItem[] = [
  { href: "/about", label: "About" },
  { href: "/executive-members", label: "Committee" },
  { href: "/members", label: "Members" },
  { href: "/notices", label: "Notices" },
  { href: "/works", label: "Works" },
  { href: "/gallery", label: "Gallery" },
  { href: "/finance", label: "Finance" },
  { href: "/annual-meet-2027", label: "Annual Meet" },
  { href: "/contact", label: "Contact" },
];

/**
 * The footer's grouped columns, in the shape Stitch drew: the sections people
 * came for, then the records, then where the money went, then the meet.
 *
 * Every href here is a route this repository actually serves. Stitch's own
 * footer links to `href="#"` placeholders for pages that were never built
 * (Governance, Annual Reports, Privacy Policy); reproducing those as dead links
 * would be a design that lies about what the site contains, so they wait until
 * the pages exist.
 */
export const FOOTER_GROUPS: readonly { title: string; links: readonly NavItem[] }[] = [
  {
    title: "Records",
    links: [
      { href: "/notices", label: "Notices & resolutions" },
      { href: "/press-releases", label: "Press releases" },
      { href: "/works", label: "Works & projects" },
      { href: "/gallery", label: "Photo gallery" },
    ],
  },
  {
    title: "Transparency",
    links: [
      { href: "/finance", label: "Public finances" },
      { href: "/donate", label: "Contribute & donate" },
      { href: "/members", label: "Member directory" },
    ],
  },
  {
    title: "Central YCA Annual Meet 2027",
    links: [
      { href: "/annual-meet-2027", label: "The convention" },
      { href: "/annual-meet-2027/register", label: "Delegate registration" },
      { href: "/annual-meet-2027/meal-counts", label: "People counted for meals" },
      { href: "/annual-meet-2027/delegate-login", label: "Delegate sign-in" },
      { href: "/contact", label: "Reception desk" },
    ],
  },
];



/**
 * Marks the nav entry for the page currently being rendered. `usePathname`
 * would need a client component, so the layout passes the segment down as a
 * prop instead and the header stays server-rendered.
 */
export function isActive(item: NavItem, pathname: string): boolean {
  if (item.href === "/") return pathname === "/";
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export type AdminNavItem = {
  href: string;
  label: string;
  roles: readonly Role[];
  /** False until the screen behind the link exists, so the sidebar never offers a 404. */
  ready: boolean;
};

/**
 * The one source of truth for the admin sidebar. `roles: []` means super-admin
 * only, matching the empty-allowlist convention in `canAccess`, so nobody has
 * to remember which file reads an empty list the other way.
 */
export const NAV_ITEMS: readonly AdminNavItem[] = [
  { href: "/admin", label: "Dashboard", roles: ["editor", "treasurer"], ready: true },
  {
    href: "/admin/notices",
    label: "Notices & press releases",
    roles: ["editor", "treasurer"],
    ready: true,
  },
  {
    href: "/admin/members",
    label: "Members",
    roles: ["editor", "treasurer"],
    ready: true,
  },
  { href: "/admin/works", label: "Works & progress", roles: ["editor", "treasurer"], ready: true },
  { href: "/admin/gallery", label: "Gallery", roles: ["editor", "treasurer"], ready: true },
  { href: "/admin/finance", label: "Finance", roles: ["treasurer"], ready: true },
  { href: "/admin/donations", label: "Donations", roles: ["treasurer"], ready: true },
  { href: "/admin/annual-meet", label: "Annual Meet 2027", roles: ["editor", "treasurer"], ready: true },
  { href: "/admin/annual-meet/content", label: "Annual Meet Event Info", roles: ["editor"], ready: true },
  { href: "/admin/annual-meet/delegate-accounts", label: "Delegate Accounts", roles: ["editor", "registration_office"], ready: true },
  { href: "/admin/reception", label: "Reception Desk", roles: ["receptionist", "registration_office"], ready: true },
  { href: "/admin/registration-office", label: "Registration Office", roles: ["registration_office"], ready: true },
  { href: "/admin/registrations", label: "Registrations", roles: ["editor", "treasurer"], ready: true },
  { href: "/admin/settings", label: "Settings", roles: [], ready: true },
  { href: "/admin/users", label: "Users", roles: [], ready: true },
];

export function canSee(role: Role, allowed: readonly Role[]): boolean {
  return role === "super_admin" || allowed.includes(role);
}

export function visibleNav(role: Role): AdminNavItem[] {
  return NAV_ITEMS.filter((item) => item.ready && canSee(role, item.roles));
}
