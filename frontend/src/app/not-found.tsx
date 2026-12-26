import Link from "next/link";

import { LogoMark } from "@/components/shared/logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="grid min-h-dvh place-items-center px-6 text-center">
      <div>
        <LogoMark className="mx-auto size-10" />
        <h1 className="mt-4 text-lg font-semibold">Página não encontrada</h1>
        <p className="mt-1 text-sm text-muted-foreground">O endereço pode estar incorreto ou a página foi removida.</p>
        <Button className="mt-5" render={<Link href="/" />}>Voltar ao início</Button>
      </div>
    </div>
  );
}
