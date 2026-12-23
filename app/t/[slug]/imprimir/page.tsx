import { notFound } from "next/navigation";
import { supabaseServidor } from "@/lib/supabase/server";
import { carregarDados, configDe, nomeEquipe } from "@/lib/dados";
import { nomeRodada, ultimaRodada } from "@/lib/motor";
import { ESPORTES, FORMATOS, periodo } from "@/lib/util";
import Chave from "@/components/torneio/Chave";
import BotaoImprimir from "./BotaoImprimir";

export const metadata = { title: "Imprimir" };

export default async function Imprimir({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const dados = await carregarDados(await supabaseServidor(), { slug });
  if (!dados) notFound();
  const { torneio: t, equipes, jogos } = dados;
  const c = configDe(t);
  const esp = ESPORTES[t.esporte] ?? ESPORTES.outro;
  const u = ultimaRodada(jogos);
  return (
    <main className="mx-auto max-w-4xl p-6">
      <div className="no-print mb-4 flex gap-2"><BotaoImprimir /></div>
      <h1 className="text-4xl">{t.nome}</h1>
      <p className="text-mut">{esp.nome} · {FORMATOS[c.formato].nome} · {periodo(t.ini, t.fim)}{t.local ? ` · ${t.local}` : ""}</p>
      {c.formato !== "liga" && jogos.some((j) => j.fase === "e") && (
        <section className="mt-6"><h2 className="mb-2 text-3xl">Chave</h2><Chave c={c} equipes={equipes} jogos={jogos} /></section>
      )}
      <section className="mt-8">
        <h2 className="mb-2 text-3xl">Súmulas</h2>
        {jogos.length === 0 && <p className="text-mut">As súmulas aparecem depois do sorteio.</p>}
        {Array.from({ length: u }, (_, i) => i + 1).map((r) => (
          <div key={r} className="mb-6">
            <h3 className="mb-2 text-2xl">{nomeRodada(c, jogos, r)}</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              {jogos.filter((j) => j.rodada === r && j.b).map((j) => (
                <div key={j.id} className="quebra rounded-lg border-2 border-nv p-3">
                  <p className="text-sm text-mut">Jogo {j.n} · {[j.data && new Date(j.data + "T12:00:00").toLocaleDateString("pt-BR"), j.hora, j.local, j.quadra].filter(Boolean).join(" · ") || "Data e local a definir"}</p>
                  {(["a", "b"] as const).map((l) => (
                    <div key={l} className="mt-2 flex items-center justify-between gap-3 border-b border-lin pb-1.5">
                      <span className="font-semibold">{nomeEquipe(equipes, j[l])}</span>
                      <span className="inline-block h-9 w-16 rounded border-2 border-nv text-center text-xl">{(l === "a" ? j.sa : j.sb) ?? ""}</span>
                    </div>
                  ))}
                  <p className="mt-3 text-sm text-mut">Assinatura do mesário: ____________________</p>
                </div>
              ))}
              {jogos.filter((j) => j.rodada === r && !j.b).map((j) => <div key={j.id} className="rounded-lg border border-lin p-3 text-sm">{c.formato === "suico" ? "Chapéu" : "Folga"}: <b>{nomeEquipe(equipes, j.a)}</b></div>)}
            </div>
          </div>
        ))}
      </section>
    </main>
  );
}
