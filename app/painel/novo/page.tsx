import { redirect } from "next/navigation";
import Topo, { usuarioAtual } from "@/components/Topo";
import FormNovo from "./FormNovo";

export const metadata = { title: "Novo torneio" };

export default async function Novo() {
  const u = await usuarioAtual();
  if (!u) redirect("/entrar?volta=/painel/novo");
  return (
    <>
      <Topo />
      <main className="mx-auto max-w-2xl px-4 py-8"><h1 className="mb-4 text-4xl">Novo torneio</h1><FormNovo /></main>
    </>
  );
}
