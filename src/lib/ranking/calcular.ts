import type {
  Atleta,
  CelulaProva,
  DivisaoPlacar,
  EntradaPlacar,
  ItemCelula,
  LinhaPlacar,
  Placar,
  Pontuacao,
  Resultado,
  SistemaPontuacao,
} from "./types";
import { formatarValor } from "./format";

/** Tabela B: 1º = 100, 2º = 95, 3º = 90... mínimo 0. */
export function pontosPorColocacao(colocacao: number): number {
  return Math.max(0, 100 - 5 * (colocacao - 1));
}

/** Regulamento: pontos = a própria colocação (1º = 1 pt, 2º = 2 pts...). Usado com "menor total vence". */
export function pontosPorColocacaoRegulamento(colocacao: number): number {
  return colocacao;
}

/** "1A", "2B", "3C"... — numeroProva vem de ProvaAtiva.numero, indicePontuacao é 0-based. */
export function rotuloPontuacao(numeroProva: number, indicePontuacao: number): string {
  return `${numeroProva}${String.fromCharCode(65 + indicePontuacao)}`;
}

/** Negativo se a vem antes de b (melhor), positivo se depois, 0 se empate. */
export function compararResultados(p: Pontuacao, a: Resultado, b: Resultado): number {
  let bruto: number;
  if (p.tipo === "tempo_ou_reps") {
    const ta = a.terminou === true;
    const tb = b.terminou === true;
    if (ta !== tb) return ta ? -1 : 1; // quem terminou vem antes de quem não terminou
    bruto = ta ? a.valor - b.valor : b.valor - a.valor; // tempo menor / reps maior
  } else {
    bruto = p.melhor === "menor" ? a.valor - b.valor : b.valor - a.valor;
  }
  // Mesmo valor lançado: o app não calcula os critérios finos do regulamento para essa
  // pontuação, então usa o desempate manual que o organizador preencheu no lançamento.
  return bruto !== 0 ? bruto : compararOpcional(a.ordemDesempate, b.ordemDesempate);
}

/** Ranking de competição padrão (1, 1, 3). Devolve colocação por id. */
function rankear<T extends { id: string }>(itens: T[], cmp: (a: T, b: T) => number): Map<string, number> {
  const ordenados = [...itens].sort(cmp);
  const mapa = new Map<string, number>();
  let i = 0;
  while (i < ordenados.length) {
    let j = i;
    while (j + 1 < ordenados.length && cmp(ordenados[i], ordenados[j + 1]) === 0) j++;
    for (let k = i; k <= j; k++) mapa.set(ordenados[k].id, i + 1);
    i = j + 1;
  }
  return mapa;
}

function compararContagem(a: number[], b: number[]): number {
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const d = (b[i] ?? 0) - (a[i] ?? 0);
    if (d !== 0) return d; // mais 1ºs, depois mais 2ºs...
  }
  return 0;
}

/** Compara dois valores que podem não existir; quem não tem perde (vazio = "pior"). */
function compararOpcional(a: number | null | undefined, b: number | null | undefined): number {
  const av = a ?? null;
  const bv = b ?? null;
  if (av === bv) return 0;
  if (av === null) return 1;
  if (bv === null) return -1;
  return av - bv;
}

function calcularDivisao(nome: string, atletas: Atleta[], entrada: EntradaPlacar): DivisaoPlacar {
  const modo: SistemaPontuacao = entrada.sistemaPontuacao ?? "tabela_b";
  const ids = new Set(atletas.map((a) => a.id));
  const resultadosDaDivisao = entrada.resultados.filter((r) => ids.has(r.atletaId));
  const porChave = new Map<string, Resultado>();
  for (const r of resultadosDaDivisao) porChave.set(`${r.pontuacaoId}|${r.atletaId}`, r);

  const provasOrdenadas = [...entrada.provas].sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome, "pt-BR"));
  const numeroPorProva = new Map(provasOrdenadas.map((p, i) => [p.id, i + 1]));
  const provasAtivas = provasOrdenadas.filter(
    (prova) =>
      prova.mostrarNoPlacar && prova.pontuacoes.some((p) => resultadosDaDivisao.some((r) => r.pontuacaoId === p.id)),
  );

  // Pares de pontuações que se desempatam uma pela outra, e o par usado nos critérios
  // finais de desempate geral (3A/3B) — só no modo "soma_colocacoes", identificados pela
  // POSIÇÃO (ordem) das provas/pontuações, nunca pelo nome que o organizador escolher.
  const paresDesempateCruzado = new Map<string, string>(); // pontuacaoId -> id da pontuação-par
  let pontuacoesCauda: [Pontuacao, Pontuacao] | null = null; // [3A, 3B]
  if (modo === "soma_colocacoes") {
    const duasPontuacoes = (pr: (typeof provasOrdenadas)[number] | undefined): [Pontuacao, Pontuacao] | null => {
      if (!pr) return null;
      const ps = [...pr.pontuacoes].sort((a, b) => a.ordem - b.ordem);
      return ps.length >= 2 ? [ps[0], ps[1]] : null;
    };
    const par2 = duasPontuacoes(provasOrdenadas[1]); // 2ª prova por ordem = "Prova 2" (2A/2B)
    if (par2) {
      paresDesempateCruzado.set(par2[0].id, par2[1].id);
      paresDesempateCruzado.set(par2[1].id, par2[0].id);
    }
    const par3 = duasPontuacoes(provasOrdenadas[2]); // 3ª prova por ordem = "Prova 3" (3A/3B)
    if (par3) {
      paresDesempateCruzado.set(par3[1].id, par3[0].id); // só 3B cai para 3A (3A não tem dependência entrante)
      pontuacoesCauda = par3;
    }
  }

  const celulas = new Map<string, Record<string, CelulaProva>>(); // atletaId -> provaId -> celula
  for (const a of atletas) celulas.set(a.id, {});

  // Colocação final de cada pontuação (já com o desempate cruzado aplicado, quando houver),
  // guardada por fora das células só para alimentar os critérios de cauda (3A/3B) depois.
  const colocacaoFinalPorPontuacao = new Map<string, Map<string, number | null>>();

  for (const prova of provasAtivas) {
    const pontuacoes = [...prova.pontuacoes].sort((a, b) => a.ordem - b.ordem);
    const itensPorAtleta = new Map<string, ItemCelula[]>();
    for (const a of atletas) itensPorAtleta.set(a.id, []);

    // Passo 1: colocação "bruta" de cada pontuação da prova, só pelo valor lançado —
    // nunca a colocação já cruzada de outra pontuação, para não criar dependência circular.
    const comResultadoPorPontuacao = new Map<string, { id: string; r: Resultado }[]>();
    const colocacaoBrutaPorPontuacao = new Map<string, Map<string, number | null>>();
    for (const p of pontuacoes) {
      const comResultado = atletas
        .map((a) => ({ id: a.id, r: porChave.get(`${p.id}|${a.id}`) }))
        .filter((x): x is { id: string; r: Resultado } => x.r !== undefined);
      comResultadoPorPontuacao.set(p.id, comResultado);
      const ranks = rankear(comResultado, (x, y) => compararResultados(p, x.r, y.r));
      const mapaBruto = new Map<string, number | null>();
      for (const a of atletas) mapaBruto.set(a.id, porChave.get(`${p.id}|${a.id}`) ? (ranks.get(a.id) ?? null) : null);
      colocacaoBrutaPorPontuacao.set(p.id, mapaBruto);
    }

    // Passo 2: colocação final — igual à bruta, exceto quando a pontuação tem um par de
    // desempate cruzado, aí o empate no valor cai para a colocação BRUTA do par (nunca a final).
    for (const p of pontuacoes) {
      const parId = paresDesempateCruzado.get(p.id);
      let mapaFinal: Map<string, number | null>;
      if (parId) {
        const parBruto = colocacaoBrutaPorPontuacao.get(parId)!;
        const comResultado = comResultadoPorPontuacao.get(p.id)!;
        const ranksFinal = rankear(
          comResultado,
          (x, y) => compararResultados(p, x.r, y.r) || compararOpcional(parBruto.get(x.id), parBruto.get(y.id)),
        );
        mapaFinal = new Map<string, number | null>();
        for (const a of atletas) mapaFinal.set(a.id, porChave.get(`${p.id}|${a.id}`) ? (ranksFinal.get(a.id) ?? null) : null);
      } else {
        mapaFinal = colocacaoBrutaPorPontuacao.get(p.id)!;
      }
      colocacaoFinalPorPontuacao.set(p.id, mapaFinal);

      for (const a of atletas) {
        const r = porChave.get(`${p.id}|${a.id}`);
        const colocacao = mapaFinal.get(a.id) ?? null;
        const pontosFn = modo === "tabela_b" ? pontosPorColocacao : pontosPorColocacaoRegulamento;
        const pontos = colocacao ? pontosFn(colocacao) * p.peso : 0;
        itensPorAtleta.get(a.id)!.push({
          pontuacaoId: p.id,
          nome: p.nome,
          valorTexto: r ? formatarValor(p, r) : null,
          colocacao,
          pontos,
          observacaoDesempate: r?.observacaoDesempate ?? null,
        });
      }
    }

    const somas = atletas.map((a) => {
      const itens = itensPorAtleta.get(a.id)!;
      return {
        id: a.id,
        itens,
        pontos: itens.reduce((s, i) => s + i.pontos, 0),
        temResultado: itens.some((i) => i.valorTexto !== null),
      };
    });
    const ranksProva = rankear(
      somas.filter((s) => s.temResultado),
      (x, y) => (modo === "tabela_b" ? y.pontos - x.pontos : x.pontos - y.pontos),
    );
    for (const s of somas) {
      celulas.get(s.id)![prova.id] = {
        colocacao: s.temResultado ? (ranksProva.get(s.id) ?? null) : null,
        pontos: s.pontos,
        itens: s.itens,
      };
    }
  }

  const linhasBase = atletas.map((a) => {
    const porProva = celulas.get(a.id)!;
    const total = provasAtivas.reduce((s, pr) => s + (porProva[pr.id]?.pontos ?? 0), 0);
    const contagem: number[] = [];
    if (modo === "tabela_b") {
      for (const pr of provasAtivas) {
        const c = porProva[pr.id]?.colocacao;
        if (c) contagem[c - 1] = (contagem[c - 1] ?? 0) + 1;
      }
    } else {
      // Desempate por score (não por prova): conta a colocação de cada pontuação individual.
      for (const pr of provasAtivas) {
        for (const item of porProva[pr.id]?.itens ?? []) {
          if (item.colocacao) contagem[item.colocacao - 1] = (contagem[item.colocacao - 1] ?? 0) + 1;
        }
      }
    }
    for (let i = 0; i < contagem.length; i++) contagem[i] = contagem[i] ?? 0;
    const cauda3A = pontuacoesCauda ? (colocacaoFinalPorPontuacao.get(pontuacoesCauda[0].id)?.get(a.id) ?? null) : null;
    const cauda3B = pontuacoesCauda ? (colocacaoFinalPorPontuacao.get(pontuacoesCauda[1].id)?.get(a.id) ?? null) : null;
    const temResultado = provasAtivas.some((pr) => porProva[pr.id]?.colocacao !== null);
    return {
      id: a.id,
      nome: a.nome,
      total,
      contagem,
      provas: porProva,
      cauda3A,
      cauda3B,
      manual: a.ordemDesempateManual ?? null,
      temResultado,
    };
  });

  const comparadorFinal = (x: (typeof linhasBase)[number], y: (typeof linhasBase)[number]) => {
    // Quem não lançou nenhum resultado fica sempre por último, nos dois modos — sem isso,
    // "menor total vence" (soma_colocacoes) colocaria um atleta zerado em 1º lugar.
    if (x.temResultado !== y.temResultado) return x.temResultado ? -1 : 1;
    if (!x.temResultado) return 0;
    const porTotal = modo === "tabela_b" ? y.total - x.total : x.total - y.total;
    if (porTotal !== 0) return porTotal;
    const porContagem = compararContagem(x.contagem, y.contagem);
    if (porContagem !== 0) return porContagem;
    if (modo === "soma_colocacoes") {
      const porCauda = compararOpcional(x.cauda3A, y.cauda3A) || compararOpcional(x.cauda3B, y.cauda3B);
      if (porCauda !== 0) return porCauda;
    }
    return compararOpcional(x.manual, y.manual);
  };

  const posicoes = rankear(linhasBase, comparadorFinal);

  const contagemPorPosicao = new Map<number, number>();
  for (const l of linhasBase) {
    const pos = posicoes.get(l.id)!;
    contagemPorPosicao.set(pos, (contagemPorPosicao.get(pos) ?? 0) + 1);
  }

  const linhas: LinhaPlacar[] = [...linhasBase]
    .sort(
      (x, y) =>
        (posicoes.get(x.id)! - posicoes.get(y.id)!) || x.nome.localeCompare(y.nome, "pt-BR"),
    )
    .map((l) => ({
      atletaId: l.id,
      nome: l.nome,
      posicao: posicoes.get(l.id)!,
      total: l.total,
      contagem: l.contagem,
      provas: l.provas,
      empate: (contagemPorPosicao.get(posicoes.get(l.id)!) ?? 1) > 1,
    }));

  return {
    nome,
    provas: provasAtivas.map((p) => ({
      id: p.id,
      nome: p.nome,
      ordem: p.ordem,
      numero: numeroPorProva.get(p.id)!,
      pontuacoes: [...p.pontuacoes].sort((a, b) => a.ordem - b.ordem).map((pt) => ({ id: pt.id, nome: pt.nome, ordem: pt.ordem })),
    })),
    linhas,
  };
}

export function calcularPlacar(entrada: EntradaPlacar): Placar {
  const porDivisao = new Map<string, Atleta[]>();
  for (const a of entrada.atletas) {
    const nome = a.divisao.trim() || "Sem categoria";
    const lista = porDivisao.get(nome) ?? [];
    lista.push(a);
    porDivisao.set(nome, lista);
  }
  const nomes = [...porDivisao.keys()].sort((a, b) => a.localeCompare(b, "pt-BR"));
  return { divisoes: nomes.map((n) => calcularDivisao(n, porDivisao.get(n)!, entrada)) };
}
