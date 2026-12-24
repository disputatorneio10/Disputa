"use client";
import { useState } from "react";
import { confronto, type Jogo, type Partida } from "@/lib/motor";
import { ESPORTES } from "@/lib/util";
import { nomeEquipe } from "@/lib/dados";
import type { Equipe } from "@/lib/motor";
import { quemFez, type Evento, type JogadorRef } from "@/lib/sumula";

export interface Edicao {
  sa: number | null;
  sb: number | null;
  venc: Jogo["venc"];
  wo: boolean;
  vivo: boolean;
  data: string | null;
  hora: string | null;
  local: string | null;
  quadra: string | null;
  obs: string | null;
  partidas: Partida[] | null;
}

export default function ModalJogo({
  jogo: j, equipes, esporte, podeEditar, modelo, regra, limite, sumula, onPresenca, onSalvar, onLimpar, onCancelar,
}: { jogo: Jogo; equipes: Equipe[]; esporte: string; podeEditar: boolean; modelo?: string[]; regra?: "pontos" | "partidas"; limite?: number | null; sumula?: { eventos: Evento[]; jogadores: JogadorRef[]; onAdd: (e: Omit<Evento, "id" | "jogo_id">) => Promise<string | void>; onRemover: (id: string) => Promise<void> }; onPresenca?: (lado: "a" | "b", presente: boolean) => void; onSalvar: (e: Edicao) => string | void | Promise<string | void>; onLimpar: () => void; onCancelar: () => void }) {
  const esp = ESPORTES[esporte] ?? ESPORTES.outro;
  const [sa, setSa] = useState(j.sa?.toString() ?? "");
  const [sb, setSb] = useState(j.sb?.toString() ?? "");
  const [sit, setSit] = useState<"m" | "v" | "f">(j.venc ? "f" : j.vivo ? "v" : "m");
  const [ve, setVe] = useState<"" | "a" | "b">(j.venc === "a" || j.venc === "b" ? j.venc : "");
  const [wo, setWo] = useState(j.wo);
  const [data, setData] = useState(j.data ?? "");
  const [hora, setHora] = useState(j.hora ?? "");
  const [local, setLocal] = useState(j.local ?? "");
  const [quadra, setQuadra] = useState(j.quadra ?? "");
  const [obs, setObs] = useState(j.obs ?? "");
  const [erro, setErro] = useState("");
  const [pa, setPa] = useState(!!j.checkin_a);
  const [pb, setPb] = useState(!!j.checkin_b);
  const emp = j.fase === "g" && esp.empate;
  // confronto entre clubes: várias partidas internas somam o resultado geral
  const nomes = j.partidas?.length ? j.partidas.map((p) => p.n) : modelo ?? [];
  const porPartidas = nomes.length > 0;
  const [ps, setPs] = useState(() => nomes.map((n, i) => ({ a: j.partidas?.[i]?.a?.toString() ?? "", b: j.partidas?.[i]?.b?.toString() ?? "" })));
  const lerPartidas = (l: { a: string; b: string }[]): Partida[] => nomes.map((n, i) => ({ n, a: num(l[i].a), b: num(l[i].b) }));
  function mudaPartida(i: number, k: "a" | "b", v: string) {
    const l = ps.map((x, m) => (m === i ? { ...x, [k]: v } : x));
    setPs(l);
    const r = confronto(lerPartidas(l).map((p) => ({ ...p, a: Number.isNaN(p.a) ? null : p.a, b: Number.isNaN(p.b) ? null : p.b })), regra);
    setSa(r.lancadas ? String(r.sa) : "");
    setSb(r.lancadas ? String(r.sb) : "");
    if (sit === "m") setSit("f");
  }

  const num = (s: string) => (s.trim() === "" ? null : /^\d+$/.test(s.trim()) ? Number(s) : NaN);
  const muda = (set: (v: string) => void, v: string) => {
    set(v);
    if (sit === "m") setSit("f");
  };
  const passo = (set: (v: string) => void, atual: string, d: number) => muda(set, String(Math.min(limite ?? 999, Math.max(0, (Number(atual) || 0) + d))));

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    let a = num(sa);
    let b = num(sb);
    if (Number.isNaN(a) || Number.isNaN(b)) return setErro("O placar aceita só números.");
    if (limite && !porPartidas && ((a ?? 0) > limite || (b ?? 0) > limite)) return setErro(`O jogo vai até ${limite} pontos: nenhum lado pode passar disso.`);
    let partidas: Partida[] | null = null;
    let porSumula: Jogo["venc"] = null;
    if (porPartidas) {
      partidas = lerPartidas(ps);
      if (partidas.some((p) => Number.isNaN(p.a) || Number.isNaN(p.b))) return setErro("Os pontos das partidas aceitam só números.");
      if (limite && partidas.some((p) => (p.a ?? 0) > limite || (p.b ?? 0) > limite)) return setErro(`Cada partida vai até ${limite} pontos: nenhum lado pode passar disso.`);
      const r = confronto(partidas, regra);
      if (!r.lancadas) partidas = null;
      else { a = r.sa; b = r.sb; porSumula = r.venc; }
    }
    let venc: Jogo["venc"] = null;
    if (sit === "f") {
      venc = ve || null;
      if (!venc) {
        if (wo) return setErro("Escolha quem venceu por W.O.");
        if (a == null || b == null) return setErro("Informe o placar ou escolha o vencedor.");
        venc = porSumula ?? (a > b ? "a" : b > a ? "b" : "e");
        if (venc === "e" && !emp) return setErro("Empate: escolha em Vencedor quem ganhou no desempate.");
      }
    }
    const r = await onSalvar({ sa: a, sb: b, venc, wo: wo && !!venc, vivo: sit === "v", data: data || null, hora: hora || null, local: local.trim() || null, quadra: quadra.trim() || null, obs: obs.trim() || null, partidas });
    if (r) setErro(r);
  }

  const lado = (k: "a" | "b", v: string, set: (v: string) => void) => (
    <div className="grid justify-items-center gap-2 text-center">
      <b className="text-lg leading-tight [overflow-wrap:anywhere]">{nomeEquipe(equipes, j[k])}</b>
      {porPartidas ? (
        <div className="titulo flex h-14 min-w-16 items-center justify-center rounded-lg bg-white px-3 text-4xl text-nv" aria-label={`Total de ${nomeEquipe(equipes, j[k])}`}>{v || "0"}</div>
      ) : (
      <div className="flex items-center gap-1.5">
        <button type="button" className="h-11 w-11 rounded-full bg-white/15 text-2xl" aria-label="Menos" onClick={() => passo(set, v, -1)}>−</button>
        <input value={v} onChange={(e) => muda(set, e.target.value)} inputMode="numeric" maxLength={3} aria-label={`${esp.unidade} de ${nomeEquipe(equipes, j[k])}`} className="titulo h-14 w-16 rounded-lg border-0 bg-white text-center text-4xl text-nv" />
        <button type="button" className="h-11 w-11 rounded-full bg-white/15 text-2xl" aria-label="Mais" onClick={() => passo(set, v, 1)}>+</button>
      </div>
      )}
    </div>
  );

  return (
    <form onSubmit={salvar} className="grid gap-4">
      <h2 className="text-3xl">Jogo {j.n}</h2>
      {limite ? <p className="-mt-2 text-sm font-semibold text-mut">{porPartidas ? "Cada partida" : "Jogo"} até {limite} pontos.</p> : null}
      <div className="grid grid-cols-2 gap-3 rounded-xl bg-nv p-4 text-white">{lado("a", sa, setSa)}{lado("b", sb, setSb)}</div>
      {porPartidas && (
        <fieldset className="grid gap-2 rounded-xl border-[1.5px] border-lin p-3">
          <legend className="px-1 font-semibold">Súmula: partidas do confronto</legend>
          <div className="grid grid-cols-[1fr_72px_72px] items-center gap-2 text-sm font-semibold text-mut">
            <span /><span className="text-center [overflow-wrap:anywhere]">{nomeEquipe(equipes, j.a)}</span><span className="text-center [overflow-wrap:anywhere]">{nomeEquipe(equipes, j.b)}</span>
          </div>
          {nomes.map((n, i) => (
            <div key={i} className="grid grid-cols-[1fr_72px_72px] items-center gap-2">
              <span className="font-semibold">{n}</span>
              <input value={ps[i].a} onChange={(e) => mudaPartida(i, "a", e.target.value)} inputMode="numeric" maxLength={3} aria-label={`${n}: pontos de ${nomeEquipe(equipes, j.a)}`} className="campo !px-1 text-center text-lg font-bold" />
              <input value={ps[i].b} onChange={(e) => mudaPartida(i, "b", e.target.value)} inputMode="numeric" maxLength={3} aria-label={`${n}: pontos de ${nomeEquipe(equipes, j.b)}`} className="campo !px-1 text-center text-lg font-bold" />
            </div>
          ))}
          <small className="text-mut">{regra === "partidas" ? "Vence o confronto quem ganhar mais partidas (empate: soma dos pontos)." : "Vence o confronto quem somar mais pontos."}</small>
        </fieldset>
      )}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3">
        <label className="rotulo">Situação
          <select className="campo" value={sit} onChange={(e) => setSit(e.target.value as "m" | "v" | "f")}>
            <option value="m">Marcado</option><option value="v">Ao vivo</option><option value="f">Encerrado</option>
          </select>
        </label>
        <label className="rotulo">Vencedor
          <select className="campo" value={ve} onChange={(e) => { setVe(e.target.value as "" | "a" | "b"); if (e.target.value && sit === "m") setSit("f"); }}>
            <option value="">Pelo placar</option><option value="a">{nomeEquipe(equipes, j.a)}</option><option value="b">{nomeEquipe(equipes, j.b)}</option>
          </select>
        </label>
      </div>
      {sumula && j.b && !porPartidas && <Sumula jogo={j} equipes={equipes} {...sumula} />}
      {onPresenca && !j.venc && (
        <fieldset className="grid gap-1 rounded-xl border-[1.5px] border-lin p-3">
          <legend className="px-1 font-semibold">Presença (check-in)</legend>
          {(["a", "b"] as const).map((k) => {
            const v = k === "a" ? pa : pb;
            return (
              <label key={k} className="flex min-h-11 items-center gap-2.5">
                <input type="checkbox" className="h-5 w-5 accent-az" checked={v} onChange={(e) => { (k === "a" ? setPa : setPb)(e.target.checked); onPresenca(k, e.target.checked); }} />
                {nomeEquipe(equipes, j[k])} chegou
              </label>
            );
          })}
          {pa !== pb && <small className="text-mut">Só {nomeEquipe(equipes, pa ? j.a : j.b)} chegou. Se a outra equipe não aparecer a tempo, marque W.O. abaixo e escolha {nomeEquipe(equipes, pa ? j.a : j.b)} como vencedor.</small>}
        </fieldset>
      )}
      <label className="flex min-h-11 items-center gap-2.5 font-semibold">
        <input type="checkbox" className="h-5 w-5 accent-az" checked={wo} onChange={(e) => { setWo(e.target.checked); if (e.target.checked) setSit("f"); }} />
        Vitória por W.O. (a outra equipe não compareceu)
      </label>
      {podeEditar && (
        <>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">
            <label className="rotulo">Data<input type="date" className="campo" value={data} onChange={(e) => setData(e.target.value)} /></label>
            <label className="rotulo">Hora<input type="time" className="campo" value={hora} onChange={(e) => setHora(e.target.value)} /></label>
            <label className="rotulo">Local<input className="campo" value={local} onChange={(e) => setLocal(e.target.value)} maxLength={80} /></label>
            <label className="rotulo">{esp.local}<input className="campo" value={quadra} onChange={(e) => setQuadra(e.target.value)} maxLength={30} /></label>
          </div>
          <label className="rotulo">Observação<input className="campo" value={obs} onChange={(e) => setObs(e.target.value)} maxLength={160} /></label>
        </>
      )}
      {erro && <p role="alert" className="font-semibold text-co">{erro}</p>}
      <div className="flex flex-wrap justify-between gap-2">
        <div>{(j.venc || j.vivo || j.sa != null) && <button type="button" className="btn btn-r" onClick={onLimpar}>Limpar resultado</button>}</div>
        <div className="flex gap-2"><button type="button" className="btn" onClick={onCancelar}>Cancelar</button><button className="btn btn-p">Salvar</button></div>
      </div>
    </form>
  );
}

function Sumula({ jogo: j, equipes, eventos, jogadores, onAdd, onRemover }: { jogo: Jogo; equipes: Equipe[] } & NonNullable<Parameters<typeof ModalJogo>[0]["sumula"]>) {
  const [lado, setLado] = useState<"a" | "b">("a");
  const [tipo, setTipo] = useState<Evento["tipo"]>("gol");
  const [quem, setQuem] = useState("");
  const [nome, setNome] = useState("");
  const [min, setMin] = useState("");
  const [erro, setErro] = useState("");
  const equipeId = (lado === "a" ? j.a : j.b) as string;
  const doTime = jogadores.filter((x) => x.equipe_id === equipeId);
  const digitar = !quem || doTime.length === 0;
  const icone = { gol: "⚽", amarelo: "🟨", vermelho: "🟥" };
  async function add() {
    if (digitar && !nome.trim()) return setErro("Escolha o jogador ou digite o nome.");
    const m = min.trim() === "" ? null : Number(min);
    if (m != null && (!Number.isInteger(m) || m < 0 || m > 200)) return setErro("O minuto vai de 0 a 200.");
    setErro("");
    const r = await onAdd({ equipe_id: equipeId, jogador_id: digitar ? null : quem, nome: digitar ? nome.trim() : null, tipo, minuto: m });
    if (r) return setErro(r);
    setNome(""); setMin("");
  }
  return (
    <fieldset className="grid gap-2 rounded-xl border-[1.5px] border-lin p-3">
      <legend className="px-1 font-semibold">Súmula: gols e cartões</legend>
      {eventos.length === 0 && <p className="text-sm text-mut">Nenhum gol ou cartão lançado.</p>}
      <ul className="grid gap-1">
        {eventos.map((e) => (
          <li key={e.id} className="flex items-center justify-between gap-2">
            <span>{icone[e.tipo]} {e.minuto != null ? `${e.minuto}' ` : ""}<b>{quemFez(e, jogadores)}</b> <span className="text-sm text-mut">({equipes.find((q) => q.id === e.equipe_id)?.nome})</span></span>
            <button type="button" className="text-sm text-co underline" onClick={() => onRemover(e.id)}>Remover</button>
          </li>
        ))}
      </ul>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(130px,1fr))] gap-2">
        <label className="rotulo">O que<select className="campo" value={tipo} onChange={(e) => setTipo(e.target.value as Evento["tipo"])}><option value="gol">Gol</option><option value="amarelo">Cartão amarelo</option><option value="vermelho">Cartão vermelho</option></select></label>
        <label className="rotulo">Equipe<select className="campo" value={lado} onChange={(e) => { setLado(e.target.value as "a" | "b"); setQuem(""); }}><option value="a">{nomeEquipe(equipes, j.a)}</option><option value="b">{nomeEquipe(equipes, j.b)}</option></select></label>
        {doTime.length > 0 && <label className="rotulo">Jogador<select className="campo" value={quem} onChange={(e) => setQuem(e.target.value)}><option value="">Outro (digitar)</option>{doTime.map((x) => <option key={x.id} value={x.id}>{x.numero != null ? `${x.numero} ` : ""}{x.nome}</option>)}</select></label>}
        {digitar && <label className="rotulo">Nome<input className="campo" value={nome} maxLength={80} onChange={(e) => setNome(e.target.value)} /></label>}
        <label className="rotulo">Minuto<input className="campo" value={min} inputMode="numeric" maxLength={3} onChange={(e) => setMin(e.target.value)} /></label>
      </div>
      {erro && <p role="alert" className="font-semibold text-co">{erro}</p>}
      <button type="button" className="btn" onClick={add}>Adicionar à súmula</button>
    </fieldset>
  );
}
