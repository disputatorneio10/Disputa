import { redirect } from "next/navigation";
import Topo, { usuarioAtual } from "@/components/Topo";
import { supabaseServidor } from "@/lib/supabase/server";
import FormInscricao, { type Info } from "@/components/inscricao/FormInscricao";

export const metadata = { title: "Inscrição no torneio" };

export default async function Inscricao({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const u = await usuarioAtual();
  if (!u) redirect("/entrar?volta=" + encodeURIComponent(`/inscricao/${slug}`));
  const sb = await supabaseServidor();
  const { data } = await sb.rpc("inscricao_info", { p_slug: slug });
  const info = data as (Info & { fechada?: boolean }) | null;
  return (
    <>
      <Topo />
      <main className="mx-auto max-w-xl px-4 py-8">
        {!info || info.fechada
          ? (<div className="cartao grid gap-2"><h1 className="text-3xl">Inscrições encerradas</h1><p className="text-mut">Este torneio não está recebendo inscrições agora. Fale com o organizador.</p></div>)
          : <FormInscricao slug={slug} info={info} nomeInicial={u.conta?.nome ?? ""} />}
      </main>
    </>
  );
}
