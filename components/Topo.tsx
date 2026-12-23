import Link from "next/link";
import { supabaseServidor } from "@/lib/supabase/server";

export async function usuarioAtual() {
  const sb = await supabaseServidor();
  const { data } = await sb.auth.getUser();
  if (!data.user) return null;
  const { data: conta } = await sb.from("contas").select("id,email,nome,plano,admin,bloqueado").eq("id", data.user.id).maybeSingle();
  return { id: data.user.id, email: data.user.email ?? "", conta };
}

export default async function Topo() {
  const u = await usuarioAtual().catch(() => null);
  return (
    <header className="no-print bg-nv text-white">
      <div className="mx-auto flex min-h-14 max-w-6xl items-center justify-between gap-3 px-4">
        <Link href="/" className="flex items-center gap-2" aria-label="Disputa, início">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/img/taca.webp" alt="" height={34} width={34} className="h-8 w-auto" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/img/nome.webp" alt="Disputa" height={24} className="h-6 w-auto" />
        </Link>
        <nav className="flex flex-wrap items-center justify-end gap-2 text-sm">
          {u ? (
            <>
              <span className="hidden max-w-[34vw] truncate sm:inline">{u.conta?.nome || u.email}</span>
              <Link href="/painel" className="btn !min-h-10 border-white/50 !bg-transparent !text-white">Meus torneios</Link>
              {u.conta?.admin && <Link href="/admin" className="btn !min-h-10 border-white/50 !bg-transparent !text-white">Admin</Link>}
              <form action="/auth/sair" method="post">
                <button className="btn !min-h-10 border-white/50 !bg-transparent !text-white">Sair</button>
              </form>
            </>
          ) : (
            <Link href="/entrar" className="btn btn-y !min-h-10">Entrar</Link>
          )}
        </nav>
      </div>
    </header>
  );
}
