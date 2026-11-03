import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // sql.js lee su .wasm del disco: no se empaqueta y se incluye en la función de ingesta.
  serverExternalPackages: ["sql.js"],
  outputFileTracingIncludes: {
    "/api/cron/ingest": ["./node_modules/sql.js/dist/sql-wasm.wasm"],
  },
};

export default nextConfig;
