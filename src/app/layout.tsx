import type { Metadata, Viewport } from "next";
import { Gowun_Dodum, Jua } from "next/font/google";
import type { ReactNode } from "react";
import "@/styles/tokens.css";
import "@/styles/global.css";
import "@/components/app/app.css";

/**
 * Jua for what the child sees (labels, tabs, numbers), Gowun Dodum for the parent's text.
 * Both are downloaded at build time and served from this site, so the board never asks Google at runtime.
 * Korean glyphs come in many small unicode-range files; none is preloaded, the browser fetches the ones a page uses.
 */
const jua = Jua({ weight: "400", subsets: ["latin"], display: "swap", preload: false, variable: "--font-jua" });
const gowunDodum = Gowun_Dodum({ weight: "400", subsets: ["latin"], display: "swap", preload: false, variable: "--font-gowun" });

export const metadata: Metadata = {
  title: "루틴 보드",
  description: "그림 버튼으로 하루 루틴을 눌러 보는 보드",
  applicationName: "루틴 보드",
  appleWebApp: { capable: true, title: "루틴 보드", statusBarStyle: "default" },
  icons: { icon: "/icons/icon.svg", apple: "/icons/apple-touch-icon.png" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#fbfaf4",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko" className={`${jua.variable} ${gowunDodum.variable}`}>
      <body>{children}</body>
    </html>
  );
}
