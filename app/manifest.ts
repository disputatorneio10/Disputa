import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Disputa, torneios esportivos",
    short_name: "Disputa",
    description: "Organize e acompanhe torneios, jogos e placares.",
    start_url: "/painel",
    scope: "/",
    display: "standalone",
    background_color: "#0e1430",
    theme_color: "#0e1430",
    lang: "pt-BR",
    icons: [
      { src: "/img/icone-192.png", sizes: "192x192", type: "image/png" },
      { src: "/img/icone-512.png", sizes: "512x512", type: "image/png" },
      { src: "/img/icone-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
