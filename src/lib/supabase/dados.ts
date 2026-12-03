import type { SupabaseClient } from "@supabase/supabase-js";
import type { Atleta, Pontuacao, Prova, Resultado, SistemaPontuacao, Tipo } from "@/lib/ranking";

/* Linhas como vêm do banco */
interface PontuacaoRow {
  id: string;
  prova_id: string;
  nome: string;
  tipo: Tipo;
  melhor: "menor" | "maior";
  peso: number | string;
  reps_por_round: number | null;
  ordem: number;
}
interface ProvaRow {
  id: string;
  nome: string;
  ordem: number;
  mostrar_no_placar: boolean;
}
interface AtletaRow {
  id: string;
  nome: string;
  divisao: string;
  ordem_desempate_manual: number | null;
}
interface ResultadoRow {
  pontuacao_id: string;
  atleta_id: string;
  valor: number | string;
  terminou: boolean | null;
  ordem_desempate: number | null;
  observacao_desempate: string | null;
}

const TAMANHO_PAGINA = 1000;

/** O Supabase devolve no máximo 1000 linhas por consulta; esta função lê todas. */
export async function lerTudo<T>(
  consulta: (de: number, ate: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const todas: T[] = [];
  for (let de = 0; ; de += TAMANHO_PAGINA) {
    const { data, error } = await consulta(de, de + TAMANHO_PAGINA - 1);
    if (error) throw new Error(error.message);
    const linhas = data ?? [];
    todas.push(...linhas);
    if (linhas.length < TAMANHO_PAGINA) break;
  }
  return todas;
}

export interface DadosCampeonato {
  campeonatoId: string | null;
  nome: string;
  sistemaPontuacao: SistemaPontuacao;
  logoUrl: string | null;
  provas: Prova[];
  atletas: Atleta[];
  resultados: Resultado[];
}

export async function carregarCampeonato(db: SupabaseClient): Promise<DadosCampeonato> {
  const { data: camp, error: erroCamp } = await db
    .from("campeonato")
    .select("id,nome,sistema_pontuacao,logo_url")
    .order("criado_em", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (erroCamp) throw new Error(erroCamp.message);

  const [provasRows, pontRows, atletasRows, resRows] = await Promise.all([
    lerTudo<ProvaRow>((a, b) => db.from("provas").select("id,nome,ordem,mostrar_no_placar").order("id").range(a, b)),
    lerTudo<PontuacaoRow>((a, b) =>
      db.from("pontuacoes").select("id,prova_id,nome,tipo,melhor,peso,reps_por_round,ordem").order("id").range(a, b),
    ),
    lerTudo<AtletaRow>((a, b) =>
      db.from("atletas").select("id,nome,divisao,ordem_desempate_manual").order("id").range(a, b),
    ),
    lerTudo<ResultadoRow>((a, b) =>
      db
        .from("resultados")
        .select("pontuacao_id,atleta_id,valor,terminou,ordem_desempate,observacao_desempate")
        .order("id")
        .range(a, b),
    ),
  ]);

  const pontuacoes: Pontuacao[] = pontRows.map((p) => ({
    id: p.id,
    provaId: p.prova_id,
    nome: p.nome,
    tipo: p.tipo,
    melhor: p.melhor,
    peso: Number(p.peso),
    ordem: p.ordem,
    repsPorRound: p.reps_por_round,
  }));

  const provas: Prova[] = provasRows
    .map((p) => ({
      id: p.id,
      nome: p.nome,
      ordem: p.ordem,
      mostrarNoPlacar: p.mostrar_no_placar,
      pontuacoes: pontuacoes.filter((x) => x.provaId === p.id).sort((a, b) => a.ordem - b.ordem),
    }))
    .sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome, "pt-BR"));

  return {
    campeonatoId: camp?.id ?? null,
    nome: camp?.nome ?? "Campeonato",
    sistemaPontuacao: (camp?.sistema_pontuacao as SistemaPontuacao | undefined) ?? "tabela_b",
    logoUrl: camp?.logo_url ?? null,
    provas,
    atletas: atletasRows.map((a) => ({
      id: a.id,
      nome: a.nome,
      divisao: a.divisao,
      ordemDesempateManual: a.ordem_desempate_manual,
    })),
    resultados: resRows.map((r) => ({
      pontuacaoId: r.pontuacao_id,
      atletaId: r.atleta_id,
      valor: Number(r.valor),
      terminou: r.terminou,
      ordemDesempate: r.ordem_desempate,
      observacaoDesempate: r.observacao_desempate,
    })),
  };
}
