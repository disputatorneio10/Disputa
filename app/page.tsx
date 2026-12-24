import { redirect } from "next/navigation";
import { usuarioAtual } from "@/components/Topo";
import TelaEntrar from "@/components/TelaEntrar";

export const metadata = { title: "Disputa, sistema de torneios esportivos" };

export default async function Inicio({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const u = await usuarioAtual().catch(() => null);
  if (u) redirect("/painel");
  const { erro } = await searchParams;
  return <TelaEntrar erro={erro} />;
}
