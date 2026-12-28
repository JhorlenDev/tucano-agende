import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";

import {
  ART_FORMATS, ART_KINDS, ART_SIZE, artFonts, loadArtData, qrDataUri, ShareArt, type ArtFormat, type ArtKind,
} from "@/lib/share-art";

/** Arte de divulgação do estabelecimento (somente dados públicos). ?tipo=link|horarios|servicos&formato=story|post */
export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const q = req.nextUrl.searchParams;
  const kind = (ART_KINDS.includes(q.get("tipo") as ArtKind) ? q.get("tipo") : "link") as ArtKind;
  const format = (ART_FORMATS.includes(q.get("formato") as ArtFormat) ? q.get("formato") : "story") as ArtFormat;

  const data = await loadArtData(slug, { withFree: kind === "horarios" });
  if (!data) return new Response("Página não encontrada", { status: 404 });

  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? req.nextUrl.host;
  const proto = req.headers.get("x-forwarded-proto") ?? req.nextUrl.protocol.replace(":", "");
  const url = `${proto}://${host}/agendar/${data.tenant.slug}`;

  const headers: Record<string, string> = {
    "Cache-Control": kind === "horarios" ? "public, max-age=120" : "public, max-age=300",
  };
  if (q.get("download") === "1") headers["Content-Disposition"] = `attachment; filename="${data.tenant.slug}-${kind}-${format}.png"`;

  return new ImageResponse(
    <ShareArt data={data} kind={kind} format={format} url={url} qr={await qrDataUri(url)} />,
    { ...ART_SIZE[format], fonts: await artFonts(), headers },
  );
}
