import { describe, expect, it } from "vitest";
import { programar } from "./agenda";

const jogo = (n: number, a: string, b: string, rodada = 1) => ({ id: `j${n}`, n, a, b, rodada });

describe("programar", () => {
  it("nunca põe a mesma equipe em dois jogos no mesmo horário e agenda todos", () => {
    // todos contra todos com 6 equipes: 15 jogos
    const eq = ["A", "B", "C", "D", "E", "F"];
    const js: ReturnType<typeof jogo>[] = [];
    let n = 1;
    for (let i = 0; i < eq.length; i++) for (let k = i + 1; k < eq.length; k++) js.push(jogo(n++, eq[i], eq[k]));
    const m = programar(js, { data: "2026-12-26", hora: "09:00", duracao: 30, quadras: ["Quadra 1", "Quadra 2", "Quadra 3"] });
    expect(m).toHaveLength(15);
    const porHorario = new Map<string, string[]>();
    for (const x of m) {
      const j = js.find((y) => y.id === x.id)!;
      const k = `${x.data} ${x.hora}`;
      porHorario.set(k, [...(porHorario.get(k) ?? []), j.a, j.b]);
    }
    for (const v of porHorario.values()) expect(new Set(v).size).toBe(v.length);
    for (const v of porHorario.values()) expect(v.length).toBeLessThanOrEqual(6);
  });

  it("usa as quadras pelo nome e avança o horário", () => {
    const js = [jogo(1, "A", "B"), jogo(2, "C", "D"), jogo(3, "E", "F")];
    const m = programar(js, { data: "2026-12-26", hora: "15:20", duracao: 40, quadras: ["Quadra 1", "Quadra 2"] });
    expect(m.map((x) => [x.hora, x.quadra])).toEqual([["15:20", "Quadra 1"], ["15:20", "Quadra 2"], ["16:00", "Quadra 1"]]);
  });

  it("passa para o dia seguinte quando bate o limite", () => {
    const js = [1, 2, 3, 4].map((i) => jogo(i, `A${i}`, `B${i}`));
    const m = programar(js, { data: "2026-12-26", hora: "20:00", duracao: 60, quadras: ["Quadra 1"], limite: "22:00" });
    expect(m.map((x) => [x.data, x.hora])).toEqual([["2026-12-26", "20:00"], ["2026-12-26", "21:00"], ["2026-12-27", "20:00"], ["2026-12-27", "21:00"]]);
  });

  it("deixa a equipe descansar um horário quando há outras opções", () => {
    const js = [jogo(1, "A", "B"), jogo(2, "A", "C"), jogo(3, "D", "E")];
    const m = programar(js, { data: "2026-12-26", hora: "10:00", duracao: 30, quadras: ["Q1"] });
    // jogo 2 (A de novo) passa depois do 3
    expect(m.map((x) => x.id)).toEqual(["j1", "j3", "j2"]);
  });
});
