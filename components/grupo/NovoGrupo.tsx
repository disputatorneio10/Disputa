"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseNavegador } from "@/lib/supabase/client";
import { erroTexto } from "@/lib/acoes";

export default function NovoGrupo() {
  const router = useRouter();
  const [nome, setNome] = useState("");
  const [erro, setErro] = useState("");
  async function criar(e: React.FormEvent) {
    e.preventDefault();
    if (!nome.trim()) return;
    const { data, error } = await supabaseNavegador().from("grupos").insert({ nome: nome.trim() }).select("id").single();
    if (error || !data) return setErro(erroTexto(error) ?? "Não foi possível criar.");
    router.push(`/painel/grupos/${data.id}`);
  }
  return (
    <form onSubmit={criar} className="mt-4 flex flex-wrap items-end gap-2">
      <label className="rotulo grow">Novo grupo<input className="campo" value={nome} maxLength={80} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Grita e Reza" /></label>
      <button className="btn btn-p">Criar grupo</button>
      {erro && <p className="w-full font-semibold text-co">{erro}</p>}
    </form>
  );
}
