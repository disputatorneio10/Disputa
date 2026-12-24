export type Formato = "sorteio" | "gp" | "suico" | "mata" | "liga" | "grupos";
type Lado = "a" | "b";
type Venc = Lado | "e" | null;
/** G = ganhadores, P = perdedores, F = final, 3 = disputa de 3º lugar */
export type Chave = "" | "G" | "P" | "F" | "3";

export interface Config {
  formato: Formato;
  vidas: number;
  grupos: number;
  classif: number;
  volta: boolean;
  terceiro: boolean;
  pontos: [number, number, number];
  /** quem perde pode pagar a reinscrição e voltar */
  /** eliminação dupla: só a 1ª rodada é sorteada, o resto da chave já está definido */
  chaveFixa?: boolean;
  reinscricao?: boolean;
  /** última rodada em que a equipe eliminada ainda pode voltar (padrão 2) */
  reinscricaoAte?: number;
  /** modelo do confronto entre clubes: nomes das partidas internas (ex.: Individual, Dupla 1, Trio) */
  partidas?: string[];
  /** quem vence o confronto: soma dos pontos ou mais partidas vencidas */
  regraConfronto?: "pontos" | "partidas";
  /** ordem dos critérios de desempate */
  criterios?: Criterio[];
}

export type Criterio = "pts" | "v" | "pv" | "saldo" | "gp" | "direto";
export const CRITERIOS_PADRAO: Criterio[] = ["pts", "v", "saldo", "gp"];

export interface Partida {
  n: string;
  a: number | null;
  b: number | null;
}

export interface Equipe {
  id: string;
  nome: string;
  fora: boolean;
  grupo: number | null;
  /** rodada em que voltou ao torneio por reinscrição; derrotas anteriores deixam de contar */
  reentrada?: number | null;
  /** endereço da imagem do brasão (opcional) */
  brasao?: string | null;
}

export interface Jogo {
  id: string;
  n: number;
  rodada: number;
  fase: "g" | "e";
  chave: Chave;
  grupo: number | null;
  a: string;
  /** null = a equipe "a" folga (ou fica com o chapéu no suíço) */
  b: string | null;
  sa: number | null;
  sb: number | null;
  venc: Venc;
  wo: boolean;
  vivo: boolean;
  data: string | null;
  hora: string | null;
  local: string | null;
  quadra: string | null;
  obs: string | null;
  /** presença confirmada (check-in) de cada lado */
  checkin_a?: boolean;
  checkin_b?: boolean;
  /** súmula do confronto: resultado de cada partida interna */
  partidas?: Partida[] | null;
}

export type JogoNovo = Omit<Jogo, "id"> & { id: string };

export type Proxima =
  | { erro: string }
  | { falta: number }
  | { campeao: string }
  | { nova: JogoNovo[]; grupos?: Record<string, number> };

export interface Linha {
  id: string;
  grupo: number | null;
  fora: boolean;
  j: number;
  v: number;
  e: number;
  d: number;
  gp: number;
  gc: number;
  pts: number;
  folga: number;
  caiu: number;
  t3: number;
  /** partidas internas vencidas e perdidas */
  pv: number;
  pc: number;
}
