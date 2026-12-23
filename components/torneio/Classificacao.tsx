import type { Config, Equipe, Jogo, Linha } from "@/lib/motor";
import { ROTULO_CRITERIO, ranking, tabela, vidasMax, CRITERIOS_PADRAO } from "@/lib/motor";
import { nomeEquipe } from "@/lib/dados";
import { bolas } from "./CartaoJogo";

const sg = (s: { gp: number; gc: number }) => {
  const d = s.gp - s.gc;
  return d > 0 ? "+" + d : d;
};

function Liga({ l, q, equipes, pv }: { l: Linha[]; q: number; equipes: Equipe[]; pv?: boolean }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full tabular-nums">
        <thead><tr className="text-sm text-mut">{["Pos.", "Equipe", "Pts", "J", "V", "E", "D", ...(pv ? ["PV"] : []), "Pró", "Contra", "Saldo"].map((h, i) => <th key={h} className={`border-b border-lin px-2 py-2.5 ${i === 1 ? "text-left" : "text-right"} ${h === "Pró" || h === "Contra" ? "max-sm:hidden" : ""}`}>{h}</th>)}</tr></thead>
        <tbody>
          {l.map((s, i) => (
            <tr key={s.id} className={s.fora ? "opacity-50" : ""}>
              <td className={`border-b border-lin px-2 py-2.5 text-right ${i < q ? "bg-nv font-bold text-white" : ""}`}>{i + 1}</td>
              <td className="border-b border-lin px-2 py-2.5 text-left font-semibold [overflow-wrap:anywhere]">{nomeEquipe(equipes, s.id)}{s.fora ? " (desistiu)" : ""}</td>
              <td className="border-b border-lin px-2 py-2.5 text-right font-bold">{s.pts}</td>
              {[s.j, s.v, s.e, s.d, ...(pv ? [s.pv] : [])].map((x, k) => <td key={k} className="border-b border-lin px-2 py-2.5 text-right">{x}</td>)}
              <td className="border-b border-lin px-2 py-2.5 text-right max-sm:hidden">{s.gp}</td>
              <td className="border-b border-lin px-2 py-2.5 text-right max-sm:hidden">{s.gc}</td>
              <td className="border-b border-lin px-2 py-2.5 text-right">{sg(s)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Classificacao({ c, equipes, jogos }: { c: Config; equipes: Equipe[]; jogos: Jogo[] }) {
  const pv = !!c.partidas?.length;
  const ordem = (c.criterios?.length ? c.criterios : CRITERIOS_PADRAO).map((k) => ROTULO_CRITERIO[k].toLowerCase()).join(", ");
  const nota = <p className="mt-3 text-sm text-mut">Classificação e desempate, nesta ordem: {ordem}.{pv ? " PV = partidas vencidas." : ""}</p>;
  if (c.formato === "liga") return <><h2 className="mb-2 text-3xl">Classificação</h2><Liga l={tabela(c, equipes, jogos)} q={1} equipes={equipes} pv={pv} />{nota}</>;
  if (c.formato === "grupos") {
    if (!jogos.length) return <><h2 className="text-3xl">Classificação</h2><div className="cartao mt-3 p-6">Os grupos aparecem aqui depois do sorteio.</div></>;
    return (
      <>
        {Array.from({ length: c.grupos }, (_, g) => (
          <div key={g} className="mb-6">
            <h2 className="mb-2 text-3xl">Grupo {"ABCDEFGHIJKLMNOP"[g]}</h2>
            <Liga l={tabela(c, equipes, jogos, g)} q={c.classif} equipes={equipes} pv={pv} />
          </div>
        ))}
        <>{nota}<p className="text-sm text-mut">Posições em azul-escuro se classificam.</p></>
      </>
    );
  }
  const mx = vidasMax(c);
  const r = ranking(c, equipes, jogos);
  return (
    <>
      <h2 className="mb-2 text-3xl">Classificação</h2>
      <div className="overflow-x-auto">
        <table className="w-full tabular-nums">
          <thead><tr className="text-sm text-mut">{["Pos.", "Equipe", mx > 1 ? "Vidas" : "Situação", "J", "V", "D", "Pró", "Contra", "Saldo"].map((h, i) => <th key={h} className={`border-b border-lin px-2 py-2.5 ${i === 1 ? "text-left" : "text-right"} ${h === "Pró" || h === "Contra" ? "max-sm:hidden" : ""}`}>{h}</th>)}</tr></thead>
          <tbody>
            {r.map((s, i) => (
              <tr key={s.id} className={s.vd ? "" : "opacity-50"}>
                <td className="border-b border-lin px-2 py-2.5 text-right">{i + 1}</td>
                <td className="border-b border-lin px-2 py-2.5 text-left font-semibold [overflow-wrap:anywhere]">{nomeEquipe(equipes, s.id)}{s.fora ? " (desistiu)" : ""}</td>
                <td className="border-b border-lin px-2 py-2.5 text-right">{mx > 1 ? bolas(s.vd, mx) : s.vd ? "Na disputa" : "Fora"}</td>
                {[s.j, s.v, s.d].map((x, k) => <td key={k} className="border-b border-lin px-2 py-2.5 text-right">{x}</td>)}
                <td className="border-b border-lin px-2 py-2.5 text-right max-sm:hidden">{s.gp}</td>
                <td className="border-b border-lin px-2 py-2.5 text-right max-sm:hidden">{s.gc}</td>
                <td className="border-b border-lin px-2 py-2.5 text-right">{sg(s)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
