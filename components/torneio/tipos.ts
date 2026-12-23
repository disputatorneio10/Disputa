import type { SupabaseClient } from "@supabase/supabase-js";
import type { Dados } from "@/lib/dados";

export interface Ctx {
  dados: Dados;
  sb: SupabaseClient;
  podeEditar: boolean;
  podeLancar: boolean;
  recarregar: () => Promise<void>;
  aviso: (msg: string) => void;
}
