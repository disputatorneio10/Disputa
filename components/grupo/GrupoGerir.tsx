"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabaseNavegador } from "@/lib/supabase/client";
import { erroTexto } from "@/lib/acoes";

interface J { id: string; nome: string; user_id: string | null; telefone: string | null }
const soDigitos = (x: string) => x.replace(/\D/g, "");
/** aceita "João", "João, (55) 99999-9999" ou "João;55999999999" */
const lerLinha = (l: string) => {
  const m = l.match(/^(.*?)[,;\t]\s*([+()\d\s.-]{8,})$/);
  const nome = (m ? m[1] : l).trim().replace(/^\d+\s*[.)-]\s+/, "").slice(0, 60);
  const tel = m ? soDigitos(m[2]).slice(0, 15) : "";
  return { nome, telefone: tel || null };
};
const wa = (tel: string) => { const d = soDigitos(tel); return d.length <= 11 ? `55${d}` : d; };
const linhas = (s: string) => [...new Map(s.split("\n").map((x) => lerLinha(x.trim())).filter((x) => x.nome).map((x) => [x.nome.toLowerCase(), x])).values()];

export default function GrupoGerir({ id, meuId }: { id: string; meuId: string }) {
  const router = useRouter();
  const sb = supabaseNavegador();
  const [nome, setNome] = useState("");
  const [dono, setDono] = useState("");
  const [jog, setJog] = useState<J[]>([]);
  const [codigo, setCodigo] = useState<string | null>(null);
  const [texto, setTexto] = useState("");
  const [msg, setMsg] = useState("");
  const [carregado, setCarregado] = useState(false);
  const souDono = dono === meuId;

  const carregar = useCallback(async () => {
    const [g, j, c] = await Promise.all([
      sb.from("grupos").select("nome,dono").eq("id", id).maybeSingle(),
      sb.from("grupo_jogadores").select("id,nome,user_id,telefone").eq("grupo_id", id).order("nome"),
      sb.from("grupo_convites").select("codigo").eq("grupo_id", id).limit(1),
    ]);
    setNome(g.data?.nome ?? "");
    setDono(g.data?.dono ?? "");
    setJog(j.data ?? []);
    setCodigo(c.data?.[0]?.codigo ?? null);
    setCarregado(true);
  }, [sb, id]);
  useEffect(() => { carregar(); }, [carregar]);

  async function adicionar() {
    const ja = new Set(jog.map((x) => x.nome.toLowerCase()));
    const l = linhas(texto).filter((x) => !ja.has(x.nome.toLowerCase()));
    if (!l.length) return setMsg("Digite pelo menos um nome novo (um por linha).");
    const r = await sb.from("grupo_jogadores").insert(l.map((x, i) => ({ grupo_id: id, nome: x.nome, telefone: x.telefone, ordem: jog.length + i })));
    if (r.error) return setMsg(erroTexto(r.error) ?? "");
    setTexto(""); setMsg(`${l.length} jogador(es) adicionado(s).`);
    carregar();
  }
  async function remover(j: J) {
    if (!window.confirm(`Remover ${j.nome} do grupo?`)) return;
    const r = await sb.from("grupo_jogadores").delete().eq("id", j.id);
    if (r.error) return setMsg(erroTexto(r.error) ?? "");
    carregar();
  }
  async function liberar(j: J) {
    const r = await sb.from("grupo_jogadores").update({ user_id: null }).eq("id", j.id);
    if (r.error) return setMsg(erroTexto(r.error) ?? "");
    carregar();
  }
  async function telefone(j: J) {
    const v = window.prompt(`Telefone (WhatsApp) de ${j.nome}, com DDD:`, j.telefone ?? "");
    if (v === null) return;
    const d = soDigitos(v).slice(0, 15);
    const r = await sb.from("grupo_jogadores").update({ telefone: d || null }).eq("id", j.id);
    if (r.error) return setMsg(erroTexto(r.error) ?? "");
    carregar();
  }
  const zap = (j: J) => `https://wa.me/${wa(j.telefone ?? "")}?text=${encodeURIComponent(`Olá, ${j.nome}! Você foi adicionado ao grupo ${nome} no Disputa. Abra o link, crie sua conta (com a senha que você escolher) e toque no seu nome: ${link}`)}`;
  async function novoConvite() {
    if (codigo) await sb.from("grupo_convites").delete().eq("grupo_id", id);
    const r = await sb.from("grupo_convites").insert({ grupo_id: id }).select("codigo").single();
    if (r.error) return setMsg(erroTexto(r.error) ?? "");
    setCodigo(r.data.codigo);
  }
  async function apagar() {
    if (!window.confirm("Apagar o grupo? Os torneios continuam, só perdem o vínculo com o grupo.")) return;
    const r = await sb.from("grupos").delete().eq("id", id);
    if (r.error) return setMsg(erroTexto(r.error) ?? "");
    router.push("/painel/grupos");
  }
  const link = codigo && typeof window !== "undefined" ? `${window.location.origin}/grupo/${codigo}` : "";

  if (!carregado) return <p className="text-mut">Carregando…</p>;
  if (!nome) return <p className="font-semibold text-co">Grupo não encontrado.</p>;
  return (
    <div className="grid gap-5">
      <div>
        <Link href="/painel/grupos" className="text-sm text-azt">← Grupos</Link>
        <h1 className="text-4xl [overflow-wrap:anywhere]">{nome}</h1>
        <p className="text-mut">{jog.length} jogadores · para usar num torneio, escolha este grupo ao criar o torneio e use “Montar duplas/trios” na aba Equipes.</p>
      </div>
      {msg && <p role="status" className="rounded-lg bg-am/30 p-2 font-semibold">{msg}</p>}

      {souDono && (
        <section className="cartao grid gap-2">
          <h2 className="text-2xl">Acesso dos jogadores</h2>
          <p className="text-sm text-mut">Mande o link no WhatsApp. Cada jogador entra com a própria conta, escolhe o próprio nome na lista e passa a ver os torneios do grupo.</p>
          {codigo ? (
            <div className="flex flex-wrap items-center gap-2">
              <input className="campo grow" readOnly value={link} onFocus={(e) => e.currentTarget.select()} aria-label="Link do grupo" />
              <button className="btn btn-p" onClick={() => navigator.clipboard?.writeText(link).then(() => setMsg("Link copiado."))}>Copiar</button>
              <button className="btn" onClick={novoConvite}>Gerar novo link</button>
            </div>
          ) : <button className="btn btn-p justify-self-start" onClick={novoConvite}>Criar link de acesso</button>}
        </section>
      )}

      <section className="cartao grid gap-2">
        <h2 className="text-2xl">Jogadores</h2>
        {souDono && (
          <div className="grid gap-2">
            <label className="rotulo">Adicionar jogadores (um por linha)<small>Pode colocar o WhatsApp depois do nome, separado por vírgula.</small><textarea className="campo" rows={4} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={"João, 55 99999-1111\nMaria, 55 98888-2222\nPedro"} /></label>
            <button className="btn btn-p justify-self-start" onClick={adicionar}>Adicionar</button>
          </div>
        )}
        <div>
          {jog.length === 0 && <p className="text-mut">Nenhum jogador cadastrado.</p>}
          {jog.map((j) => (
            <div key={j.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-lin py-2">
              <span><b className="[overflow-wrap:anywhere]">{j.nome}</b> {j.user_id ? <span className="tag">Com acesso</span> : <span className="text-sm text-mut">sem acesso</span>}</span>
              {souDono && <span className="flex flex-wrap gap-2">
                {!j.user_id && codigo && (j.telefone ? <a className="btn btn-p" href={zap(j)} target="_blank" rel="noopener noreferrer">Enviar acesso no WhatsApp</a> : <button className="btn" onClick={() => telefone(j)}>Adicionar WhatsApp</button>)}
                {j.telefone && <button className="btn" onClick={() => telefone(j)} aria-label={`Editar telefone de ${j.nome}`}>Editar telefone</button>}
                {j.user_id && <button className="btn" onClick={() => liberar(j)}>Liberar nome</button>}
                <button className="btn btn-r" onClick={() => remover(j)}>Remover</button>
              </span>}
            </div>
          ))}
        </div>
      </section>
      {souDono && <button className="btn btn-r justify-self-start" onClick={apagar}>Apagar grupo</button>}
    </div>
  );
}
