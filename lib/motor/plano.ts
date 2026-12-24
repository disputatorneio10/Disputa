import type { Jogo } from "./tipos";
import { par, perdedor, vencedor } from "./index";

/** de onde vem cada lado de um jogo da chave */
type Ref = { t: "time"; slot: number; lado: 0 | 1 } | { t: "venc" | "perd"; cod: string };
export interface No {
  cod: string;
  chave: "G" | "P";
  /** coluna (rodada da chave) começando em 0 */
  col: number;
  /** posição do jogo dentro da rodada */
  s: number;
  a: Ref;
  b: Ref;
  /** jogos de onde saem os vencedores que chegam aqui (para os traços) */
  feed: string[];
}

const NOME_WB: Record<number, string> = { 1: "F", 2: "S", 4: "Q", 8: "O" };

/**
 * Os perdedores que caem da chave de cima entram "cruzados" (o perdedor de Q1 enfrenta o vencedor de L4, e assim por diante)
 * para evitar que quem acabou de se enfrentar jogue de novo logo em seguida.
 * Desenho fixo da eliminação dupla para S jogos na 1ª rodada (S = 2, 4, 8, 16, 32…):
 * chave dos vencedores (J, Q, S, F) e chave dos perdedores (L1, L2…), como numa chave de campeonato.
 */
export function planoDupla(S: number): { g: No[]; p: No[]; ultimo: string; final: string } {
  const m = Math.log2(S) + 1;
  const g: No[][] = [];
  const p: No[][] = [];
  let seq = 0;
  const W: No[] = [];
  for (let s = 0; s < S; s++) W.push({ cod: `J${s + 1}`, chave: "G", col: 0, s, a: { t: "time", slot: s, lado: 0 }, b: { t: "time", slot: s, lado: 1 }, feed: [] });
  g.push(W);
  for (let k = 2; k <= m; k++) {
    const prev = g[k - 2];
    const n = prev.length / 2;
    const pref = NOME_WB[n] ?? `R${k}-`;
    const row: No[] = [];
    for (let s = 0; s < n; s++) {
      const x = prev[2 * s].cod;
      const y = prev[2 * s + 1].cod;
      row.push({ cod: `${pref}${s + 1}`, chave: "G", col: k - 1, s, a: { t: "venc", cod: x }, b: { t: "venc", cod: y }, feed: [x, y] });
    }
    g.push(row);
  }
  for (let l = 1; l <= 2 * m - 2; l++) {
    const row: No[] = [];
    if (l === 1) {
      for (let s = 0; s < S / 2; s++) {
        const x = g[0][2 * s].cod;
        const y = g[0][2 * s + 1].cod;
        row.push({ cod: `L${++seq}`, chave: "P", col: 0, s, a: { t: "perd", cod: x }, b: { t: "perd", cod: y }, feed: [] });
      }
    } else if (l % 2 === 0) {
      const a = p[l - 2];
      const w = g[l / 2];
      for (let s = 0; s < a.length; s++) row.push({ cod: `L${++seq}`, chave: "P", col: l - 1, s, a: { t: "perd", cod: w[a.length - 1 - s].cod }, b: { t: "venc", cod: a[s].cod }, feed: [a[s].cod] });
    } else {
      const a = p[l - 2];
      for (let s = 0; s < a.length; s += 2) row.push({ cod: `L${++seq}`, chave: "P", col: l - 1, s: s / 2, a: { t: "venc", cod: a[s].cod }, b: { t: "venc", cod: a[s + 1].cod }, feed: [a[s].cod, a[s + 1].cod] });
    }
    p.push(row);
  }
  return { g: g.flat(), p: p.flat(), ultimo: p[p.length - 1][0].cod, final: g[m - 1][0].cod };
}

interface Parte { id?: string; texto: string; folga?: boolean }
export interface NoRes { no: No; a: Parte; b: Parte; jogo?: Jogo; w?: string | null; l?: string | null }

/** preenche o desenho com as equipes e os resultados que já existem */
export function resolverDupla(S: number, jogos: Jogo[], nome: (id: string) => string): { nos: NoRes[]; res: Record<string, { w?: string | null; l?: string | null }>; plano: ReturnType<typeof planoDupla> } {
  const plano = planoDupla(S);
  const js = jogos.filter((j) => j.fase === "e");
  const r1 = [...js].filter((j) => j.rodada === 1 && j.chave === "G").sort((x, y) => x.n - y.n);
  const res: Record<string, { w?: string | null; l?: string | null }> = {};
  const saida = (r: Ref): string | null | undefined => {
    if (r.t === "time") {
      const j = r1[r.slot];
      return j ? (r.lado === 0 ? j.a : j.b) : undefined;
    }
    return res[r.cod]?.[r.t === "venc" ? "w" : "l"];
  };
  const parte = (r: Ref): Parte => {
    const v = saida(r);
    if (typeof v === "string") return { id: v, texto: nome(v) };
    if (v === null) return { texto: "Folga", folga: true };
    return { texto: r.t === "time" ? "Sorteio" : `${r.t === "venc" ? "Vencedor" : "Perdedor"} ${r.cod}` };
  };
  const nos: NoRes[] = [];
  for (const no of [...plano.g, ...plano.p]) {
    const a = parte(no.a);
    const b = parte(no.b);
    const x: NoRes = { no, a, b };
    if (a.id && b.id) {
      const j = no.col === 0 && no.chave === "G" ? r1[no.s] : js.find((q) => q.chave === no.chave && !!q.b && par(q.a, q.b) === par(a.id!, b.id!));
      if (j) {
        x.jogo = j;
        if (j.venc) { x.w = vencedor(j); x.l = perdedor(j); }
      }
    } else if ((a.folga || b.folga) && (a.id || b.id)) {
      x.w = a.id ?? b.id;
      x.l = null;
    } else if (a.folga && b.folga) {
      x.w = null;
      x.l = null;
    }
    res[no.cod] = { w: x.w, l: x.l };
    nos.push(x);
  }
  return { nos, res, plano };
}
