"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabaseNavegador } from "@/lib/supabase/client";
import { reais } from "@/lib/util";

interface Conta { id: string; email: string; nome: string | null; plano: string; admin: boolean; bloqueado: boolean; criado: string }
interface Tn { id: string; slug: string; nome: string; dono: string; publico: boolean; divulgar: boolean; oculto: boolean; criado: string }
interface Plano { id: string; nome: string; preco_centavos: number }
interface Resumo { contas: number; torneios: number; equipes: number; jogos: number; receita_mensal_centavos: number }

export default function PainelAdmin() {
  const sb = useMemo(() => supabaseNavegador(), []);
  const [resumo, setResumo] = useState<Resumo | null>(null);
  const [contas, setContas] = useState<Conta[]>([]);
  const [torneios, setTorneios] = useState<Tn[]>([]);
  const [planos, setPlanos] = useState<Plano[]>([]);
  const [busca, setBusca] = useState("");
  const [erro, setErro] = useState("");

  const carregar = useCallback(async () => {
    const [r, c, t, p] = await Promise.all([
      sb.rpc("admin_resumo"),
      sb.from("contas").select("*").order("criado", { ascending: false }),
      sb.from("torneios").select("id,slug,nome,dono,publico,divulgar,oculto,criado").order("criado", { ascending: false }),
      sb.from("planos").select("id,nome,preco_centavos").order("preco_centavos"),
    ]);
    if (r.error) return setErro("Não foi possível carregar o painel.");
    setResumo(r.data as Resumo);
    setContas((c.data ?? []) as Conta[]);
    setTorneios((t.data ?? []) as Tn[]);
    setPlanos((p.data ?? []) as Plano[]);
  }, [sb]);
  useEffect(() => { carregar(); }, [carregar]);

  async function conta(id: string, p: { plano?: string; bloqueado?: boolean; admin?: boolean }) {
    const { error } = await sb.rpc("admin_atualizar_conta", { p_id: id, p_plano: p.plano ?? null, p_bloqueado: p.bloqueado ?? null, p_admin: p.admin ?? null });
    if (error) return setErro(error.message);
    await carregar();
  }
  async function ocultar(id: string, oculto: boolean) {
    const { error } = await sb.rpc("admin_ocultar_torneio", { p_id: id, p_oculto: oculto });
    if (error) return setErro(error.message);
    await carregar();
  }
  const qtd = (id: string) => torneios.filter((t) => t.dono === id).length;
  const q = busca.trim().toLowerCase();
  const lista = contas.filter((c) => !q || c.email?.toLowerCase().includes(q) || c.nome?.toLowerCase().includes(q));

  return (
    <div className="grid gap-8">
      {erro && <p role="alert" className="font-semibold text-co">{erro}</p>}
      {resumo && (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-4">
          {([["Contas", resumo.contas], ["Torneios", resumo.torneios], ["Equipes", resumo.equipes], ["Jogos", resumo.jogos], ["Receita mensal", reais(resumo.receita_mensal_centavos)]] as const).map(([l, v]) => (
            <div key={l} className="border-t-[3px] border-azt pt-2"><p className="titulo text-4xl">{v}</p><p className="text-sm text-mut">{l}</p></div>
          ))}
        </div>
      )}
      <section>
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-3xl">Contas</h2><input className="campo !w-64" placeholder="Buscar por e-mail ou nome" value={busca} onChange={(e) => setBusca(e.target.value)} /></div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left">
            <thead><tr className="text-sm text-mut"><th className="border-b border-lin p-2">Conta</th><th className="border-b border-lin p-2">Plano</th><th className="border-b border-lin p-2">Torneios</th><th className="border-b border-lin p-2">Ações</th></tr></thead>
            <tbody>
              {lista.map((c) => (
                <tr key={c.id} className={c.bloqueado ? "opacity-60" : ""}>
                  <td className="border-b border-lin p-2"><b>{c.nome || "—"}</b>{c.admin && <span className="tag ml-2">Admin</span>}{c.bloqueado && <span className="tag ml-2 !bg-co !text-white">Bloqueada</span>}<br /><span className="text-sm text-mut">{c.email}</span></td>
                  <td className="border-b border-lin p-2">
                    <select className="campo !min-h-10 !w-36" value={c.plano} onChange={(e) => conta(c.id, { plano: e.target.value })}>{planos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select>
                  </td>
                  <td className="border-b border-lin p-2">{qtd(c.id)}</td>
                  <td className="border-b border-lin p-2"><div className="flex flex-wrap gap-2">
                    <button className="btn !min-h-10" onClick={() => { if (confirm(c.bloqueado ? "Desbloquear esta conta?" : "Bloquear esta conta? Ela não poderá criar nem alterar torneios, e os links públicos saem do ar.")) conta(c.id, { bloqueado: !c.bloqueado }); }}>{c.bloqueado ? "Desbloquear" : "Bloquear"}</button>
                    <button className="btn !min-h-10" onClick={() => { if (confirm(c.admin ? "Tirar o acesso de administrador?" : "Tornar esta pessoa administradora?")) conta(c.id, { admin: !c.admin }); }}>{c.admin ? "Tirar admin" : "Tornar admin"}</button>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section>
        <h2 className="text-3xl">Torneios</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left">
            <thead><tr className="text-sm text-mut"><th className="border-b border-lin p-2">Torneio</th><th className="border-b border-lin p-2">Organizador</th><th className="border-b border-lin p-2">Situação</th><th className="border-b border-lin p-2" /></tr></thead>
            <tbody>
              {torneios.map((t) => (
                <tr key={t.id}>
                  <td className="border-b border-lin p-2"><Link href={`/t/${t.slug}`} className="font-semibold underline">{t.nome}</Link></td>
                  <td className="border-b border-lin p-2 text-sm">{contas.find((c) => c.id === t.dono)?.email}</td>
                  <td className="border-b border-lin p-2">{t.oculto ? <span className="tag !bg-co !text-white">Fora do ar</span> : t.divulgar ? <span className="tag">Em destaque</span> : t.publico ? <span className="tag">Link ativo</span> : <span className="tag">Privado</span>}</td>
                  <td className="border-b border-lin p-2 text-right"><button className="btn !min-h-10" onClick={() => ocultar(t.id, !t.oculto)}>{t.oculto ? "Liberar" : "Tirar do ar"}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
