import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // La portada es ahora la de agencias; /agencias queda como alias.
  async redirects() {
    return [{ source: "/agencias", destination: "/", permanent: true }];
  },
  // sql.js lee su .wasm del disco: no se empaqueta y se incluye en la función de ingesta.
  serverExternalPackages: ["sql.js"],
  outputFileTracingIncludes: {
    "/api/cron/ingest": ["./node_modules/sql.js/dist/sql-wasm.wasm"],
  },
};

export default nextConfig;
