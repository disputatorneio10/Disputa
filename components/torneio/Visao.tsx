"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabaseNavegador } from "@/lib/supabase/client";
import { carregarDados, configDe, nomeEquipe, type Dados } from "@/lib/dados";
import { ESPORTES, FORMATOS, periodo, siteUrl } from "@/lib/util";
import { apagarJogos, atualizarJogo, lancarResultado, salvarSorteio } from "@/lib/acoes";
import { invalida, reinscricao, nomeRodada, passosRoleta, proxima, ultimaRodada, vidas, vidasMax, type Jogo, type JogoNovo } from "@/lib/motor";
import Modal from "@/components/Modal";
import Roleta from "@/components/Roleta";
import CartaoJogo, { ondeJogo } from "./CartaoJogo";
import ModalJogo, { type Edicao } from "./ModalJogo";
import Chave from "./Chave";
import Classificacao from "./Classificacao";
import Agenda from "./Agenda";
import Propostas from "./Propostas";
import Artilharia from "./Artilharia";
import { programar } from "@/lib/agenda";
import Pagamentos from "./Pagamentos";
import Regulamento from "./Regulamento";
import Inscricoes from "./Inscricoes";
import Equipes from "./Equipes";
import Config from "./Config";
import { compartilharImagem, imagemRodada } from "@/lib/imagem";
import type { Ctx } from "./tipos";

export type Papel = "dono" | "organizador" | "admin" | "mesario" | "publico";

type Aba = "jogos" | "chave" | "agenda" | "artilharia" | "tabela" | "equipes" | "inscricoes" | "regulamento" | "pagamentos" | "config";

export default function Visao({ inicial, papel }: { inicial: Dados; papel: Papel }) {
  const sb = useMemo(() => supabaseNavegador(), []);
  const [dados, setDados] = useState(inicial);
  const [aba, setAba] = useState<Aba>("jogos");
  const [rod, setRod] = useState<number | null>(null);
  const [msg, setMsg] = useState("");
  const [jogo, setJogo] = useState<Jogo | null>(null);
  const [roleta, setRoleta] = useState<{ nova: JogoNovo[]; grupos?: Record<string, number> } | null>(null);
  const [agendar, setAgendar] = useState(false);
  const [confirma, setConfirma] = useState<{ titulo: string; texto: string; ok: string; fn: () => Promise<void> } | null>(null);
  const podeEditar = papel === "dono" || papel === "organizador" || papel === "admin";
  const podeLancar = podeEditar || papel === "mesario";
  const { torneio: t, equipes, jogos, patrocinadores, eventos, jogadores } = dados;
  const temSumula = ["futsal", "futebol", "society"].includes(t.esporte);
  const c = useMemo(() => configDe(t), [t]);
  const esp = ESPORTES[t.esporte] ?? ESPORTES.outro;
  const aviso = useCallback((m: string) => { setMsg(m); setTimeout(() => setMsg(""), 4500); }, []);

  const recarregar = useCallback(async () => {
    const d = await carregarDados(sb, { id: t.id });
    if (d) setDados(d);
  }, [sb, t.id]);

  useEffect(() => {
    const i = setInterval(() => { if (!document.hidden && !jogo && !roleta) recarregar(); }, 15000);
    return () => clearInterval(i);
  }, [recarregar, jogo, roleta]);

  const ctx: Ctx = { dados, sb, podeEditar, podeLancar, recarregar, aviso };
  const u = ultimaRodada(jogos);
  const r = rod && rod <= u ? rod : u;
  const doRod = jogos.filter((j) => j.rodada === r);
  const vd = useMemo(() => (vidasMax(c) > 1 ? vidas(c, equipes, jogos) : undefined), [c, equipes, jogos]);
  const prox = useMemo(() => proxima(c, equipes, jogos), [c, equipes, jogos]);
  const reins = useMemo(() => reinscricao(c, equipes, jogos), [c, equipes, jogos]);
  const elim = c.formato !== "liga";
  const abas: [Aba, string][] = [["jogos", "Jogos"], ...(elim ? [["chave", "Chave"] as [Aba, string]] : []), ["agenda", "Agenda"], ...(temSumula || eventos.length ? [["artilharia", "Artilharia"] as [Aba, string]] : []), ["tabela", "Classificação"], ["equipes", "Equipes"], ["regulamento", "Regulamento"], ...(podeEditar ? [["inscricoes", "Inscrições"] as [Aba, string]] : []), ...(t.grupo_id ? [["pagamentos", "Pagamentos"] as [Aba, string]] : []), ...(podeEditar ? [["config", "Configurações"] as [Aba, string]] : [])];
  const campeao = "campeao" in prox ? prox.campeao : null;
  const usaRoleta = t.modo_sorteio === "roleta" && ["sorteio", "gp", "suico", "mata"].includes(c.formato);

  async function aplicar(nova: JogoNovo[], grupos?: Record<string, number>) {
    const e = await salvarSorteio(sb, t.id, nova, grupos);
    if (e) return aviso(e);
    setRod(null);
    aviso(c.formato === "liga" ? "Tabela gerada." : "Sorteio feito.");
    await recarregar();
  }

  function sortear() {
    const p = proxima(c, equipes, jogos);
    if ("erro" in p) return aviso(p.erro);
    if (!("nova" in p)) return;
    if (usaRoleta && p.nova.length) setRoleta(p);
    else aplicar(p.nova, p.grupos);
  }

  async function refazer(lista: Jogo[]) {
    const restante = jogos.filter((j) => !lista.some((x) => x.id === j.id));
    const p = proxima(c, equipes, restante);
    if (!("nova" in p)) return;
    const velhos = lista.filter((j) => j.b);
    p.nova.filter((j) => j.b).forEach((j, k) => {
      const o = velhos[k];
      if (o) Object.assign(j, { data: o.data, hora: o.hora, local: o.local, quadra: o.quadra });
    });
    const e1 = await apagarJogos(sb, lista.map((j) => j.id));
    if (e1) return aviso(e1);
    const e2 = await salvarSorteio(sb, t.id, p.nova, p.grupos);
    if (e2) return aviso(e2);
    aviso("Novo sorteio feito.");
    await recarregar();
  }

  async function salvarJogo(j: Jogo, e: Edicao): Promise<string | void> {
    const resultadoMudou = e.venc !== j.venc || e.sa !== j.sa || e.sb !== j.sb;
    const depois = resultadoMudou ? invalida(c, jogos, j, e) : [];
    const gravar = async () => {
      const r1 = await lancarResultado(sb, j.id, { sa: e.sa, sb: e.sb, venc: e.venc, wo: e.wo, vivo: e.vivo, partidas: e.partidas });
      if (r1) return r1;
      if (podeEditar) {
        const r2 = await atualizarJogo(sb, j.id, { data: e.data, hora: e.hora, local: e.local, quadra: e.quadra, obs: e.obs });
        if (r2) return r2;
      }
      setJogo(null);
      aviso(e.venc ? "Resultado salvo." : "Jogo atualizado.");
      await recarregar();
    };
    if (depois.length) {
      if (!podeEditar) return "Esse resultado já foi usado em rodadas seguintes. Peça ao organizador para corrigir.";
      setJogo(null);
      setConfirma({
        titulo: "Refazer as rodadas seguintes?",
        texto: `Essa mudança altera quem segue no torneio. ${depois.length === 1 ? "O jogo sorteado" : `Os ${depois.length} jogos sorteados`} depois dela serão apagados, com os resultados.`,
        ok: "Mudar e apagar",
        fn: async () => {
          const ea = await apagarJogos(sb, depois.map((x) => x.id));
          if (ea) return aviso(ea);
          await gravar();
        },
      });
      return;
    }
    return gravar();
  }

  const resumo = (n: number) =>
    `*${t.nome}*\n${nomeRodada(c, jogos, n)}\n\n` +
    jogos.filter((j) => j.rodada === n).map((j) => (j.b ? (j.venc ? `${nomeEquipe(equipes, j.a)} ${j.sa ?? (j.venc === "a" ? "V" : "")} x ${j.sb ?? (j.venc === "b" ? "V" : "")} ${nomeEquipe(equipes, j.b)}${j.wo ? " (W.O.)" : ""}` : `${nomeEquipe(equipes, j.a)} x ${nomeEquipe(equipes, j.b)}\n${ondeJogo(j)}`) : `${c.formato === "suico" ? "Chapéu" : "Folga"}: ${nomeEquipe(equipes, j.a)}`)).join("\n\n") +
    `\n\n${siteUrl()}/t/${t.slug}`;

  async function gerarImagem(n: number) {
    const js = jogos.filter((j) => j.rodada === n && j.b);
    if (!js.length) return aviso("Esta rodada não tem jogos para a imagem.");
    const dia = (d: string | null) => (d ? new Date(d + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" }).replace(".", "") : "");
    const lin = js.map((j) => ({
      hora: [dia(j.data), j.hora].filter(Boolean).join(" ") || `Jogo ${j.n}`,
      a: nomeEquipe(equipes, j.a), b: nomeEquipe(equipes, j.b),
      placar: j.venc ? `${j.sa ?? (j.venc === "a" ? "V" : "")} x ${j.sb ?? (j.venc === "b" ? "V" : "")}` : "x",
      onde: j.quadra || j.local || "",
      brasaoA: equipes.find((e) => e.id === j.a)?.brasao, brasaoB: equipes.find((e) => e.id === j.b)?.brasao,
    }));
    const blob = await imagemRodada(t.nome, nomeRodada(c, jogos, n), lin, `${siteUrl().replace(/^https?:\/\//, "")}/t/${t.slug}`);
    if (!blob) return aviso("Não foi possível criar a imagem neste aparelho.");
    const r = await compartilharImagem(blob, `${t.slug}-rodada-${n}.png`);
    if (r === "baixada") aviso("Imagem baixada. É só postar.");
  }

  const rodadaSemResultado = doRod.length > 0 && doRod.every((j) => !j.venc && !j.vivo);
  const podeRefazer = podeEditar && r === u && rodadaSemResultado && (doRod[0]?.fase === "e" || false);
  const rotuloSortear = c.formato === "liga" ? "Gerar tabela de jogos" : c.formato === "grupos" ? "Sortear grupos" : "Sortear primeira rodada";

  function conteudoJogos() {
    if (!jogos.length)
      return (
        <>
          <h2 className="text-3xl">{equipes.length} equipes inscritas</h2>
          <div className="cartao mt-3 grid justify-items-start gap-3 p-6">
            <p>{equipes.length < 2 ? "Cadastre as equipes para fazer o sorteio." : "Confira a lista de equipes e use o + para adicionar mais."}</p>
            {podeEditar && (
              <div className="flex flex-wrap gap-2">
                {equipes.length > 1 && <button className="btn btn-p" onClick={sortear}>{rotuloSortear}</button>}
                <button className="btn" onClick={() => setAba("equipes")}>Adicionar equipes</button>
              </div>
            )}
            {podeEditar && c.formato === "suico" && ![8, 16, 32].includes(equipes.length) && equipes.length > 0 && <p className="text-sm text-mut">Dica: com 8, 16 ou 32 equipes as rodadas ficam mais redondas, mas qualquer número funciona.</p>}
          </div>
        </>
      );
    const pend = "falta" in prox ? prox.falta : 0;
    return (
      <>
        {campeao && (
          <div className="mb-5 flex items-center gap-4 rounded-xl bg-am p-5 text-nv">
            <span className="text-5xl" aria-hidden="true">🏆</span>
            <div><p className="font-semibold">Campeão</p><h2 className="text-4xl">{nomeEquipe(equipes, campeao)}</h2></div>
          </div>
        )}
        {podeEditar && "nova" in prox && (
          <div className="cartao mb-4 flex flex-wrap items-center justify-between gap-3">
            <span>{jogos.some((j) => j.fase === "e") ? "Rodada encerrada." : "Fase de grupos encerrada."} {vd ? `${Object.values(vd).filter((x) => x > 0).length} equipes seguem na disputa.` : ""}</span>
            <button className="btn btn-p" onClick={sortear}>{vd ? "Sortear próxima rodada" : "Gerar próxima fase"}</button>
          </div>
        )}
        {podeLancar && <Propostas sb={sb} torneioId={t.id} jogos={jogos} equipes={equipes} aviso={aviso} recarregar={recarregar} />}
        {podeEditar && reins && "nova" in prox && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-am/30 p-4">
            <span className="font-semibold">Reinscrições abertas: {reins.ids.length} {reins.ids.length === 1 ? "equipe eliminada pode voltar" : "equipes eliminadas podem voltar"} na rodada {reins.rodada}. Marque quem pagou antes de sortear.</span>
            <button className="btn" onClick={() => setAba("equipes")}>Ver equipes</button>
          </div>
        )}
        {"falta" in prox && podeLancar && <p className="mb-4 text-mut">{pend === 1 ? "Falta 1 resultado" : `Faltam ${pend} resultados`} para seguir à próxima {jogos.some((j) => j.fase === "e") ? "rodada" : "fase"}.</p>}
        {"erro" in prox && podeEditar && <p className="mb-4 font-semibold text-co">{prox.erro}</p>}
        <div className="flex gap-1.5 overflow-x-auto pb-2" aria-label="Rodadas">
          {Array.from({ length: u }, (_, i) => i + 1).map((n) => {
            const nm = nomeRodada(c, jogos, n);
            return <button key={n} aria-pressed={n === r} onClick={() => setRod(n)} className={`min-h-11 flex-none rounded-full border-[1.5px] px-4 font-semibold ${n === r ? "border-nv bg-nv text-white" : "border-lin"}`}>{nm}</button>;
          })}
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-3xl">{nomeRodada(c, jogos, r)}</h2>
          <div className="flex flex-wrap gap-2">
            {podeEditar && <button className="btn" onClick={() => setAgendar(true)}>Programar jogos</button>}
            <button className="btn" onClick={async () => { try { await navigator.clipboard.writeText(resumo(r)); aviso("Copiado. É só colar no WhatsApp."); } catch { aviso("O navegador não deixou copiar."); } }}>Copiar para WhatsApp</button>
            <button className="btn" onClick={() => gerarImagem(r)}>Imagem para compartilhar</button>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(min(100%,340px),1fr))] gap-2.5">
          {doRod.map((j) => <CartaoJogo key={j.id} jogo={j} equipes={equipes} vd={vd} mx={vidasMax(c)} suico={c.formato === "suico"} onClick={j.b && podeLancar ? () => setJogo(j) : undefined} />)}
        </div>
        {(podeRefazer || (podeEditar && r === u && rodadaSemResultado && doRod[0]?.fase === "e")) && (
          <div className="mt-5 flex flex-wrap gap-2">
            {podeRefazer && <button className="btn" onClick={() => refazer(doRod)}>Refazer sorteio</button>}
            <button className="btn btn-r" onClick={() => setConfirma({ titulo: "Apagar esta rodada?", texto: "Os jogos e resultados dela serão apagados e o torneio volta à rodada anterior.", ok: "Apagar", fn: async () => { const e = await apagarJogos(sb, doRod.map((j) => j.id)); if (e) return aviso(e); setRod(null); aviso("Rodada apagada."); await recarregar(); } })}>Apagar esta rodada</button>
          </div>
        )}
        {podeEditar && doRod[0]?.fase === "g" && !jogos.some((j) => j.venc || j.vivo) && (
          <div className="mt-5"><button className="btn" onClick={() => refazer(jogos)}>Refazer sorteio</button></div>
        )}
      </>
    );
  }

  return (
    <>
      <section className="bg-[radial-gradient(60%_120%_at_100%_0,#1c54aa,#1c54aa00_70%),radial-gradient(45%_110%_at_0_0,#174a99,#174a9900_70%)] bg-nv text-white">
        <div className="mx-auto max-w-6xl px-4 pt-6">
          <h1 className="text-[clamp(34px,6vw,52px)] [overflow-wrap:anywhere]">{t.nome}</h1>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 font-medium">
            <span>{t.esporte === "outro" && t.esporte_outro ? t.esporte_outro : esp.nome}</span>
            <span>{FORMATOS[c.formato].nome}</span>
            <span>{periodo(t.ini, t.fim)}</span>
            {t.local && <span>{t.local}</span>}
            <span>{equipes.length} equipes</span>
            {papel === "mesario" && <span className="rounded-full bg-am px-2.5 text-sm font-semibold text-nv">Mesário</span>}
          </div>
          {t.obs && <p className="mt-2 max-w-3xl text-sm text-white/80">{t.obs}</p>}
          <div role="tablist" className="no-print mt-5 flex gap-1 overflow-x-auto">
            {abas.map(([k, n]) => (
              <button key={k} role="tab" aria-selected={aba === k} onClick={() => setAba(k)} className={`min-h-11 flex-none rounded-t-lg px-4 font-semibold ${aba === k ? "bg-white text-nv" : "text-white hover:bg-white/10"}`}>{n}</button>
            ))}
          </div>
        </div>
      </section>
      <main className="mx-auto max-w-6xl px-4 pb-24 pt-6">
        {aba === "jogos" && conteudoJogos()}
        {aba === "chave" && <Chave c={c} equipes={equipes} jogos={jogos} onJogo={podeLancar ? (j) => j.b && setJogo(j) : undefined} />}
        {aba === "artilharia" && <Artilharia eventos={eventos} jogadores={jogadores} equipes={equipes} jogos={jogos} />}
        {aba === "agenda" && <Agenda c={c} t={t} equipes={equipes} jogos={jogos} onJogo={podeLancar ? setJogo : undefined} />}
        {aba === "tabela" && <Classificacao c={c} equipes={equipes} jogos={jogos} />}
        {aba === "equipes" && <Equipes ctx={ctx} />}
        {aba === "regulamento" && <Regulamento ctx={ctx} />}
        {aba === "inscricoes" && podeEditar && <Inscricoes ctx={ctx} />}
        {aba === "pagamentos" && <Pagamentos ctx={ctx} />}
        {aba === "config" && podeEditar && <Config ctx={ctx} />}
        {patrocinadores.length > 0 && (
          <footer className="mt-12 border-t border-lin pt-4">
            <p className="mb-2 text-sm text-mut">Patrocinadores</p>
            <div className="flex flex-wrap items-center gap-6">
              {patrocinadores.map((p) => {
                const corpo = p.logo_url ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={p.logo_url} alt={p.nome} className="max-h-12 w-auto" /> : <b>{p.nome}</b>;
                return p.url && /^https?:\/\//.test(p.url) ? <a key={p.id} href={p.url} target="_blank" rel="noreferrer noopener sponsored">{corpo}</a> : <span key={p.id}>{corpo}</span>;
              })}
            </div>
          </footer>
        )}
      </main>

      {msg && <div role="status" className="fixed bottom-4 left-1/2 z-50 w-max max-w-[calc(100vw-24px)] -translate-x-1/2 rounded-xl bg-nv px-4 py-2.5 font-semibold text-white shadow-lg">{msg}</div>}

      <Modal aberto={!!jogo} onFechar={() => setJogo(null)}>
        {jogo && <ModalJogo key={jogo.id} jogo={jogo} equipes={equipes} esporte={t.esporte} podeEditar={podeEditar} modelo={c.partidas} regra={c.regraConfronto} limite={t.limite_pontos} sumula={temSumula ? { eventos: eventos.filter((x) => x.jogo_id === jogo.id), jogadores, onAdd: async (ev) => { const { error } = await sb.from("eventos_jogo").insert({ ...ev, jogo_id: jogo.id, torneio_id: t.id }); if (error) return error.message; await recarregar(); }, onRemover: async (id) => { await sb.from("eventos_jogo").delete().eq("id", id); await recarregar(); } } : undefined} onPresenca={async (lado, v) => { const { error } = await sb.rpc("jogo_checkin", { p_jogo: jogo.id, p_lado: lado, p_valor: v }); if (error) aviso(error.message); else recarregar(); }} onCancelar={() => setJogo(null)} onSalvar={(e) => salvarJogo(jogo, e)} onLimpar={() => { const j = jogo; salvarJogo(j, { sa: null, sb: null, venc: null, wo: false, vivo: false, data: j.data, hora: j.hora, local: j.local, quadra: j.quadra, obs: j.obs, partidas: null }); }} />}
      </Modal>

      <Modal aberto={!!roleta} onFechar={() => setRoleta(null)}>
        {roleta && (
          <Roleta
            passos={passosRoleta(roleta.nova, c.formato === "suico")}
            nome={(id) => nomeEquipe(equipes, id)}
            onCancelar={() => setRoleta(null)}
            onConfirmar={async () => { const r2 = roleta; setRoleta(null); await aplicar(r2.nova, r2.grupos); }}
          />
        )}
      </Modal>

      <Modal aberto={!!confirma} onFechar={() => setConfirma(null)}>
        {confirma && (
          <>
            <h2 className="text-3xl">{confirma.titulo}</h2>
            <p>{confirma.texto}</p>
            <div className="flex justify-end gap-2"><button className="btn" onClick={() => setConfirma(null)}>Cancelar</button><button className="btn btn-p" onClick={async () => { const f = confirma.fn; setConfirma(null); await f(); }}>{confirma.ok}</button></div>
          </>
        )}
      </Modal>

      <Modal aberto={agendar} onFechar={() => setAgendar(false)}>
        {agendar && <Agendar jogos={doRod.filter((j) => j.b && !j.venc)} todos={jogos.filter((j) => j.b && !j.venc)} unidade={esp.local} t={t} onFechar={() => setAgendar(false)} onSalvar={async (patches) => { for (const [id, p] of patches) { const e = await atualizarJogo(sb, id, p); if (e) return aviso(e); } setAgendar(false); aviso("Jogos programados."); await recarregar(); }} />}
      </Modal>
    </>
  );
}

function Agendar({ jogos, todos, unidade, t, onSalvar, onFechar }: { jogos: Jogo[]; todos: Jogo[]; unidade: string; t: { ini: string | null; local: string | null }; onSalvar: (p: [string, Partial<Jogo>][]) => void; onFechar: () => void }) {
  const [escopo, setEscopo] = useState<"rodada" | "todos">("rodada");
  const [d, setD] = useState(jogos[0]?.data || t.ini || "");
  const [h, setH] = useState(jogos[0]?.hora || "");
  const [m, setM] = useState(40);
  const [q, setQ] = useState(1);
  const [lim, setLim] = useState("");
  const [l, setL] = useState(jogos[0]?.local || t.local || "");
  const [erro, setErro] = useState("");
  const alvo = escopo === "rodada" ? jogos : todos;
  function ok(e: React.FormEvent) {
    e.preventDefault();
    if (!alvo.length) return setErro("Não há jogos sem resultado para marcar.");
    if (!d || !h) return setErro("Escolha a data e a hora do primeiro jogo.");
    const quadras = Array.from({ length: Math.max(1, q) }, (_, i) => `${unidade} ${i + 1}`);
    const marcas = programar(alvo, { data: d, hora: h, duracao: m, quadras: q > 1 ? quadras : [], limite: lim || undefined });
    onSalvar(marcas.map((x) => [x.id, { data: x.data, hora: x.hora, local: l.trim() || null, quadra: q > 1 ? x.quadra : null }]));
  }
  return (
    <form onSubmit={ok} className="grid gap-4">
      <h2 className="text-3xl">Programar jogos</h2>
      <p className="text-mut">O sistema distribui os jogos por horário e {unidade.toLowerCase()}, sem pôr a mesma equipe em dois jogos ao mesmo tempo e dando um descanso quando dá. Depois dá para mudar um por um tocando no jogo.</p>
      <label className="rotulo">Quais jogos
        <select className="campo" value={escopo} onChange={(e) => setEscopo(e.target.value as "rodada" | "todos")}>
          <option value="rodada">Só desta rodada ({jogos.length})</option>
          <option value="todos">Todos os que ainda não têm resultado ({todos.length})</option>
        </select>
      </label>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-3">
        <label className="rotulo">Data do primeiro dia<input type="date" className="campo" value={d} onChange={(e) => setD(e.target.value)} /></label>
        <label className="rotulo">Hora do primeiro jogo<input type="time" className="campo" value={h} onChange={(e) => setH(e.target.value)} /></label>
        <label className="rotulo">Minutos por jogo (com intervalo)<input type="number" min={1} max={600} className="campo" value={m} onChange={(e) => setM(Number(e.target.value))} /></label>
        <label className="rotulo">{unidade}s disponíveis<input type="number" min={1} max={20} className="campo" value={q} onChange={(e) => setQ(Number(e.target.value))} /></label>
        <label className="rotulo">Hora de encerrar o dia (opcional)<input type="time" className="campo" value={lim} onChange={(e) => setLim(e.target.value)} /></label>
      </div>
      <label className="rotulo">Local<input className="campo" value={l} maxLength={80} onChange={(e) => setL(e.target.value)} /></label>
      {erro && <p role="alert" className="font-semibold text-co">{erro}</p>}
      <div className="flex justify-end gap-2"><button type="button" className="btn" onClick={onFechar}>Cancelar</button><button className="btn btn-p">Programar</button></div>
    </form>
  );
}
