import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  // The in-memory database is for development only; keep it out of the deployed functions.
  serverExternalPackages: ["@electric-sql/pglite"],
  outputFileTracingExcludes: { "/*": ["node_modules/@electric-sql/**"] },
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      ],
    },
  ],
};
export default config;
