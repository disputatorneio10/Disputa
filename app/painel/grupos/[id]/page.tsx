import { redirect } from "next/navigation";
import Topo, { usuarioAtual } from "@/components/Topo";
import GrupoGerir from "@/components/grupo/GrupoGerir";

export const metadata = { title: "Grupo" };

export default async function Pagina({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await usuarioAtual();
  if (!u) redirect(`/entrar?volta=/painel/grupos/${id}`);
  return (
    <>
      <Topo />
      <main className="mx-auto max-w-3xl px-4 py-8"><GrupoGerir id={id} meuId={u.id} /></main>
    </>
  );
}
