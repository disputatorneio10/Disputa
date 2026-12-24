"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabaseNavegador } from "@/lib/supabase/client";

type Msg = { id: number; user_id: string; nome: string; texto: string };

/** Chat da mesa: todos os jogadores da mesa leem e escrevem. */
export default function ChatTruco({ id, uid }: { id: string; uid: string }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [texto, setTexto] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  const colado = useRef(true);

  const carregar = useCallback(async () => {
    const { data } = await supabaseNavegador().from("truco_chat").select("id,user_id,nome,texto").eq("partida_id", id).order("id", { ascending: false }).limit(60);
    setMsgs(((data ?? []) as Msg[]).reverse());
  }, [id]);

  useEffect(() => {
    carregar();
    const t = setInterval(() => { if (!document.hidden) carregar(); }, 2000);
    return () => clearInterval(t);
  }, [carregar]);

  useEffect(() => {
    const el = caixa.current;
    if (el && colado.current) el.scrollTop = el.scrollHeight;
  }, [msgs]);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    const t = texto.trim();
    if (!t || enviando) return;
    setEnviando(true);
    const { error } = await supabaseNavegador().rpc("truco_falar", { p_id: id, p_texto: t });
    setErro(error ? error.message : "");
    if (!error) { setTexto(""); colado.current = true; await carregar(); }
    setEnviando(false);
  }

  return (
    <section className="cartao grid gap-2" aria-label="Chat da mesa">
      <h2 className="text-xl">Chat da mesa</h2>
      <div
        ref={caixa}
        onScroll={(e) => { const el = e.currentTarget; colado.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24; }}
        className="grid max-h-44 min-h-16 content-start gap-1 overflow-y-auto rounded-lg bg-slate-50 p-2 text-sm"
        role="log" aria-live="polite"
      >
        {msgs.length === 0 && <p className="text-mut">Ninguém falou ainda. Diga um oi!</p>}
        {msgs.map((m) => (
          <p key={m.id} className="break-words">
            <span className={`font-bold ${m.user_id === uid ? "text-az" : "text-slate-800"}`}>{m.user_id === uid ? "Você" : m.nome}:</span> {m.texto}
          </p>
        ))}
      </div>
      <form onSubmit={enviar} className="flex gap-2">
        <input className="campo min-w-0 flex-1" value={texto} maxLength={200} onChange={(e) => setTexto(e.target.value)} placeholder="Escreva uma mensagem…" aria-label="Mensagem" autoComplete="off" />
        <button className="btn btn-p" disabled={enviando || !texto.trim()}>Enviar</button>
      </form>
      {erro && <p className="text-sm font-semibold text-co" role="alert">{erro}</p>}
    </section>
  );
}
