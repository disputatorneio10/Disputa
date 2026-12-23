"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseNavegador } from "@/lib/supabase/client";

type Modo = "entrar" | "criar" | "esqueci";

export default function FormEntrar({ volta }: { volta: string }) {
  const [modo, setModo] = useState<Modo>("entrar");
  const [msg, setMsg] = useState("");
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const router = useRouter();
  const sb = supabaseNavegador();
  const origem = typeof window !== "undefined" ? window.location.origin : "";

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErro("");
    setMsg("");
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email") || "").trim();
    const senha = String(f.get("senha") || "");
    setOcupado(true);
    try {
      if (modo === "entrar") {
        const { error } = await sb.auth.signInWithPassword({ email, password: senha });
        if (error) throw error;
        router.replace(volta);
        router.refresh();
      } else if (modo === "criar") {
        if (senha.length < 8) throw new Error("A senha precisa de pelo menos 8 caracteres.");
        const { data, error } = await sb.auth.signUp({
          email,
          password: senha,
          options: { data: { nome: String(f.get("nome") || "") }, emailRedirectTo: `${origem}/auth/callback?volta=${encodeURIComponent(volta)}` },
        });
        if (error) throw error;
        if (data.session) {
          router.replace(volta);
          router.refresh();
        } else setMsg("Enviamos um e-mail para confirmar a conta. Abra o link para entrar.");
      } else {
        const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: `${origem}/auth/callback?volta=/painel/senha` });
        if (error) throw error;
        setMsg("Se o e-mail estiver cadastrado, você vai receber um link para criar nova senha.");
      }
    } catch (x) {
      const m = x instanceof Error ? x.message : "";
      setErro(
        /invalid login/i.test(m) ? "E-mail ou senha incorretos." : /already registered/i.test(m) ? "Este e-mail já tem conta. Use Entrar." : /rate limit/i.test(m) ? "Muitas tentativas. Espere um pouco." : m || "Não foi possível concluir. Tente de novo.",
      );
    } finally {
      setOcupado(false);
    }
  }

  async function google() {
    await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${origem}/auth/callback?volta=${encodeURIComponent(volta)}` } });
  }

  return (
    <form onSubmit={enviar} className="grid gap-4">
      {modo === "criar" && (
        <label className="rotulo">Seu nome<input name="nome" className="campo" autoComplete="name" maxLength={60} /></label>
      )}
      <label className="rotulo">E-mail<input name="email" type="email" required className="campo" autoComplete="email" /></label>
      {modo !== "esqueci" && (
        <label className="rotulo">Senha<input name="senha" type="password" required className="campo" autoComplete={modo === "criar" ? "new-password" : "current-password"} /></label>
      )}
      {erro && <p role="alert" className="font-semibold text-co">{erro}</p>}
      {msg && <p role="status" className="font-semibold text-ok">{msg}</p>}
      <button className="btn btn-p" disabled={ocupado}>{modo === "entrar" ? "Entrar" : modo === "criar" ? "Criar conta" : "Enviar link"}</button>
      {process.env.NEXT_PUBLIC_GOOGLE === "1" && modo !== "esqueci" && (
        <button type="button" className="btn" onClick={google}>Continuar com Google</button>
      )}
      <div className="flex flex-wrap justify-between gap-2 text-sm">
        {modo === "entrar" ? (
          <>
            <button type="button" className="underline" onClick={() => setModo("criar")}>Criar conta</button>
            <button type="button" className="underline" onClick={() => setModo("esqueci")}>Esqueci a senha</button>
          </>
        ) : (
          <button type="button" className="underline" onClick={() => setModo("entrar")}>Já tenho conta</button>
        )}
      </div>
    </form>
  );
}
