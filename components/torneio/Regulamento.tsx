"use client";
import { useMemo, useState } from "react";
import { atualizarTorneio } from "@/lib/acoes";
import { gerarRegulamento } from "@/lib/regulamento";
import type { Ctx } from "./tipos";

export default function Regulamento({ ctx }: { ctx: Ctx }) {
  const { dados, sb, podeEditar, recarregar, aviso } = ctx;
  const t = dados.torneio;
  const auto = useMemo(() => gerarRegulamento(t), [t]);
  const texto = t.regulamento ?? auto;
  const [edita, setEdita] = useState(false);
  const [rascunho, setRascunho] = useState("");

  async function salvar(novo: string | null) {
    const r = await atualizarTorneio(sb, t.id, { regulamento: novo });
    if (r) return aviso(r);
    setEdita(false);
    aviso(novo ? "Regulamento salvo." : "Voltou ao regulamento automático.");
    recarregar();
  }

  function imprimir() {
    const w = window.open("", "_blank");
    if (!w) return aviso("Libere as janelas do navegador para imprimir.");
    const esc = texto.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    w.document.write(`<!doctype html><meta charset="utf-8"><title>Regulamento</title><style>body{font:16px/1.6 Arial,sans-serif;max-width:720px;margin:32px auto;padding:0 16px;white-space:pre-wrap}</style>${esc}`);
    w.document.close();
    w.focus();
    w.print();
  }

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-3xl">Regulamento</h2>
        <span className="flex flex-wrap gap-2">
          <button className="btn" onClick={() => navigator.clipboard?.writeText(texto).then(() => aviso("Regulamento copiado."))}>Copiar texto</button>
          <button className="btn" onClick={imprimir}>Imprimir</button>
          {podeEditar && !edita && <button className="btn btn-p" onClick={() => { setRascunho(texto); setEdita(true); }}>Editar texto</button>}
        </span>
      </div>
      {podeEditar && !edita && <p className="text-sm text-mut">{t.regulamento ? "Este é o texto que você editou." : "Este texto foi montado automaticamente a partir das opções do torneio e muda quando você muda as opções."}</p>}
      {edita ? (
        <div className="grid gap-2">
          <textarea className="campo font-mono text-sm" rows={22} maxLength={8000} value={rascunho} onChange={(e) => setRascunho(e.target.value)} aria-label="Texto do regulamento" />
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-p" onClick={() => salvar(rascunho.trim() || null)}>Salvar</button>
            <button className="btn" onClick={() => setEdita(false)}>Cancelar</button>
            <button className="btn btn-r" onClick={() => { if (window.confirm("Descartar o texto editado e voltar ao automático?")) salvar(null); }}>Voltar ao automático</button>
          </div>
        </div>
      ) : (
        <article className="whitespace-pre-wrap rounded-xl border border-lin bg-white p-5 leading-relaxed [overflow-wrap:anywhere]">{texto}</article>
      )}
    </div>
  );
}
