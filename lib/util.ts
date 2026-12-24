import type { Formato } from "@/lib/motor";

export const ESPORTES: Record<string, { nome: string; unidade: string; local: string; pontos: [number, number, number]; empate: boolean }> = {
  bocha: { nome: "Bocha", unidade: "pontos", local: "Cancha", pontos: [3, 1, 0], empate: false },
  futsal: { nome: "Futsal", unidade: "gols", local: "Quadra", pontos: [3, 1, 0], empate: true },
  futebol: { nome: "Futebol", unidade: "gols", local: "Campo", pontos: [3, 1, 0], empate: true },
  society: { nome: "Futebol society", unidade: "gols", local: "Campo", pontos: [3, 1, 0], empate: true },
  volei: { nome: "Vôlei", unidade: "sets", local: "Quadra", pontos: [3, 1, 0], empate: false },
  basquete: { nome: "Basquete", unidade: "pontos", local: "Quadra", pontos: [2, 1, 1], empate: false },
  sinuca: { nome: "Sinuca", unidade: "partidas", local: "Mesa", pontos: [3, 1, 0], empate: false },
  truco: { nome: "Truco", unidade: "quedas", local: "Mesa", pontos: [3, 1, 0], empate: false },
  bolao: { nome: "Bolão", unidade: "pontos", local: "Pista", pontos: [3, 1, 0], empate: false },
  outro: { nome: "Outro", unidade: "pontos", local: "Quadra", pontos: [3, 1, 0], empate: true },
};

/** cartões do painel de modalidades: ao escolher, o formulário já vem com o que costuma ser usado */
export const MODALIDADES: { k: string; icone: string; desc: string; formato: Formato }[] = [
  { k: "bocha", icone: "🎯", desc: "Individual, dupla, trio ou clube contra clube", formato: "gp" },
  { k: "truco", icone: "🃏", desc: "Duplas e trios, sorteio a cada rodada", formato: "sorteio" },
  { k: "futsal", icone: "🥅", desc: "Grupos e mata-mata, placar em gols", formato: "grupos" },
  { k: "futebol", icone: "⚽", desc: "Campeonato de campo", formato: "grupos" },
  { k: "society", icone: "🏟️", desc: "Futebol society", formato: "grupos" },
  { k: "volei", icone: "🏐", desc: "Placar em sets", formato: "grupos" },
  { k: "basquete", icone: "🏀", desc: "Mata-mata em quadra", formato: "mata" },
  { k: "sinuca", icone: "🎱", desc: "Mata-mata por mesa", formato: "mata" },
  { k: "bolao", icone: "🎳", desc: "Pontos corridos", formato: "liga" },
  { k: "outro", icone: "🏆", desc: "Qualquer outro esporte ou jogo", formato: "suico" },
];

export const FORMATOS: Record<Formato, { nome: string; desc: string }> = {
  suico: { nome: "Duas vidas, suíço", desc: "Sem chave fixa: a cada rodada jogam entre si as equipes com o mesmo número de vidas. Sobrou uma? Fica com o chapéu e conta como vitória." },
  sorteio: { nome: "Duas vidas por sorteio", desc: "A cada rodada todos os que ainda têm vida entram no mesmo sorteio. Perdeu duas, está fora." },
  gp: { nome: "Eliminação dupla", desc: "Chave dos vencedores e chave dos perdedores, com a chave já montada (só a 1ª rodada é sorteada): quem perde uma vez cai para a chave dos perdedores, na segunda derrota está fora. Os dois lados se encontram na finalíssima, com jogo extra se for preciso." },
  mata: { nome: "Mata-mata", desc: "Perdeu, está fora." },
  liga: { nome: "Pontos corridos", desc: "Todos jogam contra todos." },
  grupos: { nome: "Grupos e mata-mata", desc: "Fase de grupos e os melhores seguem para o mata-mata." },
};

const sem = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const gerarSlug = (nome: string) => `${sem(nome).slice(0, 40) || "torneio"}-${Math.random().toString(36).slice(2, 7)}`;

export const dataBR = (d: string | null) => (d ? new Date(d + "T12:00:00").toLocaleDateString("pt-BR") : "");
export const dataLonga = (d: string) =>
  new Date(d + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
export const periodo = (ini: string | null, fim: string | null) =>
  !ini ? "Datas a definir" : !fim || fim === ini ? dataBR(ini) : `${dataBR(ini)} a ${dataBR(fim)}`;

export const reais = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL || (typeof window !== "undefined" ? window.location.origin : "")).replace(/\/$/, "");
