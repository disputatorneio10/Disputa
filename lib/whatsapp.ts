import type { Equipe, Jogo } from "@/lib/motor";
import { nomeEquipe } from "@/lib/dados";

export const linkZap = (texto: string) => `https://wa.me/?text=${encodeURIComponent(texto)}`;

const horaBR = (h: string | null) => (h ? h.replace(":", "h").replace(/h00$/, "h") : "");
const diaCurto = (d: string | null) => (d ? new Date(d + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" }).replace(".", "") : "");

/** "sáb 26/12, 15h20, Quadra 2" */
export const quando = (j: Pick<Jogo, "data" | "hora" | "local" | "quadra">, comDia = true) =>
  [comDia ? diaCurto(j.data) : "", horaBR(j.hora), j.quadra, j.local].filter(Boolean).join(", ") || "horário a definir";

export function textoDia(t: { nome: string; slug: string }, dia: string, jogos: Jogo[], equipes: Equipe[], site: string) {
  const lista = jogos
    .filter((j) => j.b && (j.data || "") === dia)
    .sort((a, b) => (a.hora || "99").localeCompare(b.hora || "99") || a.n - b.n)
    .map((j) => `${horaBR(j.hora) || "--"}${j.quadra ? ` (${j.quadra})` : ""}: ${nomeEquipe(equipes, j.a)} x ${nomeEquipe(equipes, j.b)}`);
  return `*${t.nome}*\n${dia ? diaCurto(dia) : "Jogos"}\n\n${lista.join("\n")}\n\n${site}/t/${t.slug}`;
}

export function textoTime(t: { nome: string; slug: string }, equipe: Equipe, jogos: Jogo[], equipes: Equipe[], site: string) {
  const meus = jogos.filter((j) => j.b && !j.venc && (j.a === equipe.id || j.b === equipe.id))
    .sort((a, b) => (a.data || "9").localeCompare(b.data || "9") || (a.hora || "99").localeCompare(b.hora || "99") || a.n - b.n);
  const linhas = meus.map((j) => `Jogo ${j.n}: ${nomeEquipe(equipes, j.a)} x ${nomeEquipe(equipes, j.b)}\n${quando(j)}`);
  return `*${t.nome}*\nJogos de ${equipe.nome}\n\n${linhas.length ? linhas.join("\n\n") : "Nenhum jogo marcado ainda."}\n\n${site}/t/${t.slug}`;
}
