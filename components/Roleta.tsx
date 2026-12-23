"use client";
import { useMemo, useRef, useState } from "react";
import { embaralhar } from "@/lib/motor";

export interface PassoRoleta {
  id: string;
  tipo: "chapeu" | "a" | "b";
  rotulo: string;
}

const CORES = ["#1a3bd6", "#ffd400", "#e23b2e", "#0e1430", "#2aa876", "#e8772e"];

/**
 * A roleta só REVELA um resultado que já foi sorteado (de forma justa) pelo motor:
 * ela gira até a fatia certa, mostra o nome e segue para o próximo passo.
 */
export default function Roleta({ passos, nome, onConfirmar, onCancelar }: { passos: PassoRoleta[]; nome: (id: string) => string; onConfirmar: () => void; onCancelar: () => void }) {
  const [i, setI] = useState(0);
  // a ordem das fatias é embaralhada à parte, senão a roleta pararia sempre na primeira fatia
  const [pool, setPool] = useState(() => embaralhar(passos.map((p) => p.id)));
  const [ang, setAng] = useState(0);
  const [gira, setGira] = useState(false);
  const [lido, setLido] = useState<string | null>(null);
  const [saida, setSaida] = useState<string[]>([]);
  const atual = useRef("");
  const fim = i >= passos.length;
  const passo = passos[i];

  const fatias = useMemo(() => {
    const n = pool.length;
    const a = 360 / n;
    const pt = (k: number, r: number) => {
      const x = ((k * a - 90) * Math.PI) / 180;
      return [100 + r * Math.cos(x), 100 + r * Math.sin(x)];
    };
    return pool.map((id, k) => {
      const [x1, y1] = pt(k, 95);
      const [x2, y2] = pt(k + 1, 95);
      const m = (k + 0.5) * a;
      const tx = 100 + 62 * Math.sin((m * Math.PI) / 180);
      const ty = 100 - 62 * Math.cos((m * Math.PI) / 180);
      return { id, k, m, tx, ty, d: n === 1 ? "" : `M100 100L${x1.toFixed(1)} ${y1.toFixed(1)}A95 95 0 ${a > 180 ? 1 : 0} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}Z` };
    });
  }, [pool]);

  function avancar(id: string, tipo: PassoRoleta["tipo"]) {
    const n = nome(id);
    setSaida((s) => {
      if (tipo === "chapeu") return [...s, `Chapéu: ${n}`];
      if (tipo === "a") {
        atual.current = n;
        return s;
      }
      return [...s, `${atual.current} x ${n}`];
    });
    setPool((p) => p.filter((x) => x !== id));
    setI((x) => x + 1);
    setLido(null);
  }

  function girar() {
    if (gira || fim) return;
    setGira(true);
    const k = pool.indexOf(passo.id);
    const larg = 360 / pool.length;
    const ponto = (k + 0.5) * larg + (Math.random() - 0.5) * larg * 0.7;
    const voltas = 4 + Math.floor(Math.random() * 3);
    setAng((a) => a - (a % 360) + 360 * voltas + (360 - ponto));
    setTimeout(() => {
      setLido(nome(passo.id));
      setTimeout(() => {
        setAng(0);
        setGira(false);
        avancar(passo.id, passo.tipo);
      }, 1100);
    }, 3500);
  }

  function pular() {
    if (gira) return;
    let a = atual.current;
    const s: string[] = [...saida];
    const sobra = new Set(pool);
    for (let j = i; j < passos.length; j++) {
      const p = passos[j];
      const n = nome(p.id);
      sobra.delete(p.id);
      if (p.tipo === "chapeu") s.push(`Chapéu: ${n}`);
      else if (p.tipo === "a") a = n;
      else s.push(`${a} x ${n}`);
    }
    atual.current = a;
    setSaida(s);
    setPool([...sobra]);
    setI(passos.length);
  }

  return (
    <div className="grid gap-4">
      <h2 className="text-3xl">Roleta do sorteio</h2>
      {!fim ? (
        <>
          <p className="text-center font-semibold">{passo.rotulo}</p>
          <div className="relative mx-auto w-full max-w-[300px]">
            <div className="absolute left-1/2 top-[-6px] z-10 h-0 w-0 -translate-x-1/2 border-x-[10px] border-t-[20px] border-x-transparent border-t-co" />
            <svg
              viewBox="0 0 200 200"
              aria-hidden="true"
              className="block w-full rounded-full shadow-lg"
              style={{ transform: `rotate(${ang}deg)`, transition: gira ? "transform 3.4s cubic-bezier(.12,.6,.1,1)" : "none" }}
            >
              {fatias.map((f) =>
                pool.length === 1 ? (
                  <circle key={f.id} cx="100" cy="100" r="95" fill={CORES[0]} />
                ) : (
                  <path key={f.id} d={f.d} fill={CORES[f.k % CORES.length]} stroke="#fff" strokeWidth="1" />
                ),
              )}
              {pool.length <= 16 &&
                fatias.map((f) => (
                  <text
                    key={"t" + f.id}
                    x={pool.length === 1 ? 100 : f.tx}
                    y={pool.length === 1 ? 104 : f.ty}
                    transform={pool.length === 1 ? undefined : `rotate(${f.m} ${f.tx} ${f.ty})`}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fontSize={pool.length > 10 ? 7 : 9}
                    fontWeight={700}
                    fill={f.k % CORES.length === 1 ? "#0e1430" : "#fff"}
                  >
                    {nome(f.id).slice(0, 14)}
                  </text>
                ))}
            </svg>
          </div>
          <p aria-live="polite" className="titulo min-h-9 text-center text-3xl">{lido ?? "\u00a0"}</p>
          <div className="flex flex-wrap justify-center gap-2">
            <button className="btn btn-y" onClick={girar} disabled={gira}>Girar</button>
            <button className="btn" onClick={pular} disabled={gira}>Mostrar tudo de uma vez</button>
          </div>
        </>
      ) : (
        <p className="text-center font-semibold">Sorteio completo. Confira e confirme.</p>
      )}
      {saida.length > 0 && (
        <ol className="list-decimal pl-6">
          {saida.map((l, k) => (
            <li key={k}>{l}</li>
          ))}
        </ol>
      )}
      <div className="flex justify-end gap-2">
        <button className="btn" onClick={onCancelar}>Cancelar</button>
        <button className="btn btn-p" disabled={!fim} onClick={onConfirmar}>Confirmar sorteio</button>
      </div>
    </div>
  );
}
