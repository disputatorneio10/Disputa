import { describe, expect, it } from "vitest";
import { proxima, ranking, tabela, type Config, type Equipe, type Jogo, type JogoNovo } from "./index";

const cfg = (f: Partial<Config> = {}): Config => ({ formato: "suico", vidas: 2, grupos: 2, classif: 2, volta: false, terceiro: false, pontos: [3, 1, 0], ...f });
const times = (n: number): Equipe[] => Array.from({ length: n }, (_, i) => ({ id: "e" + i, nome: "E" + i, fora: false, grupo: null }));

/** joga o torneio inteiro com resultados aleatórios; devolve o que aconteceu */
function jogaTudo(c: Config, equipes: Equipe[]) {
  const jogos: Jogo[] = [];
  let id = 0;
  for (let rodadas = 0; rodadas < 60; rodadas++) {
    const p = proxima(c, equipes, jogos, () => "j" + ++id);
    if ("erro" in p) throw new Error(p.erro);
    if ("falta" in p) throw new Error("faltou resultado");
    if ("campeao" in p) return { jogos, campeao: p.campeao, rodadas };
    if (p.grupos) equipes.forEach((e) => (e.grupo = p.grupos![e.id] ?? null));
    for (const j of p.nova as JogoNovo[]) {
      if (j.b) {
        j.venc = Math.random() < 0.5 ? "a" : "b";
        j.sa = j.venc === "a" ? 12 : 5;
        j.sb = j.venc === "a" ? 5 : 12;
      }
      jogos.push(j);
    }
  }
  throw new Error("não terminou");
}

describe("duas vidas, suíço", () => {
  for (const n of [4, 5, 7, 8, 11, 16, 32, 33]) {
    it(`termina com campeão e sem chapéu repetido quando evitável (${n} equipes)`, () => {
      for (let k = 0; k < 30; k++) {
        const eq = times(n);
        const { jogos, campeao } = jogaTudo(cfg(), eq);
        expect(eq.some((e) => e.id === campeao)).toBe(true);
        // ninguém joga 2 vezes na mesma rodada
        const porRodada: Record<number, string[]> = {};
        for (const j of jogos) (porRodada[j.rodada] ||= []).push(j.a, ...(j.b ? [j.b] : []));
        for (const l of Object.values(porRodada)) expect(new Set(l).size).toBe(l.length);
        // chapéu: só repete se todas as vivas já tinham tido
        const tinha = new Set<string>();
        for (let r = 1; r <= Math.max(...jogos.map((j) => j.rodada)); r++) {
          const doRodada = jogos.filter((j) => j.rodada === r);
          const chap = doRodada.find((j) => !j.b);
          if (chap && tinha.has(chap.a)) {
            const vivas = new Set(doRodada.flatMap((j) => [j.a, ...(j.b ? [j.b] : [])]));
            expect([...vivas].every((i) => tinha.has(i))).toBe(true);
          }
          if (chap) tinha.add(chap.a);
        }
      }
    });
  }

  it("duas derrotas eliminam e o chapéu vale vitória (não tira vida)", () => {
    const eq = times(5);
    const { jogos } = jogaTudo(cfg(), eq);
    const r = ranking(cfg(), eq, jogos);
    expect(r[0].vd).toBeGreaterThan(0);
    expect(r.filter((x) => x.vd > 0)).toHaveLength(1);
    expect(r.slice(1).every((x) => x.vd === 0)).toBe(true);
  });

  it("primeira rodada com 8 equipes tem 4 jogos e nenhum chapéu", () => {
    const p = proxima(cfg(), times(8), []);
    expect("nova" in p && p.nova.length).toBe(4);
    expect("nova" in p && p.nova.every((j) => j.b)).toBe(true);
  });
});

describe("outros formatos", () => {
  it("mata-mata com 6 equipes termina", () => {
    const { campeao } = jogaTudo(cfg({ formato: "mata" }), times(6));
    expect(campeao).toBeTruthy();
  });
  it("duas vidas por sorteio termina", () => {
    expect(jogaTudo(cfg({ formato: "sorteio" }), times(9)).campeao).toBeTruthy();
  });
  it("duas vidas, ganhadores e perdedores termina", () => {
    expect(jogaTudo(cfg({ formato: "gp" }), times(8)).campeao).toBeTruthy();
  });
  it("pontos corridos: todos jogam contra todos", () => {
    const eq = times(6);
    const p = proxima(cfg({ formato: "liga" }), eq, []);
    expect("nova" in p && p.nova.length).toBe(15);
  });
  it("grupos e mata-mata termina e a tabela tem todos os grupos", () => {
    const c = cfg({ formato: "grupos", grupos: 2, classif: 2 });
    const eq = times(8);
    const { campeao, jogos } = jogaTudo(c, eq);
    expect(campeao).toBeTruthy();
    expect(tabela(c, eq, jogos, 0).length + tabela(c, eq, jogos, 1).length).toBe(8);
  });
  it("grupos exige equipes suficientes", () => {
    expect("erro" in proxima(cfg({ formato: "grupos", grupos: 4, classif: 2 }), times(5), [])).toBe(true);
  });
});
