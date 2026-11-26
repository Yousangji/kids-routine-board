import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@/styles/tokens.css";
import "@/styles/global.css";
import "@/components/app/app.css";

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
  themeColor: "#fbf1d4",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
