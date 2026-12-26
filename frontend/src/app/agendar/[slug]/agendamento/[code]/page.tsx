import type { Metadata } from "next";

import { ManageAppointment } from "@/components/public/manage-appointment";

export const metadata: Metadata = { title: "Meu agendamento", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function Page({ params }: { params: Promise<{ slug: string; code: string }> }) {
  const { slug, code } = await params;
  return <ManageAppointment slug={slug} code={decodeURIComponent(code)} />;
}
