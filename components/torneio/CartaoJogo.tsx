import type { Equipe, Jogo } from "@/lib/motor";
import { nomeEquipe } from "@/lib/dados";

export const bolas = (n: number, m: number) => (
  <span className="inline-flex gap-1 align-middle" role="img" aria-label={`${n} de ${m} vidas`}>
    {Array.from({ length: m }, (_, i) => (
      <i key={i} className={`h-[15px] w-[15px] rounded-full border-[1.5px] ${i < n ? "border-transparent bg-[radial-gradient(circle_at_35%_30%,#ffd98a,#ff7a1a_62%)]" : "border-dashed border-mut"}`} />
    ))}
  </span>
);

export const ondeJogo = (j: Jogo) =>
  [j.data && new Date(j.data + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" }).replace(".", ""), j.hora, j.local, j.quadra].filter(Boolean).join(", ") || "Data e local a definir";

export default function CartaoJogo({
  jogo: j, equipes, vd, mx, suico, mini, onClick,
}: { jogo: Jogo; equipes: Equipe[]; vd?: Record<string, number>; mx: number; suico: boolean; mini?: boolean; onClick?: () => void }) {
  const Raiz = (onClick ? "button" : "div") as "button";
  const raiz = `block w-full rounded-xl bg-pn p-3 text-left ${onClick ? "hover:outline-2 hover:outline-azt" : ""}`;
  if (!j.b) {
    return (
      <div className={raiz + " quebra"}>
        <div className="mb-1 flex justify-between text-sm text-mut">
          <span>{j.chave === "G" || j.chave === "P" ? "Aguarda a próxima rodada" : suico ? "Chapéu: conta como vitória" : "Passa direto"}</span>
        </div>
        <div className="grid grid-cols-[1fr_auto_auto] items-center gap-2 py-1 text-[17px] font-semibold">
          <span>{nomeEquipe(equipes, j.a)}</span>
          {vd && mx > 1 ? bolas(vd[j.a] ?? 0, mx) : <span />}
          <span className="text-sm font-medium text-mut">{suico ? "Chapéu" : "Folga"}</span>
        </div>
      </div>
    );
  }
  const linha = (lado: "a" | "b") => {
    const id = j[lado] as string;
    const perdeu = j.venc && j.venc !== "e" && j.venc !== lado;
    const placar = lado === "a" ? j.sa : j.sb;
    return (
      <div className={`grid grid-cols-[1fr_auto_auto] items-center gap-2 py-1 text-[17px] font-semibold ${lado === "b" ? "border-t border-lin" : ""} ${perdeu ? "font-medium text-mut" : ""}`}>
        <span className="[overflow-wrap:anywhere]">{nomeEquipe(equipes, id)}</span>
        {vd && mx > 1 ? bolas(vd[id] ?? 0, mx) : <span />}
        <span className="titulo min-w-6 text-right text-[26px]">{placar ?? (j.venc === lado ? "V" : "")}</span>
      </div>
    );
  };
  return (
    <Raiz onClick={onClick} className={raiz + " quebra"}>
      <div className="mb-1 flex justify-between gap-2 text-sm text-mut">
        <span>Jogo {j.n}{j.chave === "3" ? ", 3º lugar" : ""}{j.fase === "g" && j.grupo != null ? `, grupo ${"ABCDEFGHIJKLMNOP"[j.grupo]}` : ""}</span>
        {j.wo ? <span className="tag">W.O.</span> : j.vivo ? <span className="tag !bg-co !text-white">Ao vivo</span> : null}
      </div>
      {linha("a")}
      {linha("b")}
      {j.partidas?.some((p) => p.a != null || p.b != null) && (
        <ul className="mt-1 grid gap-0.5 border-t border-lin pt-1 text-sm text-mut">
          {j.partidas.map((p, i) => <li key={i} className="flex justify-between gap-2"><span>{p.n}</span><b className="tabular-nums text-nv">{p.a ?? "-"} x {p.b ?? "-"}</b></li>)}
        </ul>
      )}
      {!mini && <div className="mt-1.5 text-sm text-mut">{ondeJogo(j)}</div>}
      {!mini && !j.venc && (j.checkin_a || j.checkin_b) && (
        <div className="mt-1 text-sm font-semibold text-ok">
          {j.checkin_a && j.checkin_b ? "Os dois times já chegaram" : `Já chegou: ${nomeEquipe(equipes, j.checkin_a ? j.a : j.b)}`}
        </div>
      )}
      {!mini && j.obs && <div className="text-sm text-mut">{j.obs}</div>}
    </Raiz>
  );
}
