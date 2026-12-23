"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseNavegador } from "@/lib/supabase/client";

export default function NovaSenha() {
  const [erro, setErro] = useState("");
  const router = useRouter();
  async function salvar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const s = String(new FormData(e.currentTarget).get("senha") || "");
    if (s.length < 8) return setErro("A senha precisa de pelo menos 8 caracteres.");
    const { error } = await supabaseNavegador().auth.updateUser({ password: s });
    if (error) return setErro(error.message);
    router.replace("/painel");
  }
  return (
    <main className="mx-auto max-w-md px-4 py-10">
      <h1 className="mb-4 text-4xl">Criar nova senha</h1>
      <form onSubmit={salvar} className="grid gap-4">
        <label className="rotulo">Nova senha<input name="senha" type="password" className="campo" autoComplete="new-password" /></label>
        {erro && <p role="alert" className="font-semibold text-co">{erro}</p>}
        <button className="btn btn-p">Salvar senha</button>
      </form>
    </main>
  );
}
