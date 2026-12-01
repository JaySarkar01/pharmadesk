import type { UserRole } from "@/types";

export type SidebarIconKey =
  | "dashboard"
  | "products"
  | "salts"
  | "suppliers"
  | "customers"
  | "doctors"
  | "stock"
  | "expiry"
  | "billing"
  | "purchases"
  | "returns"
  | "cashbook"
  | "reports"
  | "staff"
  | "settings";

export interface SidebarItem {
  label: string;
  href: string;
  icon: SidebarIconKey;
  roles: UserRole[];
  soon?: boolean;
}

export interface SidebarGroup {
  title: string;
  items: SidebarItem[];
}

export const SIDEBAR_GROUPS: SidebarGroup[] = [
  {
    title: "Overview",
    items: [
      {
        label: "Dashboard",
        href: "/dashboard",
        icon: "dashboard",
        roles: ["owner", "pharmacist", "cashier"],
      },
    ],
  },
  {
    title: "Masters",
    items: [
      {
        label: "Products",
        href: "/dashboard/products",
        icon: "products",
        roles: ["owner", "pharmacist", "cashier"],
      },
      {
        label: "Salt Search",
        href: "/dashboard/salt-search",
        icon: "salts",
        roles: ["owner", "pharmacist", "cashier"],
      },
      {
        label: "Suppliers",
        href: "/dashboard/suppliers",
        icon: "suppliers",
        roles: ["owner", "pharmacist"],
      },
      {
        label: "Customers",
        href: "/dashboard/customers",
        icon: "customers",
        roles: ["owner", "pharmacist", "cashier"],
      },
      {
        label: "Doctors",
        href: "/dashboard/doctors",
        icon: "doctors",
        roles: ["owner", "pharmacist", "cashier"],
      },
    ],
  },
  {
    title: "Operations",
    items: [
      {
        label: "Counter Billing",
        href: "/dashboard/billing",
        icon: "billing",
        roles: ["owner", "pharmacist", "cashier"],
      },
      {
        label: "Bills History",
        href: "/dashboard/bills",
        icon: "reports",
        roles: ["owner", "pharmacist", "cashier"],
      },
      {
        label: "Stock & Batches",
        href: "/dashboard/stock",
        icon: "stock",
        roles: ["owner", "pharmacist"],
      },
      {
        label: "Expiry & Returns",
        href: "/dashboard/expiry",
        icon: "expiry",
        roles: ["owner", "pharmacist", "cashier"],
      },
      {
        label: "Purchases",
        href: "/dashboard/purchases",
        icon: "purchases",
        roles: ["owner", "pharmacist"],
      },
      {
        label: "Returns",
        href: "/dashboard/returns",
        icon: "returns",
        roles: ["owner", "pharmacist", "cashier"],
      },
      {
        label: "Cash Book",
        href: "/dashboard/cashbook",
        icon: "cashbook",
        roles: ["owner", "pharmacist", "cashier"],
      },
    ],
  },
  {
    title: "Reports & Admin",
    items: [
      {
        label: "Reports & Exports",
        href: "/dashboard/reports",
        icon: "reports",
        roles: ["owner", "pharmacist"],
      },
      {
        label: "Staff & Roles",
        href: "/dashboard/staff",
        icon: "staff",
        roles: ["owner"],
        soon: true,
      },
      {
        label: "Store Settings",
        href: "/dashboard/settings",
        icon: "settings",
        roles: ["owner"],
        soon: true,
      },
    ],
  },
];

export function getMenuForRole(role: UserRole): SidebarGroup[] {
  return SIDEBAR_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => item.roles.includes(role)),
  })).filter((group) => group.items.length > 0);
}
