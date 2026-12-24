"use client";
import { useEffect, useState } from "react";

type Evt = Event & { prompt: () => Promise<void> };

/** Botão "Instalar o app" (aparece só onde o navegador deixa instalar) */
export default function InstalarApp() {
  const [evt, setEvt] = useState<Evt | null>(null);
  useEffect(() => {
    const f = (e: Event) => { e.preventDefault(); setEvt(Object.assign(e, { prompt: (e as unknown as { prompt: () => Promise<void> }).prompt.bind(e) }) as Evt); };
    window.addEventListener("beforeinstallprompt", f);
    return () => window.removeEventListener("beforeinstallprompt", f);
  }, []);
  if (!evt) return null;
  return <button type="button" className="btn no-print" onClick={async () => { await evt.prompt(); setEvt(null); }}>Instalar o app na tela do celular</button>;
}
