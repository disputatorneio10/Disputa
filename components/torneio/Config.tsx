"use client";
import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { useRouter } from "next/navigation";
import { atualizarTorneio, erroTexto } from "@/lib/acoes";
import { ESPORTES, FORMATOS, siteUrl } from "@/lib/util";
import type { Criterio, Formato } from "@/lib/motor";
import { Criterios, ModeloConfronto } from "./ModeloConfronto";
import type { Ctx } from "./tipos";

interface Membro { user_id: string; papel: string }
interface Conv { codigo: string; papel: string }
interface Aud { id: number; acao: string; detalhe: { jogo?: number; antes?: { sa: number | null; sb: number | null }; depois?: { sa: number | null; sb: number | null } } | null; criado: string }

export default function Config({ ctx }: { ctx: Ctx }) {
  const { dados, sb, recarregar, aviso } = ctx;
  const t = dados.torneio;
  const sorteado = dados.jogos.length > 0;
  const router = useRouter();
  const [f, setF] = useState({ nome: t.nome, esporte: t.esporte, esporte_outro: t.esporte_outro ?? "", ini: t.ini ?? "", fim: t.fim ?? "", local: t.local ?? "", obs: t.obs ?? "", formato: t.formato, vidas: t.vidas, grupos: t.grupos, classif: t.classif, volta: t.volta, terceiro: t.terceiro, reinscricao: t.reinscricao, chave_fixa: t.chave_fixa, reinscricao_ate: t.reinscricao_ate || 2, partidas: t.partidas ?? [], regra_confronto: t.regra_confronto ?? "pontos", criterios: (t.criterios ?? []) as Criterio[], limite_pontos: t.limite_pontos ?? 0, wo_minutos: t.wo_minutos ?? -1, formacao: t.formacao ?? "", modo_sorteio: t.modo_sorteio, pontos: [t.pontos[0] ?? 3, t.pontos[1] ?? 1, t.pontos[2] ?? 0] });
  const [erro, setErro] = useState("");
  const [membros, setMembros] = useState<Membro[]>([]);
  const [convites, setConvites] = useState<Conv[]>([]);
  const [aud, setAud] = useState<Aud[]>([]);
  const [ps, setPs] = useState({ nome: "", url: "", logo_url: "" });
  const link = `${siteUrl()}/t/${t.slug}`;
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));

  async function cargaExtra() {
    const [m, c, a] = await Promise.all([
      sb.from("membros").select("user_id,papel").eq("torneio_id", t.id),
      sb.from("convites").select("codigo,papel").eq("torneio_id", t.id),
      sb.from("auditoria").select("id,acao,detalhe,criado").eq("torneio_id", t.id).order("criado", { ascending: false }).limit(30),
    ]);
    setMembros((m.data ?? []) as Membro[]);
    setConvites((c.data ?? []) as Conv[]);
    setAud((a.data ?? []) as Aud[]);
  }
  useEffect(() => { cargaExtra(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [t.id]);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!f.nome.trim()) return setErro("Dê um nome ao torneio.");
    if (f.ini && f.fim && f.fim < f.ini) return setErro("A data final é antes do início.");
    const patch: Record<string, unknown> = { nome: f.nome.trim(), esporte: f.esporte, esporte_outro: f.esporte_outro.trim() || null, ini: f.ini || null, fim: f.fim || null, local: f.local.trim() || null, obs: f.obs.trim() || null, modo_sorteio: f.modo_sorteio, reinscricao: f.reinscricao, reinscricao_ate: f.reinscricao_ate, partidas: f.partidas, regra_confronto: f.regra_confronto, wo_minutos: Number(f.wo_minutos) >= 0 ? Number(f.wo_minutos) : null, limite_pontos: Number(f.limite_pontos) > 0 ? Math.min(99, Number(f.limite_pontos)) : null, formacao: f.formacao || null, criterios: f.criterios.length ? f.criterios : ["pts", "v", "saldo", "gp"], pontos: f.pontos.map((x) => Math.max(0, Number(x) || 0)) };
    if (!sorteado) Object.assign(patch, { formato: f.formato, vidas: f.vidas, grupos: f.grupos, classif: f.classif, volta: f.volta, terceiro: f.terceiro, chave_fixa: f.chave_fixa });
    const r = await atualizarTorneio(sb, t.id, patch);
    if (r) return setErro(r);
    setErro("");
    aviso("Torneio atualizado.");
    await recarregar();
  }

  async function compartilhar(patch: { publico?: boolean; divulgar?: boolean }) {
    const novo = { ...patch };
    if (patch.divulgar) novo.publico = true;
    if (patch.publico === false) novo.divulgar = false;
    const r = await atualizarTorneio(sb, t.id, novo);
    if (r) return aviso(r);
    await recarregar();
  }

  async function convidar(papel: "mesario" | "organizador") {
    const r = await sb.from("convites").insert({ torneio_id: t.id, papel });
    if (r.error) return aviso(erroTexto(r.error) ?? "");
    await cargaExtra();
  }
  async function addPatrocinador(e: React.FormEvent) {
    e.preventDefault();
    if (!ps.nome.trim()) return;
    const r = await sb.from("patrocinadores").insert({ torneio_id: t.id, nome: ps.nome.trim(), url: ps.url.trim() || null, logo_url: ps.logo_url.trim() || null, ordem: dados.patrocinadores.length });
    if (r.error) return aviso(erroTexto(r.error) ?? "");
    setPs({ nome: "", url: "", logo_url: "" });
    await recarregar();
  }
  async function excluir() {
    if (!confirm(`Excluir "${t.nome}" com todas as equipes, jogos e resultados? Não dá para desfazer.`)) return;
    const r = await sb.from("torneios").delete().eq("id", t.id);
    if (r.error) return aviso(erroTexto(r.error) ?? "");
    router.replace("/painel");
    router.refresh();
  }

  return (
    <div className="grid gap-8">
      <form onSubmit={salvar} className="grid gap-4">
        <h2 className="text-3xl">Configurações</h2>
        <label className="rotulo">Nome do torneio<input className="campo" value={f.nome} maxLength={80} onChange={(e) => set("nome", e.target.value)} /></label>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3">
          <label className="rotulo">Esporte
            <select className="campo" value={f.esporte} onChange={(e) => { set("esporte", e.target.value); set("pontos", [...ESPORTES[e.target.value].pontos]); }}>
              {Object.entries(ESPORTES).map(([k, v]) => <option key={k} value={k}>{v.nome}</option>)}
            </select>
          </label>
          {f.esporte === "outro" && <label className="rotulo">Qual esporte?<input className="campo" value={f.esporte_outro} maxLength={40} onChange={(e) => set("esporte_outro", e.target.value)} /></label>}
        </div>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3">
          <label className="rotulo">Data de início<input type="date" className="campo" value={f.ini} onChange={(e) => set("ini", e.target.value)} /></label>
          <label className="rotulo">Data final<input type="date" className="campo" value={f.fim} onChange={(e) => set("fim", e.target.value)} /></label>
        </div>
        <label className="rotulo">Local principal<input className="campo" value={f.local} maxLength={80} onChange={(e) => set("local", e.target.value)} /></label>
        <fieldset disabled={sorteado} className="grid gap-2">
          <legend className="mb-1 font-semibold">Formato{sorteado ? " (travado após o sorteio)" : ""}</legend>
          {(Object.entries(FORMATOS) as [Formato, { nome: string; desc: string }][]).map(([k, v]) => (
            <label key={k} className={`grid grid-cols-[22px_1fr] items-center gap-3 rounded-lg border-[1.5px] p-3 ${f.formato === k ? "border-azt bg-pn" : "border-lin"}`}>
              <input type="radio" name="formato" className="h-5 w-5 accent-az" checked={f.formato === k} onChange={() => set("formato", k)} />
              <span className="font-semibold">{v.nome}<br /><small className="font-normal text-mut">{v.desc}</small></span>
            </label>
          ))}
          {f.formato === "gp" && (
            <label className="rotulo">Como monta a chave
              <select className="campo" value={f.chave_fixa ? "1" : "0"} disabled={sorteado} onChange={(e) => set("chave_fixa", e.target.value === "1")}>
                <option value="1">Chave fixa: sorteia só os primeiros jogos e o resto já fica montado</option>
                <option value="0">Sorteio a cada rodada entre quem está na mesma situação</option>
              </select>
              <small>Na chave fixa, o vencedor do jogo A×B enfrenta o vencedor de C×D, e os perdedores seguem o mesmo desenho. Não vale junto com reinscrição.</small>
            </label>
          )}
          {f.formato === "suico" && <p className="text-sm text-mut">Funciona com qualquer número de equipes. Para chaves redondas, o ideal é 8, 16 ou 32. Com número ímpar, uma equipe por rodada fica com o chapéu, e nunca a mesma duas vezes.</p>}
          <div className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3">
            {f.formato === "sorteio" && <label className="rotulo">Vidas por equipe<select className="campo" value={f.vidas} onChange={(e) => set("vidas", Number(e.target.value))}>{[1, 2, 3].map((n) => <option key={n} value={n}>{n} {n === 1 ? "vida" : "vidas"}</option>)}</select></label>}
            {f.formato === "grupos" && <>
              <label className="rotulo">Quantidade de grupos<select className="campo" value={f.grupos} onChange={(e) => set("grupos", Number(e.target.value))}>{[2, 3, 4, 5, 6, 8].map((n) => <option key={n}>{n}</option>)}</select></label>
              <label className="rotulo">Classificados por grupo<select className="campo" value={f.classif} onChange={(e) => set("classif", Number(e.target.value))}>{[1, 2, 3, 4].map((n) => <option key={n}>{n}</option>)}</select></label>
            </>}
          </div>
          {(f.formato === "liga" || f.formato === "grupos") && <label className="flex min-h-11 items-center gap-2.5 font-semibold"><input type="checkbox" className="h-5 w-5 accent-az" checked={f.volta} onChange={(e) => set("volta", e.target.checked)} />Jogos de ida e volta</label>}
          {(f.formato === "mata" || f.formato === "grupos") && <label className="flex min-h-11 items-center gap-2.5 font-semibold"><input type="checkbox" className="h-5 w-5 accent-az" checked={f.terceiro} onChange={(e) => set("terceiro", e.target.checked)} />Disputa de 3º lugar</label>}
        </fieldset>
        {f.esporte === "bocha" && (
          <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3">
            <label className="rotulo">Quem joga
              <select className="campo" value={f.formacao} onChange={(e) => set("formacao", e.target.value)}>
                <option value="">Não informado</option><option value="individual">Individual</option><option value="dupla">Duplas</option><option value="trio">Trios</option><option value="clube">Clube contra clube</option>
              </select>
            </label>
            <label className="rotulo">Até quantos pontos
              <select className="campo" value={String(f.limite_pontos)} onChange={(e) => set("limite_pontos", Number(e.target.value))}>
                <option value="0">Sem limite</option><option value="12">12</option><option value="15">15</option>{![0, 12, 15].includes(Number(f.limite_pontos)) && <option value={String(f.limite_pontos)}>{f.limite_pontos}</option>}
              </select>
            </label>
          </div>
        )}
        <label className="rotulo">Tolerância de atraso para W.O.
          <select className="campo" value={String(f.wo_minutos)} onChange={(e) => set("wo_minutos", Number(e.target.value))}>
            <option value="-1">Não definida</option><option value="0">Sem tolerância</option>{[5, 10, 15, 20, 30].map((m) => <option key={m} value={m}>{m} minutos</option>)}
          </select>
          <small>Aparece no regulamento. O W.O. é marcado no próprio jogo.</small>
        </label>
        <ModeloConfronto partidas={f.partidas} regra={f.regra_confronto} onChange={(p, r) => setF((x) => ({ ...x, partidas: p, regra_confronto: r }))} />
        {(f.formato === "liga" || f.formato === "grupos") && <Criterios valor={f.criterios} onChange={(c) => set("criterios", c)} />}
        {["sorteio", "suico", "gp"].includes(f.formato) && (
          <div className="grid gap-2 rounded-lg border-[1.5px] border-lin p-3">
            <label className="flex min-h-11 items-center gap-2.5 font-semibold"><input type="checkbox" className="h-5 w-5 accent-az" checked={f.reinscricao} onChange={(e) => set("reinscricao", e.target.checked)} />Permitir reinscrição (quem perde paga e volta)</label>
            {f.reinscricao && (
              <label className="rotulo">Pode voltar até a rodada
                <select className="campo" value={f.reinscricao_ate} onChange={(e) => set("reinscricao_ate", Number(e.target.value))}>{[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n === 2 ? "2 (só na segunda rodada)" : n}</option>)}</select>
              </label>
            )}
          </div>
        )}
        <label className="rotulo">Forma de sorteio
            <select className="campo" value={f.modo_sorteio} onChange={(e) => set("modo_sorteio", e.target.value as "aleatorio" | "roleta")}>
              <option value="aleatorio">Aleatório (instantâneo)</option>
              <option value="roleta">Roleta (animada, uma equipe por vez)</option>
            </select>
            <small>A roleta vale para os formatos de eliminação (suíço, duas vidas e mata-mata).</small>
          </label>
        {(f.formato === "liga" || f.formato === "grupos") && (
          <div className="grid grid-cols-3 gap-3">
            {["Pontos por vitória", "Pontos por empate", "Pontos por derrota"].map((l, i) => (
              <label key={l} className="rotulo">{l}<input type="number" min={0} max={99} inputMode="numeric" className="campo" value={f.pontos[i]} onChange={(e) => set("pontos", f.pontos.map((p, k) => (k === i ? Number(e.target.value) : p)))} /></label>
            ))}
          </div>
        )}
        <label className="rotulo">Regulamento ou observações<textarea className="campo" rows={3} maxLength={600} value={f.obs} onChange={(e) => set("obs", e.target.value)} /></label>
        {erro && <p role="alert" className="font-semibold text-co">{erro}</p>}
        <div><button className="btn btn-p">Salvar configurações</button></div>
      </form>

      <section className="grid gap-3">
        <h2 className="text-3xl">Compartilhar</h2>
        <label className="flex min-h-11 items-center gap-2.5 font-semibold"><input type="checkbox" className="h-5 w-5 accent-az" checked={t.publico} onChange={(e) => compartilhar({ publico: e.target.checked })} />Quem tiver o link pode acompanhar, sem conta</label>
        <label className="flex min-h-11 items-center gap-2.5 font-semibold"><input type="checkbox" className="h-5 w-5 accent-az" checked={t.publico && t.divulgar} onChange={(e) => compartilhar({ divulgar: e.target.checked })} />Mostrar também na página inicial da Disputa</label>
        <p className="text-sm text-mut">A pessoa vê jogos, placares, chave e nomes das equipes. Não vê os contatos e não muda nada.</p>
        {t.publico && (
          <div className="flex flex-wrap items-center gap-4">
            <div className="rounded-lg border border-lin bg-white p-3"><QRCodeSVG value={link} size={132} /></div>
            <div className="grid gap-2">
              <input readOnly className="campo" value={link} onFocus={(e) => e.currentTarget.select()} />
              <div className="flex flex-wrap gap-2">
                <button className="btn" onClick={async () => { await navigator.clipboard.writeText(link); aviso("Link copiado."); }}>Copiar link</button>
                <a className="btn" href={`/t/${t.slug}/imprimir`} target="_blank" rel="noreferrer">Imprimir chave e súmulas</a>
              </div>
            </div>
          </div>
        )}
      </section>

      <section className="grid gap-3">
        <h2 className="text-3xl">Equipe de apoio</h2>
        <p className="text-sm text-mut">Mesário só lança placares. Organizador também pode editar o torneio. Gere um convite e mande o link para a pessoa (ela precisa ter conta).</p>
        <div className="flex flex-wrap gap-2"><button className="btn" onClick={() => convidar("mesario")}>Novo convite de mesário</button><button className="btn" onClick={() => convidar("organizador")}>Novo convite de organizador</button></div>
        {convites.map((c) => {
          const u = `${siteUrl()}/convite/${c.codigo}`;
          return (
            <div key={c.codigo} className="cartao flex flex-wrap items-center justify-between gap-2">
              <span><b>{c.papel === "mesario" ? "Mesário" : "Organizador"}</b> <span className="break-all text-sm text-mut">{u}</span></span>
              <span className="flex gap-2">
                <button className="btn" onClick={async () => { await navigator.clipboard.writeText(u); aviso("Convite copiado."); }}>Copiar</button>
                <button className="btn btn-r" onClick={async () => { await sb.from("convites").delete().eq("codigo", c.codigo); await cargaExtra(); }}>Apagar</button>
              </span>
            </div>
          );
        })}
        {membros.length > 0 && <p className="text-sm font-semibold">Pessoas com acesso: {membros.length}</p>}
        {membros.map((m) => (
          <div key={m.user_id} className="flex items-center justify-between gap-2 border-b border-lin py-1.5">
            <span>{m.papel === "mesario" ? "Mesário" : "Organizador"} <span className="text-sm text-mut">({m.user_id.slice(0, 8)})</span></span>
            <button className="btn btn-r" onClick={async () => { await sb.from("membros").delete().eq("torneio_id", t.id).eq("user_id", m.user_id); await cargaExtra(); }}>Remover</button>
          </div>
        ))}
      </section>

      <section className="grid gap-3">
        <h2 className="text-3xl">Patrocinadores</h2>
        <form onSubmit={addPatrocinador} className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] items-end gap-2">
          <label className="rotulo">Nome<input className="campo" value={ps.nome} maxLength={80} onChange={(e) => setPs({ ...ps, nome: e.target.value })} /></label>
          <label className="rotulo">Site<input className="campo" value={ps.url} placeholder="https://" onChange={(e) => setPs({ ...ps, url: e.target.value })} /></label>
          <label className="rotulo">Endereço da logo<input className="campo" value={ps.logo_url} placeholder="https://…/logo.png" onChange={(e) => setPs({ ...ps, logo_url: e.target.value })} /></label>
          <button className="btn">Adicionar</button>
        </form>
        {dados.patrocinadores.map((p) => (
          <div key={p.id} className="flex items-center justify-between gap-2 border-b border-lin py-1.5"><span>{p.nome}</span><button className="btn btn-r" onClick={async () => { await sb.from("patrocinadores").delete().eq("id", p.id); await recarregar(); }}>Remover</button></div>
        ))}
      </section>

      <section className="grid gap-2">
        <h2 className="text-3xl">Histórico de resultados</h2>
        {aud.length === 0 && <p className="text-sm text-mut">As alterações de placar aparecem aqui, com data e hora.</p>}
        {aud.map((a) => (
          <p key={a.id} className="border-b border-lin py-1.5 text-sm">
            {new Date(a.criado).toLocaleString("pt-BR")}: jogo {a.detalhe?.jogo}, de {a.detalhe?.antes?.sa ?? "–"} x {a.detalhe?.antes?.sb ?? "–"} para {a.detalhe?.depois?.sa ?? "–"} x {a.detalhe?.depois?.sb ?? "–"}
          </p>
        ))}
      </section>

      <section><button className="btn btn-r" onClick={excluir}>Excluir torneio</button></section>
    </div>
  );
}
