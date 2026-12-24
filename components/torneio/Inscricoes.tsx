"use client";
import { useCallback, useEffect, useState } from "react";
import { atualizarTorneio } from "@/lib/acoes";
import { siteUrl } from "@/lib/util";
import type { Ctx } from "./tipos";

interface Insc { id: string; nome: string; integrantes: string | null; telefone: string | null; status: "pendente" | "enviado" | "confirmada" | "recusada"; comprovante: string | null; obs: string | null; criado: string }
const ROT: Record<string, string> = { pendente: "Aguardando", enviado: "Comprovante enviado", confirmada: "Confirmada", recusada: "Recusada" };
const COR: Record<string, string> = { pendente: "bg-lin", enviado: "bg-am", confirmada: "bg-ok text-white", recusada: "bg-co text-white" };

export default function Inscricoes({ ctx }: { ctx: Ctx }) {
  const { dados, sb, recarregar, aviso } = ctx;
  const t = dados.torneio;
  const [lista, setLista] = useState<Insc[]>([]);
  const [vagas, setVagas] = useState(t.inscricoes_vagas ? String(t.inscricoes_vagas) : "");
  const [pg, setPg] = useState({ valor: "", pix_chave: "", pix_titular: "", instrucoes: "" });
  const link = `${siteUrl()}/inscricao/${t.slug}`;

  const carregar = useCallback(async () => {
    const [i, c] = await Promise.all([
      sb.from("inscricoes").select("id,nome,integrantes,telefone,status,comprovante,obs,criado").eq("torneio_id", t.id).order("criado"),
      sb.from("torneio_pagamento").select("valor,pix_chave,pix_titular,instrucoes").eq("torneio_id", t.id).maybeSingle(),
    ]);
    setLista((i.data as Insc[]) ?? []);
    if (c.data) setPg({ valor: c.data.valor ? String(c.data.valor) : "", pix_chave: c.data.pix_chave ?? "", pix_titular: c.data.pix_titular ?? "", instrucoes: c.data.instrucoes ?? "" });
  }, [sb, t.id]);
  useEffect(() => { carregar(); }, [carregar]);

  async function abrir(aberta: boolean) {
    const e = await atualizarTorneio(sb, t.id, { inscricoes_abertas: aberta });
    if (e) return aviso(e);
    aviso(aberta ? "Inscrições abertas." : "Inscrições encerradas."); await recarregar();
  }
  async function salvarVagas(e: React.FormEvent) {
    e.preventDefault();
    const n = Number(vagas);
    const err = await atualizarTorneio(sb, t.id, { inscricoes_vagas: vagas.trim() && n >= 2 ? Math.min(512, Math.floor(n)) : null });
    if (err) return aviso(err);
    aviso("Vagas salvas."); await recarregar();
  }
  async function salvarPg(e: React.FormEvent) {
    e.preventDefault();
    const valor = Number(String(pg.valor).replace(",", ".")) || 0;
    const r = await sb.from("torneio_pagamento").upsert({ torneio_id: t.id, valor, pix_chave: pg.pix_chave.trim() || null, pix_titular: pg.pix_titular.trim() || null, instrucoes: pg.instrucoes.trim() || null });
    if (r.error) return aviso(r.error.message);
    aviso("Valor e Pix salvos.");
  }
  async function decidir(i: Insc, status: "confirmada" | "recusada") {
    const obs = status === "recusada" ? window.prompt("Motivo da recusa (opcional):") ?? "" : null;
    if (status === "recusada" && obs === null) return;
    const { error } = await sb.rpc("inscricao_decidir", { p_id: i.id, p_status: status, p_obs: obs });
    if (error) return aviso(error.message);
    aviso(status === "confirmada" ? "Inscrição confirmada: a equipe foi adicionada." : "Inscrição recusada.");
    await carregar(); await recarregar();
  }
  async function ver(path: string) {
    const { data, error } = await sb.storage.from("comprovantes").createSignedUrl(path, 120);
    if (error || !data) return aviso("Não foi possível abrir o comprovante.");
    window.open(data.signedUrl, "_blank", "noopener");
  }

  const conta = (s: string) => lista.filter((x) => x.status === s).length;
  return (
    <div className="grid gap-5">
      <div className="grid gap-3 rounded-xl border border-lin bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-3xl">Inscrições por link</h2>
          <button className={`btn ${t.inscricoes_abertas ? "btn-r" : "btn-p"}`} onClick={() => abrir(!t.inscricoes_abertas)}>{t.inscricoes_abertas ? "Encerrar inscrições" : "Abrir inscrições"}</button>
        </div>
        <p className="text-sm text-mut">{t.inscricoes_abertas ? "Abertas: quem tiver o link pode se inscrever (precisa criar uma conta rápida)." : "Fechadas: o link ainda não aceita inscrições."}</p>
        <div className="flex flex-wrap items-center gap-2">
          <code className="rounded bg-lin px-2 py-1 text-sm [overflow-wrap:anywhere]">{link}</code>
          <button className="btn !min-h-9" onClick={() => navigator.clipboard?.writeText(link).then(() => aviso("Link copiado."))}>Copiar</button>
          <a className="btn btn-y !min-h-9" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`Inscrições abertas para ${t.nome}! Inscreva-se aqui: ${link}`)}`}>WhatsApp</a>
        </div>
        <form onSubmit={salvarVagas} className="flex flex-wrap items-end gap-2">
          <label className="rotulo">Limite de vagas (vazio = sem limite)<input className="campo w-40" inputMode="numeric" value={vagas} onChange={(e) => setVagas(e.target.value.replace(/\D/g, ""))} placeholder="Ex.: 16" /></label>
          <button className="btn">Salvar vagas</button>
        </form>
      </div>

      <form onSubmit={salvarPg} className="grid gap-3 rounded-xl border border-lin bg-white p-4">
        <h3 className="text-2xl">Taxa de inscrição e Pix</h3>
        <p className="text-sm text-mut">Deixe o valor vazio se a inscrição for grátis. O Pix só aparece para quem já enviou a inscrição.</p>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3">
          <label className="rotulo">Valor (R$)<input className="campo" inputMode="decimal" value={pg.valor} onChange={(e) => setPg({ ...pg, valor: e.target.value })} placeholder="30,00" /></label>
          <label className="rotulo">Chave Pix<input className="campo" maxLength={140} value={pg.pix_chave} onChange={(e) => setPg({ ...pg, pix_chave: e.target.value })} /></label>
          <label className="rotulo">Nome do titular<input className="campo" maxLength={80} value={pg.pix_titular} onChange={(e) => setPg({ ...pg, pix_titular: e.target.value })} /></label>
        </div>
        <label className="rotulo">Instruções (opcional)<textarea className="campo" rows={2} maxLength={400} value={pg.instrucoes} onChange={(e) => setPg({ ...pg, instrucoes: e.target.value })} /></label>
        <button className="btn btn-p justify-self-start">Salvar</button>
      </form>

      <div className="rounded-xl border border-lin bg-white p-4">
        <h3 className="text-2xl">Inscritos ({lista.length})</h3>
        <p className="text-sm text-mut">{conta("enviado")} com comprovante para conferir · {conta("pendente")} aguardando · {conta("confirmada")} confirmadas</p>
        {lista.length === 0 && <p className="mt-2 text-mut">Ninguém se inscreveu ainda.</p>}
        {lista.map((i) => (
          <div key={i.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-lin py-2">
            <span className="min-w-0">
              <b className="[overflow-wrap:anywhere]">{i.nome}</b> <span className={`tag ${COR[i.status]}`}>{ROT[i.status]}</span>
              {(i.integrantes || i.telefone) && <span className="block text-sm text-mut">{[i.integrantes, i.telefone].filter(Boolean).join(" · ")}</span>}
            </span>
            <span className="flex flex-wrap gap-2">
              {i.comprovante && <button className="btn !min-h-9" onClick={() => ver(i.comprovante!)}>Ver comprovante</button>}
              {i.status !== "confirmada" && <button className="btn btn-p !min-h-9" onClick={() => decidir(i, "confirmada")}>Confirmar</button>}
              {(i.status === "pendente" || i.status === "enviado") && <button className="btn btn-r !min-h-9" onClick={() => decidir(i, "recusada")}>Recusar</button>}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
