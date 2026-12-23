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

  const titulo = modo === "entrar" ? "Bem-vindo" : modo === "criar" ? "Criar conta" : "Recuperar senha";
  const sub = modo === "entrar" ? "Acesse seus torneios e grupos com segurança." : modo === "criar" ? "Leva menos de um minuto." : "Enviaremos um link para criar nova senha.";
  const [ver, setVer] = useState(false);
  const campo = "h-12 w-full rounded-lg border-0 bg-white pl-11 pr-3 text-base text-nv placeholder:text-mut/70";
  const Icone = ({ d }: { d: string }) => (
    <svg aria-hidden viewBox="0 0 24 24" className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 fill-none stroke-[#8a96b8] stroke-[1.7]" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
  );
  return (
    <form onSubmit={enviar} className="grid gap-4 text-white">
      <div><h1 className="text-4xl">{titulo}</h1><p className="text-sm text-white/80">{sub}</p></div>
      {modo !== "esqueci" && (
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-white/15 p-1" role="tablist">
          <button type="button" role="tab" aria-selected={modo === "entrar"} onClick={() => setModo("entrar")} className={`rounded-md py-2 text-sm font-semibold ${modo === "entrar" ? "bg-white text-nv shadow" : "text-white/85"}`}>Entrar</button>
          <button type="button" role="tab" aria-selected={modo === "criar"} onClick={() => setModo("criar")} className={`rounded-md py-2 text-sm font-semibold ${modo === "criar" ? "bg-white text-nv shadow" : "text-white/85"}`}>Criar conta</button>
        </div>
      )}
      {modo === "criar" && (
        <label className="grid gap-1 text-sm font-bold">Seu nome
          <span className="relative block"><Icone d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z" /><input name="nome" className={campo} autoComplete="name" maxLength={60} /></span>
        </label>
      )}
      <label className="grid gap-1 text-sm font-bold">E-mail
        <span className="relative block"><Icone d="M4 6h16v12H4zM4 7l8 6 8-6" /><input name="email" type="email" required className={campo} autoComplete="email" /></span>
      </label>
      {modo !== "esqueci" && (
        <label className="grid gap-1 text-sm font-bold">Senha
          <span className="relative block">
            <Icone d="M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3" />
            <input name="senha" type={ver ? "text" : "password"} required className={`${campo} !pr-12`} autoComplete={modo === "criar" ? "new-password" : "current-password"} />
            <button type="button" onClick={() => setVer(!ver)} aria-label={ver ? "Ocultar senha" : "Mostrar senha"} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8a96b8] hover:text-nv">
              <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-current stroke-[1.7]" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />{ver && <path d="M4 20 20 4" />}</svg>
            </button>
          </span>
          {modo === "criar" && <small className="font-normal text-white/75">Mínimo de 8 caracteres.</small>}
        </label>
      )}
      {modo === "entrar" && <button type="button" className="justify-self-start text-sm font-bold underline-offset-2 hover:underline" onClick={() => setModo("esqueci")}>Esqueci minha senha</button>}
      {erro && <p role="alert" className="rounded-lg bg-white p-2.5 text-sm font-semibold text-co">{erro}</p>}
      {msg && <p role="status" className="rounded-lg bg-white p-2.5 text-sm font-semibold text-ok">{msg}</p>}
      <button className="flex h-12 items-center justify-center gap-2 rounded-lg bg-am font-bold text-nv shadow-lg transition hover:brightness-95 disabled:opacity-60" disabled={ocupado}>
        {modo === "entrar" ? "Entrar no sistema" : modo === "criar" ? "Criar minha conta" : "Enviar link"}
        <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-current stroke-2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
      </button>
      {process.env.NEXT_PUBLIC_GOOGLE === "1" && modo !== "esqueci" && (
        <>
          <div className="flex items-center gap-3 text-xs text-white/70"><span className="h-px grow bg-white/30" />ou<span className="h-px grow bg-white/30" /></div>
          <button type="button" className="h-12 rounded-lg bg-white/90 font-semibold text-nv hover:bg-white" onClick={google}>Entrar com Google</button>
        </>
      )}
      {modo === "esqueci" && <button type="button" className="justify-self-start text-sm font-bold underline" onClick={() => setModo("entrar")}>Voltar para entrar</button>}
    </form>
  );
}
