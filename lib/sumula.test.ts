import { describe, expect, it } from "vitest";
import { artilharia, suspensos, type Evento } from "./sumula";
import type { Jogo } from "@/lib/motor";

const eq = [{ id: "A", nome: "Alfa", fora: false, grupo: null }, { id: "B", nome: "Beta", fora: false, grupo: null }, { id: "C", nome: "Gama", fora: false, grupo: null }];
const jg = (n: number, a: string, b: string, venc: Jogo["venc"] = null) => ({ id: `j${n}`, n, rodada: n, fase: "g", chave: "", grupo: 0, a, b, sa: null, sb: null, venc, wo: false, vivo: false, data: null, hora: null, local: null, quadra: null, obs: null }) as Jogo;
const ev = (id: string, jogo: string, equipe: string, nome: string, tipo: Evento["tipo"], minuto = 10): Evento => ({ id, jogo_id: jogo, equipe_id: equipe, jogador_id: null, nome, tipo, minuto });
const jogos = [jg(1, "A", "B", "a"), jg(2, "A", "C", "b"), jg(3, "B", "A"), jg(4, "C", "A")];

describe("súmula", () => {
  it("conta gols e cartões por jogador, artilheiro primeiro", () => {
    const l = artilharia([ev("1", "j1", "A", "Zé", "gol"), ev("2", "j1", "A", "zé", "gol"), ev("3", "j1", "B", "Beto", "gol"), ev("4", "j1", "B", "Beto", "amarelo")], [], eq);
    expect(l[0]).toMatchObject({ nome: "Zé", gols: 2 });
    expect(l[1]).toMatchObject({ nome: "Beto", gols: 1, amarelos: 1 });
  });
  it("vermelho suspende no próximo jogo da equipe", () => {
    const s = suspensos([ev("1", "j1", "A", "Zé", "vermelho")], [], eq, jogos);
    expect(s).toHaveLength(0); // próximo jogo da A é o 3? o jogo 2 já tem resultado
    const s2 = suspensos([ev("1", "j2", "A", "Zé", "vermelho")], [], eq, jogos);
    expect(s2).toHaveLength(1);
    expect(s2[0]).toMatchObject({ nome: "Zé", equipe: "Alfa", motivo: "cartão vermelho" });
    expect(s2[0].jogo.n).toBe(3);
  });
  it("3 amarelos viram suspensão, 2 não", () => {
    const dois = [ev("1", "j1", "A", "Zé", "amarelo"), ev("2", "j2", "A", "Zé", "amarelo")];
    expect(suspensos(dois, [], eq, jogos)).toHaveLength(0);
    const tres = [...dois, ev("3", "j2", "A", "Zé", "amarelo", 40)];
    expect(suspensos(tres, [], eq, jogos)).toHaveLength(1);
  });
  it("suspensão já cumprida não aparece mais", () => {
    const j = [jg(1, "A", "B", "a"), jg(2, "A", "C", "b"), jg(3, "B", "A", "a"), jg(4, "C", "A")];
    expect(suspensos([ev("1", "j2", "A", "Zé", "vermelho")], [], eq, j)).toHaveLength(0);
  });
});
