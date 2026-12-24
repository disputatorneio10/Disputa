import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import Topo, { usuarioAtual } from "@/components/Topo";
import Visao, { type Papel } from "@/components/torneio/Visao";
import { supabaseServidor } from "@/lib/supabase/server";
import { carregarDados } from "@/lib/dados";
import InstalarApp from "@/components/InstalarApp";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const sb = await supabaseServidor();
  const { data } = await sb.from("torneios").select("nome,esporte").eq("slug", slug).maybeSingle();
  return data ? { title: data.nome, description: `Acompanhe ${data.nome}: jogos, chave e classificação ao vivo.` } : { title: "Torneio" };
}

export default async function PaginaTorneio({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const sb = await supabaseServidor();
  const dados = await carregarDados(sb, { slug });
  if (!dados) notFound();
  const u = await usuarioAtual();
  let papel: Papel = "publico";
  if (u) {
    if (dados.torneio.dono === u.id) papel = "dono";
    else if (u.conta?.admin) papel = "admin";
    else {
      const { data } = await sb.from("membros").select("papel").eq("torneio_id", dados.torneio.id).eq("user_id", u.id).maybeSingle();
      if (data?.papel === "organizador") papel = "organizador";
      else if (data?.papel === "mesario") papel = "mesario";
    }
  }
  return (
    <>
      <Topo />
      {papel !== "publico" && !dados.torneio.publico && (
        <p className="bg-am px-4 py-2 text-center text-sm font-semibold text-nv">Este torneio é privado. Só você e a equipe de apoio veem esta página. Para divulgar, abra Configurações e ative o link.</p>
      )}
      {dados.torneio.inscricoes_abertas && (
        <p className="bg-az px-4 py-3 text-center font-semibold text-white">Inscrições abertas! <Link href={`/inscricao/${slug}`} className="ml-2 inline-block rounded-lg bg-am px-4 py-1.5 font-bold text-nv">Inscrever minha equipe</Link></p>
      )}
      <Visao inicial={dados} papel={papel} />
      <p className="no-print mx-auto max-w-6xl px-4 pb-8 text-sm text-mut"><Link href={`/t/${slug}/imprimir`} className="underline">Versão para imprimir</Link></p>
      <div className="mx-auto max-w-6xl px-4 pb-8"><InstalarApp /></div>
    </>
  );
}
