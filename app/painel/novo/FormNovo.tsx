"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseNavegador } from "@/lib/supabase/client";
import { ESPORTES, FORMATOS, MODALIDADES, gerarSlug } from "@/lib/util";
import { erroTexto } from "@/lib/acoes";
import type { Formato } from "@/lib/motor";
import { ModeloConfronto, MODELO_BOCHA } from "@/components/torneio/ModeloConfronto";

type Formacao = "individual" | "dupla" | "trio" | "clube";
const FORMACOES: [Formacao, string, string][] = [["individual", "Individual", "1 contra 1"], ["dupla", "Duplas", "2 contra 2"], ["trio", "Trios", "3 contra 3"], ["clube", "Clube contra clube", "várias partidas somam"]];
const ATALHOS: { nome: string; desc: string; formacao: Formacao; limite: number; formato: Formato }[] = [
  { nome: "Bocha de bairro", desc: "Duplas, até 12 pontos, eliminação dupla", formacao: "dupla", limite: 12, formato: "gp" },
  { nome: "Clube contra clube", desc: "Individual + duplas + trio, pontos corridos", formacao: "clube", limite: 12, formato: "liga" },
  { nome: "Oficial", desc: "Individual, até 12 pontos, grupos e mata-mata", formacao: "individual", limite: 12, formato: "grupos" },
];

const linhas = (s: string) => [...new Map(s.split("\n").map((x) => x.trim().replace(/^\d+\s*[.)-]\s+/, "").slice(0, 60)).filter(Boolean).map((x) => [x.toLowerCase(), x])).values()];

export default function FormNovo() {
  const router = useRouter();
  const [nome, setNome] = useState("");
  const [esporte, setEsporte] = useState("bocha");
  const [escolhido, setEscolhido] = useState(false);
  const [formacao, setFormacao] = useState<Formacao>("dupla");
  const [limite, setLimite] = useState(12);
  const [verTodos, setVerTodos] = useState(false);
  const [formato, setFormato] = useState<Formato>("suico");
  const [modo, setModo] = useState("aleatorio");
  const [ini, setIni] = useState("");
  const [local, setLocal] = useState("");
  const [eq, setEq] = useState("");
  const [qtd, setQtd] = useState(0);
  const [partidas, setPartidas] = useState<string[]>([]);
  const [regra, setRegra] = useState<"pontos" | "partidas">("pontos");
  const [vidasN, setVidasN] = useState(2);
  const [reinsc, setReinsc] = useState(false);
  const [reinscAte, setReinscAte] = useState(2);
  const [grupoId, setGrupoId] = useState("");
  const [grupos, setGrupos] = useState<{ id: string; nome: string }[]>([]);
  useEffect(() => {
    const sb = supabaseNavegador();
    sb.auth.getUser().then(({ data }) => {
      if (data.user) sb.from("grupos").select("id,nome").eq("dono", data.user.id).order("nome").then((r) => setGrupos(r.data ?? []));
    });
  }, []);
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const digitadas = linhas(eq);
  const nEq = Math.max(qtd, digitadas.length);
  /** completa até a quantidade escolhida com "Equipe N", que dá para renomear depois */
  const listaFinal = () => {
    const l = [...digitadas];
    const usados = new Set(l.map((x) => x.toLowerCase()));
    for (let i = 1; l.length < qtd; i++) if (!usados.has(`equipe ${i}`)) l.push(`Equipe ${i}`);
    return l;
  };

  const bocha = esporte === "bocha";
  function escolher(k: string) {
    const m = MODALIDADES.find((x) => x.k === k)!;
    setEsporte(k); setFormato(m.formato); setEscolhido(true); setVerTodos(false);
    if (k === "bocha") { setFormacao("dupla"); setLimite(12); setPartidas([]); setRegra("pontos"); } else { setPartidas([]); setRegra("pontos"); }
  }
  function usarFormacao(f: Formacao) {
    setFormacao(f);
    if (f === "clube") { setPartidas(MODELO_BOCHA); setRegra("partidas"); } else { setPartidas([]); setRegra("pontos"); }
  }
  function atalho(a: (typeof ATALHOS)[number]) { usarFormacao(a.formacao); setLimite(a.limite); setFormato(a.formato); }

  async function criar(e: React.FormEvent) {
    e.preventDefault();
    if (!nome.trim()) return setErro("Dê um nome ao torneio.");
    const lista = listaFinal();
    if (lista.length > 128) return setErro("O limite é de 128 equipes por torneio.");
    if (lista.length > 30 && formato === "liga") return setErro("Em pontos corridos o limite é de 30 equipes.");
    setOcupado(true);
    const sb = supabaseNavegador();
    const slug = gerarSlug(nome);
    const { data: t, error } = await sb.from("torneios").insert({ slug, nome: nome.trim(), esporte, formato, modo_sorteio: modo, ini: ini || null, local: local.trim() || null, pontos: ESPORTES[esporte].pontos, ...(grupoId ? { grupo_id: grupoId } : {}), ...(bocha ? { formacao, limite_pontos: limite > 0 ? limite : null } : {}), ...(formato === "sorteio" ? { vidas: vidasN } : {}), ...(partidas.length ? { partidas, regra_confronto: regra } : {}), ...(reinsc && ["sorteio", "suico", "gp"].includes(formato) ? { reinscricao: true, reinscricao_ate: reinscAte } : {}) }).select("id").single();
    if (error || !t) { setOcupado(false); return setErro(erroTexto(error) ?? "Não foi possível criar."); }
    if (lista.length) {
      const r = await sb.from("equipes").insert(lista.map((n, i) => ({ torneio_id: t.id, nome: n, ordem: i })));
      if (r.error) { setOcupado(false); setErro(erroTexto(r.error) ?? ""); }
    }
    router.replace(`/t/${slug}`);
    router.refresh();
  }

  if (!escolhido) {
    return (
      <div className="grid gap-4">
        <p className="text-mut">Escolha a modalidade. O formulário já vem com o que costuma ser usado nela, e você muda o que quiser.</p>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-3">
          {MODALIDADES.map((m) => (
            <button key={m.k} type="button" onClick={() => escolher(m.k)} className="grid gap-1 rounded-xl border-[1.5px] border-lin bg-white p-4 text-left transition hover:border-azt hover:shadow-md">
              <span className="text-4xl" aria-hidden>{m.icone}</span>
              <b className="text-xl">{ESPORTES[m.k].nome}</b>
              <small className="text-mut">{m.desc}</small>
            </button>
          ))}
        </div>
      </div>
    );
  }
  const formatosVisiveis = (Object.entries(FORMATOS) as [Formato, { nome: string; desc: string }][]).filter(([k]) => !bocha || verTodos || ["gp", "mata", "grupos", "liga"].includes(k) || k === formato);

  return (
    <form onSubmit={criar} className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-pn p-3">
        <span className="text-lg font-bold">{MODALIDADES.find((m) => m.k === esporte)?.icone} {ESPORTES[esporte].nome}</span>
        <button type="button" className="btn !min-h-9" onClick={() => setEscolhido(false)}>Trocar modalidade</button>
      </div>
      <label className="rotulo">Nome do torneio<input className="campo" value={nome} maxLength={80} onChange={(e) => setNome(e.target.value)} required /></label>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3">
        <label className="rotulo">Data de início<input type="date" className="campo" value={ini} onChange={(e) => setIni(e.target.value)} /></label>
      </div>
      {grupos.length > 0 && (
        <label className="rotulo">Grupo (opcional)
          <select className="campo" value={grupoId} onChange={(e) => setGrupoId(e.target.value)}>
            <option value="">Sem grupo</option>
            {grupos.map((g) => <option key={g.id} value={g.id}>{g.nome}</option>)}
          </select>
          {grupoId && <small>Depois de criar, na aba Equipes use “Montar duplas/trios do grupo”. Os jogadores do grupo passam a ver o torneio.</small>}
        </label>
      )}
      <label className="rotulo">Local principal<input className="campo" value={local} maxLength={80} onChange={(e) => setLocal(e.target.value)} /></label>
      {bocha && (
        <div className="grid gap-4 rounded-xl border-[1.5px] border-azt bg-white p-4">
          <h2 className="text-2xl">Bocha em modo fácil</h2>
          <div className="grid gap-2">
            <b>Atalhos prontos</b>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-2">
              {ATALHOS.map((a) => <button key={a.nome} type="button" onClick={() => atalho(a)} className="rounded-lg border-[1.5px] border-lin p-3 text-left hover:border-azt"><b>{a.nome}</b><br /><small className="text-mut">{a.desc}</small></button>)}
            </div>
          </div>
          <fieldset className="grid gap-2">
            <legend className="mb-1 font-semibold">1. Quem joga?</legend>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2">
              {FORMACOES.map(([k, n, d]) => (
                <button key={k} type="button" aria-pressed={formacao === k} onClick={() => usarFormacao(k)} className={`rounded-lg border-[1.5px] p-3 text-left ${formacao === k ? "border-nv bg-nv text-white" : "border-lin"}`}><b>{n}</b><br /><small className={formacao === k ? "text-white/80" : "text-mut"}>{d}</small></button>
              ))}
            </div>
            {formacao === "clube" && <ModeloConfronto partidas={partidas} regra={regra} onChange={(p, r) => { setPartidas(p); setRegra(r); }} />}
          </fieldset>
          <fieldset className="grid gap-2">
            <legend className="mb-1 font-semibold">2. Até quantos pontos?</legend>
            <div className="flex flex-wrap items-center gap-2">
              {[12, 15].map((n) => <button key={n} type="button" aria-pressed={limite === n} onClick={() => setLimite(n)} className={`min-h-11 min-w-14 rounded-full border-[1.5px] px-4 font-semibold ${limite === n ? "border-nv bg-nv text-white" : "border-lin"}`}>{n}</button>)}
              <button type="button" aria-pressed={limite === 0} onClick={() => setLimite(0)} className={`min-h-11 rounded-full border-[1.5px] px-4 font-semibold ${limite === 0 ? "border-nv bg-nv text-white" : "border-lin"}`}>Sem limite</button>
              <label className="flex items-center gap-2 text-sm font-semibold">Outro
                <input type="number" min={1} max={99} inputMode="numeric" className="campo !w-24" value={limite && ![12, 15].includes(limite) ? limite : ""} placeholder="—" onChange={(e) => setLimite(Math.min(99, Math.max(0, Number(e.target.value) || 0)))} />
              </label>
            </div>
            <small className="text-mut">A súmula não deixa lançar mais pontos que o limite.</small>
          </fieldset>
          <p className="font-semibold">3. Como é a disputa? Escolha logo abaixo, em Formato.</p>
        </div>
      )}
      <fieldset className="grid gap-2">
        <legend className="mb-1 font-semibold">Formato</legend>
        {formatosVisiveis.map(([k, v]) => (
          <label key={k} className={`grid grid-cols-[22px_1fr] items-center gap-3 rounded-lg border-[1.5px] p-3 ${formato === k ? "border-azt bg-pn" : "border-lin"}`}>
            <input type="radio" name="formato" className="h-5 w-5 accent-az" checked={formato === k} onChange={() => setFormato(k)} />
            <span className="font-semibold">{v.nome}<br /><small className="font-normal text-mut">{v.desc}</small></span>
          </label>
        ))}
        {bocha && !verTodos && <button type="button" className="justify-self-start text-sm font-semibold text-azt underline" onClick={() => setVerTodos(true)}>Ver todos os formatos</button>}
        {formato === "suico" && <p className="text-sm text-mut">Funciona com qualquer número de equipes. Para chaves redondas, o ideal é 8, 16 ou 32.{nEq > 0 && ![8, 16, 32].includes(nEq) ? ` Você tem ${nEq}.` : ""}</p>}
      </fieldset>
      {formato === "sorteio" && (
        <label className="rotulo">Vidas por equipe
          <select className="campo" value={vidasN} onChange={(e) => setVidasN(Number(e.target.value))}>{[1, 2, 3].map((n) => <option key={n} value={n}>{n} {n === 1 ? "vida (perdeu, está fora)" : "vidas"}</option>)}</select>
        </label>
      )}
      {["sorteio", "suico", "gp"].includes(formato) && (
        <div className="grid gap-2 rounded-lg border-[1.5px] border-lin p-3">
          <label className="flex min-h-11 items-center gap-2.5 font-semibold"><input type="checkbox" className="h-5 w-5 accent-az" checked={reinsc} onChange={(e) => setReinsc(e.target.checked)} />Permitir reinscrição (quem perde paga e volta)</label>
          {reinsc && (
            <label className="rotulo">Pode voltar até a rodada
              <select className="campo" value={reinscAte} onChange={(e) => setReinscAte(Number(e.target.value))}>{[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n === 2 ? "2 (só na segunda rodada)" : n === 1 ? "1 (antes de começar)" : n}</option>)}</select>
              <small>Na tela das equipes, o organizador marca quem pagou. A equipe volta com todas as vidas na rodada seguinte.</small>
            </label>
          )}
        </div>
      )}
      {!bocha && <ModeloConfronto partidas={partidas} regra={regra} onChange={(p, r) => { setPartidas(p); setRegra(r); }} />}
      <label className="rotulo">Forma de sorteio
        <select className="campo" value={modo} onChange={(e) => setModo(e.target.value)}>
          <option value="aleatorio">Aleatório (instantâneo)</option>
          <option value="roleta">Roleta (animada, uma equipe por vez)</option>
        </select>
      </label>
      <fieldset className="grid gap-2">
        <legend className="mb-1 font-semibold">Quantas equipes?</legend>
        <div className="flex flex-wrap items-center gap-2">
          {[4, 8, 16, 32].map((n) => (
            <button key={n} type="button" aria-pressed={qtd === n} onClick={() => setQtd(qtd === n ? 0 : n)} className={`min-h-11 min-w-14 rounded-full border-[1.5px] px-4 font-semibold ${qtd === n ? "border-nv bg-nv text-white" : "border-lin"}`}>{n}</button>
          ))}
          <label className="flex items-center gap-2 text-sm font-semibold">Outro
            <input type="number" min={0} max={128} inputMode="numeric" className="campo !w-24" value={qtd || ""} placeholder="0" onChange={(e) => setQtd(Math.min(128, Math.max(0, Number(e.target.value) || 0)))} />
          </label>
        </div>
        <small className="text-mut">Se não souber ainda, deixe em branco: dá para adicionar equipes com o botão + depois{["sorteio", "suico", "gp"].includes(formato) ? ", até mesmo com o torneio em andamento" : ", antes do sorteio"}.</small>
      </fieldset>
      <label className="rotulo">Nomes das equipes, um por linha<small>Podem ser times, duplas, trios ou jogadores. Dá para colar uma lista pronta.{qtd > digitadas.length ? ` Faltam ${qtd - digitadas.length} nomes: serão criadas como "Equipe 1", "Equipe 2"... e você renomeia depois.` : ""}{nEq > 0 ? ` Total: ${nEq} equipes.` : ""}</small>
        <textarea className="campo" rows={7} value={eq} onChange={(e) => setEq(e.target.value)} />
      </label>
      {erro && <p role="alert" className="font-semibold text-co">{erro}</p>}
      <div><button className="btn btn-p" disabled={ocupado}>Criar torneio</button></div>
    </form>
  );
}
