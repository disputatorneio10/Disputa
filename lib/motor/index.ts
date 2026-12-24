import { CRITERIOS_PADRAO } from "./tipos";
import type { Chave, Config, Criterio, Equipe, Jogo, JogoNovo, Linha, Partida, Proxima } from "./tipos";
export * from "./tipos";

/* Regras dos torneios: funções puras, sem tela e sem banco. */

export const embaralhar = <T,>(a: T[]): T[] => {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const k = Math.floor(Math.random() * (i + 1));
    [r[i], r[k]] = [r[k], r[i]];
  }
  return r;
};

const ordenar = (jogos: Jogo[]) => [...jogos].sort((x, y) => x.n - y.n);
export const vidasMax = (c: Config) =>
  c.formato === "sorteio" ? c.vidas || 2 : c.formato === "gp" || c.formato === "suico" ? 2 : 1;
export const perdedor = (j: Jogo) => (j.venc === "a" ? j.b : j.venc === "b" ? j.a : null);
export const vencedor = (j: Jogo) => (!j.b ? j.a : j.venc === "a" ? j.a : j.venc === "b" ? j.b : null);
const feito = (j: Jogo) => !j.b || !!j.venc;
export const ultimaRodada = (jogos: Jogo[]) => jogos.reduce((m, j) => Math.max(m, j.rodada), 0);
export const par = (x: string, y: string) => [x, y].sort().join("|");

/** vidas restantes: contam só jogos eliminatórios já decididos */
export function vidas(c: Config, equipes: Equipe[], jogos: Jogo[]) {
  const o: Record<string, number> = {};
  const volta: Record<string, number> = {};
  equipes.forEach((e) => {
    o[e.id] = e.fora ? 0 : vidasMax(c);
    volta[e.id] = e.reentrada ?? 0;
  });
  for (const j of jogos) {
    const p = perdedor(j);
    if (j.fase === "e" && j.chave !== "3" && j.b && p && o[p] > 0 && j.rodada >= volta[p]) o[p]--;
  }
  return o;
}

/** reinscrição: equipes eliminadas que ainda podem pagar e voltar na próxima rodada a sortear */
export function reinscricao(c: Config, equipes: Equipe[], jogos: Jogo[]): { rodada: number; ids: string[] } | null {
  if (!c.reinscricao || !jogos.length || c.formato === "mata" || c.formato === "liga" || c.formato === "grupos") return null;
  const rodada = ultimaRodada(jogos) + 1;
  if (rodada > (c.reinscricaoAte || 2)) return null;
  if (jogos.some((j) => !feito(j))) return null;
  const vd = vidas(c, equipes, jogos);
  const ids = equipes.filter((e) => !e.fora && !e.reentrada && vd[e.id] <= 0).map((e) => e.id);
  return ids.length ? { rodada, ids } : null;
}

function stats(c: Config, equipes: Equipe[], jogos: Jogo[], fase?: "g" | "e") {
  const pts = c.pontos;
  const o: Record<string, Linha> = {};
  equipes.forEach(
    (e) =>
      (o[e.id] = { id: e.id, grupo: e.grupo, fora: e.fora, j: 0, v: 0, e: 0, d: 0, gp: 0, gc: 0, pts: 0, folga: 0, caiu: 0, t3: 0, pv: 0, pc: 0 }),
  );
  for (const j of jogos) {
    if (fase && j.fase !== fase) continue;
    const a = o[j.a];
    if (!a) continue;
    if (!j.b) {
      a.folga++;
      continue;
    }
    const b = o[j.b];
    if (!j.venc || !b) continue;
    a.j++;
    b.j++;
    a.gp += j.sa ?? 0;
    a.gc += j.sb ?? 0;
    b.gp += j.sb ?? 0;
    b.gc += j.sa ?? 0;
    for (const x of j.partidas ?? []) {
      if (x.a == null || x.b == null || x.a === x.b) continue;
      (x.a > x.b ? a : b).pv++;
      (x.a > x.b ? b : a).pc++;
    }
    if (j.venc === "e") {
      a.e++;
      b.e++;
      a.pts += pts[1];
      b.pts += pts[1];
    } else {
      const w = j.venc === "a" ? a : b;
      const l = j.venc === "a" ? b : a;
      w.v++;
      l.d++;
      w.pts += pts[0];
      l.pts += pts[2];
      if (j.fase === "e" && j.chave !== "3") l.caiu = j.rodada;
      if (j.chave === "3") w.t3 = 1;
    }
  }
  return o;
}

/** resultado de um confronto a partir das partidas internas (súmula) */
export function confronto(partidas: Partida[], regra: "pontos" | "partidas" = "pontos") {
  let sa = 0, sb = 0, pa = 0, pb = 0, lancadas = 0;
  for (const p of partidas) {
    if (p.a == null && p.b == null) continue;
    lancadas++;
    sa += p.a ?? 0;
    sb += p.b ?? 0;
    if ((p.a ?? 0) > (p.b ?? 0)) pa++;
    else if ((p.b ?? 0) > (p.a ?? 0)) pb++;
  }
  const porPontos = sa > sb ? "a" : sb > sa ? "b" : "e";
  const venc: "a" | "b" | "e" = regra === "partidas" && pa !== pb ? (pa > pb ? "a" : "b") : porPontos;
  return { sa, sb, pa, pb, lancadas, venc };
}

/** vitórias diretas de x sobre y nos jogos de pontos corridos / grupos */
function direto(jogos: Jogo[], x: string, y: string) {
  let r = 0;
  for (const j of jogos) {
    if (j.fase !== "g" || !j.venc || j.venc === "e" || !j.b) continue;
    if ((j.a === x && j.b === y) || (j.a === y && j.b === x)) r += vencedor(j) === x ? 1 : -1;
  }
  return r;
}

export const ROTULO_CRITERIO: Record<Criterio, string> = {
  pts: "Pontos",
  v: "Vitórias",
  pv: "Partidas vencidas",
  saldo: "Saldo",
  gp: "Total marcado",
  direto: "Confronto direto",
};

/** comparador da classificação, na ordem de critérios escolhida */
export function ordenador(c: Config, jogos: Jogo[] = []) {
  const ordem = c.criterios?.length ? c.criterios : CRITERIOS_PADRAO;
  const f: Record<Criterio, (x: Linha, y: Linha) => number> = {
    pts: (x, y) => y.pts - x.pts,
    v: (x, y) => y.v - x.v,
    pv: (x, y) => y.pv - x.pv,
    saldo: (x, y) => y.gp - y.gc - (x.gp - x.gc),
    gp: (x, y) => y.gp - x.gp,
    direto: (x, y) => -direto(jogos, x.id, y.id),
  };
  return (x: Linha, y: Linha) => {
    for (const k of ordem) {
      const d = f[k](x, y);
      if (d) return d;
    }
    return 0;
  };
}

export function tabela(c: Config, equipes: Equipe[], jogos: Jogo[], grupo?: number) {
  const ord = ordenador(c, jogos);
  return Object.values(stats(c, equipes, jogos, "g"))
    .filter((s) => grupo == null || s.grupo === grupo)
    .sort((x, y) => Number(x.fora) - Number(y.fora) || ord(x, y));
}

export function ranking(c: Config, equipes: Equipe[], jogos: Jogo[]) {
  const v = vidas(c, equipes, jogos);
  return Object.values(stats(c, equipes, jogos, "e"))
    .map((s) => ({ ...s, vd: v[s.id] }))
    .sort(
      (x, y) =>
        Number(y.vd > 0) - Number(x.vd > 0) ||
        y.vd - x.vd ||
        (x.vd > 0 ? 0 : y.caiu - x.caiu) ||
        y.t3 - x.t3 ||
        y.v - x.v ||
        y.gp - y.gc - (x.gp - x.gc),
    );
}

/** conta quantas vezes cada dupla já se enfrentou */
function confrontos(jogos: Jogo[]) {
  const c: Record<string, number> = {};
  for (const j of jogos) if (j.b) c[par(j.a, j.b)] = (c[par(j.a, j.b)] || 0) + 1;
  return c;
}

/** sorteio entre todos os vivos: tenta várias combinações e fica com a que menos repete confronto */
function parear(ids: string[], jogos: Jogo[], folgas: Record<string, Linha>): [string, string | null][] {
  let bye: string | null = null;
  ids = embaralhar(ids);
  if (ids.length % 2) {
    const m = Math.min(...ids.map((i) => folgas[i].folga));
    bye = ids.find((i) => folgas[i].folga === m) ?? null;
    ids = ids.filter((i) => i !== bye);
  }
  const c = confrontos(jogos);
  let best = ids;
  let bs = 1e9;
  for (let n = 0; n < 400 && bs > 0; n++) {
    const p = embaralhar(ids);
    let s = 0;
    for (let i = 0; i < p.length; i += 2) s += (c[par(p[i], p[i + 1])] || 0) ** 2;
    if (s < bs) {
      bs = s;
      best = p;
    }
  }
  const r: [string, string | null][] = [];
  for (let i = 0; i < best.length; i += 2) r.push([best[i], best[i + 1]]);
  if (bye) r.push([bye, null]);
  return r;
}

/**
 * Duas vidas, suíço: quem tem o mesmo número de vidas joga entre si; sobrou um no grupo, ele desce.
 * Número ímpar de equipes: uma fica com o CHAPÉU (folga que vale vitória), nunca a mesma duas vezes
 * (só repete quando todas as que restam já tiveram).
 */
function suico(vivos: string[], jogos: Jogo[], vd: Record<string, number>): [string, string | null][] {
  const ch: Record<string, number> = {};
  for (const j of jogos) if (j.fase === "e" && !j.b) ch[j.a] = (ch[j.a] || 0) + 1;
  let ids = [...vivos];
  let bye: string | null = null;
  if (ids.length % 2) {
    const m = Math.min(...ids.map((i) => ch[i] || 0));
    bye = embaralhar(ids.filter((i) => (ch[i] || 0) === m))[0];
    ids = ids.filter((i) => i !== bye);
  }
  const c = confrontos(jogos);
  const niveis = [...new Set(ids.map((i) => vd[i]))].sort((x, y) => y - x);
  let best: [string, string | null][] = [];
  let bs = 1e9;
  for (let n = 0; n < 300 && bs > 0; n++) {
    let carry: string[] = [];
    let s = 0;
    const out: [string, string | null][] = [];
    for (const v of niveis) {
      const pool = embaralhar([...carry, ...ids.filter((i) => vd[i] === v)]);
      carry = [];
      if (pool.length % 2) carry = [pool.pop() as string];
      for (let i = 0; i < pool.length; i += 2) {
        out.push([pool[i], pool[i + 1]]);
        s += (c[par(pool[i], pool[i + 1])] || 0) ** 2 * 10 + (vd[pool[i]] !== vd[pool[i + 1]] ? 1 : 0);
      }
    }
    if (s < bs) {
      bs = s;
      best = out;
    }
  }
  if (bye) best.push([bye, null]);
  return best;
}

function rodizio(ids: string[], volta: boolean): [string, string][][] {
  let a: (string | null)[] = [...ids];
  if (a.length % 2) a.push(null);
  const n = a.length;
  const R: [string, string][][] = [];
  for (let r = 0; r < n - 1; r++) {
    const p: [string, string][] = [];
    for (let i = 0; i < n / 2; i++) {
      const x = a[i];
      const y = a[n - 1 - i];
      if (x && y) p.push((r + i) % 2 ? [y, x] : [x, y]);
    }
    R.push(p);
    a = [a[0], a[n - 1], ...a.slice(1, n - 1)];
  }
  return volta ? [...R, ...R.map((p) => p.map(([x, y]) => [y, x] as [string, string]))] : R;
}

/** chave de mata-mata: cabeças 1 e 2 em lados opostos; sobra de vaga vira "passa direto" */
function semear(ids: string[]): [string, string | null][] {
  let n = 1;
  while (n < ids.length) n *= 2;
  let s = [0];
  while (s.length < n) {
    const m = s.length * 2 - 1;
    s = s.flatMap((x) => [x, m - x]);
  }
  const r: [string, string | null][] = [];
  for (let i = 0; i < n; i += 2) {
    const a = ids[s[i]];
    const b = ids[s[i + 1]];
    r.push(a ? [a, b || null] : [b, null]);
  }
  return r;
}

export function campeaoEliminatorio(c: Config, equipes: Equipe[], jogos: Jogo[]): string | null {
  if (c.formato === "liga") return null;
  const e = jogos.filter((j) => j.fase === "e" && j.chave !== "3");
  if (!e.length || e.some((j) => !feito(j))) return null;
  if (c.formato === "grupos") {
    const m = Math.max(...e.map((j) => j.rodada));
    const u = e.filter((j) => j.rodada === m);
    return u.length === 1 && u[0].b ? vencedor(u[0]) : null;
  }
  const v = vidas(c, equipes, jogos);
  const q = equipes.filter((x) => v[x.id] > 0);
  return q.length === 1 ? q[0].id : null;
}

/**
 * Eliminação dupla com chave fixa: só a 1ª rodada é sorteada (com folgas se o número não for potência de 2).
 * Depois disso cada vencedor segue o caminho já marcado: vencedor de A×B contra vencedor de C×D, e os
 * perdedores caem para a chave de baixo seguindo o mesmo desenho. Devolve null se a chave não for reconhecida.
 */
function chaveDupla(at: string[], js: Jogo[], mk: (a: string, b: string | null, x?: Partial<JogoNovo>) => JogoNovo): JogoNovo[] | null {
  if (!js.length) {
    const ids = embaralhar(at);
    const P = 2 ** Math.ceil(Math.log2(ids.length));
    const S = P / 2;
    const bits = Math.log2(S);
    const rev = (i: number) => {
      let r = 0;
      for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b);
      return r;
    };
    const folgas = new Set(Array.from({ length: S }, (_, i) => rev(i)).slice(0, P - ids.length));
    let f = 0;
    let p = P - ids.length;
    const out: JogoNovo[] = [];
    for (let s = 0; s < S; s++) {
      if (folgas.has(s)) out.push(mk(ids[f++], null, { chave: "G" }));
      else {
        const a = ids[p++];
        out.push(mk(a, ids[p++], { chave: "G" }));
      }
    }
    return out;
  }
  const r1 = ordenar(js).filter((j) => j.rodada === 1 && j.chave === "G");
  const S = r1.length;
  if (S < 2 || (S & (S - 1)) !== 0) return null;
  const m = Math.log2(S) + 1;
  type R = { w: string | null; l: string | null };
  const criar: JogoNovo[] = [];
  const dec = (ch: Chave, x: string | null, y: string | null): R | undefined => {
    if (!x && !y) return { w: null, l: null };
    if (!x || !y) return { w: x || y, l: null };
    const g = js.find((j) => j.chave === ch && !!j.b && par(j.a, j.b) === par(x, y));
    if (!g) {
      criar.push(mk(x, y, { chave: ch }));
      return undefined;
    }
    return { w: vencedor(g), l: perdedor(g) };
  };
  const W: R[][] = [r1.map((j) => ({ w: vencedor(j), l: perdedor(j) }))];
  const L: R[][] = [];
  for (let g = 2; g <= 2 * m - 1; g++) {
    if (g <= m) {
      const prev = W[g - 2];
      const row: R[] = [];
      for (let s = 0; s < prev.length; s += 2) {
        const d = dec("G", prev[s].w, prev[s + 1].w);
        if (d) row.push(d);
      }
      W.push(row);
    }
    const l = g - 1;
    const row: R[] = [];
    if (l === 1) {
      for (let s = 0; s < W[0].length; s += 2) {
        const d = dec("P", W[0][s].l, W[0][s + 1].l);
        if (d) row.push(d);
      }
    } else if (l % 2 === 0) {
      const a = L[l - 2];
      const w = W[l / 2];
      for (let s = 0; s < a.length; s++) {
        const d = dec("P", a[s].w, w[a.length - 1 - s].l);
        if (d) row.push(d);
      }
    } else {
      const a = L[l - 2];
      for (let s = 0; s < a.length; s += 2) {
        const d = dec("P", a[s].w, a[s + 1].w);
        if (d) row.push(d);
      }
    }
    L.push(row);
    if (criar.length) return criar;
  }
  const wc = W[m - 1]?.[0]?.w;
  const lc = L[2 * m - 3]?.[0]?.w;
  return wc && lc ? [mk(wc, lc, { chave: "F" })] : null;
}

/** O que dá para fazer agora: erro, falta resultado, campeão ou nova rodada */
export function proxima(
  c: Config,
  equipes: Equipe[],
  todos: Jogo[],
  novoId: () => string = () => crypto.randomUUID(),
): Proxima {
  const js = ordenar(todos);
  const pend = js.filter((j) => !feito(j)).length;
  const r = ultimaRodada(js) + 1;
  let n = js.reduce((m, j) => Math.max(m, j.n), 0);
  const mk = (a: string, b: string | null, x: Partial<JogoNovo> = {}): JogoNovo => ({
    id: novoId(), n: ++n, rodada: r, fase: "e", chave: "", grupo: null, a, b,
    sa: null, sb: null, venc: null, wo: false, vivo: false, data: null, hora: null, local: null, quadra: null, obs: null,
    ...x,
  });
  const at = equipes.filter((e) => !e.fora).map((e) => e.id);

  if (!js.length) {
    if (at.length < 2) return { erro: "Cadastre pelo menos 2 equipes." };
    if (c.formato === "liga") {
      return {
        nova: rodizio(embaralhar(at), c.volta).flatMap((p, i) => p.map(([a, b]) => mk(a, b, { rodada: i + 1, fase: "g", grupo: 0 }))),
      };
    }
    if (c.formato === "grupos") {
      const G = c.grupos || 2;
      const Q = c.classif || 2;
      const min = G * Math.max(2, Q);
      if (at.length < min) return { erro: `Com ${G} grupos e ${Q} classificados, são necessárias pelo menos ${min} equipes.` };
      const gs: string[][] = Array.from({ length: G }, () => []);
      embaralhar(at).forEach((e, i) => gs[i % G].push(e));
      const mapa: Record<string, number> = {};
      gs.forEach((g, i) => g.forEach((e) => (mapa[e] = i)));
      const R = gs.map((g) => rodizio(g, c.volta));
      const out: JogoNovo[] = [];
      for (let i = 0; i < Math.max(...R.map((x) => x.length)); i++)
        R.forEach((x, g) => (x[i] || []).forEach(([a, b]) => out.push(mk(a, b, { rodada: i + 1, fase: "g", grupo: g }))));
      return { nova: out, grupos: mapa };
    }
  }

  if (pend) return campeaoOuFalta(c, equipes, js, pend);
  if (c.formato === "liga") {
    return { campeao: tabela(c, equipes, js)[0].id };
  }
  if (c.formato === "grupos" && !js.some((j) => j.fase === "e")) {
    const Q = c.classif || 2;
    const G = c.grupos || 2;
    const ordC = ordenador(c, js);
    const tb = Array.from({ length: G }, (_, g) => tabela(c, equipes, js, g).filter((s) => !s.fora));
    const ids: string[] = [];
    for (let p = 0; p < Q; p++)
      ids.push(
        ...tb
          .map((x) => x[p])
          .filter(Boolean)
          .sort((x, y) => y.pts / (y.j || 1) - x.pts / (x.j || 1) || ordC(x, y))
          .map((s) => s.id),
      );
    const g = Object.fromEntries(equipes.map((e) => [e.id, e.grupo]));
    const p = semear(ids);
    const mesmo = ([a, b]: [string, string | null]) => !!b && g[a] === g[b];
    p.forEach((x, i) => {
      if (!mesmo(x)) return;
      const o = p.find((y, l) => l !== i && y[1] && g[y[1]] !== g[x[0]] && g[x[1] as string] !== g[y[0]]);
      if (o) [x[1], o[1]] = [o[1], x[1]];
    });
    return { nova: p.map(([a, b]) => mk(a, b)) };
  }
  const F = campeaoEliminatorio(c, equipes, js);
  if (F) return { campeao: F };

  const vd = vidas(c, equipes, js);
  const vivos = at.filter((i) => vd[i] > 0);
  if (!vivos.length) return { erro: "Nenhuma equipe em condição de jogar." };

  if (vidasMax(c) === 1 && c.formato !== "sorteio") {
    if (!js.length) return { nova: semear(embaralhar(at)).map(([a, b]) => mk(a, b)) };
    const ult = js.filter((j) => j.rodada === r - 1 && j.chave !== "3");
    const w = ult.map(vencedor).filter((i): i is string => !!i && vd[i] > 0);
    const p: JogoNovo[] = [];
    for (let i = 0; i < w.length; i += 2) p.push(mk(w[i], w[i + 1] || null));
    if (w.length === 2 && c.terceiro) {
      const l = ult.filter((j) => j.b).map(perdedor).filter((i): i is string => !!i && !equipes.find((e) => e.id === i)?.fora);
      if (l.length === 2) p.unshift(mk(l[0], l[1], { chave: "3" }));
    }
    let k = js.reduce((m, x) => Math.max(m, x.n), 0);
    p.forEach((j) => (j.n = ++k));
    return { nova: p };
  }

  const st = stats(c, equipes, js, "e");
  if (vivos.length === 2) return { nova: [mk(vivos[0], vivos[1], { chave: "F" })] };
  if (c.formato === "gp") {
    if (c.chaveFixa && !c.reinscricao && at.length >= 3) {
      const fixa = chaveDupla(at, js, mk);
      if (fixa) return { nova: fixa };
    }
    const G = vivos.filter((i) => vd[i] === 2);
    const P = vivos.filter((i) => vd[i] === 1);
    const o: JogoNovo[] = [];
    const lado = (l: string[], ch: Chave) => {
      if (l.length > 1) o.push(...parear(l, js, st).map(([a, b]) => mk(a, b, { chave: ch })));
      else if (l.length) o.push(mk(l[0], null, { chave: ch }));
    };
    lado(G, "G");
    lado(P, "P");
    return { nova: o };
  }
  if (c.formato === "suico") return { nova: suico(vivos, js, vd).map(([a, b]) => mk(a, b)) };
  return { nova: parear(vivos, js, st).map(([a, b]) => mk(a, b)) };
}

function campeaoOuFalta(c: Config, equipes: Equipe[], js: Jogo[], pend: number): Proxima {
  const f = campeaoEliminatorio(c, equipes, js);
  return f ? { campeao: f } : { falta: pend };
}

export function nomeRodada(c: Config, jogos: Jogo[], r: number) {
  const js = jogos.filter((j) => j.rodada === r);
  if (!js.length || js[0].fase === "g") return "Rodada " + r;
  if (js.some((j) => j.chave === "F")) return jogos.some((j) => j.chave === "F" && j.rodada < r) ? "Final, jogo extra" : "Final";
  if (vidasMax(c) === 1 && c.formato !== "sorteio") {
    const n = js.filter((j) => j.chave !== "3").length;
    return ({ 1: "Final", 2: "Semifinal", 4: "Quartas de final", 8: "Oitavas de final" } as Record<number, string>)[n] || "Rodada " + r;
  }
  return "Rodada " + r;
}

/** corrigir um resultado antigo invalida as rodadas sorteadas depois dele? */
export function invalida(c: Config, jogos: Jogo[], j: Jogo, novo: { venc: Jogo["venc"]; sa: number | null; sb: number | null }) {
  if (novo.venc === j.venc && (j.fase === "e" || (novo.sa === j.sa && novo.sb === j.sb))) return [];
  if (j.chave === "3" || c.formato === "liga") return [];
  return jogos.filter((x) => (j.fase === "g" ? x.fase === "e" : x.rodada > j.rodada));
}

/** sequência de sorteios que a roleta revela: primeiro o chapéu, depois cada jogo */
export function passosRoleta(nova: Pick<JogoNovo, "a" | "b">[], chapeu: boolean) {
  const passos: { id: string; tipo: "chapeu" | "a" | "b"; jogo: number; rotulo: string }[] = [];
  nova.filter((j) => !j.b).forEach((j) => passos.push({ id: j.a, tipo: "chapeu", jogo: 0, rotulo: chapeu ? "Sorteando o chapéu" : "Sorteando quem folga" }));
  nova.filter((j) => j.b).forEach((j, k) => {
    passos.push({ id: j.a, tipo: "a", jogo: k + 1, rotulo: `Jogo ${k + 1}: primeira equipe` });
    passos.push({ id: j.b as string, tipo: "b", jogo: k + 1, rotulo: `Jogo ${k + 1}: adversário` });
  });
  return passos;
}
