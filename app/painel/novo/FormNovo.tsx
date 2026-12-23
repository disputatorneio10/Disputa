"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseNavegador } from "@/lib/supabase/client";
import { ESPORTES, FORMATOS, gerarSlug } from "@/lib/util";
import { erroTexto } from "@/lib/acoes";
import type { Formato } from "@/lib/motor";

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
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const nEq = linhas(eq).length;

  async function criar(e: React.FormEvent) {
    e.preventDefault();
    if (!nome.trim()) return setErro("Dê um nome ao torneio.");
    const lista = linhas(eq);
    if (lista.length > 128) return setErro("O limite é de 128 equipes por torneio.");
    if (lista.length > 30 && formato === "liga") return setErro("Em pontos corridos o limite é de 30 equipes.");
    setOcupado(true);
    const sb = supabaseNavegador();
    const slug = gerarSlug(nome);
    const { data: t, error } = await sb.from("torneios").insert({ slug, nome: nome.trim(), esporte, formato, modo_sorteio: modo, ini: ini || null, local: local.trim() || null, pontos: ESPORTES[esporte].pontos }).select("id").single();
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
      <label className="rotulo">Forma de sorteio
        <select className="campo" value={modo} onChange={(e) => setModo(e.target.value)}>
          <option value="aleatorio">Aleatório (instantâneo)</option>
          <option value="roleta">Roleta (animada, uma equipe por vez)</option>
        </select>
      </label>
      <label className="rotulo">Equipes, uma por linha<small>Podem ser times, duplas, trios ou jogadores. Dá para colar uma lista pronta. {nEq > 0 ? `${nEq} equipes.` : ""}</small>
        <textarea className="campo" rows={7} value={eq} onChange={(e) => setEq(e.target.value)} />
      </label>
      {erro && <p role="alert" className="font-semibold text-co">{erro}</p>}
      <div><button className="btn btn-p" disabled={ocupado}>Criar torneio</button></div>
    </form>
  );
}
