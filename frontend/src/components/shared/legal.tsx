import { SiteFooter, SiteHeader } from "@/components/shared/site-chrome";

export const SUPPORT_EMAIL = process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? "";

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-background">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-10">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-1 text-[12.5px] text-muted-foreground">Última atualização: {updated}</p>
        <div className="mt-6 space-y-4 text-[14px] leading-relaxed text-foreground/90 [&_h2]:mt-8 [&_h2]:text-[16px] [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1">
          {children}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

export function Contact() {
  return SUPPORT_EMAIL ? <>pelo e-mail <a className="text-primary underline" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a></> : <>pelos canais de atendimento da Tucano Dev</>;
}
