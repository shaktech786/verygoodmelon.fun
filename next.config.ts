import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";
import { securityHeaders } from "./lib/security/csp";

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders({
          isDev: process.env.NODE_ENV === "development",
          supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
          errorDsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
        }),
      },
    ];
  },
  async redirects() {
    return [
      // One host for search: www answered 200 with the same pages as the bare domain
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.verygoodmelon.fun" }],
        destination: "https://verygoodmelon.fun/:path*",
        permanent: true,
      },
      // The public numbers now live in a section of the privacy policy
      { source: "/analytics", destination: "/privacy#analytics", permanent: true },
    ];
  },
};

export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  silent: !process.env.CI,
  widenClientFileUpload: true,
});
