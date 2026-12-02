import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let cliente: SupabaseClient | null = null;

export const supabaseConfigurado = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
);

/**
 * Cliente do navegador (guarda a sessão do organizador). Criado só quando usado.
 * A sessão fica salva no localStorage e se renova sozinha (persistSession +
 * autoRefreshToken), então o login dura até o refresh token expirar no
 * Supabase (bem mais que 24h por padrão) — não precisa logar de novo a cada
 * navegação, desde que ela não recarregue a página inteira (use <Link>).
 */
export function supabase(): SupabaseClient {
  if (!cliente) {
    cliente = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL as string,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string,
      { auth: { persistSession: true, autoRefreshToken: true } },
    );
  }
  return cliente;
}
