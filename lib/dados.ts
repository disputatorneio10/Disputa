import type { SupabaseClient } from "@supabase/supabase-js";
import type { Config, Equipe, Formato, Jogo } from "@/lib/motor";
import type { Evento } from "@/lib/sumula";

export interface TorneioDB {
  id: string;
  dono: string;
  slug: string;
  nome: string;
  esporte: string;
  esporte_outro: string | null;
  formato: Formato;
  vidas: number;
  grupos: number;
  classif: number;
  volta: boolean;
  terceiro: boolean;
  chave_fixa: boolean;
  reinscricao: boolean;
  reinscricao_ate: number;
  partidas: string[] | null;
  regra_confronto: "pontos" | "partidas";
  criterios: string[] | null;
  grupo_id: string | null;
  limite_pontos: number | null;
  wo_minutos: number | null;
  regulamento: string | null;
  inscricoes_abertas: boolean;
  inscricoes_vagas: number | null;
  formacao: "individual" | "dupla" | "trio" | "clube" | null;
  modo_sorteio: "aleatorio" | "roleta";
  pontos: number[];
  ini: string | null;
  fim: string | null;
  local: string | null;
  obs: string | null;
  publico: boolean;
  divulgar: boolean;
  oculto: boolean;
  criado: string;
}
export interface EquipeDB extends Equipe {
  torneio_id: string;
  ordem: number;
}
interface JogadorDB {
  id: string;
  equipe_id: string;
  nome: string;
  numero: number | null;
  funcao: string | null;
}
interface Patrocinador {
  id: string;
  nome: string;
  url: string | null;
  logo_url: string | null;
  ordem: number;
}
export interface Dados {
  torneio: TorneioDB;
  equipes: EquipeDB[];
  jogos: Jogo[];
  jogadores: JogadorDB[];
  patrocinadores: Patrocinador[];
  eventos: Evento[];
}

export const configDe = (t: TorneioDB): Config => ({
  formato: t.formato,
  vidas: t.vidas,
  grupos: t.grupos,
  classif: t.classif,
  volta: t.volta,
  terceiro: t.terceiro,
  chaveFixa: !!t.chave_fixa,
  reinscricao: !!t.reinscricao,
  reinscricaoAte: t.reinscricao_ate || 2,
  partidas: t.partidas ?? [],
  regraConfronto: t.regra_confronto ?? "pontos",
  criterios: (t.criterios?.length ? t.criterios : undefined) as Config["criterios"],
  pontos: [t.pontos[0] ?? 3, t.pontos[1] ?? 1, t.pontos[2] ?? 0],
});

type Chave = { id: string } | { slug: string };

export async function carregarDados(sb: SupabaseClient, chave: Chave): Promise<Dados | null> {
  const q = sb.from("torneios").select("*");
  const { data: t } = await ("id" in chave ? q.eq("id", chave.id) : q.eq("slug", chave.slug)).maybeSingle();
  if (!t) return null;
  const [eq, jg, jd, pt, ev] = await Promise.all([
    sb.from("equipes").select("*").eq("torneio_id", t.id).order("ordem").order("nome"),
    sb.from("jogos").select("*").eq("torneio_id", t.id).order("n"),
    sb.from("jogadores").select("id,equipe_id,nome,numero,funcao").eq("torneio_id", t.id).order("numero"),
    sb.from("patrocinadores").select("*").eq("torneio_id", t.id).order("ordem"),
    sb.from("eventos_jogo").select("id,jogo_id,equipe_id,jogador_id,nome,tipo,minuto").eq("torneio_id", t.id).order("criado"),
  ]);
  return {
    torneio: t as TorneioDB,
    equipes: (eq.data ?? []) as EquipeDB[],
    jogos: (jg.data ?? []) as Jogo[],
    jogadores: (jd.data ?? []) as JogadorDB[],
    patrocinadores: (pt.data ?? []) as Patrocinador[],
    eventos: (ev.data ?? []) as Evento[],
  };
}

export const nomeEquipe = (equipes: Equipe[], id: string | null) => (id ? (equipes.find((e) => e.id === id)?.nome ?? "Equipe removida") : "Folga");
