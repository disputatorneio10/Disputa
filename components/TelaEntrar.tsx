import Link from "next/link";
import FormEntrar from "@/app/entrar/FormEntrar";

const pontos = Array.from({ length: 42 }, (_, i) => i);

export default function TelaEntrar({ volta, erro }: { volta?: string; erro?: string }) {
  return (
    <div className="relative grid min-h-screen overflow-hidden bg-[linear-gradient(120deg,#0e1430_0%,#16307a_45%,#1a3bd6_100%)] md:grid-cols-[1.1fr_1fr]">
      {/* enfeites de fundo */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute -left-32 -top-32 h-96 w-96 rounded-full bg-az/20 blur-3xl" />
        <div className="absolute -bottom-40 right-10 h-[28rem] w-[28rem] rounded-full bg-am/10 blur-3xl" />
        <div className="absolute right-10 top-10 hidden grid-cols-7 gap-3 opacity-30 md:grid">{pontos.map((i) => <span key={i} className="h-1.5 w-1.5 rounded-full bg-white" />)}</div>
        <div className="absolute bottom-10 left-10 hidden grid-cols-6 gap-3 opacity-20 md:grid">{pontos.slice(0, 30).map((i) => <span key={i} className="h-1.5 w-1.5 rounded-full bg-white" />)}</div>
        <svg className="absolute inset-0 h-full w-full opacity-[0.07]" xmlns="http://www.w3.org/2000/svg"><defs><pattern id="g" width="48" height="48" patternUnits="userSpaceOnUse"><path d="M48 0H0V48" fill="none" stroke="#fff" strokeWidth="1" /></pattern></defs><rect width="100%" height="100%" fill="url(#g)" /></svg>
      </div>

      <section className="relative z-10 flex flex-col justify-center gap-6 px-8 pb-2 pt-10 text-white md:px-16 md:py-12">
        <Link href="/" aria-label="Disputa, início" className="w-fit">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/img/logo.webp" alt="Disputa, sistema de torneios esportivos" width={450} height={345} className="h-auto w-44 md:w-[26rem]" />
        </Link>
        <p className="hidden max-w-md text-xl text-white/85 md:block">Plataforma para organizar torneios: sorteio, chaves, placares ao vivo, grupos e muito mais.</p>
        <Link href="/sobre" className="hidden w-fit text-sm font-semibold text-white/80 underline-offset-4 hover:underline md:block">Conheça os recursos e os planos →</Link>
        <span className="hidden w-fit items-center gap-2 rounded-lg bg-white/90 px-3 py-1.5 text-xs font-bold tracking-wide text-azt md:inline-flex">
          <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current stroke-2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" /><path d="M9 12l2 2 4-4" /></svg>
          ACESSO SEGURO
        </span>
      </section>

      <main className="relative z-10 grid place-items-center content-center justify-items-center px-5 py-8 md:py-12">
        <div className="w-full max-w-sm rounded-2xl border border-white/30 bg-white/15 p-6 shadow-2xl backdrop-blur-md md:p-8">
          {erro && <p className="mb-4 rounded-lg bg-am p-3 text-sm font-semibold text-nv">Este link venceu ou já foi usado. Peça outro.</p>}
          <FormEntrar volta={volta && volta.startsWith("/") && !volta.startsWith("//") ? volta : "/painel"} />
        </div>
        <Link href="/sobre" className="mt-4 text-sm font-semibold text-white/80 underline-offset-4 hover:underline md:hidden">Conheça os recursos e os planos</Link>
      </main>
    </div>
  );
}
