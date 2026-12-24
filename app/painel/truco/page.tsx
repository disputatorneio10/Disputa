import Link from "next/link";
import { redirect } from "next/navigation";
import Shell from "@/components/Shell";
import { usuarioAtual } from "@/components/Topo";
import TrucoInicio from "@/components/truco/TrucoInicio";

export const metadata = { title: "Truco online" };

export default async function Truco({ searchParams }: { searchParams: Promise<{ codigo?: string }> }) {
  const { codigo } = await searchParams;
  const cod = (codigo ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  const u = await usuarioAtual();
  if (!u) redirect(`/entrar?volta=${encodeURIComponent("/painel/truco" + (cod ? `?codigo=${cod}` : ""))}`);
  return (
    <Shell>
      <div className="max-w-2xl">
        <Link href="/painel/jogar" className="text-sm text-azt">← Jogar online</Link>
        <h1 className="mt-2 text-4xl">Truco online</h1>
        <p className="text-mut">Jogue truco com a turma pelo celular ou computador. Cada um vê só a própria mão.</p>
        <TrucoInicio nome={u.conta?.nome || u.email.split("@")[0]} codigoInicial={cod} />
      </div>
    </Shell>
  );
}
