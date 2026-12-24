import type { ReactNode } from "react";
import type { Config, Equipe, Jogo } from "@/lib/motor";
import { campeaoEliminatorio, nomeRodada, vidas, vidasMax } from "@/lib/motor";
import { nomeEquipe } from "@/lib/dados";
import CartaoJogo from "./CartaoJogo";
import ChaveDuplaFixa from "./ChaveDuplaFixa";

/** vitórias e derrotas de cada equipe antes da rodada `r` (o chapéu conta como vitória) */
function campanha(jogos: Jogo[], r: number) {
  const o: Record<string, { v: number; d: number }> = {};
  const get = (id: string) => (o[id] ||= { v: 0, d: 0 });
  for (const j of jogos) {
    if (j.fase !== "e" || j.chave === "3" || j.rodada >= r) continue;
    if (!j.b) get(j.a).v++;
    else if (j.venc === "a" || j.venc === "b") {
      get(j.venc === "a" ? j.a : j.b).v++;
      get(j.venc === "a" ? j.b : j.a).d++;
    }
  }
  return o;
}

function Faixa({ children, cor }: { children: ReactNode; cor: "nv" | "azt" | "co" }) {
  const fundo = cor === "nv" ? "bg-nv" : cor === "azt" ? "bg-azt" : "bg-co";
  return <h3 className={`${fundo} rounded-t-lg px-3 py-1 text-center text-xl tracking-wide text-am uppercase`}>{children}</h3>;
}

function Vazio({ c }: { c: Config }) {
  return (
    <>
      <h2 className="text-3xl">Chave</h2>
      <div className="cartao mt-3 grid gap-3 p-6"><p>A chave aparece aqui depois do sorteio{c.formato === "grupos" ? " do mata-mata" : ""}.</p></div>
    </>
  );
}

function CampeaoBox({ nome }: { nome: string }) {
  return (
    <div className="rounded-xl border-2 border-am bg-white p-4 text-center">
      <div className="titulo text-lg tracking-widest text-lr uppercase">Campeã</div>
      <div className="titulo text-4xl">{nome}</div>
    </div>
  );
}

/* Suíço e sorteio por vidas: cada rodada separada pelo número de derrotas, como nas chaves de CS e LoL */
function ChaveSuica({ c, equipes, jogos, onJogo }: { c: Config; equipes: Equipe[]; jogos: Jogo[]; onJogo?: (j: Jogo) => void }) {
  const js = jogos.filter((j) => j.fase === "e" && j.chave !== "3");
  const rs = [...new Set(js.map((j) => j.rodada))].sort((a, b) => a - b);
  const campea = campeaoEliminatorio(c, equipes, jogos);
  const vd = vidas(c, equipes, jogos);
  const fora = equipes.filter((e) => (vd[e.id] ?? 0) <= 0 && !campea);
  const sf = c.formato === "suico";
  return (
    <div className="overflow-x-auto pb-3" tabIndex={0} aria-label="Chave do torneio">
      <div className="flex items-stretch gap-4">
        {rs.map((r) => {
          const camp = campanha(jogos, r);
          const l = js.filter((j) => j.rodada === r);
          const perdas = [...new Set(l.map((j) => camp[j.a]?.d ?? 0))].sort((a, b) => a - b);
          return (
            <section key={r} className="flex w-[240px] flex-none flex-col gap-3">
              <h3 className="text-2xl">{nomeRodada(c, jogos, r)}</h3>
              {perdas.map((d) => {
                const g = l.filter((j) => (camp[j.a]?.d ?? 0) === d);
                const vit = new Set(g.flatMap((j) => [camp[j.a]?.v ?? 0, ...(j.b ? [camp[j.b]?.v ?? 0] : [])]));
                const titulo = vit.size === 1 ? `${[...vit][0]}-${d}` : d === 0 ? "Sem derrotas" : d === 1 ? "1 derrota" : `${d} derrotas`;
                return (
                  <div key={d} className="overflow-hidden rounded-lg border-2 border-nv">
                    <Faixa cor="nv">{titulo}</Faixa>
                    <div className="grid gap-2 bg-white p-2">
                      {g.map((j) => (
                        <CartaoJogo key={j.id} jogo={j} equipes={equipes} vd={vd} mx={vidasMax(c)} suico={sf} mini onClick={onJogo ? () => onJogo(j) : undefined} />
                      ))}
                    </div>
                  </div>
                );
              })}
            </section>
          );
        })}
        {(fora.length > 0 || campea) && (
          <section className="flex w-[240px] flex-none flex-col gap-3">
            <h3 className="text-2xl">{campea ? "Resultado" : "Eliminadas"}</h3>
            {campea && <CampeaoBox nome={nomeEquipe(equipes, campea)} />}
            {fora.length > 0 && (
              <div className="overflow-hidden rounded-lg border-2 border-co">
                <Faixa cor="co">Eliminadas</Faixa>
                <ul className="grid gap-1 bg-white p-3 text-[17px] font-semibold text-mut">
                  {fora.map((e) => <li key={e.id}>{e.nome}</li>)}
                </ul>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

/* Eliminação dupla: chave dos vencedores, chave dos perdedores e finalíssima */
function ChaveDupla({ c, equipes, jogos, onJogo }: { c: Config; equipes: Equipe[]; jogos: Jogo[]; onJogo?: (j: Jogo) => void }) {
  const js = jogos.filter((j) => j.fase === "e");
  const campea = campeaoEliminatorio(c, equipes, jogos);
  const vd = vidas(c, equipes, jogos);
  const cards = (l: Jogo[]) => l.map((j) => <CartaoJogo key={j.id} jogo={j} equipes={equipes} vd={vd} mx={2} suico={false} mini onClick={onJogo ? () => onJogo(j) : undefined} />);
  const banda = (ch: "G" | "P", titulo: string, cor: "azt" | "co") => {
    const l = js.filter((j) => j.chave === ch);
    const rs = [...new Set(l.map((j) => j.rodada))].sort((a, b) => a - b);
    return (
      <section className={`overflow-hidden rounded-xl border-2 ${cor === "azt" ? "border-azt" : "border-co"}`}>
        <Faixa cor={cor}>{titulo}</Faixa>
        <div className="overflow-x-auto bg-white p-3" tabIndex={0} aria-label={titulo}>
          {rs.length ? (
            <div className="flex items-stretch gap-4">
              {rs.map((r) => (
                <div key={r} className="flex w-[236px] flex-none flex-col gap-2.5">
                  <b className={`titulo text-lg ${cor === "azt" ? "text-azt" : "text-co"}`}>Rodada {r}</b>
                  <div className="flex flex-1 flex-col justify-around gap-2.5">{cards(l.filter((j) => j.rodada === r))}</div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-mut">{ch === "G" ? "Os jogos dos vencedores aparecem aqui." : "Quem perder o primeiro jogo cai para esta chave."}</p>
          )}
        </div>
      </section>
    );
  };
  const finais = js.filter((j) => j.chave === "F");
  return (
    <div className="grid gap-4">
      {banda("G", "Chave dos vencedores", "azt")}
      {banda("P", "Chave dos perdedores", "co")}
      <section className="overflow-hidden rounded-xl border-2 border-nv">
        <Faixa cor="nv">Finalíssima</Faixa>
        <div className="grid gap-3 bg-white p-3 md:grid-cols-2">
          {finais.length ? (
            finais.map((j) => (
              <div key={j.id} className="grid gap-1">
                <b className="titulo text-lg">{nomeRodada(c, jogos, j.rodada)}</b>
                {cards([j])}
              </div>
            ))
          ) : (
            <p className="text-mut">Vencedor da chave dos vencedores contra o vencedor da chave dos perdedores.</p>
          )}
          {campea && <CampeaoBox nome={nomeEquipe(equipes, campea)} />}
        </div>
      </section>
      <section className="rounded-xl bg-pn p-4 text-[15px]">
        <b className="titulo text-lg">Regras</b>
        <ul className="mt-1 grid gap-1 pl-5 [list-style:disc]">
          {c.chaveFixa && <li>A chave é montada no sorteio da 1ª rodada. Depois cada vencedor segue o caminho marcado: vencedor de um jogo contra o vencedor do jogo vizinho.</li>}
          <li>1ª derrota: a equipe cai para a chave dos perdedores.</li>
          <li>2ª derrota: a equipe está eliminada.</li>
          <li>Se quem veio da chave dos perdedores vencer a finalíssima, há um jogo extra, pois a outra equipe ainda tinha só uma derrota.</li>
        </ul>
      </section>
    </div>
  );
}

export default function Chave({ c, equipes, jogos, onJogo }: { c: Config; equipes: Equipe[]; jogos: Jogo[]; onJogo?: (j: Jogo) => void }) {
  const js = jogos.filter((j) => j.fase === "e");
  if (c.formato === "gp" && c.chaveFixa && !c.reinscricao && (js.length || equipes.filter((e) => !e.fora).length >= 3)) return <ChaveDuplaFixa c={c} equipes={equipes} jogos={jogos} onJogo={onJogo} />;
  if (!js.length) return <Vazio c={c} />;
  if (c.formato === "gp") return <ChaveDupla c={c} equipes={equipes} jogos={jogos} onJogo={onJogo} />;
  if (c.formato === "suico" || c.formato === "sorteio") return <ChaveSuica c={c} equipes={equipes} jogos={jogos} onJogo={onJogo} />;

  const rs = [...new Set(js.map((j) => j.rodada))];
  const cards = (l: Jogo[]) => l.map((j) => <CartaoJogo key={j.id} jogo={j} equipes={equipes} mx={1} suico={false} mini onClick={onJogo ? () => onJogo(j) : undefined} />);
  return (
    <div className="overflow-x-auto pb-3" tabIndex={0} aria-label="Chave do torneio">
      <div className="flex items-stretch gap-4">
        {rs.map((r) => {
          const l = js.filter((j) => j.rodada === r);
          return (
            <section key={r} className="flex w-[236px] flex-none flex-col">
              <h3 className="text-2xl">{nomeRodada(c, jogos, r)}</h3>
              <div className="mt-2 flex flex-1 flex-col justify-around gap-2.5">{cards(l)}</div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
