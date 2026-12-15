import type { LucideIcon } from 'lucide-react';
import {
  ArrowLeftRight,
  Ban,
  Banknote,
  BarChart3,
  Clock,
  CreditCard,
  FileBarChart,
  FileText,
  Gift,
  HardDrive,
  History,
  Home,
  Landmark,
  Link as LinkIcon,
  Megaphone,
  MessageSquare,
  MessagesSquare,
  Package,
  Radio,
  Settings,
  Shield,
  ShieldCheck,
  Ticket,
  UserPlus,
  Users,
  Wifi,
  Wrench,
} from 'lucide-react';

export type BadgeTone = 'default' | 'danger' | 'warning';

export interface SidebarItem {
  /** Unique route identifier passed to onNavigate(id) and matched against activeId */
  id: string;
  /** Visible navigation label */
  label: string;
  /** Lucide icon component */
  icon: LucideIcon;
  /** Optional default badge count (e.g. 0 or 1); overridden at runtime by `counts[id]` */
  badge?: number;
  /** Semantic color tone for the count badge */
  tone?: BadgeTone;
}

export interface SidebarSection {
  /** Unique section key used for localStorage persistence and ARIA controls */
  id: string;
  /** Optional section header; omitted for the top standalone section */
  title?: string;
  /** Ordered list of navigation items within this section */
  items: SidebarItem[];
}

export const SUPERADMIN_MENU_SECTION: SidebarSection = {
  id: 'platform-admin',
  title: 'Platform Admin',
  items: [{ id: 'super-admin', label: 'Super Admin Console', icon: Shield }],
};

/**
 * Mukleinifi ISP & Hotspot Billing navigation menu configuration.
 * All sections start expanded by default; collapsed state persists in localStorage.
 */
export const MENU: SidebarSection[] = [
  {
    id: 'top',
    items: [{ id: 'dashboard', label: 'Dashboard', icon: Home }],
  },
  {
    id: 'users',
    title: 'Users',
    items: [
      { id: 'active-users', label: 'Active Users', icon: Users, badge: 0 },
      { id: 'customers', label: 'Customers', icon: Users, badge: 1 },
      { id: 'expired', label: 'Expired', icon: Clock, badge: 1, tone: 'danger' },
      { id: 'ip-bindings', label: 'IP Bindings', icon: LinkIcon, badge: 0, tone: 'warning' },
      { id: 'pppoe-users', label: 'PPPoE Users', icon: Radio },
      { id: 'blocked-devices', label: 'Blocked Devices', icon: Ban },
      { id: 'loyalty-points', label: 'Loyalty Points', icon: Gift },
      { id: 'feedback', label: 'Feedback', icon: MessageSquare },
      { id: 'leads', label: 'Leads', icon: UserPlus },
      { id: 'users-analytics', label: 'Analytics', icon: Users },
    ],
  },
  {
    id: 'finance',
    title: 'Finance',
    items: [
      { id: 'packages', label: 'Packages', icon: Package, badge: 1 },
      { id: 'vouchers', label: 'Vouchers', icon: Ticket, badge: 0 },
      { id: 'payments', label: 'Payments', icon: Banknote, badge: 1 },
      { id: 'expenses', label: 'Expenses', icon: Banknote },
      { id: 'finance-analytics', label: 'Analytics', icon: BarChart3 },
      { id: 'voucher-agents', label: 'Voucher Agents', icon: Users },
      { id: 'revenue-history', label: 'Revenue History', icon: History },
      { id: 'reports', label: 'Reports', icon: FileBarChart },
      { id: 'withdrawals', label: 'Withdrawals', icon: Banknote },
      { id: 'sacco-savings', label: 'SACCO Savings', icon: Landmark },
      { id: 'referrals', label: 'Referrals', icon: UserPlus },
    ],
  },
  {
    id: 'devices',
    title: 'Devices',
    items: [
      { id: 'mikrotik', label: 'MikroTik', icon: HardDrive, badge: 0 },
      { id: 'access-points', label: 'Access Points', icon: Wifi, badge: 0 },
      { id: 'equipment', label: 'Equipment', icon: Wrench, badge: 0 },
      { id: 'load-balancing', label: 'Load Balancing', icon: ArrowLeftRight },
    ],
  },
  {
    id: 'communication',
    title: 'Communication',
    items: [
      { id: 'advertisements', label: 'Advertisements', icon: Megaphone },
      { id: 'messages', label: 'Messages', icon: MessagesSquare, badge: 1 },
      { id: 'campaigns', label: 'Campaigns', icon: Megaphone },
      { id: 'support-tickets', label: 'Support Tickets', icon: Ticket },
    ],
  },
  {
    id: 'billing',
    title: 'Billing',
    items: [
      { id: 'billing-subscription', label: 'Billing & Subscription', icon: CreditCard },
      { id: 'payment-history', label: 'Payment History', icon: Banknote },
      { id: 'invoices-receipts', label: 'Invoices & Receipts', icon: FileText },
    ],
  },
  {
    id: 'settings',
    title: 'Settings',
    items: [
      { id: 'settings', label: 'Settings', icon: Settings },
      { id: 'system-users', label: 'System Users', icon: Users },
      { id: 'staff-access', label: 'Staff & Access', icon: ShieldCheck },
    ],
  },
];

export function getMenuForRole(role?: string): SidebarSection[] {
  if (role === 'SuperAdmin') {
    return [MENU[0], SUPERADMIN_MENU_SECTION, ...MENU.slice(1)];
  }
  return MENU;
}
