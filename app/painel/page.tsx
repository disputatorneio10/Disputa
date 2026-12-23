import Link from "next/link";
import { redirect } from "next/navigation";
import Topo, { usuarioAtual } from "@/components/Topo";
import { supabaseServidor } from "@/lib/supabase/server";
import { ESPORTES, FORMATOS, periodo } from "@/lib/util";
import type { Formato } from "@/lib/motor";

export const metadata = { title: "Meus torneios" };

export default async function Painel() {
  const u = await usuarioAtual();
  if (!u) redirect("/entrar?volta=/painel");
  const sb = await supabaseServidor();
  const [{ data: torneios }, { data: plano }, { data: apoio }, { data: meusGrupos }] = await Promise.all([
    sb.from("torneios").select("id,slug,nome,esporte,formato,ini,fim,publico,dono,grupo_id").order("criado", { ascending: false }),
    sb.from("planos").select("*").eq("id", u.conta?.plano ?? "gratis").maybeSingle(),
    sb.from("membros").select("papel,torneio_id").eq("user_id", u.id),
    sb.from("grupos").select("id"),
  ]);
  const meus = (torneios ?? []).filter((t) => t.dono === u.id);
  const ajudo = (torneios ?? []).filter((t) => t.dono !== u.id && ((apoio ?? []).some((m) => m.torneio_id === t.id) || (t.grupo_id && (meusGrupos ?? []).some((g) => g.id === t.grupo_id))));
  const cheio = plano && meus.length >= plano.max_torneios;
  const Lista = ({ l }: { l: typeof meus }) => (
    <div className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(min(100%,330px),1fr))] gap-3">
      {l.map((t) => (
        <Link key={t.id} href={`/t/${t.slug}`} className="cartao grid gap-1 hover:outline-2 hover:outline-azt">
          <h3 className="text-2xl [overflow-wrap:anywhere]">{t.nome}</h3>
          <span className="text-sm text-mut">{ESPORTES[t.esporte]?.nome ?? "Esporte"} · {FORMATOS[t.formato as Formato]?.nome}</span>
          <span className="text-sm text-mut">{periodo(t.ini, t.fim)}</span>
          <span><span className="tag">{t.publico ? "Link ativo" : "Privado"}</span></span>
        </Link>
      ))}
    </div>
  );
  return (
    <>
      <Topo />
      <main className="mx-auto max-w-6xl px-4 py-8">
        {u.conta?.bloqueado && <p className="mb-4 rounded-lg bg-am p-3 font-semibold">Sua conta foi bloqueada pela administração. Você ainda pode ver seus torneios, mas não criar nem alterar.</p>}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-4xl">Meus torneios</h1>
            {plano && <p className="text-sm text-mut">Plano {plano.nome}: {meus.length} de {plano.max_torneios > 9999 ? "∞" : plano.max_torneios} torneios, até {plano.max_equipes} equipes cada.</p>}
          </div>
          <span className="flex flex-wrap items-center gap-2">
            <Link href="/painel/grupos" className="btn">Grupos</Link>
            {cheio ? <span className="text-sm font-semibold text-co">Limite do plano atingido</span> : !u.conta?.bloqueado && <Link href="/painel/novo" className="btn btn-p">Novo torneio</Link>}
          </span>
        </div>
        {meus.length === 0 ? (
          <div className="cartao mt-6 grid justify-items-start gap-3 p-6"><p>Você ainda não criou nenhum torneio.</p>{!u.conta?.bloqueado && <Link href="/painel/novo" className="btn btn-p">Criar meu primeiro torneio</Link>}</div>
        ) : <Lista l={meus} />}
        {ajudo.length > 0 && (<><h2 className="mt-10 text-3xl">Torneios em que participo ou ajudo</h2><Lista l={ajudo} /></>)}
      </main>
    </>
  );
}
