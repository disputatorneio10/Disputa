"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const itens = [
  { href: "/painel", rotulo: "Início", icone: "M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10", exato: true },
  { href: "/painel/novo", rotulo: "Novo torneio", icone: "M12 5v14M5 12h14" },
  { href: "/painel/grupos", rotulo: "Grupos", icone: "M16 20v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.5 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM21 20v-1a4 4 0 0 0-3-3.9M16 4.2a3.5 3.5 0 0 1 0 6.6" },
  { href: "/painel/conta", rotulo: "Minha conta", icone: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" },
];

export default function NavLateral({ admin }: { admin: boolean }) {
  const p = usePathname();
  const lista = admin ? [...itens, { href: "/admin", rotulo: "Administração", icone: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" }] : itens;
  return (
    <nav aria-label="Menu principal" className="flex gap-1 overflow-x-auto px-3 pb-3 md:grid md:gap-1 md:overflow-visible md:px-3 md:pb-0">
      {lista.map((i) => {
        const ativo = i.exato ? p === i.href : p === i.href || p.startsWith(i.href + "/");
        return (
          <Link key={i.href} href={i.href} aria-current={ativo ? "page" : undefined}
            className={`flex shrink-0 items-center gap-3 rounded-lg px-3 py-2 text-[15px] font-semibold transition md:py-2.5 ${ativo ? "bg-white text-nv" : "text-white/80 hover:bg-white/10 hover:text-white"}`}>
            <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5 shrink-0 fill-none stroke-current stroke-[1.8]" strokeLinecap="round" strokeLinejoin="round"><path d={i.icone} /></svg>{i.rotulo}
          </Link>
        );
      })}
    </nav>
  );
}
