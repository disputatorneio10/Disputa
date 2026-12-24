import Link from "next/link";
import { redirect } from "next/navigation";
import Shell from "@/components/Shell";
import { usuarioAtual } from "@/components/Topo";
import MesaTruco from "@/components/truco/MesaTruco";

export const metadata = { title: "Mesa de truco" };

export default async function Mesa({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await usuarioAtual();
  if (!u) redirect("/entrar?volta=" + encodeURIComponent(`/painel/truco/${id}`));
  return (
    <Shell>
      <div className="max-w-3xl">
        <Link href="/painel/jogar" className="text-sm text-azt">← Jogar online</Link>
        <MesaTruco id={id} />
      </div>
    </Shell>
  );
}
