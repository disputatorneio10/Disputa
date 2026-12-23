import type { Formato } from "@/lib/motor";
2

3
export const ESPORTES: Record<string, { nome: string; unidade: string; local: string; pontos: [number, number, number]; empate: boolean }> = {
4
  bocha: { nome: "Bocha", unidade: "pontos", local: "Cancha", pontos: [3, 1, 0], empate: false },
5
  futsal: { nome: "Futsal", unidade: "gols", local: "Quadra", pontos: [3, 1, 0], empate: true },
6
  futebol: { nome: "Futebol", unidade: "gols", local: "Campo", pontos: [3, 1, 0], empate: true },
7
  society: { nome: "Futebol society", unidade: "gols", local: "Campo", pontos: [3, 1, 0], empate: true },
8
  volei: { nome: "Vôlei", unidade: "sets", local: "Quadra", pontos: [3, 1, 0], empate: false },
9


  basquete: { nome: "Basquete", unidade: "pontos", local: "Quadra", pontos: [2, 1, 1], empate: false },
10
  sinuca: { nome: "Sinuca", unidade: "partidas", local: "Mesa", pontos: [3, 1, 0], empate: false },
11
  truco: { nome: "Truco", unidade: "quedas", local: "Mesa", pontos: [3, 1, 0], empate: false },
12
  bolao: { nome: "Bolão", unidade: "pontos", local: "Pista", pontos: [3, 1, 0], empate: false },
13
  outro: { nome: "Outro", unidade: "pontos", local: "Quadra", pontos: [3, 1, 0], empate: true },
14
};
15

16
export const FORMATOS: Record<Formato, { nome: string; desc: string }> = {
17
  suico: { nome: "Duas vidas, suíço", desc: "Sem chave fixa: a cada rodada jogam entre si as equipes com o mesmo número de vidas. Sobrou uma? Fica com o chapéu e conta como vitória." },
18
  sorteio: { nome: "Duas vidas por sorteio", desc: "A cada rodada todos os que ainda têm vida entram no mesmo sorteio. Perdeu duas, está fora." },
19
  gp: { nome: "Eliminação dupla", desc: "Chave dos vencedores e chave dos perdedores: quem perde uma vez cai para a chave dos perdedores, na segunda derrota está fora. Os dois lados se encontram na finalíssima, com jogo extra se for preciso." },
20
  mata: { nome: "Mata-mata", desc: "Perdeu, está fora." },
21
  liga: { nome: "Pontos corridos", desc: "Todos jogam contra todos." },
22
  grupos: { nome: "Grupos e mata-mata", desc: "Fase de grupos e os melhores seguem para o mata-mata." },
23
};
24

25
const sem = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
26
export const gerarSlug = (nome: string) => `${sem(nome).slice(0, 40) || "torneio"}-${Math.random().toString(36).slice(2, 7)}`;
27

28
export const dataBR = (d: string | null) => (d ? new Date(d + "T12:00:00").toLocaleDateString("pt-BR") : "");
29
export const dataLonga = (d: string) =>
30
  new Date(d + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
31
export const periodo = (ini: string | null, fim: string | null) =>
32
  !ini ? "Datas a definir" : !fim || fim === ini ? dataBR(ini) : `${dataBR(ini)} a ${dataBR(fim)}`;
33

34
export const reais = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
35
export const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL || (typeof window !== "undefined" ? window.location.origin : "")).replace(/\/$/, "");
36
