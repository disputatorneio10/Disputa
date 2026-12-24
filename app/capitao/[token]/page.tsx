import Topo from "@/components/Topo";
import InstalarApp from "@/components/InstalarApp";
import PlacarCapitao, { type InfoCapitao } from "@/components/capitao/PlacarCapitao";
import { supabaseServidor } from "@/lib/supabase/server";

export const metadata = { title: "Lançar placar", robots: { index: false, follow: false } };

export default async function Capitao({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const sb = await supabaseServidor();
  const { data } = await sb.rpc("capitao_info", { p_token: token });
  const info = data as InfoCapitao | null;
  return (
    <>
      <Topo />
      <main className="mx-auto max-w-xl px-4 py-6">
        {info
          ? <><PlacarCapitao token={token} inicial={info} /><div className="mt-4"><InstalarApp /></div></>
          : <div className="cartao grid gap-2"><h1 className="text-3xl">Link inválido</h1><p className="text-mut">Este link não existe mais. Peça um novo ao organizador do torneio.</p></div>}
      </main>
    </>
  );
}
