import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";

import { Providers } from "@/components/providers";
import { KeyboardWatcher } from "@/components/shared/keyboard-watcher";

import "./globals.css";

const inter = Inter({ variable: "--font-sans", subsets: ["latin"], display: "swap" });
const display = Plus_Jakarta_Sans({ variable: "--font-display", subsets: ["latin"], weight: ["600", "700", "800"], display: "swap" });
const mono = JetBrains_Mono({ variable: "--font-mono", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "Tucano Agende — Seu tempo. Seu negócio.", template: "%s · Tucano Agende" },
  description: "Agendamento online e gestão para barbearias, salões, nail designers e profissionais de hora marcada.",
  applicationName: "Tucano Agende",
  authors: [{ name: "Tucano Dev" }],
};

export const viewport: Viewport = {
  themeColor: "#f3f5f3",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // Android: o teclado encolhe a área da página (barras fixas e gavetas ficam acima dele).
  interactiveWidget: "resizes-content",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${inter.variable} ${display.variable} ${mono.variable} h-full antialiased`}>
      <body className="min-h-full bg-background">
        <Providers>{children}</Providers>
        <KeyboardWatcher />
      </body>
    </html>
  );
}
