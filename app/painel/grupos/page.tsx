import Link from "next/link";
import { redirect } from "next/navigation";
import Shell from "@/components/Shell";
import { usuarioAtual } from "@/components/Topo";
import { supabaseServidor } from "@/lib/supabase/server";
import NovoGrupo from "@/components/grupo/NovoGrupo";

export const metadata = { title: "Meus grupos" };

export default async function Grupos() {
  const u = await usuarioAtual();
  if (!u) redirect("/entrar?volta=/painel/grupos");
  const sb = await supabaseServidor();
  const { data: grupos } = await sb.from("grupos").select("id,nome,dono").order("criado", { ascending: false });
  const { data: jg } = await sb.from("grupo_jogadores").select("grupo_id");
  const qtd = (id: string) => (jg ?? []).filter((x) => x.grupo_id === id).length;
  return (
    <Shell>
      <div className="max-w-3xl">
        <Link href="/painel" className="text-sm text-azt">← Meus torneios</Link>
        <h1 className="mt-2 text-4xl">Grupos</h1>
        <p className="text-mut">Um grupo é a turma que joga junto (ex.: Grita e Reza). Cadastre os jogadores uma vez e monte duplas ou trios a cada torneio interno.</p>
        {!u.conta?.bloqueado && <NovoGrupo />}
        <div className="mt-4 grid gap-3">
          {(grupos ?? []).length === 0 && <p className="text-mut">Nenhum grupo ainda.</p>}
          {(grupos ?? []).map((g) => (
            <Link key={g.id} href={`/painel/grupos/${g.id}`} className="cartao grid gap-1 hover:outline-2 hover:outline-azt">
              <h3 className="text-2xl [overflow-wrap:anywhere]">{g.nome}</h3>
              <span className="text-sm text-mut">{qtd(g.id)} jogadores{g.dono !== u.id ? " · você participa" : ""}</span>
            </Link>
          ))}
        </div>
      </div>
    </Shell>
  );
}
