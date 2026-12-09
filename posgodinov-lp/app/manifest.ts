import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Godinov POS",
    short_name: "Godinov POS",
    description:
      "Aplikasi kasir (POS) Android offline-first, dual-stock otomatis, stock opname mobile, dan QR menu meja untuk kafe, resto, & retail Indonesia.",
    start_url: "/",
    display: "standalone",
    background_color: "#FFFFFF",
    theme_color: "#004AC6",
    lang: "id",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
      {
        src: "/apple-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  };
}
