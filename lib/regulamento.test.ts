import { describe, it, expect } from "vitest";
import { gerarRegulamento } from "./regulamento";
import type { TorneioDB } from "./dados";

const base = { nome: "Copa Bocha", esporte: "bocha", formato: "gp", vidas: 2, grupos: 2, classif: 2, volta: false, terceiro: false, pontos: [3, 1, 0], modo_sorteio: "aleatorio", ini: "2026-12-26", fim: null, local: "Sociedade Guarani", obs: null, reinscricao: false, reinscricao_ate: 2, partidas: [], regra_confronto: "pontos", criterios: null, limite_pontos: 12, formacao: "dupla", wo_minutos: 15, regulamento: null } as unknown as TorneioDB;

describe("regulamento", () => {
  it("monta as seções a partir das opções", () => {
    const r = gerarRegulamento(base);
    expect(r).toContain("REGULAMENTO - Copa Bocha");
    expect(r).toContain("em duplas (2 contra 2)");
    expect(r).toContain("até 12 pontos");
    expect(r).toContain("tolerância de 15 minutos");
    expect(r).toContain("Eliminação dupla");
  });
  it("sem tolerância e confronto de clubes", () => {
    const r = gerarRegulamento({ ...base, wo_minutos: 0, formacao: "clube", partidas: ["Individual", "Dupla 1", "Trio"], regra_confronto: "partidas" });
    expect(r).toContain("Não há tolerância de atraso");
    expect(r).toContain("Individual, Dupla 1, Trio");
    expect(r).toContain("mais partidas");
  });
});
