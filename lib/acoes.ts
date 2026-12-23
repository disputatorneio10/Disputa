import type { SupabaseClient } from "@supabase/supabase-js";
import type { Jogo, JogoNovo } from "@/lib/motor";

const erro = (e: { message?: string; code?: string } | null) => {
  if (!e) return null;
  if (e.code === "42501") return "Sem permissão para esta ação (ou conta bloqueada).";
  if (e.code === "P0001") return "Limite do seu plano atingido. Peça upgrade ao administrador.";
  if (e.code === "23505") return "Já existe um item com esse nome.";
  return e.message || "Não foi possível salvar. Verifique a internet.";
};

export async function salvarSorteio(sb: SupabaseClient, torneioId: string, nova: JogoNovo[], grupos?: Record<string, number>) {
  if (grupos) {
    for (const [id, g] of Object.entries(grupos)) {
      const { error } = await sb.from("equipes").update({ grupo: g }).eq("id", id);
      if (error) return erro(error);
    }
  }
  const { error } = await sb.from("jogos").insert(nova.map((j) => ({ ...j, torneio_id: torneioId })));
  return erro(error);
}

export async function lancarResultado(
  sb: SupabaseClient,
  id: string,
  r: { sa: number | null; sb: number | null; venc: Jogo["venc"]; wo: boolean; vivo: boolean; partidas?: Jogo["partidas"] },
) {
  const { error } = await sb.rpc("lancar_resultado", { p_jogo: id, p_sa: r.sa, p_sb: r.sb, p_venc: r.venc, p_wo: r.wo, p_vivo: r.vivo, p_partidas: r.partidas ?? null });
  return erro(error);
}

export async function atualizarJogo(sb: SupabaseClient, id: string, patch: Partial<Pick<Jogo, "data" | "hora" | "local" | "quadra" | "obs" | "a" | "b">>) {
  const { error } = await sb.from("jogos").update(patch).eq("id", id);
  return erro(error);
}

export async function apagarJogos(sb: SupabaseClient, ids: string[]) {
  if (!ids.length) return null;
  const { error } = await sb.from("jogos").delete().in("id", ids);
  return erro(error);
}

export async function atualizarTorneio(sb: SupabaseClient, id: string, patch: Record<string, unknown>) {
  const { error } = await sb.from("torneios").update(patch).eq("id", id);
  return erro(error);
}

export async function adicionarEquipes(sb: SupabaseClient, torneioId: string, nomes: string[], ordemInicial: number) {
  const { error } = await sb.from("equipes").insert(nomes.map((nome, i) => ({ torneio_id: torneioId, nome, ordem: ordemInicial + i })));
  return erro(error);
}

export const erroTexto = erro;
