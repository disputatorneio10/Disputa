"use client";
import { useCallback, useEffect, useState } from "react";
import { erroTexto } from "@/lib/acoes";
import type { Ctx } from "./tipos";

interface Cfg { valor: number; pix_chave: string | null; pix_titular: string | null; instrucoes: string | null }
interface GJ { id: string; nome: string; user_id: string | null; telefone: string | null }
interface Pg { id: string; jogador_id: string; status: "pendente" | "enviado" | "confirmado" | "recusado"; comprovante: string | null; obs: string | null }

const real = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const ROT: Record<string, string> = { pendente: "A pagar", enviado: "Comprovante enviado", confirmado: "Pago", recusado: "Recusado" };
const COR: Record<string, string> = { pendente: "bg-lin", enviado: "bg-am", confirmado: "bg-ok text-white", recusado: "bg-co text-white" };

export default function Pagamentos({ ctx }: { ctx: Ctx }) {
  const { dados, sb, podeEditar, aviso } = ctx;
  const t = dados.torneio;
  const [cfg, setCfg] = useState<Cfg | null>(null);
  const [jog, setJog] = useState<GJ[]>([]);
  const [pgs, setPgs] = useState<Pg[]>([]);
  const [eu, setEu] = useState<string | null>(null);
  const [form, setForm] = useState({ valor: "", pix_chave: "", pix_titular: "", instrucoes: "" });
  const [ocupado, setOcupado] = useState(false);

  const carregar = useCallback(async () => {
    if (!t.grupo_id) return;
    const { data: u } = await sb.auth.getUser();
    setEu(u.user?.id ?? null);
    const [c, j, p] = await Promise.all([
      sb.from("torneio_pagamento").select("valor,pix_chave,pix_titular,instrucoes").eq("torneio_id", t.id).maybeSingle(),
      sb.from("grupo_jogadores").select("id,nome,user_id,telefone").eq("grupo_id", t.grupo_id).order("nome"),
      sb.from("pagamentos").select("id,jogador_id,status,comprovante,obs").eq("torneio_id", t.id),
    ]);
    const cc = (c.data as Cfg | null) ?? null;
    setCfg(cc);
    if (cc) setForm({ valor: String(cc.valor ?? ""), pix_chave: cc.pix_chave ?? "", pix_titular: cc.pix_titular ?? "", instrucoes: cc.instrucoes ?? "" });
    setJog((j.data as GJ[]) ?? []);
    setPgs((p.data as Pg[]) ?? []);
  }, [sb, t.id, t.grupo_id]);
  useEffect(() => { carregar(); }, [carregar]);

  const pgDe = (id: string) => pgs.find((x) => x.jogador_id === id);

  async function salvarCfg(e: React.FormEvent) {
    e.preventDefault();
    const valor = Number(String(form.valor).replace(",", ".")) || 0;
    const r = await sb.from("torneio_pagamento").upsert({ torneio_id: t.id, valor, pix_chave: form.pix_chave.trim() || null, pix_titular: form.pix_titular.trim() || null, instrucoes: form.instrucoes.trim() || null });
    if (r.error) return aviso(erroTexto(r.error) ?? "");
    aviso("Dados de pagamento salvos."); carregar();
  }
  async function definir(j: GJ, status: Pg["status"]) {
    const atual = pgDe(j.id);
    const r = atual
      ? await sb.from("pagamentos").update({ status }).eq("id", atual.id)
      : await sb.from("pagamentos").insert({ torneio_id: t.id, jogador_id: j.id, status });
    if (r.error) return aviso(erroTexto(r.error) ?? "");
    carregar();
  }
  async function ver(path: string) {
    const { data, error } = await sb.storage.from("comprovantes").createSignedUrl(path, 120);
    if (error || !data) return aviso("Não foi possível abrir o comprovante.");
    window.open(data.signedUrl, "_blank", "noopener");
  }
  async function enviar(j: GJ, arq: File | undefined) {
    if (!arq || !eu) return;
    if (arq.size > 5 * 1024 * 1024) return aviso("O arquivo passa de 5 MB.");
    if (!/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(arq.type)) return aviso("Envie uma foto (JPG, PNG) ou PDF.");
    setOcupado(true);
    const ext = arq.type === "application/pdf" ? "pdf" : arq.type.split("/")[1];
    const caminho = `${t.id}/${eu}/${Date.now()}.${ext}`;
    const up = await sb.storage.from("comprovantes").upload(caminho, arq, { contentType: arq.type });
    if (up.error) { setOcupado(false); return aviso("Não foi possível enviar o arquivo."); }
    const atual = pgDe(j.id);
    const r = atual
      ? await sb.from("pagamentos").update({ status: "enviado", comprovante: caminho }).eq("id", atual.id)
      : await sb.from("pagamentos").insert({ torneio_id: t.id, jogador_id: j.id, status: "enviado", comprovante: caminho });
    setOcupado(false);
    if (r.error) return aviso(erroTexto(r.error) ?? "");
    aviso("Comprovante enviado. O organizador vai conferir."); carregar();
  }

  if (!t.grupo_id) return <p className="text-mut">Este torneio não está ligado a um grupo.</p>;
  const meu = jog.find((j) => j.user_id && j.user_id === eu);
  const valor = cfg?.valor ?? 0;
  const confirmados = pgs.filter((p) => p.status === "confirmado").length;
  const pendentes = pgs.filter((p) => p.status === "enviado").length;

  const caixaPix = cfg && (cfg.pix_chave || valor > 0) && (
    <div className="grid gap-2 rounded-xl border border-lin bg-white p-4">
      <h3 className="text-2xl">Como pagar</h3>
      <p>Valor: <b className="text-xl">{real(valor)}</b></p>
      {cfg.pix_chave && (
        <div className="flex flex-wrap items-center gap-2">
          <span>Chave Pix: <b className="[overflow-wrap:anywhere]">{cfg.pix_chave}</b></span>
          <button className="btn !min-h-9" onClick={() => navigator.clipboard?.writeText(cfg.pix_chave ?? "").then(() => aviso("Chave Pix copiada."))}>Copiar</button>
        </div>
      )}
      {cfg.pix_titular && <p className="text-sm text-mut">Em nome de {cfg.pix_titular}</p>}
      {cfg.instrucoes && <p className="text-sm">{cfg.instrucoes}</p>}
    </div>
  );

  return (
    <div className="grid gap-5">
      {podeEditar && (
        <>
          <form onSubmit={salvarCfg} className="grid gap-3 rounded-xl border border-lin bg-white p-4">
            <h3 className="text-2xl">Valor e Pix</h3>
            <p className="text-sm text-mut">Só você e os jogadores do grupo veem estes dados. Eles não aparecem na página pública.</p>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3">
              <label className="rotulo">Valor por jogador (R$)<input className="campo" inputMode="decimal" value={form.valor} onChange={(e) => setForm({ ...form, valor: e.target.value })} placeholder="30,00" /></label>
              <label className="rotulo">Chave Pix<input className="campo" maxLength={140} value={form.pix_chave} onChange={(e) => setForm({ ...form, pix_chave: e.target.value })} placeholder="CPF, e-mail, telefone ou chave aleatória" /></label>
              <label className="rotulo">Nome do titular<input className="campo" maxLength={80} value={form.pix_titular} onChange={(e) => setForm({ ...form, pix_titular: e.target.value })} /></label>
            </div>
            <label className="rotulo">Instruções (opcional)<textarea className="campo" rows={2} maxLength={400} value={form.instrucoes} onChange={(e) => setForm({ ...form, instrucoes: e.target.value })} placeholder="Ex.: pagar até sexta e enviar o comprovante aqui." /></label>
            <button className="btn btn-p justify-self-start">Salvar</button>
          </form>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">
            {[["Esperado", real(valor * jog.length)], ["Confirmado", real(valor * confirmados)], ["Para conferir", String(pendentes)]].map(([r, n]) => (
              <div key={r} className="rounded-xl border border-lin bg-white p-3"><div className="text-sm font-semibold text-mut">{r}</div><div className="titulo text-3xl">{n}</div></div>
            ))}
          </div>
          <div className="rounded-xl border border-lin bg-white p-4">
            <h3 className="text-2xl">Jogadores</h3>
            {jog.length === 0 && <p className="text-mut">O grupo não tem jogadores.</p>}
            {jog.map((j) => {
              const p = pgDe(j.id); const st = p?.status ?? "pendente";
              return (
                <div key={j.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-lin py-2">
                  <span className="min-w-0"><b className="[overflow-wrap:anywhere]">{j.nome}</b> <span className={`tag ${COR[st]}`}>{ROT[st]}</span></span>
                  <span className="flex flex-wrap gap-2">
                    {p?.comprovante && <button className="btn !min-h-9" onClick={() => ver(p.comprovante!)}>Ver comprovante</button>}
                    {st !== "confirmado" && <button className="btn btn-p !min-h-9" onClick={() => definir(j, "confirmado")}>{st === "enviado" ? "Confirmar" : "Marcar como pago"}</button>}
                    {st === "enviado" && <button className="btn btn-r !min-h-9" onClick={() => definir(j, "recusado")}>Recusar</button>}
                    {st === "confirmado" && <button className="btn !min-h-9" onClick={() => definir(j, "pendente")}>Desfazer</button>}
                  </span>
                </div>
              );
            })}
          </div>
        </>
      )}

      {!podeEditar && (
        <>
          {!eu && <p className="font-semibold">Entre na sua conta para ver o valor e enviar o comprovante.</p>}
          {eu && !meu && <p className="text-mut">Sua conta não está ligada a um jogador do grupo. Peça ao organizador o link do grupo e escolha seu nome.</p>}
          {caixaPix}
          {eu && meu && (() => {
            const p = pgDe(meu.id); const st = p?.status ?? "pendente";
            return (
              <div className="grid gap-3 rounded-xl border border-lin bg-white p-4">
                <h3 className="text-2xl">Seu pagamento, {meu.nome}</h3>
                <p>Situação: <span className={`tag ${COR[st]}`}>{ROT[st]}</span></p>
                {st === "recusado" && <p className="font-semibold text-co">O organizador recusou o comprovante. Envie outro.</p>}
                {st !== "confirmado" && (
                  <label className="rotulo">Enviar comprovante (foto ou PDF, até 5 MB)
                    <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="campo" disabled={ocupado} onChange={(e) => { enviar(meu, e.target.files?.[0]); e.target.value = ""; }} />
                  </label>
                )}
                {p?.comprovante && <button className="btn justify-self-start" onClick={() => ver(p.comprovante!)}>Ver o comprovante enviado</button>}
              </div>
            );
          })()}
        </>
      )}
    </div>
  );
}
