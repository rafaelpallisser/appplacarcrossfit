export type Tipo =
  | "tempo"
  | "reps"
  | "carga"
  | "distancia"
  | "pontos"
  | "tempo_ou_reps";

export type Melhor = "menor" | "maior";

/**
 * tabela_b: 1º=100, 2º=95... maior total vence (padrão, comportamento de sempre).
 * soma_colocacoes: pontos = colocação (1º=1pt...), menor total vence; desempate
 * por score (não por prova), com os critérios extras do regulamento.
 */
export type SistemaPontuacao = "tabela_b" | "soma_colocacoes";

export interface Pontuacao {
  id: string;
  provaId: string;
  nome: string;
  tipo: Tipo;
  melhor: Melhor;
  peso: number;
  ordem: number;
  repsPorRound: number | null;
}

export interface Prova {
  id: string;
  nome: string;
  ordem: number;
  /** Quando false, a prova não aparece no placar público mesmo que já tenha resultados lançados. */
  mostrarNoPlacar: boolean;
  pontuacoes: Pontuacao[];
}

export interface Atleta {
  id: string;
  nome: string;
  divisao: string;
  /** Último critério de desempate, só usado quando tudo mais empata. Vazio = "pior" nessa comparação. */
  ordemDesempateManual?: number | null;
}

export interface Resultado {
  pontuacaoId: string;
  atletaId: string;
  valor: number;
  /** Só usado em "tempo_ou_reps": true = terminou (valor em segundos); false = não terminou (valor em reps). */
  terminou: boolean | null;
  /**
   * Desempate manual quando dois ou mais atletas lançam exatamente o mesmo valor nesta
   * pontuação (o app não calcula os critérios finos do regulamento). Menor vence, vazio = pior.
   */
  ordemDesempate?: number | null;
  /** Texto livre explicando o critério usado, mostrado no placar público junto a essa pontuação. */
  observacaoDesempate?: string | null;
}

export interface EntradaPlacar {
  provas: Prova[];
  atletas: Atleta[];
  resultados: Resultado[];
  /** Padrão: "tabela_b" (não muda nada do comportamento de hoje). */
  sistemaPontuacao?: SistemaPontuacao;
}

export interface ItemCelula {
  pontuacaoId: string;
  nome: string;
  valorTexto: string | null;
  colocacao: number | null;
  pontos: number;
  /** Critério de desempate dessa pontuação, quando preenchido, para exibir no placar público. */
  observacaoDesempate: string | null;
}

export interface CelulaProva {
  /** Colocação na prova dentro da divisão. null quando o atleta não tem resultado na prova. */
  colocacao: number | null;
  pontos: number;
  itens: ItemCelula[];
}

export interface LinhaPlacar {
  atletaId: string;
  nome: string;
  posicao: number;
  total: number;
  /** contagem[k] = quantas provas (tabela_b) ou quantos scores (soma_colocacoes) o atleta terminou em (k+1)º lugar. */
  contagem: number[];
  provas: Record<string, CelulaProva>;
  /** true quando 2+ atletas dividem essa posição final — sinal visual, não afeta pontos. */
  empate: boolean;
}

export interface ProvaAtiva {
  id: string;
  nome: string;
  ordem: number;
  /** Posição (1-based) entre TODAS as provas do campeonato por `ordem` — mesmo critério usado no desempate cruzado 2A/2B/3A/3B. Usado para rotular "1A"/"2B" etc. */
  numero: number;
  pontuacoes: { id: string; nome: string; ordem: number }[];
}

export interface DivisaoPlacar {
  nome: string;
  provas: ProvaAtiva[];
  linhas: LinhaPlacar[];
}

export interface Placar {
  divisoes: DivisaoPlacar[];
}
