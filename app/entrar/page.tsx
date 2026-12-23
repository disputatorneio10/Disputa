import Link from "next/link";
import FormEntrar from "./FormEntrar";

export const metadata = { title: "Entrar" };

export default async function Entrar({ searchParams }: { searchParams: Promise<{ volta?: string; erro?: string }> }) {
  const { volta, erro } = await searchParams;
  return (
    <div className="grid min-h-screen md:grid-cols-[1.05fr_1fr]">
      <section className="hidden flex-col justify-between bg-nv p-10 text-white md:flex">
        <Link href="/" className="flex items-center gap-2" aria-label="Disputa, início">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/img/taca.webp" alt="" height={44} width={44} className="h-11 w-auto" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/img/nome.webp" alt="Disputa" height={30} className="h-8 w-auto" />
        </Link>
        <div>
          <h2 className="text-6xl">Seu torneio do sorteio ao campeão.</h2>
          <ul className="mt-6 grid gap-3 text-lg text-white/85">
            <li>✔ Sorteio aleatório ou na roleta</li>
            <li>✔ Suíço, eliminação dupla, mata-mata e pontos corridos</li>
            <li>✔ Duplas e trios sorteados a partir do seu grupo</li>
            <li>✔ Link público com placar ao vivo</li>
          </ul>
        </div>
        <p className="text-sm text-white/50">Disputa · torneios esportivos</p>
      </section>
      <main className="grid place-items-center bg-white px-5 py-10">
        <div className="w-full max-w-sm">
          <Link href="/" className="mb-6 flex items-center gap-2 md:hidden" aria-label="Disputa, início">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/img/taca.webp" alt="" height={34} width={34} className="h-9 w-auto" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/img/nome.webp" alt="Disputa" height={24} className="h-6 w-auto invert" />
          </Link>
          {erro && <p className="mb-4 rounded-lg bg-am/30 p-3 font-semibold">Este link venceu ou já foi usado. Peça outro.</p>}
          <FormEntrar volta={volta && volta.startsWith("/") && !volta.startsWith("//") ? volta : "/painel"} />
        </div>
      </main>
    </div>
  );
}
