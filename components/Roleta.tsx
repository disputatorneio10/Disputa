"use client";
2
import { useMemo, useRef, useState } from "react";
3
import { embaralhar } from "@/lib/motor";
4

5
export interface PassoRoleta {
6
  id: string;
7
  tipo: "chapeu" | "a" | "b";
8
  rotulo: string;
9
}
10

11
const CORES = ["#1a3bd6", "#ffd400", "#e23b2e", "#0e1430", "#2aa876", "#e8772e"];
12

13
/**
14
 * A roleta só REVELA um resultado que já foi sorteado (de forma justa) pelo motor:
15
 * ela gira até a fatia certa, mostra o nome e segue para o próximo passo.
16
 */
17
export default function Roleta({ passos, nome, onConfirmar, onCancelar }: { passos: PassoRoleta[]; nome: (id: string) => string; onConfirmar: () => void; onCancelar: () => void }) {
18
  const [i, setI] = useState(0);
19
  // a ordem das fatias é embaralhada à parte, senão a roleta pararia sempre na primeira fatia
20
  const [pool, setPool] = useState(() => embaralhar(passos.map((p) => p.id)));
21
  const [ang, setAng] = useState(0);
22
  const [gira, setGira] = useState(false);
23
  const [lido, setLido] = useState<string | null>(null);
24
  const [saida, setSaida] = useState<string[]>([]);
25
  const atual = useRef("");
26
  const fim = i >= passos.length;
27
  const passo = passos[i];
28

29
  const fatias = useMemo(() => {
30
    const n = pool.length;
31
    const a = 360 / n;
32
    const pt = (k: number, r: number) => {
33
      const x = ((k * a - 90) * Math.PI) / 180;
34
      return [100 + r * Math.cos(x), 100 + r * Math.sin(x)];
35
    };
36
    return pool.map((id, k) => {
37
      const [x1, y1] = pt(k, 95);
38
      const [x2, y2] = pt(k + 1, 95);
39
      const m = (k + 0.5) * a;
40
      const tx = 100 + 62 * Math.sin((m * Math.PI) / 180);
41
      const ty = 100 - 62 * Math.cos((m * Math.PI) / 180);
42
      return { id, k, m, tx, ty, d: n === 1 ? "" : `M100 100L${x1.toFixed(1)} ${y1.toFixed(1)}A95 95 0 ${a > 180 ? 1 : 0} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}Z` };
43
    });
44
  }, [pool]);
45

46
  function avancar(id: string, tipo: PassoRoleta["tipo"]) {
47
    const n = nome(id);
48
    setSaida((s) => {
49
      if (tipo === "chapeu") return [...s, `Chapéu: ${n}`];
50
      if (tipo === "a") {
51
        atual.current = n;
52
        return s;
53
      }
54
      return [...s, `${atual.current} x ${n}`];
55
    });
56
    setPool((p) => p.filter((x) => x !== id));
57
    setI((x) => x + 1);
58
    setLido(null);
59
  }
60

61
  function girar() {
62
    if (gira || fim) return;
63
    setGira(true);
64
    const k = pool.indexOf(passo.id);
65
    const larg = 360 / pool.length;
66
    const ponto = (k + 0.5) * larg + (Math.random() - 0.5) * larg * 0.7;
67
    const voltas = 4 + Math.floor(Math.random() * 3);
68
    setAng((a) => a - (a % 360) + 360 * voltas + (360 - ponto));
69
    setTimeout(() => {
70
      setLido(nome(passo.id));
71
      setTimeout(() => {
72
        setAng(0);
73
        setGira(false);
74
        avancar(passo.id, passo.tipo);
75
      }, 1100);
76
    }, 3500);
77
  }
78

79
  function pular() {
80
    if (gira) return;
81
    let a = atual.current;
82
    const s: string[] = [...saida];
83
    const sobra = new Set(pool);
84
    for (let j = i; j < passos.length; j++) {
85
      const p = passos[j];
86
      const n = nome(p.id);
87
      sobra.delete(p.id);
88
      if (p.tipo === "chapeu") s.push(`Chapéu: ${n}`);
89
      else if (p.tipo === "a") a = n;
90
      else s.push(`${a} x ${n}`);
91
    }
92
    atual.current = a;
93
    setSaida(s);
94
    setPool([...sobra]);
95
    setI(passos.length);
96
  }
97

98
  return (
99
    <div className="grid gap-4">
100
      <h2 className="text-3xl">Roleta do sorteio</h2>
101
      {!fim ? (
102
        <>
103
          <p className="text-center font-semibold">{passo.rotulo}</p>
104
          <div className="relative mx-auto w-full max-w-[300px]">
105
            <div className="absolute left-1/2 top-[-6px] z-10 h-0 w-0 -translate-x-1/2 border-x-[10px] border-t-[20px] border-x-transparent border-t-co" />
106
            <svg
107
              viewBox="0 0 200 200"
108
              aria-hidden="true"
109
              className="block w-full rounded-full shadow-lg"
110
              style={{ transform: `rotate(${ang}deg)`, transition: gira ? "transform 3.4s cubic-bezier(.12,.6,.1,1)" : "none" }}
111
            >
112
              {fatias.map((f) =>
113
                pool.length === 1 ? (
114
                  <circle key={f.id} cx="100" cy="100" r="95" fill={CORES[0]} />
115
                ) : (
116
                  <path key={f.id} d={f.d} fill={CORES[f.k % CORES.length]} stroke="#fff" strokeWidth="1" />
117
                ),
118
              )}
119
              {pool.length <= 16 &&
120
                fatias.map((f) => (
121
                  <text
122
                    key={"t" + f.id}
123
                    x={pool.length === 1 ? 100 : f.tx}
124
                    y={pool.length === 1 ? 104 : f.ty}
125
                    transform={pool.length === 1 ? undefined : `rotate(${f.m} ${f.tx} ${f.ty})`}
126
                    textAnchor="middle"
127
                    dominantBaseline="middle"
128
                    fontSize={pool.length > 10 ? 7 : 9}
129
                    fontWeight={700}
130
                    fill={f.k % CORES.length === 1 ? "#0e1430" : "#fff"}
131
                  >
132
                    {nome(f.id).slice(0, 14)}
133
                  </text>
134
                ))}
135
            </svg>
136
          </div>
137
          <p aria-live="polite" className="titulo min-h-9 text-center text-3xl">{lido ?? "\u00a0"}</p>
138
          <div className="flex flex-wrap justify-center gap-2">
139
            <button className="btn btn-y" onClick={girar} disabled={gira}>Girar</button>
140
            <button className="btn" onClick={pular} disabled={gira}>Mostrar tudo de uma vez</button>
141
          </div>
142
        </>
143
      ) : (
144
        <p className="text-center font-semibold">Sorteio completo. Confira e confirme.</p>
145
      )}
146
      {saida.length > 0 && (
147
        <ol className="list-decimal pl-6">
148
          {saida.map((l, k) => (
149
            <li key={k}>{l}</li>
150
          ))}
151
        </ol>
152
      )}
153
      <div className="flex justify-end gap-2">
154
        <button className="btn" onClick={onCancelar}>Cancelar</button>
155
        <button className="btn btn-p" disabled={!fim} onClick={onConfirmar}>Confirmar sorteio</button>
156
      </div>
157
    </div>
158
  );
159
}
160
