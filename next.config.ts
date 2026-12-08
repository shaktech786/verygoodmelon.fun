import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";

const nextConfig: NextConfig = {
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
  tunnelRoute: "/monitoring",
});
