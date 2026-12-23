import { NextResponse, type NextRequest } from "next/server";
import { supabaseServidor } from "@/lib/supabase/server";

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const volta = req.nextUrl.searchParams.get("volta") || "/painel";
  if (code) {
    const sb = await supabaseServidor();
    const { error } = await sb.auth.exchangeCodeForSession(code);
    if (error) return NextResponse.redirect(new URL("/entrar?erro=link", req.url));
  }
  const destino = volta.startsWith("/") && !volta.startsWith("//") ? volta : "/painel";
  return NextResponse.redirect(new URL(destino, req.url));
}
