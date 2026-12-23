"use client";
import { use, useEffect, useState } from "react";
import Link from "next/link";
import { supabaseNavegador } from "@/lib/supabase/client";

interface Info { grupo: string; jogadores: { id: string; nome: string; ocupado: boolean }[] }

export default function EntrarGrupo({ params }: { params: Promise<{ codigo: string }> }) {
  const { codigo } = use(params);
  const [estado, setEstado] = useState<"indo" | "entrar" | "erro" | "escolher" | "ok">("indo");
  const [info, setInfo] = useState<Info | null>(null);
  const [erro, setErro] = useState("");
  useEffect(() => {
    const sb = supabaseNavegador();
    (async () => {
      const { data } = await sb.auth.getUser();
      if (!data.user) return setEstado("entrar");
      const { data: i, error } = await sb.rpc("jogadores_do_convite", { p_codigo: codigo });
      if (error || !i) return setEstado("erro");
      setInfo(i as Info);
      setEstado("escolher");
    })();
  }, [codigo]);
  async function entrar(jogador: string | null) {
    const { error } = await supabaseNavegador().rpc("entrar_no_grupo", { p_codigo: codigo, p_jogador: jogador });
    if (error) return setErro("Não foi possível entrar. Tente de novo.");
    setEstado("ok");
  }
  return (
    <main className="mx-auto max-w-md px-4 py-12">
      <h1 className="text-4xl">{info ? `Grupo ${info.grupo}` : "Convite para um grupo"}</h1>
      {estado === "indo" && <p className="mt-4 text-mut">Verificando…</p>}
      {estado === "entrar" && <><p className="mt-4">Entre na sua conta (ou crie uma) para entrar no grupo.</p><Link className="btn btn-p mt-4" href={`/entrar?volta=/grupo/${codigo}`}>Entrar</Link></>}
      {estado === "erro" && <p className="mt-4 font-semibold text-co">Convite inválido ou trocado pelo administrador do grupo.</p>}
      {estado === "escolher" && info && (
        <div className="mt-4 grid gap-2">
          <p className="font-semibold">Quem é você na lista?</p>
          {info.jogadores.map((j) => <button key={j.id} className="btn justify-start" disabled={j.ocupado} onClick={() => entrar(j.id)}>{j.nome}{j.ocupado ? " (já escolhido)" : ""}</button>)}
          <button className="btn mt-2" onClick={() => entrar(null)}>Meu nome não está aqui, só quero acompanhar</button>
          {erro && <p className="font-semibold text-co">{erro}</p>}
        </div>
      )}
      {estado === "ok" && <><p className="mt-4 font-semibold text-ok">Pronto! Você faz parte do grupo.</p><Link className="btn btn-p mt-4" href="/painel">Ver meus torneios</Link></>}
    </main>
  );
}
