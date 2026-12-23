import { redirect } from "next/navigation";
import Shell from "@/components/Shell";
import { usuarioAtual } from "@/components/Topo";
import FormNovo from "./FormNovo";

export const metadata = { title: "Novo torneio" };

export default async function Novo() {
  const u = await usuarioAtual();
  if (!u) redirect("/entrar?volta=/painel/novo");
  return (
    <Shell>
      <div className="max-w-2xl"><h1 className="mb-4 text-4xl">Novo torneio</h1><FormNovo /></div>
    </Shell>
  );
}
