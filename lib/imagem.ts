export interface LinhaImagem { hora: string; a: string; b: string; placar: string; onde: string; brasaoA?: string | null; brasaoB?: string | null }

const carregar = (src: string) => new Promise<HTMLImageElement | null>((ok) => {
  const i = new Image();
  i.crossOrigin = "anonymous";
  i.onload = () => ok(i);
  i.onerror = () => ok(null);
  i.src = src;
});

function cortar(ctx: CanvasRenderingContext2D, t: string, larg: number) {
  if (ctx.measureText(t).width <= larg) return t;
  let s = t;
  while (s.length > 1 && ctx.measureText(s + "…").width > larg) s = s.slice(0, -1);
  return s + "…";
}

/** Desenha uma imagem 1080 de largura com os jogos (para postar no WhatsApp ou Instagram). */
export async function imagemRodada(titulo: string, subtitulo: string, linhas: LinhaImagem[], rodape: string): Promise<Blob | null> {
  const W = 1080, topo = 250, alt = 128, base = 130;
  const H = Math.max(1080, topo + linhas.length * alt + base);
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d");
  if (!ctx) return null;
  const fundo = ctx.createLinearGradient(0, 0, 0, H);
  fundo.addColorStop(0, "#0e1430"); fundo.addColorStop(1, "#1d2a6b");
  ctx.fillStyle = fundo; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#ffc72c"; ctx.fillRect(0, 0, W, 14);
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#fff"; ctx.font = "bold 60px system-ui, sans-serif"; ctx.textAlign = "left";
  ctx.fillText(cortar(ctx, titulo, W - 120), 60, 95);
  ctx.fillStyle = "#ffc72c"; ctx.font = "bold 40px system-ui, sans-serif";
  ctx.fillText(cortar(ctx, subtitulo, W - 120), 60, 165);
  const imgs = await Promise.all(linhas.map((l) => Promise.all([l.brasaoA ? carregar(l.brasaoA) : null, l.brasaoB ? carregar(l.brasaoB) : null])));
  linhas.forEach((l, i) => {
    const y = topo + i * alt;
    ctx.fillStyle = "rgba(255,255,255,0.09)";
    ctx.beginPath(); ctx.roundRect(40, y, W - 80, alt - 14, 22); ctx.fill();
    const info = [l.hora, l.onde].filter(Boolean).join("  ·  ");
    ctx.fillStyle = "#b9c3ff"; ctx.font = "26px system-ui, sans-serif"; ctx.textAlign = "center";
    ctx.fillText(cortar(ctx, info, W - 160), W / 2, y + 30);
    const meio = y + 82;
    const [ia, ib] = imgs[i];
    const escudo = (im: HTMLImageElement | null, x: number) => { if (im) { ctx.save(); ctx.beginPath(); ctx.arc(x + 25, meio, 25, 0, Math.PI * 2); ctx.clip(); ctx.drawImage(im, x, meio - 25, 50, 50); ctx.restore(); } };
    escudo(ia, 62); escudo(ib, W - 112);
    ctx.fillStyle = "#fff"; ctx.font = "bold 34px system-ui, sans-serif";
    ctx.textAlign = "right"; ctx.fillText(cortar(ctx, l.a, 330), W / 2 - 100, meio);
    ctx.textAlign = "left"; ctx.fillText(cortar(ctx, l.b, 330), W / 2 + 100, meio);
    ctx.textAlign = "center"; ctx.fillStyle = "#ffc72c"; ctx.font = "bold 44px system-ui, sans-serif";
    ctx.fillText(l.placar, W / 2, meio);
  });
  ctx.textAlign = "center"; ctx.fillStyle = "#b9c3ff"; ctx.font = "28px system-ui, sans-serif";
  ctx.fillText(rodape, W / 2, H - 55);
  return new Promise((ok) => cv.toBlob((b) => ok(b), "image/png"));
}

/** Compartilha pelo celular (WhatsApp etc.) ou baixa a imagem. */
export async function compartilharImagem(blob: Blob, nome: string) {
  const arq = new File([blob], nome, { type: "image/png" });
  if (navigator.canShare?.({ files: [arq] })) { try { await navigator.share({ files: [arq] }); return "compartilhada"; } catch { return "cancelada"; } }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = nome; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return "baixada";
}
