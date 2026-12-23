import { redirect } from "next/navigation";
import Shell from "@/components/Shell";
import { usuarioAtual } from "@/components/Topo";
import GrupoGerir from "@/components/grupo/GrupoGerir";

export const metadata = { title: "Grupo" };

export default async function Pagina({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await usuarioAtual();
  if (!u) redirect(`/entrar?volta=/painel/grupos/${id}`);
  return (
    <Shell>
      <div className="max-w-3xl"><GrupoGerir id={id} meuId={u.id} /></div>
    </Shell>
  );
}
