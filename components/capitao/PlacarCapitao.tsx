"use client";
import { useCallback, useEffect, useState } from "react";
import { supabaseNavegador } from "@/lib/supabase/client";
import { quando } from "@/lib/whatsapp";
import { ESPORTES } from "@/lib/util";

type J = {
  id: string; n: number; rodada: number; data: string | null; hora: string | null; local: string | null; quadra: string | null;
  sou: "a" | "b"; adv: string; checkin: boolean; sa: number | null; sb: number | null; venc: "a" | "b" | "e" | null; wo: boolean;
  minha: { sa: number; sb: number } | null; diverge: boolean; lancavel: boolean;
};
export type InfoCapitao = { torneio: { nome: string; slug: string; esporte: string }; equipe: { id: string; nome: string }; jogos: J[] };

type Pendente = { token: string; jogo: string; nos: number; eles: number };
const FILA = "disputa-placares-pendentes";
const lerFila = (): Pendente[] => { try { return JSON.parse(localStorage.getItem(FILA) || "[]"); } catch { return []; } };
const gravarFila = (f: Pendente[]) => { try { localStorage.setItem(FILA, JSON.stringify(f)); } catch { /* sem espaço: segue sem guardar */ } };
const semRede = (m: string) => !navigator.onLine || /fetch|network|load failed/i.test(m);

const nos = (j: J, x: { sa: number | null; sb: number | null }) => (j.sou === "a" ? x.sa : x.sb);
const eles = (j: J, x: { sa: number | null; sb: number | null }) => (j.sou === "a" ? x.sb : x.sa);

function Lancar({ token, j, equipe, unidade, depois }: { token: string; j: J; equipe: string; unidade: string; depois: (m: string) => void }) {
  const [a, setA] = useState(j.minha ? String(nos(j, j.minha)) : "");
  const [b, setB] = useState(j.minha ? String(eles(j, j.minha)) : "");
  const [erro, setErro] = useState("");
  const [env, setEnv] = useState(false);
  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (a === "" || b === "") return setErro("Preencha os dois placares.");
    setEnv(true); setErro("");
    const { data, error } = await supabaseNavegador().rpc("capitao_lancar", { p_token: token, p_jogo: j.id, p_nos: Number(a), p_eles: Number(b) });
    setEnv(false);
    if (error && semRede(error.message)) {
      gravarFila([...lerFila().filter((p) => !(p.token === token && p.jogo === j.id)), { token, jogo: j.id, nos: Number(a), eles: Number(b) }]);
      return depois("Sem internet: o placar ficou guardado neste aparelho e vai ser enviado quando o sinal voltar. Não feche esta página.");
    }
    if (error) return setErro(error.message);
    depois(data === "confirmado" ? "Placar confirmado pelos dois times!" : data === "diverge" ? "Os placares dos dois times não batem. O organizador vai conferir." : "Placar enviado. Falta o outro time confirmar ou o organizador conferir.");
  }
  return (
    <form onSubmit={enviar} className="mt-2 grid gap-2">
      <div className="grid grid-cols-2 gap-2">
        <label className="rotulo truncate">{equipe} ({unidade})<input type="number" inputMode="numeric" min={0} max={99} className="campo text-center text-2xl" value={a} onChange={(e) => setA(e.target.value)} /></label>
        <label className="rotulo truncate">{j.adv} ({unidade})<input type="number" inputMode="numeric" min={0} max={99} className="campo text-center text-2xl" value={b} onChange={(e) => setB(e.target.value)} /></label>
      </div>
      {erro && <p role="alert" className="font-semibold text-co">{erro}</p>}
      <button className="btn btn-p" disabled={env}>{j.minha ? "Corrigir placar" : "Enviar placar"}</button>
    </form>
  );
}

export default function PlacarCapitao({ token, inicial }: { token: string; inicial: InfoCapitao }) {
  const [info, setInfo] = useState(inicial);
  const [msg, setMsg] = useState("");
  const recarregar = useCallback(async () => {
    const { data } = await supabaseNavegador().rpc("capitao_info", { p_token: token });
    if (data) setInfo(data as InfoCapitao);
  }, [token]);
  useEffect(() => {
    const enviarFila = async () => {
      const fila = lerFila().filter((p) => p.token === token);
      if (!fila.length || !navigator.onLine) return;
      const resto = lerFila().filter((p) => p.token !== token);
      for (const p of fila) {
        const { error } = await supabaseNavegador().rpc("capitao_lancar", { p_token: p.token, p_jogo: p.jogo, p_nos: p.nos, p_eles: p.eles });
        if (error && semRede(error.message)) resto.push(p);
      }
      gravarFila(resto);
      if (resto.length < fila.length + lerFila().length) setMsg("O sinal voltou: os placares guardados foram enviados.");
      await recarregar();
    };
    enviarFila();
    window.addEventListener("online", enviarFila);
    const i = setInterval(() => { if (!document.hidden) recarregar(); }, 10000);
    return () => { clearInterval(i); window.removeEventListener("online", enviarFila); };
  }, [recarregar, token]);

  const unidade = (ESPORTES[info.torneio.esporte] ?? ESPORTES.outro).unidade;
  const pend = info.jogos.filter((j) => !j.venc);
  const feitos = info.jogos.filter((j) => j.venc);
  const eq = info.equipe.nome;
  async function checkin(id: string) {
    const { error } = await supabaseNavegador().rpc("capitao_checkin", { p_token: token, p_jogo: id });
    setMsg(error ? error.message : "Presença confirmada! O organizador já sabe que vocês chegaram.");
    await recarregar();
  }
  return (
    <div className="grid gap-4">
      <div>
        <p className="text-sm text-mut">{info.torneio.nome}</p>
        <h1 className="text-4xl [overflow-wrap:anywhere]">{eq}</h1>
        <p className="text-mut">Aqui você vê seus jogos e lança o placar. Quando os dois times lançam o mesmo placar, ele vale na hora. Se não baterem, o organizador confere.</p>
      </div>
      {msg && <p className="rounded-xl bg-am/40 p-3 font-semibold" role="status">{msg}</p>}
      <h2 className="text-2xl">Próximos jogos</h2>
      {pend.length === 0 && <p className="cartao text-mut">Nenhum jogo marcado para o seu time agora.</p>}
      {pend.map((j) => (
        <section key={j.id} className="cartao grid gap-1">
          <p className="text-sm text-mut">Jogo {j.n}, {quando(j)}</p>
          <p className="text-xl font-bold [overflow-wrap:anywhere]">{eq} x {j.adv}</p>
          {j.checkin
            ? <p className="text-sm font-semibold text-ok">Check-in feito: o organizador sabe que vocês chegaram.</p>
            : <button type="button" className="btn btn-y" onClick={() => checkin(j.id)}>Chegamos! Fazer check-in</button>}
          {!j.lancavel
            ? <p className="text-sm text-mut">Este confronto é lançado pelo organizador.</p>
            : (
              <>
                {j.minha && (
                  <p className={`text-sm font-semibold ${j.diverge ? "text-co" : "text-ok"}`}>
                    Você lançou {nos(j, j.minha)} x {eles(j, j.minha)}.{j.diverge ? " O outro time lançou diferente: o organizador vai conferir." : " Aguardando o outro time ou o organizador."}
                  </p>
                )}
                <Lancar key={`${j.id}-${j.minha?.sa}-${j.minha?.sb}`} token={token} j={j} equipe={eq} unidade={unidade} depois={(m) => { setMsg(m); recarregar(); }} />
              </>
            )}
        </section>
      ))}
      {feitos.length > 0 && (
        <>
          <h2 className="text-2xl">Resultados</h2>
          {feitos.map((j) => (
            <p key={j.id} className="cartao">
              <span className="text-sm text-mut">Jogo {j.n}</span><br />
              <b className="[overflow-wrap:anywhere]">{eq} {nos(j, j) ?? (j.venc === j.sou ? "V" : "")} x {eles(j, j) ?? (j.venc && j.venc !== j.sou && j.venc !== "e" ? "V" : "")} {j.adv}</b>{j.wo ? " (W.O.)" : ""}
            </p>
          ))}
        </>
      )}
      <a className="underline" href={`/t/${info.torneio.slug}`}>Ver a tabela completa do torneio</a>
    </div>
  );
}
