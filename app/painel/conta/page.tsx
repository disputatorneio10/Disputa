import { redirect } from "next/navigation";
import Shell from "@/components/Shell";
import { usuarioAtual } from "@/components/Topo";
import { supabaseServidor } from "@/lib/supabase/server";
import FormConta from "./FormConta";

export const metadata = { title: "Minha conta" };

export default async function Conta() {
  const u = await usuarioAtual();
  if (!u) redirect("/entrar?volta=/painel/conta");
  const sb = await supabaseServidor();
  const { data: plano } = await sb.from("planos").select("nome,max_torneios,max_equipes").eq("id", u.conta?.plano ?? "gratis").maybeSingle();
  return (
    <Shell>
      <div className="max-w-xl">
        <h1 className="text-4xl">Minha conta</h1>
        <p className="text-mut">{u.email}</p>
        {plano && <p className="mt-2 rounded-xl border border-lin bg-white p-4">Plano <b>{plano.nome}</b>: até {plano.max_torneios > 9999 ? "∞" : plano.max_torneios} torneios e {plano.max_equipes} equipes por torneio.</p>}
        <FormConta nome={u.conta?.nome ?? ""} />
      </div>
    </Shell>
  );
}
