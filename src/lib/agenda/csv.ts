import type { Atleta, Prova } from "@/lib/ranking";

/** minúsculo, sem acento, sem espaço nas pontas */
export function normalizarTexto(t: string): string {
  return t.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

export interface RaiaResolvida {
  raia: number;
  nomeAtleta: string;
  atletaId: string | null;
}

export interface BateriaImportada {
  numero: number;
  provaNumero: number;
  provaId: string | null;
  provaNome: string | null;
  aquecimento: string;
  inicio: string;
  divisao: string;
  raias: RaiaResolvida[];
  erros: string[];
}

/**
 * Cada linha: prova;bateria;aquecimento;inicio;divisao;raia1;raia2;raia3;raia4
 * Células de raia vazias são descartadas. Atletas são buscados apenas dentro
 * da divisão da bateria.
 */
export function parseCsvBaterias(texto: string, atletas: Atleta[], provas: Prova[]): BateriaImportada[] {
  const saida: BateriaImportada[] = [];
  const primeiraOcorrencia = new Map<number, BateriaImportada>();
  const horarioValido = /^\d{1,2}:\d{2}(:\d{2})?$/;

  for (const bruta of texto.split(/\r?\n/)) {
    if (!bruta.trim()) continue;

    const colunas = bruta.split(";").slice(0, 9).map((c) => c.trim());
    while (colunas.length < 9) colunas.push("");
    const [provaCol, bateriaCol, aquecimento, inicio, divisao, ...celulasRaia] = colunas;

    const provaNumero = Number(provaCol);
    const numero = Number(bateriaCol);
    const erros: string[] = [];

    const prova = provas.find((p) => p.ordem === provaNumero) ?? null;
    if (!prova) erros.push(`Prova ${provaNumero} não encontrada`);

    if (!Number.isInteger(numero)) {
      erros.push(`Bateria "${bateriaCol}" não é um número válido`);
    } else {
      const anterior = primeiraOcorrencia.get(numero);
      if (anterior) {
        erros.push(`Bateria ${numero} repetida no CSV`);
        anterior.erros.push(`Bateria ${numero} repetida no CSV`);
      }
    }

    if (!horarioValido.test(aquecimento)) erros.push(`Horário de aquecimento inválido: "${aquecimento}"`);
    if (!horarioValido.test(inicio)) erros.push(`Horário de início inválido: "${inicio}"`);

    const divisaoNorm = normalizarTexto(divisao);
    const atletasDaDivisao = atletas.filter((a) => normalizarTexto(a.divisao) === divisaoNorm);
    const divisaoCanonica = atletasDaDivisao[0]?.divisao.trim() ?? divisao;

    const raias: RaiaResolvida[] = [];
    const atletaIdsUsados = new Set<string>();

    celulasRaia.forEach((nomeAtleta, indice) => {
      if (!nomeAtleta) return;

      const nomeNorm = normalizarTexto(nomeAtleta);
      const atleta = atletasDaDivisao.find((a) => normalizarTexto(a.nome) === nomeNorm) ?? null;
      const atletaId = atleta?.id ?? null;

      if (!atleta) {
        erros.push(`Atleta não encontrado: "${nomeAtleta}"`);
      } else if (atletaIdsUsados.has(atleta.id)) {
        erros.push(`Atleta repetido na bateria: ${nomeAtleta}`);
      } else {
        atletaIdsUsados.add(atleta.id);
      }

      raias.push({ raia: indice + 1, nomeAtleta, atletaId });
    });

    const linha: BateriaImportada = {
      numero,
      provaNumero,
      provaId: prova?.id ?? null,
      provaNome: prova?.nome ?? null,
      aquecimento,
      inicio,
      divisao: divisaoCanonica,
      raias,
      erros,
    };

    saida.push(linha);
    if (Number.isInteger(numero) && !primeiraOcorrencia.has(numero)) primeiraOcorrencia.set(numero, linha);
  }

  return saida;
}
