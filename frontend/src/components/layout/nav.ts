import {
  BarChart3, CalendarDays, Clock, CreditCard, Home, LayoutGrid, Megaphone, Scissors, Settings, UserCog, Users, Wallet,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** alguma destas permissões (vazio = todos) */
  anyOf?: string[];
  mobile?: "primary" | "more";
};

export const NAV: NavItem[] = [
  { href: "/painel", label: "Início", icon: Home, mobile: "primary" },
  { href: "/painel/agenda", label: "Agenda", icon: CalendarDays, mobile: "primary" },
  { href: "/painel/clientes", label: "Clientes", icon: Users, anyOf: ["customers.view"], mobile: "primary" },
  { href: "/painel/financeiro", label: "Financeiro", icon: Wallet, anyOf: ["finance.view", "earnings.view_own"], mobile: "primary" },
  { href: "/painel/divulgar", label: "Divulgar", icon: Megaphone, mobile: "more" },
  { href: "/painel/servicos", label: "Serviços", icon: Scissors, mobile: "more" },
  { href: "/painel/profissionais", label: "Profissionais", icon: UserCog, mobile: "more" },
  { href: "/painel/disponibilidade", label: "Disponibilidade", icon: Clock, anyOf: ["availability.manage_own", "availability.manage_all"], mobile: "more" },
  { href: "/painel/relatorios", label: "Relatórios", icon: BarChart3, anyOf: ["reports.view"], mobile: "more" },
  { href: "/painel/configuracoes", label: "Configurações", icon: Settings, anyOf: ["settings.manage", "team.manage"], mobile: "more" },
  { href: "/painel/assinatura", label: "Assinatura", icon: CreditCard, anyOf: ["subscription.manage"], mobile: "more" },
];

export const MORE_ITEM: NavItem = { href: "/painel/mais", label: "Mais", icon: LayoutGrid };

export function allowed(item: NavItem, perms: string[]) {
  return !item.anyOf?.length || item.anyOf.some((p) => perms.includes(p));
}

export function isActive(pathname: string, href: string) {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname; // "/painel/" também conta
  return href === "/painel" ? path === "/painel" : path === href || path.startsWith(`${href}/`);
}
