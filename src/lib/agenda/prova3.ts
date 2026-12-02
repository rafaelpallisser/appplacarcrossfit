/**
 * Distribuição da Prova 3: dentro de uma divisão, os atletas são distribuídos
 * do pior para o melhor colocado através das baterias — os piores colocados
 * ocupam as baterias de número menor, e os melhores ficam na última bateria
 * (a que decide o resultado final da divisão). Dentro de uma mesma bateria,
 * as raias também são preenchidas do pior para o melhor, em ordem crescente
 * de número de raia, controlado por `MELHOR_NA_MAIOR_RAIA`.
 */
export const MELHOR_NA_MAIOR_RAIA = true; // constante fácil de trocar

export interface ClassificacaoAtleta {
  atletaId: string;
  nome: string;
  posicao: number;
}

export interface CapacidadeBateria {
  numero: number;
  capacidade: number;
}

export interface RaiaProva3 {
  atletaId: string;
  nome: string;
  posicao: number;
  bateriaNumero: number;
  raia: number;
}

interface Slot {
  bateriaNumero: number;
  raia: number;
}

/** Raias de uma bateria ordenadas da pior para a melhor. */
function raiasDaPiorParaMelhor(capacidade: number): number[] {
  const raias = Array.from({ length: capacidade }, (_, i) => i + 1);
  return MELHOR_NA_MAIOR_RAIA ? raias : raias.reverse();
}

/**
 * `classificacao` já vem ordenada do melhor (posicao 1) para o pior, com
 * empates resolvidos pelo chamador. `capacidades` já vem ordenada por
 * `numero` crescente.
 */
export function distribuirProva3(
  classificacao: ClassificacaoAtleta[],
  capacidades: CapacidadeBateria[],
): RaiaProva3[] {
  // Todos os slots possíveis, do pior (primeira bateria, raia pior) ao
  // melhor (última bateria, raia melhor).
  const slots: Slot[] = capacidades.flatMap((c) =>
    raiasDaPiorParaMelhor(c.capacidade).map((raia) => ({ bateriaNumero: c.numero, raia })),
  );

  // Atletas do pior para o melhor.
  const atletasDoPiorParaOMelhor = [...classificacao].reverse();

  const n = Math.min(slots.length, atletasDoPiorParaOMelhor.length);

  // Em caso de sobra de vagas, as piores (primeiras) ficam vazias.
  const slotsUsados = slots.slice(slots.length - n);
  // Em caso de excedente de atletas, os piores (primeiros) ficam de fora.
  const atletasUsados = atletasDoPiorParaOMelhor.slice(atletasDoPiorParaOMelhor.length - n);

  return atletasUsados.map((atleta, i) => {
    const slot = slotsUsados[i];
    return {
      atletaId: atleta.atletaId,
      nome: atleta.nome,
      posicao: atleta.posicao,
      bateriaNumero: slot.bateriaNumero,
      raia: slot.raia,
    };
  });
}
