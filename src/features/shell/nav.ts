import { Bell, LayoutDashboard, MessageCircle, ReceiptText, Repeat, Settings, Target, Wallet, type LucideIcon } from 'lucide-react';

export type NavItem = { href: string; key: string; icon: LucideIcon };

/** Bottom nav on phones (Add FAB sits in the middle); side nav shows primary + more. */
export const primaryNav: NavItem[] = [
  { href: '/dashboard', key: 'dashboard', icon: LayoutDashboard },
  { href: '/transactions', key: 'transactions', icon: ReceiptText },
  { href: '/goals', key: 'goals', icon: Target },
  { href: '/assistant', key: 'assistant', icon: MessageCircle },
];
export const moreNav: NavItem[] = [
  { href: '/budgets', key: 'budgets', icon: Wallet },
  { href: '/recurring', key: 'recurring', icon: Repeat },
  { href: '/notifications', key: 'notifications', icon: Bell },
  { href: '/settings', key: 'settings', icon: Settings },
];

export const isActive = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);
