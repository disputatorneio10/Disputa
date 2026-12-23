"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseNavegador } from "@/lib/supabase/client";
import { ESPORTES, FORMATOS, gerarSlug } from "@/lib/util";
import { erroTexto } from "@/lib/acoes";
import type { Formato } from "@/lib/motor";
import { ModeloConfronto } from "@/components/torneio/ModeloConfronto";

const linhas = (s: string) => [...new Map(s.split("\n").map((x) => x.trim().replace(/^\d+\s*[.)-]\s+/, "").slice(0, 60)).filter(Boolean).map((x) => [x.toLowerCase(), x])).values()];

export default function FormNovo() {
  const router = useRouter();
  const [nome, setNome] = useState("");
  const [esporte, setEsporte] = useState("bocha");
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

  async function criar(e: React.FormEvent) {
    e.preventDefault();
    if (!nome.trim()) return setErro("Dê um nome ao torneio.");
    const lista = listaFinal();
    if (lista.length > 128) return setErro("O limite é de 128 equipes por torneio.");
    if (lista.length > 30 && formato === "liga") return setErro("Em pontos corridos o limite é de 30 equipes.");
    setOcupado(true);
    const sb = supabaseNavegador();
    const slug = gerarSlug(nome);
    const { data: t, error } = await sb.from("torneios").insert({ slug, nome: nome.trim(), esporte, formato, modo_sorteio: modo, ini: ini || null, local: local.trim() || null, pontos: ESPORTES[esporte].pontos, ...(grupoId ? { grupo_id: grupoId } : {}), ...(formato === "sorteio" ? { vidas: vidasN } : {}), ...(partidas.length ? { partidas, regra_confronto: regra } : {}), ...(reinsc && ["sorteio", "suico", "gp"].includes(formato) ? { reinscricao: true, reinscricao_ate: reinscAte } : {}) }).select("id").single();
    if (error || !t) { setOcupado(false); return setErro(erroTexto(error) ?? "Não foi possível criar."); }
    if (lista.length) {
      const r = await sb.from("equipes").insert(lista.map((n, i) => ({ torneio_id: t.id, nome: n, ordem: i })));
      if (r.error) { setOcupado(false); setErro(erroTexto(r.error) ?? ""); }
    }
    router.replace(`/t/${slug}`);
    router.refresh();
  }

  return (
    <form onSubmit={criar} className="grid gap-4">
      <label className="rotulo">Nome do torneio<input className="campo" value={nome} maxLength={80} onChange={(e) => setNome(e.target.value)} required /></label>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3">
        <label className="rotulo">Esporte<select className="campo" value={esporte} onChange={(e) => setEsporte(e.target.value)}>{Object.entries(ESPORTES).map(([k, v]) => <option key={k} value={k}>{v.nome}</option>)}</select></label>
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
      <fieldset className="grid gap-2">
        <legend className="mb-1 font-semibold">Formato</legend>
        {(Object.entries(FORMATOS) as [Formato, { nome: string; desc: string }][]).map(([k, v]) => (
          <label key={k} className={`grid grid-cols-[22px_1fr] items-center gap-3 rounded-lg border-[1.5px] p-3 ${formato === k ? "border-azt bg-pn" : "border-lin"}`}>
            <input type="radio" name="formato" className="h-5 w-5 accent-az" checked={formato === k} onChange={() => setFormato(k)} />
            <span className="font-semibold">{v.nome}<br /><small className="font-normal text-mut">{v.desc}</small></span>
          </label>
        ))}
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
      <ModeloConfronto partidas={partidas} regra={regra} onChange={(p, r) => { setPartidas(p); setRegra(r); }} />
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
