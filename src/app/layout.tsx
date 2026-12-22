import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import localFont from "next/font/local";
import { PhoneBars } from "@/components/PhoneBars";
import { RegisterServiceWorker } from "@/components/RegisterServiceWorker";
import { ScreenHeight } from "@/components/ScreenHeight";
import { LAUNCH_IMAGES } from "@/lib/launch";
import { SCREEN_INIT_SCRIPT } from "@/lib/screen";
import { THEME_COLORS, THEME_INIT_SCRIPT } from "@/lib/theme";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
// Brand faces from the logo, self-hosted from Fontshare (ITF Free Font License):
// Britney for headlines and big numbers, Tanker for the GRADE half of the wordmark.
const britney = localFont({
  src: "../fonts/Britney-Variable.woff2",
  variable: "--font-britney",
  weight: "300 900",
  display: "swap",
});
const tanker = localFont({ src: "../fonts/Tanker-Regular.woff2", variable: "--font-tanker", display: "swap" });

export const metadata: Metadata = {
  title: "GradePace",
  description: "Know the grade you need and how to spend your study week.",
  applicationName: "GradePace",
  // The page runs up behind the clock, like the phone app; the body leaves room for it.
  appleWebApp: { capable: true, title: "GradePace", statusBarStyle: "black-translucent", startupImage: LAUNCH_IMAGES },
  // Next only writes the newer `mobile-web-app-capable`; iPhone skips the launch pictures without this one.
  other: { "apple-mobile-web-app-capable": "yes" },
  icons: {
    icon: [{ url: "/icons/icon.svg", type: "image/svg+xml" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: THEME_COLORS.day,
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${britney.variable} ${tanker.variable} h-full antialiased`}
      // The scripts below set data-theme, data-sky and --app-height before React loads.
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT + SCREEN_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full">
        {children}
        <RegisterServiceWorker />
        <PhoneBars />
        <ScreenHeight />
      </body>
    </html>
  );
}
