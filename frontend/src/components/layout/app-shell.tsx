"use client";

import { ChevronsLeft, ChevronsRight, Copy, ExternalLink, LogOut, Shield, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Logo, LogoMark } from "@/components/shared/logo";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useLogout, useTenantSession } from "@/hooks/use-session";
import { initials } from "@/lib/format";
import { cn } from "@/lib/utils";

import { allowed, isActive, MORE_ITEM, NAV } from "./nav";
import { SubscriptionBanner } from "./subscription-banner";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { session, active } = useTenantSession();
  const logout = useLogout();
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => setCollapsed(window.localStorage.getItem("ta.sidebar") === "1"), []);
  const toggle = () => {
    setCollapsed((c) => {
      window.localStorage.setItem("ta.sidebar", c ? "0" : "1");
      return !c;
    });
  };

  const perms = active.permissions;
  const items = NAV.filter((i) => allowed(i, perms));
  const primary = items.filter((i) => i.mobile === "primary");
  const tenant = active.tenant;

  const copyLink = async () => {
    await navigator.clipboard.writeText(tenant.public_url);
    toast.success("Link da sua página copiado");
  };

  return (
    <div className="flex min-h-dvh">
      {/* Sidebar desktop */}
      <aside
        className={cn(
          "sticky top-0 hidden h-dvh shrink-0 flex-col border-r bg-sidebar transition-[width] duration-200 md:flex",
          collapsed ? "w-[60px]" : "w-60",
        )}
      >
        <div className={cn("flex h-14 items-center border-b px-3", collapsed && "justify-center px-0")}>
          <Link href="/painel" aria-label="Início">{collapsed ? <LogoMark /> : <Logo />}</Link>
        </div>
        <nav aria-label="Menu principal" className="flex-1 space-y-0.5 overflow-y-auto p-2">
          {items.map((item) => {
            const activeItem = isActive(pathname, item.href);
            const link = (
              <Link
                key={item.href}
                href={item.href}
                aria-current={activeItem ? "page" : undefined}
                className={cn(
                  "flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-[13px] font-medium text-sidebar-foreground/75 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground",
                  activeItem && "bg-primary-soft text-primary-soft-foreground hover:bg-primary-soft",
                  collapsed && "justify-center px-0",
                )}
              >
                <item.icon className="size-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
            return collapsed ? (
              <Tooltip key={item.href}>
                <TooltipTrigger render={link} />
                <TooltipContent side="right">{item.label}</TooltipContent>
              </Tooltip>
            ) : link;
          })}
        </nav>
        <div className="border-t p-2">
          <Button variant="ghost" size="sm" className={cn("w-full justify-start text-muted-foreground", collapsed && "justify-center")} onClick={toggle}
            aria-label={collapsed ? "Expandir menu" : "Recolher menu"}>
            {collapsed ? <ChevronsRight /> : <><ChevronsLeft /> Recolher</>}
          </Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/90 px-3 backdrop-blur md:px-5">
          <Link href="/painel" className="md:hidden" aria-label="Início"><LogoMark /></Link>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold leading-tight">{tenant.name}</p>
            <p className="truncate text-[11px] text-muted-foreground">{active.role === "owner" ? "Proprietário" : active.role === "professional" ? "Profissional" : "Recepção"}</p>
          </div>
          <Button variant="outline" size="sm" onClick={copyLink} className="hidden sm:inline-flex">
            <Copy /> Copiar meu link
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label="Menu do usuário" />}>
              <Avatar className="size-7"><AvatarFallback className="bg-primary-soft text-[11px] text-primary-soft-foreground">{initials(session.user.full_name)}</AvatarFallback></Avatar>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuGroup>
                <DropdownMenuLabel>
                  <p className="truncate text-sm font-medium text-foreground">{session.user.full_name}</p>
                  <p className="truncate text-xs font-normal">{session.user.email}</p>
                </DropdownMenuLabel>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuItem render={<a href={tenant.public_url} target="_blank" rel="noreferrer" />}>
                <ExternalLink /> Ver minha página
              </DropdownMenuItem>
              <DropdownMenuItem onClick={copyLink}><Copy /> Copiar link</DropdownMenuItem>
              <DropdownMenuItem render={<Link href="/painel/perfil" />}><UserRound /> Meu perfil</DropdownMenuItem>
              {session.user.is_platform_admin && (
                <DropdownMenuItem render={<Link href="/plataforma" />}><Shield /> Painel Tucano Dev</DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onClick={logout}><LogOut /> Sair</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>

        <SubscriptionBanner />

        <main id="conteudo" className="mx-auto w-full max-w-6xl flex-1 px-3 pt-4 pb-24 md:px-6 md:pb-10">{children}</main>
      </div>

      {/* Navegação inferior mobile */}
      <nav aria-label="Navegação" className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 backdrop-blur pb-safe md:hidden">
        <ul className="grid grid-cols-5">
          {[...primary, MORE_ITEM].slice(0, 5).map((item) => {
            const activeItem = item === MORE_ITEM
              ? pathname.startsWith("/painel/mais") || items.some((i) => i.mobile === "more" && isActive(pathname, i.href))
              : isActive(pathname, item.href);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={activeItem ? "page" : undefined}
                  className={cn("flex flex-col items-center gap-0.5 py-2 text-[10.5px] font-medium text-muted-foreground", activeItem && "text-primary")}
                >
                  <item.icon className="size-5" />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
