import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Cabeceras de seguridad. La CSP es mínima a propósito: impide incrustar la web en otra (clickjacking),
  // cargar plugins y enviar formularios a otros dominios, sin romper scripts ni estilos de Next.
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        // Mantiene la ruta en las llamadas internas (el idioma de la API sale de ella) y no la envía fuera.
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(), payment=(), usb=()" },
      ],
    }];
  },
  async redirects() {
    // La portada es la de particulares; la de agencias vive en /agencias.
    return [
      { source: "/particulares", destination: "/", permanent: true },
      { source: "/en/particulares", destination: "/en", permanent: true },
    ];
  },
  // sql.js lee su .wasm del disco: no se empaqueta y se incluye en la función de ingesta.
  serverExternalPackages: ["sql.js"],
  outputFileTracingIncludes: {
    "/api/cron/ingest": ["./node_modules/sql.js/dist/sql-wasm.wasm"],
  },
};

export default nextConfig;
