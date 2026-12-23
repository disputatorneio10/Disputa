"use client";
import { use, useEffect, useState } from "react";
import Link from "next/link";
import { supabaseNavegador } from "@/lib/supabase/client";

export default function Convite({ params }: { params: Promise<{ codigo: string }> }) {
  const { codigo } = use(params);
  const [estado, setEstado] = useState<"indo" | "entrar" | "erro" | "ok">("indo");
  const [slug, setSlug] = useState("");
  useEffect(() => {
    const sb = supabaseNavegador();
    (async () => {
      const { data } = await sb.auth.getUser();
      if (!data.user) return setEstado("entrar");
      const { data: id, error } = await sb.rpc("entrar_com_convite", { p_codigo: codigo });
      if (error || !id) return setEstado("erro");
      const { data: t } = await sb.from("torneios").select("slug").eq("id", id).maybeSingle();
      setSlug(t?.slug ?? "");
      setEstado("ok");
    })();
  }, [codigo]);
  return (
    <main className="mx-auto max-w-md px-4 py-12">
      <h1 className="text-4xl">Convite para ajudar no torneio</h1>
      {estado === "indo" && <p className="mt-4 text-mut">Verificando…</p>}
      {estado === "entrar" && <><p className="mt-4">Entre na sua conta (ou crie uma) para aceitar o convite.</p><Link className="btn btn-p mt-4" href={`/entrar?volta=/convite/${codigo}`}>Entrar</Link></>}
      {estado === "erro" && <p className="mt-4 font-semibold text-co">Convite inválido ou já apagado pelo organizador.</p>}
      {estado === "ok" && <><p className="mt-4 font-semibold text-ok">Pronto! Você agora faz parte da equipe do torneio.</p>{slug && <Link className="btn btn-p mt-4" href={`/t/${slug}`}>Abrir o torneio</Link>}</>}
    </main>
  );
}
