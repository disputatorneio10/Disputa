"use client";
import { useCallback, useEffect, useState } from "react";
import { supabaseNavegador } from "@/lib/supabase/client";

type Jogada = { seat: number; carta: string };
type Partida = {
  id: string; codigo: string; modo: 2 | 4; status: "aguardando" | "jogando" | "fim";
  placar_a: number; placar_b: number; vencedor: "A" | "B" | null; vira: string | null; valor: number;
  turno: number; vazas: string[]; mesa: Jogada[]; ultima_vaza: Jogada[];
  pendente_valor: number | null; pendente_time: "A" | "B" | null; ultimo_aumento: "A" | "B" | null;
  sem_aumento: boolean; ultima_mao: string | null;
};
type Assento = { seat: number; user_id: string; nome: string };

const NAIPE: Record<string, string> = { C: "♣", H: "♥", S: "♠", D: "♦" };
const ORDEM = "4567QJKA23";
const PEDIDO: Record<number, string> = { 3: "TRUCO", 6: "SEIS", 9: "NOVE", 12: "DOZE" };
const proximo = (v: number) => (v === 1 ? 3 : v === 3 ? 6 : v === 6 ? 9 : 12);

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
      sb.from("truco_maos").select("cartas").eq("partida_id", id).maybeSingle(),
    ]);
    if (!a.data) return setSumiu(true);
    setP(a.data as Partida); setAs((b.data ?? []) as Assento[]); setMao(c.data?.cartas ?? []);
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
              <span className="tag">{p.modo === 4 ? `Dupla ${s % 2 === 0 ? "A" : "B"}` : `Jogador ${s + 1}`}</span>
              <span className={as.find((x) => x.seat === s) ? "font-semibold" : "text-mut"}>{as.find((x) => x.seat === s)?.nome ?? "esperando…"}</span>
            </p>
          ))}
          {p.modo === 4 && <p className="text-sm text-mut">Quem entra primeiro joga com o criador: o 1º e o 3º formam a Dupla A, o 2º e o 4º a Dupla B.</p>}
        </div>
      </div>
    );
  }

  const manilha = p.vira ? ORDEM[(ORDEM.indexOf(p.vira[0]) + 1) % 10] : "";
  const minhaVez = p.status === "jogando" && p.turno === meuSeat && p.pendente_valor == null;
  const podePedir = minhaVez && !p.sem_aumento && p.valor < 12 && p.ultimo_aumento !== meuTime;
  const respondo = p.status === "jogando" && p.pendente_valor != null && meuSeat >= 0 && p.pendente_time !== meuTime;
  const aguardo = p.status === "jogando" && p.pendente_valor != null && p.pendente_time === meuTime;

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
            <span className="tag">Manilha: {manilha}</span>
            <span className="flex items-center gap-1">Vira: {p.vira && <Carta c={p.vira} pequena />}</span>
            <span className="ml-auto flex gap-1" aria-label="Resultado das rodadas">
              {p.vazas.map((v, i) => <span key={i} className={`tag ${v === meuTime ? "bg-ok text-white" : ""}`}>{v === "E" ? "Empate" : v === meuTime ? "Ganhamos" : "Perdemos"}</span>)}
            </span>
          </div>

          <div className="cartao grid min-h-36 place-items-center gap-2 bg-[#14532d] text-white">
            {p.mesa.length === 0 && <p className="text-sm opacity-80">{p.ultima_vaza.length ? "Rodada nova: ninguém jogou ainda" : "Mesa vazia"}</p>}
            <div className="flex flex-wrap justify-center gap-3">
              {p.mesa.map((j) => (
                <div key={j.seat} className="grid justify-items-center gap-1"><Carta c={j.carta} manilha={j.carta[0] === manilha} /><span className="max-w-24 truncate text-xs">{nome(j.seat)}</span></div>
              ))}
            </div>
          </div>
          {p.ultima_vaza.length > 0 && p.mesa.length === 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-mut">Última rodada:
              {p.ultima_vaza.map((j) => <span key={j.seat} className="flex items-center gap-1"><Carta c={j.carta} pequena /> {nome(j.seat)}</span>)}
            </div>
          )}
          {p.ultima_mao && <p className="text-sm font-semibold text-mut">Mão anterior: {p.ultima_mao}</p>}

          <p className={`text-center text-lg font-bold ${minhaVez || respondo ? "text-az" : "text-mut"}`} role="status">
            {respondo ? `${time(p.pendente_time === "A" ? 0 : 1)} pediu ${PEDIDO[p.pendente_valor!]}!`
              : aguardo ? `Você pediu ${PEDIDO[p.pendente_valor!]}. Aguardando resposta…`
              : minhaVez ? "Sua vez de jogar" : `Vez de ${nome(p.turno)}`}
          </p>

          {respondo && (
            <div className="flex flex-wrap justify-center gap-2">
              <button className="btn btn-p" disabled={ocupado} onClick={() => agir(() => sb.rpc("truco_responder", { p_id: p.id, p_acao: "aceitar" }))}>Aceitar ({p.pendente_valor})</button>
              <button className="btn btn-r" disabled={ocupado} onClick={() => agir(() => sb.rpc("truco_responder", { p_id: p.id, p_acao: "correr" }))}>Correr</button>
              {p.pendente_valor! < 12 && <button className="btn btn-y" disabled={ocupado} onClick={() => agir(() => sb.rpc("truco_responder", { p_id: p.id, p_acao: "aumentar" }))}>{PEDIDO[proximo(p.pendente_valor!)]}!</button>}
            </div>
          )}
          {podePedir && (
            <div className="flex justify-center">
              <button className="btn btn-y" disabled={ocupado} onClick={() => agir(() => sb.rpc("truco_pedir", { p_id: p.id }))}>{PEDIDO[proximo(p.valor)]}!</button>
            </div>
          )}

          {meuSeat >= 0 && (
            <div className="flex flex-wrap justify-center gap-3 pt-2" aria-label="Sua mão">
              {mao.map((c) => <Carta key={c} c={c} manilha={c[0] === manilha} onClick={minhaVez && !ocupado ? () => agir(() => sb.rpc("truco_jogar", { p_id: p.id, p_carta: c })) : undefined} />)}
            </div>
          )}
        </>
      )}
      {erro && <p className="text-center font-semibold text-co" role="alert">{erro}</p>}
    </div>
  );
}
