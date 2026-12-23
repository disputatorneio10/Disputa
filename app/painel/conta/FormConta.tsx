"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseNavegador } from "@/lib/supabase/client";

export default function FormConta({ nome }: { nome: string }) {
  const router = useRouter();
  const sb = supabaseNavegador();
  const [msg, setMsg] = useState("");
  const [erro, setErro] = useState("");
  async function salvarNome(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErro(""); setMsg("");
    const n = String(new FormData(e.currentTarget).get("nome") || "").trim().slice(0, 60);
    const { data } = await sb.auth.getUser();
    if (!data.user) return setErro("Entre de novo.");
    const r = await sb.from("contas").update({ nome: n }).eq("id", data.user.id);
    if (r.error) return setErro("Não foi possível salvar.");
    setMsg("Nome salvo."); router.refresh();
  }
  async function salvarSenha(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErro(""); setMsg("");
    const form = e.currentTarget;
    const s = String(new FormData(form).get("senha") || "");
    if (s.length < 8) return setErro("A senha precisa de pelo menos 8 caracteres.");
    const { error } = await sb.auth.updateUser({ password: s });
    if (error) return setErro(error.message);
    form.reset(); setMsg("Senha alterada.");
  }
  return (
    <div className="mt-4 grid gap-4">
      {msg && <p role="status" className="font-semibold text-ok">{msg}</p>}
      {erro && <p role="alert" className="font-semibold text-co">{erro}</p>}
      <form onSubmit={salvarNome} className="grid gap-3 rounded-xl border border-lin bg-white p-4">
        <h2 className="text-2xl">Seus dados</h2>
        <label className="rotulo">Nome<input name="nome" className="campo" defaultValue={nome} maxLength={60} autoComplete="name" /></label>
        <button className="btn btn-p justify-self-start">Salvar nome</button>
      </form>
      <form onSubmit={salvarSenha} className="grid gap-3 rounded-xl border border-lin bg-white p-4">
        <h2 className="text-2xl">Trocar senha</h2>
        <label className="rotulo">Nova senha<input name="senha" type="password" className="campo" autoComplete="new-password" /></label>
        <button className="btn btn-p justify-self-start">Alterar senha</button>
      </form>
    </div>
  );
}
