import Link from "next/link";
import { usuarioAtual } from "@/components/Topo";
import NavLateral from "@/components/NavLateral";

/** Moldura da área logada: menu lateral no computador, barra rolável no celular. */
export default async function Shell({ children }: { children: React.ReactNode }) {
  const u = await usuarioAtual().catch(() => null);
  const nome = u?.conta?.nome || u?.email || "";
  return (
    <div className="min-h-screen bg-[#f6f8fc] md:grid md:grid-cols-[250px_1fr]">
      <aside className="no-print bg-nv text-white md:sticky md:top-0 md:flex md:h-screen md:flex-col">
        <div className="flex items-center justify-between gap-3 px-4 py-3 md:px-5 md:py-5">
          <Link href="/painel" className="flex items-center gap-2" aria-label="Disputa, início">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/img/taca.webp" alt="" height={34} width={34} className="h-8 w-auto" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/img/nome.webp" alt="Disputa" height={24} className="h-6 w-auto" />
          </Link>
          <form action="/auth/sair" method="post" className="md:hidden"><button className="rounded-lg border border-white/40 px-3 py-1.5 text-sm font-semibold">Sair</button></form>
        </div>
        <NavLateral admin={!!u?.conta?.admin} />
        <div className="mt-auto hidden border-t border-white/10 p-4 md:block">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-az text-lg font-bold text-nv" aria-hidden>{nome.slice(0, 1).toUpperCase()}</span>
            <span className="min-w-0 text-sm"><b className="block truncate">{u?.conta?.nome || "Minha conta"}</b><span className="block truncate text-white/60">{u?.email}</span></span>
          </div>
          <form action="/auth/sair" method="post" className="mt-3"><button className="w-full rounded-lg border border-white/30 py-2 text-sm font-semibold hover:bg-white/10">Sair</button></form>
        </div>
      </aside>
      <main className="min-w-0 px-4 py-6 md:px-10 md:py-8">{children}</main>
    </div>
  );
}
