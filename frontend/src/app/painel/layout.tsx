"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

import { AppShell } from "@/components/layout/app-shell";
import { LogoMark } from "@/components/shared/logo";
import { ErrorState } from "@/components/shared/states";
import { useSession } from "@/hooks/use-session";

export default function PainelLayout({ children }: { children: React.ReactNode }) {
  const { data, isLoading, error, refetch } = useSession();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (isLoading || error) return;
    if (data === null) router.replace(`/entrar?next=${encodeURIComponent(pathname)}`);
    else if (data && !data.active) router.replace(data.user.is_platform_admin ? "/plataforma" : "/onboarding");
  }, [data, isLoading, error, router, pathname]);

  if (error) return <div className="p-6"><ErrorState error={error} onRetry={() => refetch()} /></div>;
  if (!data?.active) {
    return (
      <div className="grid min-h-dvh place-items-center" aria-busy="true">
        <LogoMark className="size-10 animate-pulse" />
      </div>
    );
  }
  return <AppShell>{children}</AppShell>;
}
