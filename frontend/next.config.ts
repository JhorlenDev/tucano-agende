import type { NextConfig } from "next";

import path from "node:path";

const backend = process.env.BACKEND_INTERNAL_URL ?? "http://localhost:8010";

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  // A API Django usa barra final; sem isto o Next redireciona (308) antes do rewrite.
  skipTrailingSlashRedirect: true,
  // Sem o selo flutuante do Next em desenvolvimento (ficava sobre o cabeçalho).
  devIndicators: false,
  // Dev server roda em 0.0.0.0 no container; libera o acesso via 127.0.0.1 (somente desenvolvimento).
  allowedDevOrigins: ["127.0.0.1", ...(process.env.ALLOWED_DEV_ORIGINS ?? "").split(",").map((h) => h.trim()).filter(Boolean)],
  turbopack: {
    root: path.join(__dirname),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Em desenvolvimento o Next encaminha a API para o Django (mesma origem → cookies HttpOnly + CSRF).
  // Em produção o Nginx faz esse roteamento antes de chegar aqui.
  async rewrites() {
    return [
      { source: "/api/:path*/", destination: `${backend}/api/:path*/` },
      { source: "/api/:path*", destination: `${backend}/api/:path*` },
      { source: "/media/:path*", destination: `${backend}/media/:path*` },
    ];
  },
  images: { remotePatterns: [{ protocol: "http", hostname: "localhost" }, { protocol: "https", hostname: "**" }] },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
