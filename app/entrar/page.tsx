import Topo from "@/components/Topo";
import FormEntrar from "./FormEntrar";

export const metadata = { title: "Entrar" };

export default async function Entrar({ searchParams }: { searchParams: Promise<{ volta?: string; erro?: string }> }) {
  const { volta, erro } = await searchParams;
  return (
    <>
      <Topo />
      <main className="mx-auto max-w-md px-4 py-10">
        <h1 className="mb-1 text-4xl">Seu torneio na Disputa</h1>
        <p className="mb-6 text-mut">Entre para criar e acompanhar seus torneios.</p>
        {erro && <p className="mb-4 font-semibold text-co">Este link venceu ou já foi usado. Peça outro.</p>}
        <FormEntrar volta={volta && volta.startsWith("/") && !volta.startsWith("//") ? volta : "/painel"} />
      </main>
    </>
  );
}
