import { redirect } from "next/navigation";
import Shell from "@/components/Shell";
import { usuarioAtual } from "@/components/Topo";
import PainelAdmin from "./PainelAdmin";

export const metadata = { title: "Painel do administrador" };

export default async function Admin() {
  const u = await usuarioAtual();
  if (!u) redirect("/entrar?volta=/admin");
  return (
    <Shell>
      <div className="max-w-6xl">
        <h1 className="mb-4 text-4xl">Painel do administrador</h1>
        {u.conta?.admin ? <PainelAdmin /> : <div className="cartao p-6">Esta área é só para administradores.</div>}
      </div>
    </Shell>
  );
}
