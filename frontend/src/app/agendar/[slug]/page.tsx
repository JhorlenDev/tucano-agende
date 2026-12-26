import type { Metadata } from "next";

import { BookingFlow } from "@/components/public/booking-flow";
import { fetchPublicTenant } from "@/lib/server-api";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const t = await fetchPublicTenant(slug);
  if (!t) return { title: "Agendamento online", robots: { index: false } };
  return {
    title: `Agende em ${t.name}`,
    description: t.description || `Agende seu horário em ${t.name} de forma rápida, sem precisar ligar.`,
    openGraph: { title: `Agende em ${t.name}`, description: t.description || "Agendamento online", images: t.cover || t.logo ? [t.cover || t.logo!] : [] },
    // Página exclusiva do estabelecimento: acesso por link, sem indexação como vitrine.
    robots: { index: false, follow: false },
  };
}

export default async function Page({ params }: Props) {
  const { slug } = await params;
  return <BookingFlow slug={slug} />;
}
