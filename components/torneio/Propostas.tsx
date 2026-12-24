"use client";
import { useCallback, useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Equipe, Jogo } from "@/lib/motor";
import { nomeEquipe } from "@/lib/dados";

type Prop = { jogo_id: string; equipe_id: string; sa: number; sb: number };

/** Placares que os capitães lançaram e ainda esperam conferência do organizador */
export default function Propostas({ sb, torneioId, jogos, equipes, aviso, recarregar }: {
  sb: SupabaseClient; torneioId: string; jogos: Jogo[]; equipes: Equipe[]; aviso: (m: string) => void; recarregar: () => Promise<void>;
}) {
  const [props, setProps] = useState<Prop[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const carregar = useCallback(async () => {
    const { data } = await sb.from("placar_proposto").select("jogo_id,equipe_id,sa,sb").eq("torneio_id", torneioId);
    setProps((data ?? []) as Prop[]);
  }, [sb, torneioId]);
  useEffect(() => {
    carregar();
    const i = setInterval(() => { if (!document.hidden) carregar(); }, 10000);
    return () => clearInterval(i);
  }, [carregar, jogos]);

  const grupos = [...new Set(props.map((p) => p.jogo_id))]
    .map((id) => ({ jogo: jogos.find((j) => j.id === id), props: props.filter((p) => p.jogo_id === id) }))
    .filter((g): g is { jogo: Jogo; props: Prop[] } => !!g.jogo && !g.jogo.venc)
    .sort((x, y) => x.jogo.n - y.jogo.n);
  if (!grupos.length) return null;

  async function decidir(jogo: string, acao: "aceitar" | "recusar", equipe?: string) {
    setOcupado(true);
    const { error } = await sb.rpc("proposta_decidir", { p_jogo: jogo, p_acao: acao, p_equipe: equipe ?? null });
    setOcupado(false);
    if (error) return aviso(error.message);
    aviso(acao === "aceitar" ? "Placar aceito." : "Placar recusado.");
    await carregar();
    await recarregar();
  }
  return (
    <section className="mb-4 grid gap-2 rounded-xl bg-am/30 p-4" aria-label="Placares para conferir">
      <h2 className="text-2xl">Placares para conferir ({grupos.length})</h2>
      {grupos.map(({ jogo: j, props: ps }) => {
        const dif = ps.length > 1 && (ps[0].sa !== ps[1].sa || ps[0].sb !== ps[1].sb);
        return (
          <div key={j.id} className="rounded-lg bg-white p-3">
            <p className="font-semibold">Jogo {j.n}: {nomeEquipe(equipes, j.a)} x {nomeEquipe(equipes, j.b)}{dif && <span className="tag ml-2 !bg-co !text-white">Não batem</span>}</p>
            {ps.map((p) => (
              <div key={p.equipe_id} className="mt-1 flex flex-wrap items-center justify-between gap-2">
                <span>{nomeEquipe(equipes, p.equipe_id)} lançou <b>{p.sa} x {p.sb}</b></span>
                <button className="btn btn-p" disabled={ocupado} onClick={() => decidir(j.id, "aceitar", p.equipe_id)}>Aceitar este</button>
              </div>
            ))}
            <button className="mt-2 text-sm text-co underline" disabled={ocupado} onClick={() => decidir(j.id, "recusar")}>Recusar e apagar os lançamentos</button>
          </div>
        );
      })}
    </section>
  );
}
