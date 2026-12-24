import type { Jogo } from "@/lib/motor";

export interface OpcoesAgenda {
  /** data do primeiro dia (AAAA-MM-DD) */
  data: string;
  /** hora do primeiro jogo (HH:MM) */
  hora: string;
  /** minutos de cada jogo, já contando o intervalo */
  duracao: number;
  /** nomes das quadras, ex.: ["Quadra 1", "Quadra 2"] */
  quadras: string[];
  /** hora em que o dia acaba; jogos que não cabem vão para o dia seguinte (opcional) */
  limite?: string;
}

export type Marcacao = { id: string; data: string; hora: string; quadra: string | null };

const minutos = (h: string) => { const [a, b] = h.split(":").map(Number); return a * 60 + b; };
const texto = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const somaDias = (d: string, n: number) => { const x = new Date(d + "T12:00:00"); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };

/**
 * Distribui os jogos em horários e quadras.
 * Regras: uma equipe nunca joga duas vezes no mesmo horário; quem acabou de jogar
 * espera um horário quando dá; jogos seguem a ordem da rodada.
 */
export function programar(jogos: Pick<Jogo, "id" | "a" | "b" | "rodada" | "n">[], o: OpcoesAgenda): Marcacao[] {
  const fila = jogos.filter((j) => j.b).sort((x, y) => x.rodada - y.rodada || x.n - y.n);
  const nq = Math.max(1, o.quadras.length);
  const dur = Math.max(1, o.duracao);
  const ini = minutos(o.hora);
  const lim = o.limite ? minutos(o.limite) : null;
  const saida: Marcacao[] = [];
  let dia = 0;
  let t = ini;
  let anterior = new Set<string>();
  while (fila.length) {
    if (lim != null && t + dur > lim && t > ini) { dia++; t = ini; anterior = new Set(); }
    const agora = new Set<string>();
    const escolhidos: typeof fila = [];
    for (const descanso of [true, false]) {
      for (let i = 0; i < fila.length && escolhidos.length < nq; i++) {
        const j = fila[i];
        if (escolhidos.includes(j)) continue;
        const ids = [j.a, j.b as string];
        if (ids.some((x) => agora.has(x))) continue;
        if (descanso && ids.some((x) => anterior.has(x))) continue;
        escolhidos.push(j);
        ids.forEach((x) => agora.add(x));
      }
    }
    escolhidos.forEach((j, k) => {
      fila.splice(fila.indexOf(j), 1);
      saida.push({ id: j.id, data: somaDias(o.data, dia), hora: texto(t % 1440), quadra: nq > 1 || o.quadras[0] ? o.quadras[k] ?? null : null });
    });
    anterior = agora;
    t += dur;
    if (t >= 1440) { dia += Math.floor(t / 1440); t %= 1440; if (lim == null) { /* sem limite: segue virando o dia */ } }
  }
  return saida;
}
