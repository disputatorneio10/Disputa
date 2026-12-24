"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseNavegador } from "@/lib/supabase/client";

export default function TrucoInicio({ nome, codigoInicial }: { nome: string; codigoInicial: string }) {
  const router = useRouter();
  const [seuNome, setSeuNome] = useState(nome);
  const [codigo, setCodigo] = useState(codigoInicial);
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);

  async function criar(modo: 2 | 4) {
    setOcupado(true); setErro("");
    const { data, error } = await supabaseNavegador().rpc("truco_criar", { p_modo: modo, p_nome: seuNome });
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
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-p" disabled={ocupado} onClick={() => criar(2)}>1 contra 1</button>
          <button className="btn btn-p" disabled={ocupado} onClick={() => criar(4)}>Duplas (2 contra 2)</button>
        </div>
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
        <summary className="cursor-pointer font-bold">Regras desta mesa (truco paulista)</summary>
        <ul className="mt-2 grid list-disc gap-1 pl-5 text-mut">
          <li>Baralho de 40 cartas (sem 8, 9 e 10). A carta virada define a manilha: a carta seguinte na ordem.</li>
          <li>Força das cartas: 4, 5, 6, 7, Q, J, K, A, 2, 3. As manilhas valem mais, e entre elas: paus, copas, espadas, ouros.</li>
          <li>A mão tem até 3 rodadas e vale quem ganhar 2. Rodada empatada: a primeira ganha se a outra empatar, e a segunda decide se a primeira empatou.</li>
          <li>A mão vale 1 ponto. Truco sobe para 3, depois 6, 9 e 12. Quem recebe o pedido pode aceitar, correr (o adversário ganha o valor anterior) ou aumentar.</li>
          <li>O time que pediu por último só pode pedir de novo depois que o adversário aumentar.</li>
          <li>Ganha quem chegar a 12 pontos. Mão de onze (um time com 11): a mão vale 3 e ninguém pede truco.</li>
        </ul>
      </details>
    </div>
  );
}
