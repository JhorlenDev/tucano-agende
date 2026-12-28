import { ImageResponse } from "next/og";

import { ART_SIZE, artFonts, loadArtData, ShareArt } from "@/lib/share-art";

export const alt = "Agende seu horário online";
export const size = ART_SIZE.og;
export const contentType = "image/png";

/** Cartão que aparece quando o link é colado no WhatsApp, Instagram etc. */
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await loadArtData(slug, { withFree: false });
  if (!data) {
    return new ImageResponse(
      <div style={{ display: "flex", width: "100%", height: "100%", background: "#2f7d62", color: "#fff", fontSize: 64, alignItems: "center", justifyContent: "center", fontFamily: "Jakarta" }}>Tucano Agende</div>,
      { ...size, fonts: await artFonts() },
    );
  }
  return new ImageResponse(<ShareArt data={data} kind="link" format="og" url="" qr={null} />, { ...size, fonts: await artFonts() });
}
