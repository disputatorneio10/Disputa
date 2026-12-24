import TelaEntrar from "@/components/TelaEntrar";

export const metadata = { title: "Entrar" };

export default async function Entrar({ searchParams }: { searchParams: Promise<{ volta?: string; erro?: string }> }) {
  const { volta, erro } = await searchParams;
  return <TelaEntrar volta={volta} erro={erro} />;
}
