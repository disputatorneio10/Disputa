import type { Equipe, Jogo } from "@/lib/motor";
import { nomeEquipe } from "@/lib/dados";
import { AMARELOS_SUSPENSAO, artilharia, suspensos, type Evento, type JogadorRef } from "@/lib/sumula";
import { ondeJogo } from "./CartaoJogo";

export default function Artilharia({ eventos, jogadores, equipes, jogos }: { eventos: Evento[]; jogadores: JogadorRef[]; equipes: Equipe[]; jogos: Jogo[] }) {
  const linhas = artilharia(eventos, jogadores, equipes);
  const gols = linhas.filter((l) => l.gols > 0);
  const cartoes = linhas.filter((l) => l.amarelos || l.vermelhos);
  const susp = suspensos(eventos, jogadores, equipes, jogos);
  if (!linhas.length) return <><h2 className="text-3xl">Artilharia</h2><div className="cartao mt-3 p-6">Os gols e cartões aparecem aqui quando forem lançados na súmula de cada jogo (toque no jogo).</div></>;
  return (
    <div className="grid gap-6">
      <section>
        <h2 className="text-3xl">Artilharia</h2>
        {gols.length === 0 ? <p className="mt-2 text-mut">Nenhum gol lançado ainda.</p> : (
          <ol className="mt-2 grid gap-1">
            {gols.map((l, i) => (
              <li key={l.chave} className="flex items-center gap-3 border-b border-lin py-1.5">
                <span className="titulo w-8 text-right text-2xl text-mut">{i + 1}</span>
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]"><b>{l.nome}</b> <span className="text-sm text-mut">{l.equipe}</span></span>
                <span className="titulo text-2xl">{l.gols}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
      {susp.length > 0 && (
        <section className="rounded-xl bg-am/30 p-4">
          <h2 className="text-2xl">Suspensos no próximo jogo</h2>
          <ul className="mt-2 grid gap-1">
            {susp.map((s) => (
              <li key={s.chave + s.jogo.id}><b>{s.nome}</b> ({s.equipe}) não joga: {s.motivo}. <span className="text-sm text-mut">Jogo {s.jogo.n}: {nomeEquipe(equipes, s.jogo.a)} x {nomeEquipe(equipes, s.jogo.b)}, {ondeJogo(s.jogo)}</span></li>
            ))}
          </ul>
        </section>
      )}
      {cartoes.length > 0 && (
        <section>
          <h2 className="text-2xl">Cartões</h2>
          <p className="text-sm text-mut">Vermelho: 1 jogo de suspensão. A cada {AMARELOS_SUSPENSAO} amarelos: 1 jogo de suspensão.</p>
          <ul className="mt-2 grid gap-1">
            {[...cartoes].sort((a, b) => b.vermelhos - a.vermelhos || b.amarelos - a.amarelos).map((l) => (
              <li key={l.chave} className="flex items-center gap-3 border-b border-lin py-1.5">
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]"><b>{l.nome}</b> <span className="text-sm text-mut">{l.equipe}</span></span>
                <span aria-label={`${l.amarelos} amarelos e ${l.vermelhos} vermelhos`}>🟨 {l.amarelos} &nbsp; 🟥 {l.vermelhos}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
