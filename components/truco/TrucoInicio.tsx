"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseNavegador } from "@/lib/supabase/client";

export default function TrucoInicio({ nome, codigoInicial }: { nome: string; codigoInicial: string }) {
  const router = useRouter();
  const [seuNome, setSeuNome] = useState(nome);
  const [codigo, setCodigo] = useState(codigoInicial);
  const [variante, setVariante] = useState<"gaucho" | "paulista">("gaucho");
  const [modo, setModo] = useState<2 | 4 | 6>(2);
  const [alvo, setAlvo] = useState(0);
  const padrao = variante === "gaucho" ? modo * 6 : 12;
  const pontos = alvo || padrao;
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);

  async function criar() {
    setOcupado(true); setErro("");
    const { data, error } = await supabaseNavegador().rpc("truco_criar", { p_modo: modo, p_nome: seuNome, p_variante: variante, p_alvo: pontos });
    if (error || !data) { setOcupado(false); return setErro(error?.message ?? "Não foi possível criar a mesa."); }
    router.push(`/painel/truco/${(data as { id: string }).id}`);
  }
  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    if (!codigo.trim()) return;
    setOcupado(true); setErro("");
    const { data, error } = await supabaseNavegador().rpc("truco_entrar", { p_codigo: codigo, p_nome: seuNome });
    if (error || !data) { setOcupado(false); return setErro(error?.message ?? "Não foi possível entrar."); }
    router.push(`/painel/truco/${(data as { id: string }).id}`);
  }

  return (
    <div className="mt-4 grid gap-4">
      <label className="rotulo">Seu nome na mesa
        <input className="campo" value={seuNome} maxLength={30} onChange={(e) => setSeuNome(e.target.value)} />
      </label>
      <div className="cartao grid gap-3">
        <h2 className="text-2xl">Criar uma mesa</h2>
        <fieldset className="grid gap-2">
          <legend className="rotulo">Regras</legend>
          {([["gaucho", "Truco gaúcho", "Até 24 pontos. Manilhas fixas, truco, retruco e vale quatro."], ["paulista", "Truco paulista", "Até 12 pontos. Manilha pela carta virada, truco, seis, nove e doze."]] as const).map(([k, n, d]) => (
            <label key={k} className={`grid grid-cols-[22px_1fr] items-center gap-3 rounded-lg border-[1.5px] p-3 ${variante === k ? "border-azt bg-pn" : "border-lin"}`}>
              <input type="radio" name="variante" className="h-5 w-5 accent-az" checked={variante === k} onChange={() => setVariante(k)} />
              <span><b>{n}</b><span className="block text-sm text-mut">{d}</span></span>
            </label>
          ))}
        </fieldset>
        <fieldset className="grid gap-2">
          <legend className="rotulo">Quantos jogam</legend>
          <div className="flex flex-wrap gap-2">
            {([[2, "1 contra 1"], [4, "Duplas (2 contra 2)"], [6, "Trios (3 contra 3)"]] as const).map(([k, n]) => (
              <button key={k} type="button" aria-pressed={modo === k} className={`btn ${modo === k ? "btn-p" : ""}`} onClick={() => setModo(k)}>{n}</button>
            ))}
          </div>
        </fieldset>
        <label className="rotulo">Jogo até quantos pontos
          <select className="campo w-60" value={alvo} onChange={(e) => setAlvo(Number(e.target.value))}>
            <option value={0}>Padrão: {padrao} pontos</option>
            {[12, 18, 24, 30, 36].filter((n) => n !== padrao).map((n) => <option key={n} value={n}>{n} pontos</option>)}
          </select>
        </label>
        <button className="btn btn-y justify-self-start" disabled={ocupado} onClick={criar}>Criar mesa</button>
        <p className="text-sm text-mut">Depois de criar, mande o link da mesa pelo WhatsApp. O jogo começa quando todos entrarem.</p>
      </div>
      <form onSubmit={entrar} className="cartao grid gap-3">
        <h2 className="text-2xl">Entrar com código</h2>
        <div className="flex flex-wrap items-end gap-2">
          <label className="rotulo grow">Código da mesa
            <input className="campo uppercase tracking-widest" value={codigo} maxLength={6} onChange={(e) => setCodigo(e.target.value.toUpperCase())} placeholder="A1B2C3" />
          </label>
          <button className="btn btn-y" disabled={ocupado}>Entrar</button>
        </div>
      </form>
      {erro && <p className="font-semibold text-co" role="alert">{erro}</p>}
      <details className="cartao text-sm">
        <summary className="cursor-pointer font-bold">Regras do truco gaúcho</summary>
        <ul className="mt-2 grid list-disc gap-1 pl-5 text-mut">
          <li>Baralho de 40 cartas (sem 8, 9 e 10). Ordem, da mais forte: ás de espadas, ás de paus, 7 de espadas, 7 de ouros, 3, 2, ás de copas e de ouros, rei, dama (cavalo), valete (sota), 7 de copas e de paus, 6, 5 e 4.</li>
          <li>A mão tem até 3 rodadas e vence quem ganhar 2. Se a 1ª empatar, vale quem ganhar a 2ª. Se a 1ª foi de um time e a 2ª empatou, esse time ganha. Se as três empatarem, ganha o time da mão (quem joga primeiro).</li>
          <li>A mão vale 1 ponto. Truco sobe para 2, retruco para 3 e vale quatro para 4. Quem recebe o pedido aceita, corre (o adversário ganha o valor anterior) ou aumenta.</li>
          <li>Quem pediu por último só pode pedir de novo depois que o adversário aumentar. O pedido é feito na sua vez de jogar.</li>
          <li>O padrão é 12 pontos no 1 contra 1, 24 nas duplas e 36 nos trios, e você pode escolher outro valor ao criar a mesa. Envido e flor ainda não estão nesta mesa.</li>
        </ul>
      </details>
      <details className="cartao text-sm">
        <summary className="cursor-pointer font-bold">Regras do truco paulista</summary>
        <ul className="mt-2 grid list-disc gap-1 pl-5 text-mut">
          <li>Baralho de 40 cartas. A carta virada define a manilha: a seguinte na ordem 4, 5, 6, 7, Q, J, K, A, 2, 3. Entre as manilhas: paus, copas, espadas, ouros.</li>
          <li>A mão vale 1 ponto e sobe para 3, 6, 9 e 12. Ganha quem chegar aos pontos da mesa (12 por padrão). Na mão de onze, a mão vale 3 e ninguém pede truco. Se as três rodadas empatarem, ninguém marca.</li>
        </ul>
      </details>
    </div>
  );
}
