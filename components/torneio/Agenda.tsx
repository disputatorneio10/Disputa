"use client";
import { useState } from "react";
import type { Config, Equipe, Jogo } from "@/lib/motor";
import { dataLonga, siteUrl } from "@/lib/util";
import { linkZap, textoDia, textoTime } from "@/lib/whatsapp";
import CartaoJogo from "./CartaoJogo";

export default function Agenda({ c, t, equipes, jogos, onJogo }: { c: Config; t: { nome: string; slug: string }; equipes: Equipe[]; jogos: Jogo[]; onJogo?: (j: Jogo) => void }) {
  const [meu, setMeu] = useState("");
  const todos = jogos.filter((j) => j.b);
  if (!todos.length) return <><h2 className="text-3xl">Agenda</h2><div className="cartao mt-3 p-6">Os jogos aparecem aqui por dia depois do sorteio.</div></>;
  const js = meu ? todos.filter((j) => j.a === meu || j.b === meu) : todos;
  const dias = [...new Set(js.map((j) => j.data || ""))].sort((a, b) => Number(!a) - Number(!b) || a.localeCompare(b));
  const eq = equipes.find((e) => e.id === meu);
  const site = siteUrl();
  return (
    <>
      <div className="no-print mb-4 flex flex-wrap items-end gap-3">
        <label className="rotulo min-w-48 flex-1">Ver só os jogos de
          <select className="campo" value={meu} onChange={(e) => setMeu(e.target.value)}>
            <option value="">Todas as equipes</option>
            {[...equipes].sort((a, b) => a.nome.localeCompare(b.nome)).map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
          </select>
        </label>
        {eq && <a className="btn btn-y" target="_blank" rel="noreferrer" href={linkZap(textoTime(t, eq, jogos, equipes, site))}>Enviar os jogos de {eq.nome} no WhatsApp</a>}
      </div>
      {dias.map((d) => (
        <section key={d || "sem"} className="mt-5 first:mt-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-3xl">{d ? dataLonga(d) : "Sem data marcada"}</h2>
            {!meu && <a className="btn no-print" target="_blank" rel="noreferrer" href={linkZap(textoDia(t, d, todos, equipes, site))}>Enviar agenda do dia no WhatsApp</a>}
          </div>
          <div className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(min(100%,340px),1fr))] gap-2.5">
            {js.filter((j) => (j.data || "") === d).sort((a, b) => (a.hora || "99").localeCompare(b.hora || "99") || a.n - b.n).map((j) => (
              <CartaoJogo key={j.id} jogo={j} equipes={equipes} mx={1} suico={c.formato === "suico"} onClick={onJogo ? () => onJogo(j) : undefined} />
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
