import Link from "next/link";
import { redirect } from "next/navigation";
import Shell from "@/components/Shell";
import { usuarioAtual } from "@/components/Topo";

export const metadata = { title: "Jogar online" };

export default async function Jogar() {
  const u = await usuarioAtual();
  if (!u) redirect("/entrar?volta=/painel/jogar");
  return (
    <Shell>
      <div className="max-w-3xl">
        <h1 className="text-4xl">Jogar online</h1>
        <p className="text-mut">Jogos para a turma jogar junto, cada um no seu celular ou computador. Crie uma mesa, mande o link e comece.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Link href="/painel/truco" className="cartao grid gap-2 hover:outline-2 hover:outline-azt">
            <span className="flex items-center justify-between"><h2 className="text-3xl">Truco</h2><span className="tag bg-ok text-white">Disponível</span></span>
            <p className="text-sm text-mut">Truco paulista, 1 contra 1 ou em duplas. Cada jogador vê só a própria mão, com truco, seis, nove e doze.</p>
            <span className="btn btn-p justify-self-start">Abrir mesa de truco</span>
          </Link>
          <div className="cartao grid gap-2 opacity-70">
            <span className="flex items-center justify-between"><h2 className="text-3xl">Poker</h2><span className="tag">Em breve</span></span>
            <p className="text-sm text-mut">Torneio de poker com relógio de blinds que sobem no tempo configurado.</p>
          </div>
        </div>
      </div>
    </Shell>
  );
}
