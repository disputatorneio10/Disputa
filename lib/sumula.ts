import type { Equipe, Jogo } from "@/lib/motor";

export interface Evento {
  id: string;
  jogo_id: string;
  equipe_id: string;
  jogador_id: string | null;
  nome: string | null;
  tipo: "gol" | "amarelo" | "vermelho";
  minuto: number | null;
}
export interface JogadorRef { id: string; equipe_id: string; nome: string; numero: number | null }

/** cartões amarelos que somam uma suspensão */
export const AMARELOS_SUSPENSAO = 3;

/** nome de quem fez o evento: o jogador cadastrado ou o nome digitado */
export const quemFez = (e: Evento, jogadores: JogadorRef[]) => {
  const j = e.jogador_id ? jogadores.find((x) => x.id === e.jogador_id) : null;
  return j ? (j.numero != null ? `${j.numero} ${j.nome}` : j.nome) : (e.nome ?? "—");
};
const chave = (e: Evento) => e.jogador_id ?? `n:${(e.nome ?? "").trim().toLowerCase()}`;

export interface LinhaArtilharia { chave: string; nome: string; equipe: string; gols: number; amarelos: number; vermelhos: number }

/** artilharia e cartões por jogador */
export function artilharia(eventos: Evento[], jogadores: JogadorRef[], equipes: Equipe[]): LinhaArtilharia[] {
  const m = new Map<string, LinhaArtilharia>();
  for (const e of eventos) {
    const k = chave(e);
    let l = m.get(k);
    if (!l) { l = { chave: k, nome: quemFez(e, jogadores), equipe: equipes.find((q) => q.id === e.equipe_id)?.nome ?? "", gols: 0, amarelos: 0, vermelhos: 0 }; m.set(k, l); }
    if (e.tipo === "gol") l.gols++; else if (e.tipo === "amarelo") l.amarelos++; else l.vermelhos++;
  }
  return [...m.values()].sort((a, b) => b.gols - a.gols || a.vermelhos - b.vermelhos || a.amarelos - b.amarelos || a.nome.localeCompare(b.nome));
}

export interface Suspenso { chave: string; nome: string; equipe: string; jogo: Jogo; motivo: string }

/**
 * Quem está suspenso no próximo jogo (ainda sem resultado) da sua equipe:
 * vermelho = 1 jogo; a cada 3 amarelos = 1 jogo. A suspensão vale para o primeiro
 * jogo da equipe depois daquele em que o cartão saiu.
 */
export function suspensos(eventos: Evento[], jogadores: JogadorRef[], equipes: Equipe[], jogos: Jogo[]): Suspenso[] {
  const saida: Suspenso[] = [];
  const porJogo = new Map(jogos.map((j) => [j.id, j]));
  for (const eq of equipes) {
    const meus = jogos.filter((j) => j.b && (j.a === eq.id || j.b === eq.id)).sort((a, b) => a.n - b.n);
    const proximo = meus.find((j) => !j.venc);
    if (!proximo) continue;
    const doTime = eventos.filter((e) => e.equipe_id === eq.id && e.tipo !== "gol" && porJogo.has(e.jogo_id));
    const jogadoresDoTime = new Set(doTime.map(chave));
    for (const k of jogadoresDoTime) {
      const cartoes = doTime.filter((e) => chave(e) === k).sort((a, b) => (porJogo.get(a.jogo_id)!.n - porJogo.get(b.jogo_id)!.n) || (a.minuto ?? 0) - (b.minuto ?? 0));
      let amarelos = 0;
      let motivo = "";
      for (const c of cartoes) {
        const gatilho = c.tipo === "vermelho" ? "cartão vermelho" : (++amarelos % AMARELOS_SUSPENSAO === 0 ? `${AMARELOS_SUSPENSAO} amarelos` : "");
        if (!gatilho) continue;
        const depois = meus.find((j) => j.n > porJogo.get(c.jogo_id)!.n);
        if (depois && depois.id === proximo.id) motivo = gatilho;
      }
      if (motivo) saida.push({ chave: k, nome: quemFez(cartoes[0], jogadores), equipe: eq.nome, jogo: proximo, motivo });
    }
  }
  return saida;
}
