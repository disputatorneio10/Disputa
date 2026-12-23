"use client";
import { useEffect, useRef } from "react";

export default function Modal({ aberto, onFechar, children, largo }: { aberto: boolean; onFechar: () => void; children: React.ReactNode; largo?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (aberto && !d.open) d.showModal();
    if (!aberto && d.open) d.close();
  }, [aberto]);
  return (
    <dialog
      ref={ref}
      onClose={onFechar}
      onClick={(e) => e.target === ref.current && onFechar()}
      className={`m-auto max-h-[calc(100dvh-24px)] w-[min(${largo ? "820px" : "640px"},calc(100vw-20px))] rounded-xl p-0 shadow-2xl backdrop:bg-[#060a1fa8]`}
      style={{ width: `min(${largo ? 820 : 640}px, calc(100vw - 20px))` }}
    >
      {aberto && <div className="grid gap-4 p-5">{children}</div>}
    </dialog>
  );
}
