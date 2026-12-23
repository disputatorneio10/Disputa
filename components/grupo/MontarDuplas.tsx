"use client";
import { useEffect, useState } from "react";
import Modal from "@/components/Modal";
import { erroTexto } from "@/lib/acoes";
import { embaralhar } from "@/lib/motor";
import type { Ctx } from "@/components/torneio/tipos";

interface GJ { id: string; nome: string }
/** equipes montadas: lista de listas de nomes; a última posição "sem" guarda quem ficou de fora */
type Times = string[][];

export default function MontarDuplas({ ctx, aberto, onFechar }: { ctx: Ctx; aberto: boolean; onFechar: () => void }) {
  const { dados, sb, recarregar, aviso } = ctx;
  const { torneio, equipes, jogadores } = dados;
  const [todos, setTodos] = useState<GJ[]>([]);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [tam, setTam] = useState(2);
  const [times, setTimes] = useState<Times>([]);
  const [sobra, setSobra] = useState<string[]>([]);
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);

  const jaNoTorneio = new Set(jogadores.map((j) => j.nome.toLowerCase()));
  useEffect(() => {
    if (!aberto || !torneio.grupo_id) return;
    sb.from("grupo_jogadores").select("id,nome").eq("grupo_id", torneio.grupo_id).order("nome").then(({ data }) => {
      const l = (data ?? []).filter((x) => !jaNoTorneio.has(x.nome.toLowerCase()));
      setTodos(l);
      setSel(new Set(l.map((x) => x.nome)));
      setTimes([]); setSobra([]); setErro("");
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto, torneio.grupo_id, sb]);

  function sortear() {
    const nomes = embaralhar(todos.filter((x) => sel.has(x.nome)).map((x) => x.nome));
    const t: Times = [];
    for (let i = 0; i + tam <= nomes.length; i += tam) t.push(nomes.slice(i, i + tam));
    setTimes(t);
    setSobra(nomes.slice(t.length * tam));
    setErro("");
  }
  function mover(nome: string, de: number, para: number) {
    // de/para: índice do time, ou -1 = sem time
    const t = times.map((x) => [...x]);
    let s = [...sobra];
    if (de === -1) s = s.filter((x) => x !== nome); else t[de] = t[de].filter((x) => x !== nome);
    if (para === -1) s.push(nome);
    else if (para === t.length) t.push([nome]);
    else t[para].push(nome);
    setTimes(t.filter((x) => x.length));
    setSobra(s);
  }
  const nomeTime = (l: string[]) => l.join(" / ").slice(0, 60);

  async function criar() {
    const validos = times.filter((x) => x.length);
    if (!validos.length) return setErro("Sorteie ou monte pelo menos uma equipe.");
    const nomes = validos.map(nomeTime);
    if (new Set(nomes.map((n) => n.toLowerCase())).size !== nomes.length) return setErro("Há duas equipes com o mesmo nome.");
    if (nomes.some((n) => equipes.some((e) => e.nome.toLowerCase() === n.toLowerCase()))) return setErro("Alguma dessas equipes já existe no torneio.");
    setOcupado(true);
    const r = await sb.from("equipes").insert(nomes.map((nome, i) => ({ torneio_id: torneio.id, nome, ordem: equipes.length + i }))).select("id,nome");
    if (r.error || !r.data) { setOcupado(false); return setErro(erroTexto(r.error) ?? "Não foi possível criar."); }
    const porNome = new Map(r.data.map((e) => [e.nome, e.id]));
    const linhas = validos.flatMap((l) => l.map((n) => ({ equipe_id: porNome.get(nomeTime(l)), torneio_id: torneio.id, nome: n })));
    const j = await sb.from("jogadores").insert(linhas);
    setOcupado(false);
    if (j.error) return setErro(erroTexto(j.error) ?? "");
    aviso(`${nomes.length} equipe(s) criada(s) com os jogadores do grupo.`);
    onFechar();
    await recarregar();
  }

  const alterna = (n: string) => setSel((p) => { const q = new Set(p); if (q.has(n)) q.delete(n); else q.add(n); return q; });

  return (
    <Modal aberto={aberto} onFechar={onFechar} largo>
      <h2 className="text-3xl">Montar duplas/trios do grupo</h2>
      {todos.length === 0 ? <p className="text-mut">Todos os jogadores do grupo já estão neste torneio, ou o grupo ainda não tem jogadores.</p> : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-semibold">Equipes de:</span>
            {[1, 2, 3].map((n) => <button key={n} className={`btn ${tam === n ? "btn-p" : ""}`} onClick={() => setTam(n)}>{n === 1 ? "Individual" : n === 2 ? "Duplas" : "Trios"}</button>)}
          </div>
          <fieldset className="grid gap-1">
            <legend className="rotulo">Quem joga hoje ({sel.size} de {todos.length})</legend>
            <div className="flex flex-wrap gap-2">
              {todos.map((x) => <label key={x.id} className="tag cursor-pointer"><input type="checkbox" checked={sel.has(x.nome)} onChange={() => alterna(x.nome)} /> {x.nome}</label>)}
            </div>
            <div className="flex gap-2 text-sm"><button className="underline" onClick={() => setSel(new Set(todos.map((x) => x.nome)))}>marcar todos</button><button className="underline" onClick={() => setSel(new Set())}>desmarcar</button></div>
          </fieldset>
          <button className="btn btn-p justify-self-start" onClick={sortear} disabled={sel.size < tam}>{times.length ? "Sortear de novo" : "Sortear equipes"}</button>

          {times.length > 0 && (
            <div className="grid gap-2">
              <p className="text-sm text-mut">Pode ajustar na mão: mude o jogador de equipe no seletor ao lado do nome.</p>
              {times.map((l, i) => (
                <div key={i} className="cartao grid gap-1">
                  <b className="[overflow-wrap:anywhere]">{nomeTime(l)}</b>
                  <div className="flex flex-wrap gap-2">
                    {l.map((n) => (
                      <span key={n} className="tag">{n}
                        <select className="ml-1 bg-transparent text-xs" aria-label={`Mover ${n}`} value="" onChange={(e) => { if (e.target.value !== "") mover(n, i, Number(e.target.value)); }}>
                          <option value="">mover…</option>
                          {times.map((_, k) => k !== i && <option key={k} value={k}>para {k + 1}</option>)}
                          <option value={times.length}>nova equipe</option>
                          <option value={-1}>deixar de fora</option>
                        </select>
                      </span>
                    ))}
                  </div>
                </div>
              ))}
              {sobra.length > 0 && (
                <div className="cartao grid gap-1">
                  <b>Ficaram de fora ({sobra.length})</b>
                  <div className="flex flex-wrap gap-2">
                    {sobra.map((n) => (
                      <span key={n} className="tag">{n}
                        <select className="ml-1 bg-transparent text-xs" aria-label={`Colocar ${n}`} value="" onChange={(e) => { if (e.target.value !== "") mover(n, -1, Number(e.target.value)); }}>
                          <option value="">colocar…</option>
                          {times.map((_, k) => <option key={k} value={k}>na equipe {k + 1}</option>)}
                          <option value={times.length}>nova equipe</option>
                        </select>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}
      {erro && <p role="alert" className="font-semibold text-co">{erro}</p>}
      <div className="flex justify-end gap-2">
        <button className="btn" onClick={onFechar}>Cancelar</button>
        <button className="btn btn-p" disabled={ocupado || !times.length} onClick={criar}>Criar {times.length || ""} equipe(s)</button>
      </div>
    </Modal>
  );
}
