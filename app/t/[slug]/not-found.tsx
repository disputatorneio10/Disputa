import Link from "next/link";
import Topo from "@/components/Topo";

export default function NaoEncontrado() {
  return (
    <>
      <Topo />
      <main className="mx-auto max-w-xl px-4 py-12">
        <h1 className="text-4xl">Torneio não disponível</h1>
        <p className="mt-3 text-mut">Ele foi excluído ou o organizador não liberou o acompanhamento pelo link.</p>
        <Link href="/" className="btn btn-p mt-6">Ir para o início</Link>
      </main>
    </>
  );
}
