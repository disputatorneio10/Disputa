"use client";
export default function BotaoImprimir() {
  return <button className="btn btn-p" onClick={() => window.print()}>Imprimir</button>;
}
