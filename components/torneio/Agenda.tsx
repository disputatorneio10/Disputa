import type { Config, Equipe, Jogo } from "@/lib/motor";
import { dataLonga } from "@/lib/util";
import CartaoJogo from "./CartaoJogo";

export default function Agenda({ c, equipes, jogos, onJogo }: { c: Config; equipes: Equipe[]; jogos: Jogo[]; onJogo?: (j: Jogo) => void }) {
  const js = jogos.filter((j) => j.b);
  if (!js.length) return <><h2 className="text-3xl">Agenda</h2><div className="cartao mt-3 p-6">Os jogos aparecem aqui por dia depois do sorteio.</div></>;
  const dias = [...new Set(js.map((j) => j.data || ""))].sort((a, b) => Number(!a) - Number(!b) || a.localeCompare(b));
  return (
    <>
      {dias.map((d) => (
        <section key={d || "sem"} className="mt-5 first:mt-0">
          <h2 className="text-3xl">{d ? dataLonga(d) : "Sem data marcada"}</h2>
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
