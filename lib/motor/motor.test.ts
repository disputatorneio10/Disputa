import { describe, expect, it } from "vitest";
import { resolverDupla } from "./plano";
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

describe("reinscrição e equipes que entram depois", () => {
  const jogaRodada = (c: Config, eq: Equipe[], jogos: Jogo[], venceA = true) => {
    const p = proxima(c, eq, jogos, () => "x" + jogos.length + Math.random());
    if (!("nova" in p)) throw new Error("sem rodada");
    for (const j of p.nova as JogoNovo[]) {
      if (j.b) { j.venc = venceA ? "a" : "b"; j.sa = venceA ? 1 : 0; j.sb = venceA ? 0 : 1; }
      jogos.push(j);
    }
    return p.nova as JogoNovo[];
  };

  it("só abre a reinscrição na rodada permitida e devolve todas as vidas", async () => {
    const { reinscricao, vidas } = await import("./index");
    const c = cfg({ formato: "sorteio", vidas: 1, reinscricao: true, reinscricaoAte: 2 });
    const eq = times(8);
    const jogos: Jogo[] = [];
    expect(reinscricao(c, eq, jogos)).toBeNull(); // antes do sorteio ninguém caiu
    const r1 = jogaRodada(c, eq, jogos);
    const aberta = reinscricao(c, eq, jogos)!;
    expect(aberta.rodada).toBe(2);
    expect(aberta.ids.sort()).toEqual(r1.map((j) => j.b as string).sort());
    // uma equipe paga e volta
    const volta = aberta.ids[0];
    eq.find((e) => e.id === volta)!.reentrada = 2;
    expect(vidas(c, eq, jogos)[volta]).toBe(1);
    const r2 = jogaRodada(c, eq, jogos);
    expect(r2.flatMap((j) => [j.a, j.b]).includes(volta)).toBe(true);
    // 5 equipes vivas na rodada 2 (4 que ganharam + a reinscrita), então uma folga
    expect(r2.filter((j) => !j.b)).toHaveLength(1);
    // depois da rodada 2 a janela fecha
    expect(reinscricao(c, eq, jogos)).toBeNull();
  });

  it("derrota antes da reinscrição não conta, a de depois conta", async () => {
    const { vidas } = await import("./index");
    const c = cfg({ formato: "sorteio", vidas: 1, reinscricao: true });
    const eq = times(4);
    const jogos: Jogo[] = [];
    const r1 = jogaRodada(c, eq, jogos);
    const perdeu = r1[0].b as string;
    expect(vidas(c, eq, jogos)[perdeu]).toBe(0);
    eq.find((e) => e.id === perdeu)!.reentrada = 2;
    expect(vidas(c, eq, jogos)[perdeu]).toBe(1);
  });

  it("equipe adicionada com o torneio em andamento joga a próxima rodada (suíço)", () => {
    const c = cfg();
    const eq = times(8);
    const jogos: Jogo[] = [];
    jogaRodada(c, eq, jogos);
    eq.push({ id: "nova", nome: "Nova", fora: false, grupo: null });
    const r2 = jogaRodada(c, eq, jogos);
    expect(r2.flatMap((j) => [j.a, j.b]).filter(Boolean)).toContain("nova");
    expect(new Set(r2.flatMap((j) => [j.a, j.b]).filter(Boolean)).size).toBe(8 + 1 - (r2.some((j) => !j.b) ? 0 : 0));
  });
});

describe("sorteio a cada rodada com 1 vida", () => {
  for (const n of [2, 3, 5, 8, 9, 16]) {
    it(`termina com campeão (${n} equipes)`, () => {
      for (let k = 0; k < 20; k++) {
        const eq = times(n);
        const { campeao } = jogaTudo(cfg({ formato: "sorteio", vidas: 1 }), eq);
        expect(eq.some((e) => e.id === campeao)).toBe(true);
      }
    });
  }
});

describe("bocha: confronto entre clubes e critérios de desempate", () => {
  it("soma os pontos das partidas internas e decide o vencedor", async () => {
    const { confronto } = await import("./index");
    const ps = [{ n: "Individual", a: 12, b: 5 }, { n: "Dupla 1", a: 8, b: 12 }, { n: "Dupla 2", a: 9, b: 12 }, { n: "Trio", a: 12, b: 10 }];
    const r = confronto(ps, "pontos");
    expect([r.sa, r.sb, r.pa, r.pb, r.venc]).toEqual([41, 39, 2, 2, "a"]);
    // pela regra de partidas vencidas, 2 a 2 desempata pela soma dos pontos
    expect(confronto(ps, "partidas").venc).toBe("a");
    const ps2 = [{ n: "I", a: 12, b: 0 }, { n: "D1", a: 0, b: 1 }, { n: "D2", a: 0, b: 1 }];
    expect(confronto(ps2, "pontos").venc).toBe("a");
    expect(confronto(ps2, "partidas").venc).toBe("b");
    expect(confronto([{ n: "I", a: null, b: null }]).lancadas).toBe(0);
  });

  it("a ordem dos critérios muda a classificação e o confronto direto desempata", async () => {
    const { tabela, ordenador } = await import("./index");
    const eq = times(3).map((e, i) => ({ ...e, nome: "T" + i }));
    const j = (n: number, a: string, b: string, sa: number, sb: number): Jogo => ({
      id: "g" + n, n, rodada: 1, fase: "g", chave: "", grupo: 0, a, b, sa, sb, venc: sa > sb ? "a" : "b", wo: false, vivo: false,
      data: null, hora: null, local: null, quadra: null, obs: null,
      partidas: [{ n: "I", a: sa > sb ? 1 : 0, b: sa > sb ? 0 : 1 }],
    });
    // ciclo: e0 vence e1 (12x0), e1 vence e2 (12x11), e2 vence e0 (12x10); todos com 1 vitória
    const jg = [j(1, "e0", "e1", 12, 0), j(2, "e1", "e2", 12, 11), j(3, "e2", "e0", 12, 10)];
    expect(tabela(cfg({ formato: "liga", criterios: ["pts", "saldo"] }), eq, jg)[0].id).toBe("e0"); // saldo +10
    expect(tabela(cfg({ formato: "liga", criterios: ["pts", "gp"] }), eq, jg)[0].id).toBe("e2"); // total marcado 23
    const pv = tabela(cfg({ formato: "liga" }), eq, jg);
    expect(pv.every((l) => l.pv === 1 && l.pc === 1)).toBe(true);
    // confronto direto: e0 venceu e1, então e0 fica à frente quando empatam
    const ord = ordenador(cfg({ formato: "liga", criterios: ["pts", "direto"] }), jg);
    const st = Object.fromEntries(tabela(cfg({ formato: "liga" }), eq, jg).map((l) => [l.id, l]));
    expect(ord(st.e0, st.e1)).toBeLessThan(0);
    expect(ord(st.e1, st.e0)).toBeGreaterThan(0);
  });
});

describe("eliminação dupla com chave fixa", () => {
  const fixa = (extra: Partial<Config> = {}) => cfg({ formato: "gp", chaveFixa: true, ...extra });
  for (const n of [3, 4, 5, 6, 7, 8, 9, 11, 12, 16, 17, 24, 31, 32, 33]) {
    it(`termina com campeão, 2 derrotas eliminam e o total de jogos fecha (${n} equipes)`, () => {
      for (let k = 0; k < 20; k++) {
        const eq = times(n);
        const { jogos, campeao } = jogaTudo(fixa(), eq);
        const reais = jogos.filter((j) => j.b);
        const derrotas: Record<string, number> = {};
        for (const j of reais) {
          const p = j.venc === "a" ? j.b! : j.a;
          derrotas[p] = (derrotas[p] ?? 0) + 1;
        }
        expect(derrotas[campeao] ?? 0).toBeLessThanOrEqual(1);
        eq.filter((e) => e.id !== campeao).forEach((e) => expect(derrotas[e.id]).toBe(2));
        expect([2 * n - 2, 2 * n - 1]).toContain(reais.length);
        expect(jogos.filter((j) => j.rodada === 1).every((j) => j.chave === "G")).toBe(true);
      }
    });
  }
  it("16 equipes: 8 jogos na 1ª rodada e quem vence enfrenta o vencedor do jogo vizinho", () => {
    const eq = times(16);
    const jogos: Jogo[] = [];
    let id = 0;
    const joga = () => {
      const p = proxima(fixa(), eq, jogos, () => "j" + ++id);
      if (!("nova" in p)) throw new Error("sem nova rodada");
      for (const j of p.nova as JogoNovo[]) {
        if (j.b) { j.venc = "a"; j.sa = 12; j.sb = 5; }
        jogos.push(j);
      }
      return p.nova as JogoNovo[];
    };
    const r1 = joga();
    expect(r1).toHaveLength(8);
    const r2 = joga();
    const g2 = r2.filter((j) => j.chave === "G");
    expect(g2).toHaveLength(4);
    g2.forEach((j, i) => {
      expect(j.a).toBe(r1[2 * i].a);
      expect(j.b).toBe(r1[2 * i + 1].a);
    });
    const p2 = r2.filter((j) => j.chave === "P");
    expect(p2).toHaveLength(4);
    p2.forEach((j, i) => {
      expect(j.a).toBe(r1[2 * i].b);
      expect(j.b).toBe(r1[2 * i + 1].b);
    });
  });
  it("sem a opção, continua sorteando a cada rodada", () => {
    expect(jogaTudo(cfg({ formato: "gp" }), times(8)).campeao).toBeTruthy();
  });
  for (const n of [4, 8, 11, 16, 32]) {
    it(`o desenho da chave bate com os jogos gerados (${n} equipes)`, () => {
      const eq = times(n);
      const { jogos } = jogaTudo(fixa(), eq);
      const S = jogos.filter((j) => j.rodada === 1 && j.chave === "G").length;
      const { nos } = resolverDupla(S, jogos, (id) => id);
      const reais = jogos.filter((j) => j.b && j.chave !== "F");
      const casados = nos.filter((x) => x.jogo && x.jogo.b);
      expect(casados).toHaveLength(reais.length);
      // todo jogo com as duas equipes conhecidas aparece no desenho
      nos.filter((x) => x.a.id && x.b.id).forEach((x) => expect(x.jogo).toBeTruthy());
    });
  }
  it("os perdedores caem cruzados: ninguém repete o confronto na 2ª rodada da chave de baixo", () => {
    for (let k = 0; k < 40; k++) {
      const { jogos } = jogaTudo(fixa(), times(16));
      const vistos = new Set<string>();
      const lb2 = jogos.filter((j) => j.chave === "P" && j.rodada === 3);
      for (const j of jogos.filter((x) => x.rodada <= 2 && x.b)) vistos.add([j.a, j.b!].sort().join("|"));
      lb2.forEach((j) => expect(vistos.has([j.a, j.b!].sort().join("|"))).toBe(false));
    }
  });
});
