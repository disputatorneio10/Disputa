import type { Config, Equipe, Jogo } from "@/lib/motor";
import { campeaoEliminatorio } from "@/lib/motor";
import { resolverDupla, type NoRes } from "@/lib/motor/plano";
import { nomeEquipe } from "@/lib/dados";

const W = 214; // largura do jogo
const H = 54; // altura do jogo
const GAP = 40; // espaço entre as colunas
const U = 76; // altura de cada jogo da 1ª rodada

interface Pos { x: number; cy: number }

function layout(nos: NoRes[], base: (n: NoRes) => number) {
  const pos: Record<string, Pos> = {};
  for (const n of nos) {
    const f = n.no.feed;
    const cy = f.length === 2 ? (pos[f[0]].cy + pos[f[1]].cy) / 2 : f.length === 1 ? pos[f[0]].cy : base(n);
    pos[n.no.cod] = { x: n.no.col * (W + GAP), cy };
  }
  return pos;
}

function Linha({ texto, id, folga, placar, ganhou, vazio }: { texto: string; id?: string; folga?: boolean; placar: number | null; ganhou: boolean; vazio?: boolean }) {
  return (
    <div className={`flex h-[26px] items-center justify-between gap-2 px-2 text-[13px] ${ganhou ? "font-bold" : ""} ${id ? "" : "italic text-mut"} ${folga ? "text-mut" : ""} ${vazio ? "opacity-70" : ""}`}>
      <span className="truncate">{texto}</span>
      {placar !== null && <span className={`min-w-5 rounded px-1 text-center ${ganhou ? "bg-ok text-white" : "bg-lin"}`}>{placar}</span>}
    </div>
  );
}

function Jogo2({ n, x, cy, cor, equipes, onJogo }: { n: NoRes; x: number; cy: number; cor: "nv" | "co"; equipes: Equipe[]; onJogo?: (j: Jogo) => void }) {
  const j = n.jogo;
  const feito = !!j?.venc;
  const abre = !!(j && j.b && onJogo);
  const corpo = (
    <>
      <span className={`grid w-9 flex-none place-items-center text-sm font-bold text-white ${cor === "nv" ? "bg-nv" : "bg-co"}`}>{n.no.cod}</span>
      <span className="grid min-w-0 flex-1 divide-y divide-lin">
        <Linha texto={n.a.texto} id={n.a.id} folga={n.a.folga} placar={feito ? j!.sa : null} ganhou={feito && j!.venc === "a"} />
        <Linha texto={n.b.texto} id={n.b.id} folga={n.b.folga} placar={feito ? j!.sb : null} ganhou={feito && j!.venc === "b"} />
      </span>
    </>
  );
  const cls = `absolute flex overflow-hidden rounded-md border-2 bg-white text-left ${cor === "nv" ? "border-nv" : "border-co"} ${abre ? "cursor-pointer hover:outline-2 hover:outline-am" : ""}`;
  const st = { left: x, top: cy - H / 2, width: W, height: H };
  return abre
    ? <button type="button" className={cls} style={st} onClick={() => onJogo!(j!)} aria-label={`Jogo ${n.no.cod}: ${nomeEquipe(equipes, j!.a)} contra ${j!.b ? nomeEquipe(equipes, j!.b) : ""}`}>{corpo}</button>
    : <div className={cls} style={st}>{corpo}</div>;
}

function Bloco({ titulo, cor, nos, base, equipes, onJogo, rotulos }: { titulo: string; cor: "nv" | "co"; nos: NoRes[]; base: (n: NoRes) => number; equipes: Equipe[]; onJogo?: (j: Jogo) => void; rotulos: string[] }) {
  const pos = layout(nos, base);
  const cols = Math.max(...nos.map((n) => n.no.col)) + 1;
  const w = cols * W + (cols - 1) * GAP;
  const h = Math.max(...Object.values(pos).map((p) => p.cy)) + H / 2 + 8;
  const traco = cor === "nv" ? "#0b2a6f" : "#c0262d";
  return (
    <section className={`overflow-hidden rounded-xl border-2 ${cor === "nv" ? "border-nv" : "border-co"}`}>
      <h3 className={`${cor === "nv" ? "bg-nv" : "bg-co"} px-3 py-1 text-center text-xl tracking-wide text-am uppercase`}>{titulo}</h3>
      <div className="overflow-x-auto bg-white p-3" tabIndex={0} aria-label={titulo}>
        <div className="relative" style={{ width: w, height: h + 22, paddingTop: 22 }}>
          {rotulos.map((r, i) => <b key={i} className={`titulo absolute text-sm ${cor === "nv" ? "text-nv" : "text-co"}`} style={{ left: i * (W + GAP), top: 0, width: W }}>{r}</b>)}
          <svg className="pointer-events-none absolute left-0" style={{ top: 22 }} width={w} height={h} aria-hidden>
            {nos.flatMap((n) => n.no.feed.map((c) => {
              const a = pos[c];
              const b = pos[n.no.cod];
              const xm = a.x + W + GAP / 2;
              return <path key={c + n.no.cod} d={`M${a.x + W} ${a.cy} H${xm} V${b.cy} H${b.x}`} fill="none" stroke={traco} strokeWidth="2" />;
            }))}
          </svg>
          <div className="absolute left-0" style={{ top: 22, width: w, height: h }}>
            {nos.map((n) => <Jogo2 key={n.no.cod} n={n} x={pos[n.no.cod].x} cy={pos[n.no.cod].cy} cor={cor} equipes={equipes} onJogo={onJogo} />)}
          </div>
        </div>
      </div>
    </section>
  );
}

const NOME_RODADA: Record<number, string> = { 1: "Final da chave", 2: "Semifinais", 4: "Quartas de final", 8: "Oitavas de final" };

/* Eliminação dupla com chave fixa: desenho completo desde o início, só a 1ª rodada é sorteada */
export default function ChaveDuplaFixa({ c, equipes, jogos, onJogo }: { c: Config; equipes: Equipe[]; jogos: Jogo[]; onJogo?: (j: Jogo) => void }) {
  const js = jogos.filter((j) => j.fase === "e");
  const r1 = js.filter((j) => j.rodada === 1 && j.chave === "G").length;
  const ativas = equipes.filter((e) => !e.fora).length;
  const S = r1 || 2 ** Math.ceil(Math.log2(Math.max(ativas, 3))) / 2;
  const { nos, res, plano } = resolverDupla(S, jogos, (id) => nomeEquipe(equipes, id));
  const g = nos.filter((n) => n.no.chave === "G");
  const p = nos.filter((n) => n.no.chave === "P");
  const m = Math.log2(S) + 1;
  const rotG = Array.from({ length: m }, (_, k) => (k === 0 ? "1ª rodada" : NOME_RODADA[S / 2 ** k] ?? `Rodada ${k + 1}`));
  const rotP = Array.from({ length: 2 * m - 2 }, (_, i) => `${i + 1}ª rodada`);
  const finais = js.filter((j) => j.chave === "F").sort((x, y) => x.n - y.n);
  const campea = campeaoEliminatorio(c, equipes, jogos);
  const wc = res[plano.final]?.w;
  const lc = res[plano.ultimo]?.w;
  const nome = (id: string | null | undefined, rot: string) => (id ? { id, texto: nomeEquipe(equipes, id) } : { texto: rot });
  const fim = (j: Jogo | undefined, titulo: string, a: ReturnType<typeof nome>, b: ReturnType<typeof nome>): NoRes => ({
    no: { cod: titulo, chave: "G", col: 0, s: 0, a: { t: "venc", cod: plano.final }, b: { t: "venc", cod: plano.ultimo }, feed: [] }, a, b, jogo: j,
  });
  const f1 = fim(finais[0], "FF", finais[0] ? nome(finais[0].a, "") : nome(wc, `Vencedor ${plano.final}`), finais[0]?.b ? nome(finais[0].b, "") : nome(lc, `Vencedor ${plano.ultimo}`));
  return (
    <div className="grid gap-4">
      {!r1 && <p className="rounded-xl bg-pn p-3 text-[15px]">Esta é a chave pronta para {ativas} equipes. Só os jogos da 1ª rodada são sorteados{S * 2 !== ativas ? `; como não fecha ${S * 2}, ${S * 2 - ativas} equipe(s) passam direto (folga) sem perder vida` : ""}. Depois cada vencedor segue o caminho já marcado.</p>}
      <Bloco titulo="Chave dos vencedores" cor="nv" nos={g} base={(n) => n.no.s * U + U / 2} equipes={equipes} onJogo={onJogo} rotulos={rotG} />
      <Bloco titulo="Chave dos perdedores" cor="co" nos={p} base={(n) => n.no.s * 2 * U + U} equipes={equipes} onJogo={onJogo} rotulos={rotP} />
      <section className="overflow-hidden rounded-xl border-2 border-nv">
        <h3 className="bg-nv px-3 py-1 text-center text-xl tracking-wide text-am uppercase">Finalíssima</h3>
        <div className="grid gap-3 bg-white p-3">
          <p className="text-sm text-mut">Vencedor da chave dos vencedores contra o vencedor da chave dos perdedores. Se quem veio de baixo vencer, há um jogo extra, pois o outro time ainda tinha só uma derrota.</p>
          <div className="relative" style={{ height: H + 4 }}>
            <Jogo2 n={f1} x={0} cy={H / 2 + 2} cor="nv" equipes={equipes} onJogo={onJogo} />
            {finais[1] && <Jogo2 n={fim(finais[1], "FF2", nome(finais[1].a, ""), nome(finais[1].b, ""))} x={W + GAP} cy={H / 2 + 2} cor="nv" equipes={equipes} onJogo={onJogo} />}
          </div>
          {campea && (
            <div className="rounded-xl border-2 border-am bg-white p-4 text-center">
              <div className="titulo text-lg tracking-widest text-lr uppercase">Campeã</div>
              <div className="titulo text-4xl">{nomeEquipe(equipes, campea)}</div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
