"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabaseNavegador } from "@/lib/supabase/client";
import { dataBR } from "@/lib/util";

export interface Minha { id: string; nome: string; integrantes: string | null; telefone: string | null; status: "pendente" | "enviado" | "confirmada" | "recusada"; comprovante: string | null; obs: string | null }
export interface Info {
  torneio_id: string; nome: string; formacao: string | null; local: string | null; ini: string | null; fim: string | null;
  abertas: boolean; vagas: number | null; ocupadas: number; valor: number; pix_chave: string | null; pix_titular: string | null; instrucoes: string | null; minha: Minha | null;
}

const real = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const ROTULO: Record<string, { nome: string; integ: string }> = {
  individual: { nome: "Seu nome", integ: "" },
  dupla: { nome: "Nome da dupla", integ: "Nomes dos dois jogadores (separe por vírgula)" },
  trio: { nome: "Nome do trio", integ: "Nomes dos três jogadores (separe por vírgula)" },
  clube: { nome: "Nome do clube", integ: "Nomes dos jogadores (separe por vírgula)" },
};
const STATUS: Record<string, { t: string; cor: string }> = {
  pendente: { t: "Aguardando", cor: "bg-lin" }, enviado: { t: "Comprovante enviado", cor: "bg-am" },
  confirmada: { t: "Confirmada", cor: "bg-ok text-white" }, recusada: { t: "Recusada", cor: "bg-co text-white" },
};

export default function FormInscricao({ slug, info, nomeInicial }: { slug: string; info: Info; nomeInicial: string }) {
  const router = useRouter();
  const sb = supabaseNavegador();
  const rot = ROTULO[info.formacao ?? "individual"] ?? ROTULO.individual;
  const [nome, setNome] = useState(info.formacao === "individual" || !info.formacao ? nomeInicial : "");
  const [integ, setInteg] = useState("");
  const [tel, setTel] = useState("");
  const [erro, setErro] = useState("");
  const [msg, setMsg] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const m = info.minha;
  const quando = !info.ini ? "" : !info.fim || info.fim === info.ini ? dataBR(info.ini) : `${dataBR(info.ini)} a ${dataBR(info.fim)}`;

  async function inscrever(e: React.FormEvent) {
    e.preventDefault();
    setOcupado(true); setErro("");
    const { error } = await sb.rpc("inscrever", { p_slug: slug, p_nome: nome, p_integrantes: integ, p_telefone: tel });
    setOcupado(false);
    if (error) return setErro(error.message);
    router.refresh();
  }
  async function enviar(arq: File | undefined) {
    if (!arq || !m) return;
    setErro(""); setMsg("");
    if (arq.size > 5 * 1024 * 1024) return setErro("O arquivo passa de 5 MB.");
    if (!/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(arq.type)) return setErro("Envie uma foto (JPG, PNG) ou PDF.");
    setOcupado(true);
    const { data: u } = await sb.auth.getUser();
    const ext = arq.type === "application/pdf" ? "pdf" : arq.type.split("/")[1];
    const caminho = `${info.torneio_id}/${u.user?.id}/${Date.now()}.${ext}`;
    const up = await sb.storage.from("comprovantes").upload(caminho, arq, { contentType: arq.type });
    if (up.error) { setOcupado(false); return setErro("Não foi possível enviar o arquivo."); }
    const { error } = await sb.rpc("inscricao_comprovante", { p_id: m.id, p_path: caminho });
    setOcupado(false);
    if (error) return setErro(error.message);
    setMsg("Comprovante enviado. O organizador vai conferir."); router.refresh();
  }
  async function cancelar() {
    if (!m || !window.confirm("Cancelar a sua inscrição?")) return;
    const { error } = await sb.rpc("inscricao_cancelar", { p_id: m.id });
    if (error) return setErro(error.message);
    router.refresh();
  }

  const cabeca = (
    <div className="grid gap-1">
      <h1 className="text-4xl [overflow-wrap:anywhere]">{info.nome}</h1>
      <p className="text-mut">Inscrição{quando ? ` · ${quando}` : ""}{info.local ? ` · ${info.local}` : ""}</p>
      {info.vagas && <p className="text-sm font-semibold">{Math.max(0, info.vagas - info.ocupadas)} vaga(s) restante(s) de {info.vagas}</p>}
    </div>
  );
  const pix = info.valor > 0 && (
    <div className="grid gap-2 rounded-xl border border-lin bg-white p-4">
      <h2 className="text-2xl">Como pagar</h2>
      <p>Valor: <b className="text-xl">{real(info.valor)}</b></p>
      {info.pix_chave && (
        <div className="flex flex-wrap items-center gap-2">
          <span>Chave Pix: <b className="[overflow-wrap:anywhere]">{info.pix_chave}</b></span>
          <button type="button" className="btn !min-h-9" onClick={() => navigator.clipboard?.writeText(info.pix_chave ?? "").then(() => setMsg("Chave Pix copiada."))}>Copiar</button>
        </div>
      )}
      {info.pix_titular && <p className="text-sm text-mut">Em nome de {info.pix_titular}</p>}
      {info.instrucoes && <p className="text-sm">{info.instrucoes}</p>}
    </div>
  );

  if (!m) {
    return (
      <div className="grid gap-4">
        {cabeca}
        {!info.abertas ? <p className="font-semibold text-co">As inscrições estão encerradas.</p> : (
          <form onSubmit={inscrever} className="cartao grid gap-3">
            {info.valor > 0 && <p className="text-sm">Taxa de inscrição: <b>{real(info.valor)}</b>. O Pix aparece depois que você enviar este formulário.</p>}
            <label className="rotulo">{rot.nome}<input className="campo" required minLength={2} maxLength={60} value={nome} onChange={(e) => setNome(e.target.value)} /></label>
            {rot.integ && <label className="rotulo">{rot.integ}<input className="campo" maxLength={200} value={integ} onChange={(e) => setInteg(e.target.value)} placeholder="Ex.: Ana, Bia" /></label>}
            <label className="rotulo">WhatsApp para contato<input className="campo" inputMode="tel" maxLength={30} value={tel} onChange={(e) => setTel(e.target.value)} placeholder="55 99999-1111" /></label>
            <button className="btn btn-p justify-self-start" disabled={ocupado}>Enviar inscrição</button>
            {erro && <p className="font-semibold text-co" role="alert">{erro}</p>}
          </form>
        )}
      </div>
    );
  }
  const st = STATUS[m.status];
  return (
    <div className="grid gap-4">
      {cabeca}
      <div className="cartao grid gap-2">
        <p className="[overflow-wrap:anywhere]"><b className="text-2xl">{m.nome}</b></p>
        {m.integrantes && <p className="text-sm text-mut">{m.integrantes}</p>}
        <p>Situação: <span className={`tag ${st.cor}`}>{st.t}</span></p>
        {m.status === "confirmada" && <p className="font-semibold text-ok">Inscrição confirmada! Acompanhe os jogos na página do torneio.</p>}
        {m.status === "pendente" && info.valor <= 0 && <p>Pronto! O organizador vai confirmar a sua inscrição.</p>}
        {m.status === "recusada" && <p className="font-semibold text-co">Inscrição recusada{m.obs ? `: ${m.obs}` : "."} Se foi o comprovante, envie outro abaixo.</p>}
      </div>
      {m.status !== "confirmada" && info.valor > 0 && (
        <>
          {pix}
          <label className="rotulo">{m.comprovante ? "Enviar outro comprovante" : "Enviar comprovante"} (foto ou PDF, até 5 MB)
            <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="campo" disabled={ocupado} onChange={(e) => { enviar(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
        </>
      )}
      <div className="flex flex-wrap gap-2">
        <Link href={`/t/${slug}`} className="btn btn-p">Ver o torneio</Link>
        {m.status !== "confirmada" && <button className="btn btn-r" onClick={cancelar}>Cancelar inscrição</button>}
      </div>
      {msg && <p className="font-semibold text-ok" role="status">{msg}</p>}
      {erro && <p className="font-semibold text-co" role="alert">{erro}</p>}
    </div>
  );
}
