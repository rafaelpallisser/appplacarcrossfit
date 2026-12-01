export type Tipo =
  | "tempo"
  | "reps"
  | "carga"
  | "distancia"
  | "pontos"
  | "tempo_ou_reps";

export type Melhor = "menor" | "maior";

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
  pontuacoes: Pontuacao[];
}

export interface Atleta {
  id: string;
  nome: string;
  divisao: string;
}

export interface Resultado {
  pontuacaoId: string;
  atletaId: string;
  valor: number;
  /** Só usado em "tempo_ou_reps": true = terminou (valor em segundos); false = não terminou (valor em reps). */
  terminou: boolean | null;
}

export interface EntradaPlacar {
  provas: Prova[];
  atletas: Atleta[];
  resultados: Resultado[];
}

export interface ItemCelula {
  pontuacaoId: string;
  nome: string;
  valorTexto: string | null;
  colocacao: number | null;
  pontos: number;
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
  /** contagem[k] = quantas provas o atleta terminou em (k+1)º lugar. */
  contagem: number[];
  provas: Record<string, CelulaProva>;
}

export interface ProvaAtiva {
  id: string;
  nome: string;
  ordem: number;
}

export interface DivisaoPlacar {
  nome: string;
  provas: ProvaAtiva[];
  linhas: LinhaPlacar[];
}

export interface Placar {
  divisoes: DivisaoPlacar[];
}
