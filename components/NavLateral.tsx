"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const itens = [
  { href: "/painel", rotulo: "Início", icone: "🏠", exato: true },
  { href: "/painel/novo", rotulo: "Novo torneio", icone: "➕" },
  { href: "/painel/grupos", rotulo: "Grupos", icone: "👥" },
  { href: "/painel/conta", rotulo: "Minha conta", icone: "⚙️" },
];

export default function NavLateral({ admin }: { admin: boolean }) {
  const p = usePathname();
  const lista = admin ? [...itens, { href: "/admin", rotulo: "Administração", icone: "🛡️" }] : itens;
  return (
    <nav aria-label="Menu principal" className="flex gap-1 overflow-x-auto px-3 pb-3 md:grid md:gap-1 md:overflow-visible md:px-3 md:pb-0">
      {lista.map((i) => {
        const ativo = i.exato ? p === i.href : p === i.href || p.startsWith(i.href + "/");
        return (
          <Link key={i.href} href={i.href} aria-current={ativo ? "page" : undefined}
            className={`flex shrink-0 items-center gap-3 rounded-lg px-3 py-2 text-[15px] font-semibold transition md:py-2.5 ${ativo ? "bg-white text-nv" : "text-white/80 hover:bg-white/10 hover:text-white"}`}>
            <span aria-hidden>{i.icone}</span>{i.rotulo}
          </Link>
        );
      })}
    </nav>
  );
}
