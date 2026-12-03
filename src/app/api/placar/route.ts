import { createClient } from "@supabase/supabase-js";
import { calcularPlacar } from "@/lib/ranking";
import { carregarCampeonato } from "@/lib/supabase/dados";

// O resultado fica em cache na CDN por 10 s: com muita gente olhando,
// o banco recebe no máximo uma leitura a cada 10 segundos.
export const dynamic = "force-dynamic";

export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !chave) {
    return Response.json({ erro: "Supabase não configurado" }, { status: 500 });
  }
  try {
    const db = createClient(url, chave, { auth: { persistSession: false } });
    const dados = await carregarCampeonato(db);
    const placar = calcularPlacar(dados);
    return Response.json(
      {
        nome: dados.nome,
        sistemaPontuacao: dados.sistemaPontuacao,
        logoUrl: dados.logoUrl,
        placar,
        geradoEm: new Date().toISOString(),
      },
      { headers: { "Cache-Control": "public, s-maxage=10, stale-while-revalidate=20" } },
    );
  } catch (e) {
    const mensagem = e instanceof Error ? e.message : "Erro desconhecido";
    return Response.json({ erro: mensagem }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
