import type { ReactNode } from "react";
2
import type { Config, Equipe, Jogo } from "@/lib/motor";
3
import { campeaoEliminatorio, nomeRodada, vidas, vidasMax } from "@/lib/motor";
4
import { nomeEquipe } from "@/lib/dados";
5
import CartaoJogo from "./CartaoJogo";
6

7
/** vitórias e derrotas de cada equipe antes da rodada `r` (o chapéu conta como vitória) */
8
function campanha(jogos: Jogo[], r: number) {
9
  const o: Record<string, { v: number; d: number }> = {};
10
  const get = (id: string) => (o[id] ||= { v: 0, d: 0 });
11
  for (const j of jogos) {
12
    if (j.fase !== "e" || j.chave === "3" || j.rodada >= r) continue;
13
    if (!j.b) get(j.a).v++;
14


    else if (j.venc === "a" || j.venc === "b") {
15
      get(j.venc === "a" ? j.a : j.b).v++;
16
      get(j.venc === "a" ? j.b : j.a).d++;
17
    }
18
  }
19
  return o;
20
}
21

22
function Faixa({ children, cor }: { children: ReactNode; cor: "nv" | "azt" | "co" }) {
23
  const fundo = cor === "nv" ? "bg-nv" : cor === "azt" ? "bg-azt" : "bg-co";
24
  return <h3 className={`${fundo} rounded-t-lg px-3 py-1 text-center text-xl tracking-wide text-am uppercase`}>{children}</h3>;
25
}
26

27
function Vazio({ c }: { c: Config }) {
28
  return (
29
    <>
30
      <h2 className="text-3xl">Chave</h2>
31
      <div className="cartao mt-3 grid gap-3 p-6"><p>A chave aparece aqui depois do sorteio{c.formato === "grupos" ? " do mata-mata" : ""}.</p></div>
32
    </>
33
  );
34
}
35

36
function CampeaoBox({ nome }: { nome: string }) {
37
  return (
38
    <div className="rounded-xl border-2 border-am bg-white p-4 text-center">
39
      <div className="titulo text-lg tracking-widest text-lr uppercase">Campeã</div>
40
      <div className="titulo text-4xl">{nome}</div>
41
    </div>
42
  );
43
}
44

45
/* Suíço e sorteio por vidas: cada rodada separada pelo número de derrotas, como nas chaves de CS e LoL */
46
function ChaveSuica({ c, equipes, jogos, onJogo }: { c: Config; equipes: Equipe[]; jogos: Jogo[]; onJogo?: (j: Jogo) => void }) {
47
  const js = jogos.filter((j) => j.fase === "e" && j.chave !== "3");
48
  const rs = [...new Set(js.map((j) => j.rodada))].sort((a, b) => a - b);
49
  const campea = campeaoEliminatorio(c, equipes, jogos);
50
  const vd = vidas(c, equipes, jogos);
51
  const fora = equipes.filter((e) => (vd[e.id] ?? 0) <= 0 && !campea);
52
  const sf = c.formato === "suico";
53
  return (
54
    <div className="overflow-x-auto pb-3" tabIndex={0} aria-label="Chave do torneio">
55
      <div className="flex items-stretch gap-4">
56
        {rs.map((r) => {
57
          const camp = campanha(jogos, r);
58
          const l = js.filter((j) => j.rodada === r);
59
          const perdas = [...new Set(l.map((j) => camp[j.a]?.d ?? 0))].sort((a, b) => a - b);
60
          return (
61
            <section key={r} className="flex w-[240px] flex-none flex-col gap-3">
62
              <h3 className="text-2xl">{nomeRodada(c, jogos, r)}</h3>
63
              {perdas.map((d) => {
64
                const g = l.filter((j) => (camp[j.a]?.d ?? 0) === d);
65
                const vit = new Set(g.flatMap((j) => [camp[j.a]?.v ?? 0, ...(j.b ? [camp[j.b]?.v ?? 0] : [])]));
66
                const titulo = vit.size === 1 ? `${[...vit][0]}-${d}` : d === 0 ? "Sem derrotas" : d === 1 ? "1 derrota" : `${d} derrotas`;
67
                return (
68
                  <div key={d} className="overflow-hidden rounded-lg border-2 border-nv">
69
                    <Faixa cor="nv">{titulo}</Faixa>
70
                    <div className="grid gap-2 bg-white p-2">
71
                      {g.map((j) => (
72
                        <CartaoJogo key={j.id} jogo={j} equipes={equipes} vd={vd} mx={vidasMax(c)} suico={sf} mini onClick={onJogo ? () => onJogo(j) : undefined} />
73
                      ))}
74
                    </div>
75
                  </div>
76
                );
77
              })}
78
            </section>
79
          );
80
        })}
81
        {(fora.length > 0 || campea) && (
82
          <section className="flex w-[240px] flex-none flex-col gap-3">
83
            <h3 className="text-2xl">{campea ? "Resultado" : "Eliminadas"}</h3>
84
            {campea && <CampeaoBox nome={nomeEquipe(equipes, campea)} />}
85
            {fora.length > 0 && (
86
              <div className="overflow-hidden rounded-lg border-2 border-co">
87
                <Faixa cor="co">Eliminadas</Faixa>
88
                <ul className="grid gap-1 bg-white p-3 text-[17px] font-semibold text-mut">
89
                  {fora.map((e) => <li key={e.id}>{e.nome}</li>)}
90
                </ul>
91
              </div>
92
            )}
93
          </section>
94
        )}
95
      </div>
96
    </div>
97
  );
98
}
99

100
/* Eliminação dupla: chave dos vencedores, chave dos perdedores e finalíssima */
101
function ChaveDupla({ c, equipes, jogos, onJogo }: { c: Config; equipes: Equipe[]; jogos: Jogo[]; onJogo?: (j: Jogo) => void }) {
102
  const js = jogos.filter((j) => j.fase === "e");
103
  const campea = campeaoEliminatorio(c, equipes, jogos);
104
  const vd = vidas(c, equipes, jogos);
105
  const cards = (l: Jogo[]) => l.map((j) => <CartaoJogo key={j.id} jogo={j} equipes={equipes} vd={vd} mx={2} suico={false} mini onClick={onJogo ? () => onJogo(j) : undefined} />);
106
  const banda = (ch: "G" | "P", titulo: string, cor: "azt" | "co") => {
107
    const l = js.filter((j) => j.chave === ch);
108
    const rs = [...new Set(l.map((j) => j.rodada))].sort((a, b) => a - b);
109
    return (
110
      <section className={`overflow-hidden rounded-xl border-2 ${cor === "azt" ? "border-azt" : "border-co"}`}>
111
        <Faixa cor={cor}>{titulo}</Faixa>
112
        <div className="overflow-x-auto bg-white p-3" tabIndex={0} aria-label={titulo}>
113
          {rs.length ? (
114
            <div className="flex items-stretch gap-4">
115
              {rs.map((r) => (
116
                <div key={r} className="flex w-[236px] flex-none flex-col gap-2.5">
117
                  <b className={`titulo text-lg ${cor === "azt" ? "text-azt" : "text-co"}`}>Rodada {r}</b>
118
                  <div className="flex flex-1 flex-col justify-around gap-2.5">{cards(l.filter((j) => j.rodada === r))}</div>
119
                </div>
120
              ))}
121
            </div>
122
          ) : (
123
            <p className="text-mut">{ch === "G" ? "Os jogos dos vencedores aparecem aqui." : "Quem perder o primeiro jogo cai para esta chave."}</p>
124
          )}
125
        </div>
126
      </section>
127
    );
128
  };
129
  const finais = js.filter((j) => j.chave === "F");
130
  return (
131
    <div className="grid gap-4">
132
      {banda("G", "Chave dos vencedores", "azt")}
133
      {banda("P", "Chave dos perdedores", "co")}
134
      <section className="overflow-hidden rounded-xl border-2 border-nv">
135
        <Faixa cor="nv">Finalíssima</Faixa>
136
        <div className="grid gap-3 bg-white p-3 md:grid-cols-2">
137
          {finais.length ? (
138
            finais.map((j) => (
139
              <div key={j.id} className="grid gap-1">
140
                <b className="titulo text-lg">{nomeRodada(c, jogos, j.rodada)}</b>
141
                {cards([j])}
142
              </div>
143
            ))
144
          ) : (
145
            <p className="text-mut">Vencedor da chave dos vencedores contra o vencedor da chave dos perdedores.</p>
146
          )}
147
          {campea && <CampeaoBox nome={nomeEquipe(equipes, campea)} />}
148
        </div>
149
      </section>
150
      <section className="rounded-xl bg-pn p-4 text-[15px]">
151
        <b className="titulo text-lg">Regras</b>
152
        <ul className="mt-1 grid gap-1 pl-5 [list-style:disc]">
153
          <li>1ª derrota: a equipe cai para a chave dos perdedores.</li>
154
          <li>2ª derrota: a equipe está eliminada.</li>
155
          <li>Se quem veio da chave dos perdedores vencer a finalíssima, há um jogo extra, pois a outra equipe ainda tinha só uma derrota.</li>
156
        </ul>
157
      </section>
158
    </div>
159
  );
160
}
161

162
export default function Chave({ c, equipes, jogos, onJogo }: { c: Config; equipes: Equipe[]; jogos: Jogo[]; onJogo?: (j: Jogo) => void }) {
163
  const js = jogos.filter((j) => j.fase === "e");
164
  if (!js.length) return <Vazio c={c} />;
165
  if (c.formato === "gp") return <ChaveDupla c={c} equipes={equipes} jogos={jogos} onJogo={onJogo} />;
166
  if (c.formato === "suico" || c.formato === "sorteio") return <ChaveSuica c={c} equipes={equipes} jogos={jogos} onJogo={onJogo} />;
167

168
  const rs = [...new Set(js.map((j) => j.rodada))];
169
  const cards = (l: Jogo[]) => l.map((j) => <CartaoJogo key={j.id} jogo={j} equipes={equipes} mx={1} suico={false} mini onClick={onJogo ? () => onJogo(j) : undefined} />);
170
  return (
171
    <div className="overflow-x-auto pb-3" tabIndex={0} aria-label="Chave do torneio">
172
      <div className="flex items-stretch gap-4">
173
        {rs.map((r) => {
174
          const l = js.filter((j) => j.rodada === r);
175
          return (
176
            <section key={r} className="flex w-[236px] flex-none flex-col">
177
              <h3 className="text-2xl">{nomeRodada(c, jogos, r)}</h3>
178
              <div className="mt-2 flex flex-1 flex-col justify-around gap-2.5">{cards(l)}</div>
179
            </section>
180
          );
181
        })}
182
      </div>
183
    </div>
184
  );
185
}
186
