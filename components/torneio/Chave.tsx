import type { Config, Equipe, Jogo } from "@/lib/motor";
import { nomeRodada } from "@/lib/motor";
import CartaoJogo from "./CartaoJogo";

export default function Chave({ c, equipes, jogos, onJogo }: { c: Config; equipes: Equipe[]; jogos: Jogo[]; onJogo?: (j: Jogo) => void }) {
  const js = jogos.filter((j) => j.fase === "e");
  if (!js.length)
    return (
      <>
        <h2 className="text-3xl">Chave</h2>
        <div className="cartao mt-3 grid gap-3 p-6"><p>A chave aparece aqui depois do sorteio{c.formato === "grupos" ? " do mata-mata" : ""}.</p></div>
      </>
    );
  const rs = [...new Set(js.map((j) => j.rodada))];
  const cards = (l: Jogo[]) => l.map((j) => <CartaoJogo key={j.id} jogo={j} equipes={equipes} mx={1} suico={c.formato === "suico"} mini onClick={onJogo ? () => onJogo(j) : undefined} />);
  return (
    <div className="overflow-x-auto pb-3" tabIndex={0} aria-label="Chave do torneio">
      <div className="flex items-stretch gap-4">
        {rs.map((r) => {
          const l = js.filter((j) => j.rodada === r);
          const g = l.some((j) => j.chave === "G" || j.chave === "P");
          const grupo = (ch: string[]) => l.filter((j) => ch.includes(j.chave));
          return (
            <section key={r} className="flex w-[236px] flex-none flex-col">
              <h3 className="text-2xl">{nomeRodada(c, jogos, r)}</h3>
              {g ? (
                <>
                  {grupo(["G"]).length > 0 && <div className="mt-2 grid gap-2.5"><b className="text-sm">Ganhadores</b>{cards(grupo(["G"]))}</div>}
                  {grupo(["P"]).length > 0 && <div className="mt-2 grid gap-2.5"><b className="text-sm">Perdedores</b>{cards(grupo(["P"]))}</div>}
                </>
              ) : (
                <div className="mt-2 flex flex-1 flex-col justify-around gap-2.5">{cards(grupo(["", "F", "3"]))}</div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
