"use client";
import { useEffect, useState } from "react";
import Modal from "@/components/Modal";
import { adicionarEquipes, erroTexto } from "@/lib/acoes";
import { bolas } from "./CartaoJogo";
import { reinscricao, vidas, vidasMax } from "@/lib/motor";
import { configDe, type EquipeDB } from "@/lib/dados";
import MontarDuplas from "@/components/grupo/MontarDuplas";
import type { Ctx } from "./tipos";
import { siteUrl } from "@/lib/util";

const linhas = (s: string) => [...new Map(s.split("\n").map((x) => x.trim().replace(/^\d+\s*[.)-]\s+/, "").slice(0, 60)).filter(Boolean).map((x) => [x.toLowerCase(), x])).values()];

export default function Equipes({ ctx }: { ctx: Ctx }) {
  const { dados, sb, podeEditar, recarregar, aviso } = ctx;
  const { equipes, jogos, jogadores, torneio } = dados;
  const c = configDe(torneio);
  const sorteado = jogos.length > 0;
  const vd = vidas(c, equipes, jogos);
  const mx = vidasMax(c);
  const entraDepois = ["suico", "sorteio", "gp"].includes(c.formato);
  const reins = reinscricao(c, equipes, jogos);

  async function reinscrever(e: EquipeDB) {
    if (!reins || !window.confirm(`Confirmar o pagamento da reinscrição de ${e.nome}? A equipe volta com todas as vidas na rodada ${reins.rodada}.`)) return;
    const r = await sb.from("equipes").update({ reentrada: reins.rodada }).eq("id", e.id);
    if (r.error) return aviso(erroTexto(r.error) ?? "");
    aviso(`${e.nome} reinscrita para a rodada ${reins.rodada}.`);
    await recarregar();
  }
  const [contatos, setContatos] = useState<Record<string, string>>({});
  const [novo, setNovo] = useState(false);
  const [duplas, setDuplas] = useState(false);
  const [texto, setTexto] = useState("");
  const [editando, setEditando] = useState<EquipeDB | null>(null);
  const [aberta, setAberta] = useState<string | null>(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    if (!podeEditar) return;
    sb.from("equipes_contato").select("equipe_id,contato").eq("torneio_id", torneio.id).then(({ data }) => {
      setContatos(Object.fromEntries((data ?? []).map((x) => [x.equipe_id, x.contato ?? ""])));
    });
  }, [sb, podeEditar, torneio.id, equipes.length]);

  async function adicionar() {
    const ja = new Set(equipes.map((e) => e.nome.toLowerCase()));
    const l = linhas(texto).filter((x) => !ja.has(x.toLowerCase()));
    if (!l.length) return setErro("Digite pelo menos uma equipe que ainda não esteja na lista.");
    const e = await adicionarEquipes(sb, torneio.id, l, equipes.length);
    if (e) return setErro(e);
    setNovo(false);
    setTexto("");
    setErro("");
    aviso(l.length === 1 ? "Equipe adicionada." : `${l.length} equipes adicionadas.`);
    await recarregar();
  }

  async function salvarEquipe(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editando) return;
    const f = new FormData(e.currentTarget);
    const nome = String(f.get("nome") || "").trim();
    if (!nome) return setErro("O nome não pode ficar vazio.");
    if (equipes.some((x) => x.id !== editando.id && x.nome.toLowerCase() === nome.toLowerCase())) return setErro("Já existe uma equipe com esse nome.");
    const r = await sb.from("equipes").update({ nome, fora: f.get("fora") === "on" }).eq("id", editando.id);
    if (r.error) return setErro(erroTexto(r.error) ?? "");
    await sb.from("equipes_contato").upsert({ equipe_id: editando.id, torneio_id: torneio.id, contato: String(f.get("contato") || "").trim() });
    setEditando(null);
    setErro("");
    aviso("Equipe atualizada.");
    await recarregar();
  }

  async function remover() {
    if (!editando) return;
    const r = await sb.from("equipes").delete().eq("id", editando.id);
    if (r.error) return setErro(erroTexto(r.error) ?? "");
    setEditando(null);
    aviso("Equipe removida.");
    await recarregar();
  }

  async function addJogador(equipeId: string, e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const nome = String(f.get("nome") || "").trim();
    if (!nome) return;
    const n = String(f.get("numero") || "").trim();
    const r = await sb.from("jogadores").insert({ equipe_id: equipeId, torneio_id: torneio.id, nome, numero: n ? Number(n) : null });
    if (r.error) return aviso(erroTexto(r.error) ?? "");
    e.currentTarget.reset();
    await recarregar();
  }

  async function linkCapitao(eq: EquipeDB) {
    const { data, error } = await sb.rpc("capitao_link", { p_equipe: eq.id });
    if (error || !data) return aviso(error?.message || "Não foi possível gerar o link.");
    const url = `${siteUrl()}/capitao/${data}`;
    try { await navigator.clipboard.writeText(url); aviso(`Link do capitão de ${eq.nome} copiado. Mande pelo WhatsApp.`); }
    catch { window.prompt("Copie o link do capitão:", url); }
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-3xl">{equipes.length} equipes</h2>
        {podeEditar && (!sorteado || entraDepois) && <span className="flex flex-wrap gap-2">{torneio.grupo_id && <button className="btn btn-y" onClick={() => setDuplas(true)}>Montar duplas/trios do grupo</button>}<button className="btn btn-p" onClick={() => setNovo(true)}>+ Adicionar equipe</button></span>}
      </div>
      {sorteado && entraDepois && podeEditar && <p className="mt-1 text-sm text-mut">Equipes adicionadas agora entram com todas as vidas no próximo sorteio.</p>}
      {reins && podeEditar && <p className="mt-2 rounded-lg bg-am/30 p-3 font-semibold">Reinscrições abertas até o sorteio da rodada {reins.rodada}. Use o botão Reinscrever ao lado de quem pagou.</p>}
      <div className="mt-2">
        {equipes.length === 0 && <p className="text-mut">Nenhuma equipe cadastrada.</p>}
        {equipes.map((e) => {
          const jg = jogadores.filter((x) => x.equipe_id === e.id);
          return (
            <div key={e.id} className="border-b border-lin py-2">
              <div className="grid grid-cols-[1fr_auto_auto] items-center gap-3">
                <button className="text-left" onClick={() => setAberta(aberta === e.id ? null : e.id)} aria-expanded={aberta === e.id}>
                  <b className="[overflow-wrap:anywhere]">{e.nome}</b>
                  <span className="ml-2 text-sm text-mut">{jg.length ? `${jg.length} jogadores` : ""}</span>
                  {podeEditar && contatos[e.id] && <><br /><span className="text-sm text-mut">{contatos[e.id]}</span></>}
                </button>
                <span className="flex items-center gap-2">
                  {e.reentrada ? <span className="tag">Reinscrita</span> : null}
                  {e.fora ? <span className="tag">Desistiu</span> : sorteado && (vd[e.id] ?? 0) <= 0 ? <span className="tag">Eliminada</span> : mx > 1 ? bolas(vd[e.id] ?? 0, mx) : null}
                  {podeEditar && <button className="btn" onClick={() => linkCapitao(e)} aria-label={`Link do capitão de ${e.nome}`}>Link do capitão</button>}
                  {podeEditar && reins?.ids.includes(e.id) && <button className="btn btn-y" onClick={() => reinscrever(e)}>Reinscrever</button>}
                </span>
                {podeEditar && <button className="btn" onClick={() => { setErro(""); setEditando(e); }} aria-label={`Editar ${e.nome}`}>Editar</button>}
              </div>
              {aberta === e.id && (
                <div className="mt-2 rounded-lg bg-pn p-3">
                  {jg.length === 0 && <p className="text-sm text-mut">Nenhum jogador cadastrado.</p>}
                  <ul className="grid gap-1">
                    {jg.map((x) => (
                      <li key={x.id} className="flex items-center justify-between gap-2">
                        <span>{x.numero != null && <b className="mr-2">{x.numero}</b>}{x.nome}</span>
                        {podeEditar && <button className="text-sm text-co underline" onClick={async () => { await sb.from("jogadores").delete().eq("id", x.id); await recarregar(); }}>Remover</button>}
                      </li>
                    ))}
                  </ul>
                  {podeEditar && (
                    <form className="mt-3 flex flex-wrap gap-2" onSubmit={(ev) => addJogador(e.id, ev)}>
                      <input name="nome" placeholder="Nome do jogador" className="campo min-w-0 flex-1" maxLength={80} />
                      <input name="numero" placeholder="Nº" inputMode="numeric" className="campo !w-20" maxLength={3} />
                      <button className="btn">Adicionar</button>
                    </form>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <Modal aberto={novo} onFechar={() => setNovo(false)}>
        <h2 className="text-3xl">Adicionar equipes</h2>
        <label className="rotulo">Uma por linha<small>Podem ser times, duplas, trios ou jogadores. Dá para colar uma lista pronta.</small>
          <textarea className="campo" rows={8} value={texto} onChange={(e) => setTexto(e.target.value)} />
        </label>
        {erro && <p role="alert" className="font-semibold text-co">{erro}</p>}
        <div className="flex justify-end gap-2"><button className="btn" onClick={() => setNovo(false)}>Cancelar</button><button className="btn btn-p" onClick={adicionar}>Adicionar</button></div>
      </Modal>

      <Modal aberto={!!editando} onFechar={() => setEditando(null)}>
        {editando && (
          <form onSubmit={salvarEquipe} className="grid gap-4">
            <h2 className="text-3xl">Editar equipe</h2>
            <label className="rotulo">Nome<input name="nome" defaultValue={editando.nome} className="campo" maxLength={60} /></label>
            <label className="rotulo">Responsável, jogadores ou contato<input name="contato" defaultValue={contatos[editando.id] ?? ""} className="campo" maxLength={160} /></label>
            {sorteado && (
              <label className="flex min-h-11 items-center gap-2.5 font-semibold"><input type="checkbox" name="fora" defaultChecked={editando.fora} className="h-5 w-5 accent-az" />Desistiu do torneio</label>
            )}
            {erro && <p role="alert" className="font-semibold text-co">{erro}</p>}
            <div className="flex flex-wrap justify-between gap-2">
              <div>{!sorteado && <button type="button" className="btn btn-r" onClick={remover}>Remover</button>}</div>
              <div className="flex gap-2"><button type="button" className="btn" onClick={() => setEditando(null)}>Cancelar</button><button className="btn btn-p">Salvar</button></div>
            </div>
          </form>
        )}
      </Modal>
      {torneio.grupo_id && <MontarDuplas ctx={ctx} aberto={duplas} onFechar={() => setDuplas(false)} />}
    </>
  );
}
