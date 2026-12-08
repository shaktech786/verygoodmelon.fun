import type { Metadata } from "next";
import "./globals.css";
import "@/components/seedpress/seedpress.css";
import { Header } from "@/components/seedpress/Header";
import { Footer } from "@/components/seedpress/Footer";
import { AccessibilityControls } from "@/components/accessibility/AccessibilityControls";
import { SiteAnalytics } from "@/components/SiteAnalytics";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { FeedbackDialog } from "@/components/FeedbackDialog";
import { ServiceWorkerRegistration } from "@/components/ServiceWorkerRegistration";
import { FreshPageNotice } from "@/components/FreshPageNotice";
import { liveBuild } from "@/lib/build";
import { CareModeProvider } from "@/components/games/CareMode";
import { ACCESSIBILITY_BOOT_SCRIPT } from "@/lib/accessibility/boot-script";
import { KEPT_BOOT_SCRIPT } from "@/lib/games/kept-boot";
import { PALETTES } from "@/lib/design/tokens";
import { atkinson, bricolage } from "@/lib/design/fonts";
import { HOME_DESCRIPTION, HOME_TITLE, SITE_NAME, SITE_URL } from "@/lib/seo/site";

// No openGraph, canonical or Twitter text here: children would inherit the homepage's. Each page sets its own (lib/seo/metadata.ts).
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: HOME_TITLE, template: `%s | ${SITE_NAME}` },
  description: HOME_DESCRIPTION,
  keywords: ["games", "relaxation", "anxiety relief", "accessible games", "creative games", "watermelon"],
  authors: [{ name: SITE_NAME }],
  creator: SITE_NAME,
  publisher: SITE_NAME,
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
    },
  },
  twitter: { card: "summary_large_image" },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: PALETTES.light.paper },
    { media: "(prefers-color-scheme: dark)", color: PALETTES.dark.paper },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${atkinson.variable} ${bricolage.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: ACCESSIBILITY_BOOT_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: KEPT_BOOT_SCRIPT }} />
        {/* Import map for TalkingHead 3D avatar library (loaded at runtime from /talkinghead/) */}
        <script
          type="importmap"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              imports: {
                "three": "https://esm.sh/three@0.180.0",
                "three/": "https://esm.sh/three@0.180.0/",
              },
            }),
          }}
        />
        <link rel="dns-prefetch" href="https://esm.sh" />
        <link rel="preconnect" href="https://esm.sh" crossOrigin="anonymous" />
        <link rel="manifest" href="/manifest.json" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="VeryGoodMelon" />
      </head>
      <body suppressHydrationWarning>
        <a href="#main-content" className="skip-to-content">
          Skip to main content
        </a>
        <Header />
        <FreshPageNotice build={liveBuild()} />
        <CareModeProvider>
          <ErrorBoundary>
            <main id="main-content" className="min-h-screen" role="main">
              {children}
            </main>
          </ErrorBoundary>
          <Footer />
        </CareModeProvider>
        <AccessibilityControls />
        <FeedbackDialog />
        <SiteAnalytics />
        <ServiceWorkerRegistration />
      </body>
    </html>
  );
}
