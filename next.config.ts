import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Next 16 : page 404 personnalisée pour les URL sans route (hors layout).
    globalNotFound: true,
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
          { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
        ],
      },
    ];
  },
  async redirects() {
    return [
      // « Comment ça marche » + « Nos avantages » are merged into one
      // destination: /pourquoi-parrainio. Permanent redirects preserve the
      // existing URLs' SEO equity and keep any external link working.
      { source: "/comment-ca-marche", destination: "/pourquoi-parrainio", permanent: true },
      { source: "/nos-avantages", destination: "/pourquoi-parrainio", permanent: true },
      // « Baromètre du parrainage » renamed to « Les chiffres du parrainage 2026 »:
      // permanent redirect preserves the previously published URL's SEO equity.
      { source: "/barometre-parrainage", destination: "/chiffres-parrainio-2026", permanent: true },
    ];
  },
};

export default nextConfig;
