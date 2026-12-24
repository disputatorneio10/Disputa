import { configDe, type TorneioDB } from "@/lib/dados";
import { ESPORTES, FORMATOS, dataBR } from "@/lib/util";
import { ROTULO_CRITERIO, CRITERIOS_PADRAO } from "@/lib/motor";

const FORMACAO = { individual: "individuais (1 contra 1)", dupla: "em duplas (2 contra 2)", trio: "em trios (3 contra 3)", clube: "entre clubes, com várias partidas somando o resultado do confronto" } as const;

/** Monta o regulamento a partir das opções do torneio. O organizador pode editar o texto depois. */
export function gerarRegulamento(t: TorneioDB): string {
  const c = configDe(t);
  const esp = ESPORTES[t.esporte] ?? ESPORTES.outro;
  const modalidade = t.esporte === "outro" && t.esporte_outro ? t.esporte_outro : esp.nome;
  const secoes: string[] = [];
  let n = 0;
  const sec = (titulo: string, linhas: string[]) => { n += 1; secoes.push(`${n}. ${titulo}\n${linhas.filter(Boolean).map((l) => `- ${l}`).join("\n")}`); };

  const quando = !t.ini ? "" : !t.fim || t.fim === t.ini ? `Data: ${dataBR(t.ini)}.` : `Período: ${dataBR(t.ini)} a ${dataBR(t.fim)}.`;
  sec("Da competição", [
    `${t.nome} é um torneio de ${modalidade.toLowerCase()}.`,
    quando,
    t.local ? `Local: ${t.local}.` : "",
    t.formacao ? `As disputas são ${FORMACAO[t.formacao]}.` : "",
    "Cada equipe deve estar inscrita pela organização antes do sorteio. A lista de participantes é conferida no início.",
  ]);

  const f = FORMATOS[c.formato];
  const detalhe: string[] = [`Formato: ${f.nome}. ${f.desc}`];
  if (c.formato === "sorteio") detalhe.push(`Cada equipe tem ${c.vidas || 2} vida(s). A cada rodada, todas as equipes com vida entram no mesmo sorteio.`);
  if (c.formato === "gp") detalhe.push(c.chaveFixa ? "A chave é sorteada na primeira rodada e o restante já segue montado: o vencedor de cada jogo enfrenta o vencedor do jogo vizinho, e os perdedores caem para a chave dos perdedores." : "A cada rodada, os confrontos são sorteados entre as equipes na mesma situação.");
  if (c.formato === "grupos") detalhe.push(`${c.grupos} grupos; avançam ${c.classif} equipe(s) de cada grupo para o mata-mata.`);
  if (c.formato === "liga" && c.volta) detalhe.push("Turno e returno: todos jogam contra todos duas vezes.");
  if (c.terceiro && ["mata", "grupos"].includes(c.formato)) detalhe.push("Haverá disputa de terceiro lugar.");
  const so = c.formato === "gp" && c.chaveFixa ? "Os confrontos da primeira rodada são definidos por sorteio" : "Os confrontos são definidos por sorteio";
  detalhe.push(t.modo_sorteio === "roleta" ? `${so} na roleta, ao vivo.` : `${so} aleatório do sistema.`);
  if (c.reinscricao) detalhe.push(`Há reinscrição: a equipe eliminada pode pagar e voltar até a rodada ${c.reinscricaoAte ?? 2}, com todas as vidas.`);
  sec("Do formato de disputa", detalhe);

  const conf: string[] = [];
  if (t.limite_pontos) conf.push(`${c.partidas?.length ? "Cada partida" : "Cada jogo"} vai até ${t.limite_pontos} pontos. Nenhum lado pode passar desse limite na súmula.`);
  if (c.partidas?.length) {
    conf.push(`Cada confronto tem ${c.partidas.length} partidas: ${c.partidas.join(", ")}.`);
    conf.push(c.regraConfronto === "partidas" ? "Vence o confronto quem ganhar mais partidas; em caso de empate, vale a soma dos pontos." : "Vence o confronto quem somar mais pontos nas partidas.");
  }
  conf.push(`O placar é lançado em ${esp.unidade} pelo organizador ou por um mesário autorizado, e o resultado fica visível na página pública do torneio.`);
  if (!esp.empate) conf.push("Não há empate: se o placar terminar igual, a organização define o desempate do jogo.");
  sec("Dos jogos e da súmula", conf);

  const pts = t.pontos ?? esp.pontos;
  const crit = (t.criterios?.length ? t.criterios : CRITERIOS_PADRAO).map((k, i) => `${i + 1}º ${ROTULO_CRITERIO[k as keyof typeof ROTULO_CRITERIO] ?? k}`);
  sec("Da pontuação e do desempate", [
    esp.empate ? `Vitória vale ${pts[0]} ponto(s), empate ${pts[1]} e derrota ${pts[2]}.` : `Vitória vale ${pts[0]} ponto(s) e derrota ${pts[2]}.`,
    `Critérios de classificação e desempate, em ordem: ${crit.join("; ")}.`,
    "Persistindo o empate, a organização decide por jogo extra ou sorteio.",
  ]);

  const w = t.wo_minutos;
  sec("Dos atrasos e do W.O.", [
    w == null ? "Os jogos começam no horário da tabela. A tolerância de atraso é informada pela organização antes do início." : w === 0 ? "Não há tolerância de atraso: a equipe que não estiver pronta no horário da tabela perde por W.O." : `Há tolerância de ${w} minutos após o horário da tabela. Passado esse prazo, a equipe ausente ou incompleta perde por W.O.`,
    "A equipe que abandonar um jogo também perde por W.O. A equipe vencedora por W.O. segue na competição normalmente.",
  ]);

  sec("Da conduta e das disposições finais", [
    "Todos devem agir com respeito e fair play: com colegas, adversários, árbitros e organização.",
    "Ao participar, a equipe declara conhecer e aceitar este regulamento.",
    "Os casos omissos são decididos pela organização do torneio, e as decisões são registradas no histórico de alterações.",
    t.obs ? `Observações da organização: ${t.obs}` : "",
  ]);

  return `REGULAMENTO - ${t.nome}\n\n${secoes.join("\n\n")}`;
}
