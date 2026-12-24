import type { Metadata, Viewport } from "next";
import "./globals.css";
import RegistrarSW from "@/components/RegistrarSW";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
  title: { default: "Disputa, sistema de torneios esportivos", template: "%s · Disputa" },
  description: "Organize torneios de bocha, futsal, futebol e outros: sorteio, roleta, duas vidas, suíço, chave, datas, locais e placares ao vivo.",
  openGraph: { title: "Disputa", description: "Sistema de torneios esportivos", images: ["/img/compartilhar.jpg"], type: "website" },
};
export const viewport: Viewport = { themeColor: "#0e1430", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="min-h-screen antialiased">{children}<RegistrarSW /></body>
    </html>
  );
}
