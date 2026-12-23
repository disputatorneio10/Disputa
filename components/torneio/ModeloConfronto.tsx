"use client";
import { useState } from "react";
import { CRITERIOS_PADRAO, ROTULO_CRITERIO, type Criterio } from "@/lib/motor";

export const MODELO_BOCHA = ["Individual", "Dupla 1", "Dupla 2", "Trio"];

const ler = (s: string) => s.split("\n").map((x) => x.trim().slice(0, 30)).filter(Boolean).slice(0, 12);

/** confronto entre clubes: cada jogo tem várias partidas internas que somam o resultado */
export function ModeloConfronto({ partidas, regra, onChange }: { partidas: string[]; regra: "pontos" | "partidas"; onChange: (p: string[], r: "pontos" | "partidas") => void }) {
  const [texto, setTexto] = useState(partidas.join("\n"));
  const ligado = partidas.length > 0;
  return (
    <div className="grid gap-2 rounded-lg border-[1.5px] border-lin p-3">
      <label className="flex min-h-11 items-center gap-2.5 font-semibold">
        <input type="checkbox" className="h-5 w-5 accent-az" checked={ligado} onChange={(e) => { const p = e.target.checked ? MODELO_BOCHA : []; setTexto(p.join("\n")); onChange(p, regra); }} />
        Cada confronto tem várias partidas (clube contra clube)
      </label>
      {ligado && (
        <>
          <label className="rotulo">Partidas de cada confronto, uma por linha
            <textarea className="campo" rows={5} value={texto} onChange={(e) => { setTexto(e.target.value); const p = ler(e.target.value); onChange(p.length ? p : MODELO_BOCHA, regra); }} />
            <small>Exemplo da bocha: um individual, duas duplas e um trio. Os pontos de todas as partidas somam o resultado do confronto.</small>
          </label>
          <label className="rotulo">Quem vence o confronto
            <select className="campo" value={regra} onChange={(e) => onChange(partidas, e.target.value as "pontos" | "partidas")}>
              <option value="pontos">Quem somar mais pontos</option>
              <option value="partidas">Quem vencer mais partidas (empate: soma dos pontos)</option>
            </select>
          </label>
        </>
      )}
    </div>
  );
}

/** ordem dos critérios de desempate da classificação */
export function Criterios({ valor, onChange }: { valor: Criterio[]; onChange: (c: Criterio[]) => void }) {
  const lista = valor.length ? valor : CRITERIOS_PADRAO;
  const mover = (i: number, d: number) => {
    const l = [...lista];
    const k = i + d;
    if (k < 0 || k >= l.length) return;
    [l[i], l[k]] = [l[k], l[i]];
    onChange(l);
  };
  const faltam = (Object.keys(ROTULO_CRITERIO) as Criterio[]).filter((k) => !lista.includes(k));
  return (
    <div className="grid gap-2 rounded-lg border-[1.5px] border-lin p-3">
      <b>Critérios de classificação e desempate, em ordem</b>
      <ol className="grid gap-1.5">
        {lista.map((k, i) => (
          <li key={k} className="flex items-center gap-2">
            <span className="w-6 text-right font-bold">{i + 1}.</span>
            <span className="flex-1 font-semibold">{ROTULO_CRITERIO[k]}</span>
            <button type="button" className="btn !min-h-9 !px-3" aria-label={`Subir ${ROTULO_CRITERIO[k]}`} disabled={i === 0} onClick={() => mover(i, -1)}>↑</button>
            <button type="button" className="btn !min-h-9 !px-3" aria-label={`Descer ${ROTULO_CRITERIO[k]}`} disabled={i === lista.length - 1} onClick={() => mover(i, 1)}>↓</button>
            <button type="button" className="btn btn-r !min-h-9 !px-3" aria-label={`Tirar ${ROTULO_CRITERIO[k]}`} disabled={lista.length <= 1} onClick={() => onChange(lista.filter((x) => x !== k))}>Tirar</button>
          </li>
        ))}
      </ol>
      {faltam.length > 0 && (
        <select className="campo" value="" onChange={(e) => e.target.value && onChange([...lista, e.target.value as Criterio])} aria-label="Adicionar critério">
          <option value="">+ Adicionar critério</option>
          {faltam.map((k) => <option key={k} value={k}>{ROTULO_CRITERIO[k]}</option>)}
        </select>
      )}
      <small className="text-mut">Confronto direto vale quando duas equipes empatam nos critérios anteriores. Partidas vencidas só contam em torneios com súmula por partidas.</small>
    </div>
  );
}
