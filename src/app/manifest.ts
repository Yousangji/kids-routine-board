import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "루틴 보드",
    short_name: "루틴 보드",
    description: "그림 버튼으로 하루 루틴을 눌러 보는 보드",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "landscape",
    lang: "ko",
    background_color: "#fbfaf4",
    theme_color: "#fbfaf4",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
