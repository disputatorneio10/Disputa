import Link from "next/link";
import Topo, { usuarioAtual } from "@/components/Topo";
import { supabaseServidor } from "@/lib/supabase/server";
import { ESPORTES, FORMATOS, periodo, reais } from "@/lib/util";
import type { Formato } from "@/lib/motor";


const RECURSOS = [
  ["Formatos de verdade", "Duas vidas por sorteio, suíço, ganhadores e perdedores, mata-mata, pontos corridos e grupos."],
  ["Chapéu e roleta", "Número ímpar? O chapéu sorteado nunca repete. Sorteio instantâneo ou na roleta, ao vivo para a galera."],
  ["Equipe de apoio", "Convide mesários que só lançam placar, e organizadores que ajudam a montar o torneio."],
  ["Página pública", "Link e QR code para todo mundo acompanhar jogos, chave e classificação no celular."],
  ["Papel na mão", "Chave e súmulas prontas para imprimir, e resumo da rodada para colar no WhatsApp."],
  ["Gestão completa", "Equipes, jogadores, patrocinadores, histórico de alterações e limites por plano."],
];

export const metadata = { title: "Recursos e planos · Disputa" };

export default async function Inicio() {
  const sb = await supabaseServidor();
  const u = await usuarioAtual().catch(() => null);
  const [{ data: vit }, { data: planos }] = await Promise.all([
    sb.from("torneios").select("slug,nome,esporte,formato,ini,fim,local").eq("publico", true).eq("divulgar", true).eq("oculto", false).order("criado", { ascending: false }).limit(9),
    sb.from("planos").select("*").order("preco_centavos"),
  ]);
  return (
    <>
      <Topo />
      <section className="bg-[radial-gradient(60%_120%_at_100%_0,#1c54aa,#1c54aa00_70%),radial-gradient(45%_110%_at_0_0,#174a99,#174a9900_70%)] bg-nv text-white">
        <div className="mx-auto grid max-w-6xl items-center gap-6 px-4 py-12 md:grid-cols-2">
          <div>
            <h1 className="text-[clamp(38px,6vw,60px)]">Organize seu torneio do sorteio à final</h1>
            <p className="mt-3 max-w-[46ch] text-lg">Cadastre as equipes, sorteie por roleta ou aleatório, marque datas e locais e mostre os placares para todo mundo pelo celular.</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href={u ? "/painel/novo" : "/entrar"} className="btn btn-y">{u ? "Criar torneio" : "Começar grátis"}</Link>
              {u && <Link href="/painel" className="btn border-white/50 !bg-transparent !text-white">Meus torneios</Link>}
            </div>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/img/logo.webp" alt="Disputa, sistema de torneios esportivos" width={900} height={691} className="mx-auto w-full max-w-md" />
        </div>
      </section>
      <main className="mx-auto max-w-6xl px-4 pb-16">
        {vit && vit.length > 0 && (
          <section className="mt-10">
            <h2 className="text-3xl">Torneios em destaque</h2>
            <div className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(min(100%,330px),1fr))] gap-3">
              {vit.map((t) => (
                <Link key={t.slug} href={`/t/${t.slug}`} className="cartao grid gap-1 hover:outline-2 hover:outline-azt">
                  <h3 className="text-2xl [overflow-wrap:anywhere]">{t.nome}</h3>
                  <span className="text-sm text-mut">{ESPORTES[t.esporte]?.nome ?? "Esporte"} · {FORMATOS[t.formato as Formato]?.nome}</span>
                  <span className="text-sm text-mut">{periodo(t.ini, t.fim)}{t.local ? `, ${t.local}` : ""}</span>
                </Link>
              ))}
            </div>
          </section>
        )}
        <section className="mt-12">
          <h2 className="text-3xl">Tudo para um torneio profissional</h2>
          <div className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(250px,1fr))] gap-6">
            {RECURSOS.map(([t, d]) => (
              <div key={t} className="border-t-[3px] border-azt pt-2"><h3 className="mb-1 text-2xl">{t}</h3><p className="text-mut">{d}</p></div>
            ))}
          </div>
        </section>
        {planos && planos.length > 0 && (
          <section className="mt-12">
            <h2 className="text-3xl">Planos</h2>
            <div className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-4">
              {planos.map((p) => (
                <div key={p.id} className="cartao grid gap-1">
                  <h3 className="text-2xl">{p.nome}</h3>
                  <p className="titulo text-4xl">{p.preco_centavos ? `${reais(p.preco_centavos)}/mês` : "Grátis"}</p>
                  <p className="text-mut">{p.max_torneios > 9999 ? "Torneios ilimitados" : `Até ${p.max_torneios} torneios`}</p>
                  <p className="text-mut">Até {p.max_equipes} equipes por torneio</p>
                </div>
              ))}
            </div>
            <p className="mt-3 text-sm text-mut">Para trocar de plano, fale com a administração do Disputa.</p>
          </section>
        )}
      </main>
      <footer className="border-t border-lin py-5 text-center text-sm text-mut">Disputa, sistema de torneios esportivos</footer>
    </>
  );
}
