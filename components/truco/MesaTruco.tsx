"use client";
import { useCallback, useEffect, useState } from "react";
import { supabaseNavegador } from "@/lib/supabase/client";
import ChatTruco from "./ChatTruco";

type Jogada = { seat: number; carta: string };
type Partida = {
  id: string; codigo: string; modo: 2 | 4 | 6; variante: "gaucho" | "paulista"; alvo: number; status: "aguardando" | "jogando" | "fim";
  placar_a: number; placar_b: number; vencedor: "A" | "B" | null; vira: string | null; valor: number;
  turno: number; vazas: string[]; mesa: Jogada[]; ultima_vaza: Jogada[];
  pendente_valor: number | null; pendente_time: "A" | "B" | null; ultimo_aumento: "A" | "B" | null;
  sem_aumento: boolean; ultima_mao: string | null;
  mao_num: number; envido_usado: boolean; envido_cadeia: string[]; envido_time: "A" | "B" | null; evento: string | null; evento_mao: number | null;
};
type Assento = { seat: number; user_id: string; nome: string };

const NAIPE: Record<string, string> = { C: "♣", H: "♥", S: "♠", D: "♦" };
const ORDEM = "4567QJKA23";
const PEDIDO_P: Record<number, string> = { 3: "TRUCO", 6: "SEIS", 9: "NOVE", 12: "DOZE" };
const PEDIDO_G: Record<number, string> = { 2: "TRUCO", 3: "RETRUCO", 4: "VALE QUATRO" };
const proximoDe = (g: boolean, v: number) => (g ? (v === 1 ? 2 : v === 2 ? 3 : 4) : v === 1 ? 3 : v === 3 ? 6 : v === 6 ? 9 : 12);
const MAXIMO = (g: boolean) => (g ? 4 : 12);
/** manilhas fixas do truco gaúcho */
const MANILHA_G = ["AS", "AC", "7S", "7D"];
const NOME_ENV: Record<string, string> = { E: "Envido", R: "Real envido", F: "Falta envido" };
const valEnv = (c: string) => ("AJQK".includes(c[0]) ? (c[0] === "A" ? 1 : 0) : Number(c[0]));
/** pontos de envido de 3 cartas: 20 + as duas maiores do mesmo naipe; sem par, a maior carta */
function pontosEnvido(cs: string[]): number {
  let melhor = -1;
  for (const n of ["C", "H", "S", "D"]) {
    const v = cs.filter((c) => c[1] === n).map(valEnv).sort((a, b) => b - a);
    if (v.length >= 2) melhor = Math.max(melhor, 20 + v[0] + v[1]);
  }
  return melhor >= 0 ? melhor : Math.max(0, ...cs.map(valEnv));
}
const temFlor = (cs: string[]) => cs.length === 3 && cs.every((c) => c[1] === cs[0][1]);
/** o que ainda pode ser cantado em cima da cadeia de envido */
function podeCantar(cod: string, ch: string[]) {
  if (ch.length === 0) return true;
  if (cod === "E") return !ch.includes("R") && !ch.includes("F") && ch.filter((x) => x === "E").length < 2;
  if (cod === "R") return !ch.includes("R") && !ch.includes("F");
  return !ch.includes("F");
}

function Carta({ c, onClick, pequena, manilha }: { c: string; onClick?: () => void; pequena?: boolean; manilha?: boolean }) {
  const vermelha = c.endsWith("H") || c.endsWith("D");
  const cls = `grid place-items-center rounded-lg border-2 bg-white font-bold shadow ${pequena ? "h-16 w-11 text-base" : "h-24 w-16 text-xl"} ${vermelha ? "text-red-600" : "text-slate-900"} ${manilha ? "border-am" : "border-slate-300"}`;
  const miolo = (<span className="grid text-center leading-none"><span>{c[0]}</span><span className={pequena ? "text-xl" : "text-3xl"}>{NAIPE[c[1]]}</span></span>);
  return onClick
    ? <button type="button" onClick={onClick} aria-label={`Jogar ${c[0]} de ${NAIPE[c[1]]}`} className={`${cls} transition hover:-translate-y-2 focus-visible:-translate-y-2`}>{miolo}</button>
    : <div className={cls}>{miolo}</div>;
}

export default function MesaTruco({ id }: { id: string }) {
  const [p, setP] = useState<Partida | null>(null);
  const [as, setAs] = useState<Assento[]>([]);
  const [mao, setMao] = useState<string[]>([]);
  const [orig, setOrig] = useState<string[]>([]);
  const [uid, setUid] = useState("");
  const [erro, setErro] = useState("");
  const [sumiu, setSumiu] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [copiado, setCopiado] = useState(false);

  const carregar = useCallback(async () => {
    const sb = supabaseNavegador();
    const [a, b, c] = await Promise.all([
      sb.from("truco_partidas").select("*").eq("id", id).maybeSingle(),
      sb.from("truco_assentos").select("seat,user_id,nome").eq("partida_id", id).order("seat"),
      sb.from("truco_maos").select("cartas,cartas_orig").eq("partida_id", id).maybeSingle(),
    ]);
    if (!a.data) return setSumiu(true);
    setP(a.data as Partida); setAs((b.data ?? []) as Assento[]); setMao(c.data?.cartas ?? []); setOrig(c.data?.cartas_orig ?? []);
  }, [id]);

  useEffect(() => {
    supabaseNavegador().auth.getUser().then(({ data }) => setUid(data.user?.id ?? ""));
    carregar();
    const t = setInterval(() => { if (!document.hidden) carregar(); }, 2000);
    return () => clearInterval(t);
  }, [carregar]);

  async function agir(f: () => PromiseLike<{ error: { message: string } | null }>) {
    setOcupado(true);
    const { error } = await f();
    setErro(error ? error.message : "");
    await carregar();
    setOcupado(false);
  }
  const sb = supabaseNavegador();

  if (sumiu) return <p className="mt-4 font-semibold text-co">Mesa não encontrada ou você não está nela.</p>;
  if (!p) return <p className="mt-4 text-mut">Carregando a mesa…</p>;

  const nome = (s: number) => as.find((x) => x.seat === s)?.nome ?? "—";
  const time = (t: 0 | 1) => as.filter((x) => x.seat % 2 === t).map((x) => x.nome).join(" + ") || "—";
  const meuSeat = as.find((x) => x.user_id === uid)?.seat ?? -1;
  const meuTime: "A" | "B" = meuSeat % 2 === 0 ? "A" : "B";
  const link = typeof window !== "undefined" ? `${window.location.origin}/painel/truco?codigo=${p.codigo}` : "";

  if (p.status === "aguardando") {
    return (
      <div className="mt-2 grid gap-4">
        <h1 className="text-4xl">Esperando jogadores</h1>
        <div className="cartao grid gap-3">
          <p className="text-sm text-mut">Código da mesa</p>
          <p className="text-5xl font-bold tracking-[0.3em]">{p.codigo}</p>
          <div className="flex flex-wrap gap-2">
            <a className="btn btn-y" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`Vem jogar truco comigo! Entre aqui: ${link}`)}`}>Chamar pelo WhatsApp</a>
            <button className="btn" onClick={() => navigator.clipboard?.writeText(link).then(() => { setCopiado(true); setTimeout(() => setCopiado(false), 2000); })}>{copiado ? "Link copiado!" : "Copiar link"}</button>
          </div>
        </div>
        <div className="cartao grid gap-2">
          <h2 className="text-2xl">Lugares ({as.length}/{p.modo})</h2>
          {Array.from({ length: p.modo }, (_, s) => (
            <p key={s} className="flex flex-wrap items-center gap-2">
              <span className="tag">{p.modo === 2 ? `Jogador ${s + 1}` : `${p.modo === 4 ? "Dupla" : "Time"} ${s % 2 === 0 ? "A" : "B"}`}</span>
              <span className={as.find((x) => x.seat === s) ? "font-semibold" : "text-mut"}>{as.find((x) => x.seat === s)?.nome ?? "esperando…"}</span>
            </p>
          ))}
          {p.modo > 2 && <p className="text-sm text-mut">Quem entra primeiro joga com o criador: os lugares 1, 3{p.modo === 6 ? " e 5" : ""} formam o time A e os lugares 2, 4{p.modo === 6 ? " e 6" : ""} o time B. Jogo até {p.alvo} pontos.</p>}
        </div>
        {meuSeat >= 0 && <ChatTruco id={p.id} uid={uid} />}
      </div>
    );
  }

  const g = p.variante === "gaucho";
  const PEDIDO = g ? PEDIDO_G : PEDIDO_P;
  const proximo = (v: number) => proximoDe(g, v);
  const manilha = p.vira ? ORDEM[(ORDEM.indexOf(p.vira[0]) + 1) % 10] : "";
  const ehManilha = (c: string) => (g ? MANILHA_G.includes(c) : c[0] === manilha);
  const envidoAberto = p.envido_time != null;
  const minhaVez = p.status === "jogando" && p.turno === meuSeat && p.pendente_valor == null && !envidoAberto;
  const podePedir = minhaVez && !p.sem_aumento && p.valor < MAXIMO(p.variante === "gaucho") && p.ultimo_aumento !== meuTime;
  const respondo = p.status === "jogando" && p.pendente_valor != null && meuSeat >= 0 && p.pendente_time !== meuTime && !envidoAberto;
  const aguardo = p.status === "jogando" && p.pendente_valor != null && p.pendente_time === meuTime && !envidoAberto;
  const cadeia = p.envido_cadeia ?? [];
  const respondoEnvido = p.status === "jogando" && envidoAberto && meuSeat >= 0 && p.envido_time !== meuTime;
  const aguardoEnvido = p.status === "jogando" && envidoAberto && p.envido_time === meuTime;
  const primeiraRodada = g && p.status === "jogando" && p.vazas.length === 0 && !p.envido_usado && p.valor === 1;
  const vezDeCantar = (p.turno === meuSeat && p.pendente_valor == null) || (p.pendente_valor != null && p.pendente_time !== meuTime);
  const podeCantarEnvido = primeiraRodada && !envidoAberto && meuSeat >= 0 && vezDeCantar;
  const podeFlor = g && p.status === "jogando" && p.vazas.length === 0 && !p.envido_usado && meuSeat >= 0 && temFlor(orig);
  const meusPontos = orig.length === 3 ? pontosEnvido(orig) : null;
  const eventoAtual = p.evento && p.evento_mao === p.mao_num ? p.evento : null;
  const cantarEnvido = (tipo: string) => agir(() => sb.rpc("truco_envido", { p_id: p.id, p_tipo: tipo }));
  const responderEnvido = (acao: string) => agir(() => sb.rpc("truco_envido_responder", { p_id: p.id, p_acao: acao }));

  return (
    <div className="mt-2 grid gap-3">
      <div className="grid grid-cols-2 gap-2 text-center">
        {(["A", "B"] as const).map((t, i) => (
          <div key={t} className={`cartao ${t === meuTime ? "outline-2 outline-azt" : ""}`}>
            <p className="truncate text-sm font-semibold text-mut">{time(i as 0 | 1)}</p>
            <p className="text-5xl font-bold">{t === "A" ? p.placar_a : p.placar_b}</p>
          </div>
        ))}
      </div>

      {p.status === "fim" ? (
        <div className="cartao grid gap-2 bg-am text-center">
          <h2 className="text-4xl">{p.vencedor === meuTime ? "Vitória! 🎉" : "Fim de jogo"}</h2>
          <p className="font-semibold">{time(p.vencedor === "A" ? 0 : 1)} {as.filter((x) => x.seat % 2 === (p.vencedor === "A" ? 0 : 1)).length > 1 ? "venceram" : "venceu"} a partida.</p>
          <a className="btn btn-p mx-auto" href="/painel/truco">Nova partida</a>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="tag">Vale {p.valor}</span>
            {p.sem_aumento && <span className="tag">{p.valor === 3 ? "Mão de onze: sem truco" : "Mão de ferro: sem truco"}</span>}
            {g && primeiraRodada && meusPontos != null && (orig.length === 3 && temFlor(orig)
              ? <span className="tag bg-am">Você tem FLOR: {20 + orig.reduce((t, c) => t + valEnv(c), 0)}</span>
              : <span className="tag">Seu envido: {meusPontos}</span>)}
            {g
              ? <span className="tag">Truco gaúcho · até {p.alvo}</span>
              : <><span className="tag">Manilha: {manilha}</span><span className="flex items-center gap-1">Vira: {p.vira && <Carta c={p.vira} pequena />}</span></>}
            <span className="ml-auto flex gap-1" aria-label="Resultado das rodadas">
              {p.vazas.map((v, i) => <span key={i} className={`tag ${v === meuTime ? "bg-ok text-white" : ""}`}>{v === "E" ? "Empate" : v === meuTime ? "Ganhamos" : "Perdemos"}</span>)}
            </span>
          </div>

          <div className="cartao grid min-h-36 place-items-center gap-2 bg-[#14532d] text-white">
            {p.mesa.length === 0 && <p className="text-sm opacity-80">{p.ultima_vaza.length ? "Rodada nova: ninguém jogou ainda" : "Mesa vazia"}</p>}
            <div className="flex flex-wrap justify-center gap-3">
              {p.mesa.map((j) => (
                <div key={j.seat} className="grid justify-items-center gap-1"><Carta c={j.carta} manilha={ehManilha(j.carta)} /><span className="max-w-24 truncate text-xs">{nome(j.seat)}</span></div>
              ))}
            </div>
          </div>
          {p.ultima_vaza.length > 0 && p.mesa.length === 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-mut">Última rodada:
              {p.ultima_vaza.map((j) => <span key={j.seat} className="flex items-center gap-1"><Carta c={j.carta} pequena /> {nome(j.seat)}</span>)}
            </div>
          )}
          {p.ultima_mao && <p className="text-sm font-semibold text-mut">Mão anterior: {p.ultima_mao}</p>}

          {eventoAtual && <p className="cartao bg-am text-center text-sm font-semibold" role="status">{eventoAtual}</p>}
          {envidoAberto && (
            <p className="text-center text-lg font-bold text-az" role="status">
              {respondoEnvido ? `${time(p.envido_time === "A" ? 0 : 1)} cantou ` : "Você cantou "}{cadeia.map((x) => NOME_ENV[x]).join(" + ")}!
              {aguardoEnvido && " Aguardando resposta…"}
            </p>
          )}
          {podeFlor && (
            <div className="flex justify-center">
              <button className="btn btn-y" disabled={ocupado} onClick={() => agir(() => sb.rpc("truco_flor", { p_id: p.id }))}>Flor! ({20 + orig.reduce((t, c) => t + valEnv(c), 0)})</button>
            </div>
          )}
          {respondoEnvido && (
            <div className="flex flex-wrap justify-center gap-2">
              <button className="btn btn-p" disabled={ocupado} onClick={() => responderEnvido("quero")}>Quero</button>
              <button className="btn btn-r" disabled={ocupado} onClick={() => responderEnvido("naoquero")}>Não quero</button>
              {(["E", "R", "F"] as const).filter((c) => podeCantar(c, cadeia)).map((c) => (
                <button key={c} className="btn btn-y" disabled={ocupado} onClick={() => cantarEnvido(c === "E" ? "envido" : c === "R" ? "real" : "falta")}>{NOME_ENV[c]}!</button>
              ))}
            </div>
          )}
          {podeCantarEnvido && (
            <div className="flex flex-wrap justify-center gap-2">
              <button className="btn" disabled={ocupado} onClick={() => cantarEnvido("envido")}>Envido</button>
              <button className="btn" disabled={ocupado} onClick={() => cantarEnvido("real")}>Real envido</button>
              <button className="btn" disabled={ocupado} onClick={() => cantarEnvido("falta")}>Falta envido</button>
            </div>
          )}
          <p className={`text-center text-lg font-bold ${minhaVez || respondo ? "text-az" : "text-mut"}`} role="status">
            {respondo ? `${time(p.pendente_time === "A" ? 0 : 1)} pediu ${PEDIDO[p.pendente_valor!]}!`
              : aguardo ? `Você pediu ${PEDIDO[p.pendente_valor!]}. Aguardando resposta…`
              : minhaVez ? "Sua vez de jogar" : `Vez de ${nome(p.turno)}`}
          </p>

          {respondo && (
            <div className="flex flex-wrap justify-center gap-2">
              <button className="btn btn-p" disabled={ocupado} onClick={() => agir(() => sb.rpc("truco_responder", { p_id: p.id, p_acao: "aceitar" }))}>Aceitar ({p.pendente_valor})</button>
              <button className="btn btn-r" disabled={ocupado} onClick={() => agir(() => sb.rpc("truco_responder", { p_id: p.id, p_acao: "correr" }))}>Correr</button>
              {p.pendente_valor! < MAXIMO(g) && <button className="btn btn-y" disabled={ocupado} onClick={() => agir(() => sb.rpc("truco_responder", { p_id: p.id, p_acao: "aumentar" }))}>{PEDIDO[proximo(p.pendente_valor!)]}!</button>}
            </div>
          )}
          {podePedir && (
            <div className="flex justify-center">
              <button className="btn btn-y" disabled={ocupado} onClick={() => agir(() => sb.rpc("truco_pedir", { p_id: p.id }))}>{PEDIDO[proximo(p.valor)]}!</button>
            </div>
          )}

          {meuSeat >= 0 && (
            <div className="flex flex-wrap justify-center gap-3 pt-2" aria-label="Sua mão">
              {mao.map((c) => <Carta key={c} c={c} manilha={ehManilha(c)} onClick={minhaVez && !ocupado ? () => agir(() => sb.rpc("truco_jogar", { p_id: p.id, p_carta: c })) : undefined} />)}
            </div>
          )}
        </>
      )}
      {g && p.status === "jogando" && (
        <details className="text-center text-xs text-mut">
          <summary className="cursor-pointer">Ordem das cartas</summary>
          <p className="mt-1">Ás de espadas, ás de paus, 7 de espadas, 7 de ouros, 3, 2, ás de copas e de ouros, rei, dama, valete, 7 de copas e de paus, 6, 5, 4.</p>
          <p className="mt-1">Envido (só na 1ª rodada): 20 + as duas cartas do mesmo naipe (figuras valem 0); sem par, vale a maior carta. Envido 2, real envido 3, falta envido = o que falta para o líder ganhar. Flor (3 cartas do mesmo naipe): 3 pontos, ou 6 se os dois times têm flor.</p>
        </details>
      )}
      {erro && <p className="text-center font-semibold text-co" role="alert">{erro}</p>}
      {meuSeat >= 0 && <ChatTruco id={p.id} uid={uid} />}
    </div>
  );
}
