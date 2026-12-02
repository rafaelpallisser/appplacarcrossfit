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
} from "./types";
import { formatarValor } from "./format";

/** Tabela B: 1º = 100, 2º = 95, 3º = 90... mínimo 0. */
export function pontosPorColocacao(colocacao: number): number {
  return Math.max(0, 100 - 5 * (colocacao - 1));
}

/** Negativo se a vem antes de b (melhor), positivo se depois, 0 se empate. */
export function compararResultados(p: Pontuacao, a: Resultado, b: Resultado): number {
  if (p.tipo === "tempo_ou_reps") {
    const ta = a.terminou === true;
    const tb = b.terminou === true;
    if (ta !== tb) return ta ? -1 : 1; // quem terminou vem antes de quem não terminou
    return ta ? a.valor - b.valor : b.valor - a.valor; // tempo menor / reps maior
  }
  return p.melhor === "menor" ? a.valor - b.valor : b.valor - a.valor;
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

function calcularDivisao(nome: string, atletas: Atleta[], entrada: EntradaPlacar): DivisaoPlacar {
  const ids = new Set(atletas.map((a) => a.id));
  const resultadosDaDivisao = entrada.resultados.filter((r) => ids.has(r.atletaId));
  const porChave = new Map<string, Resultado>();
  for (const r of resultadosDaDivisao) porChave.set(`${r.pontuacaoId}|${r.atletaId}`, r);

  const provasOrdenadas = [...entrada.provas].sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome, "pt-BR"));
  const provasAtivas = provasOrdenadas.filter((prova) =>
    prova.pontuacoes.some((p) => resultadosDaDivisao.some((r) => r.pontuacaoId === p.id)),
  );

  const celulas = new Map<string, Record<string, CelulaProva>>(); // atletaId -> provaId -> celula
  for (const a of atletas) celulas.set(a.id, {});

  for (const prova of provasAtivas) {
    const pontuacoes = [...prova.pontuacoes].sort((a, b) => a.ordem - b.ordem);
    const itensPorAtleta = new Map<string, ItemCelula[]>();
    for (const a of atletas) itensPorAtleta.set(a.id, []);

    for (const p of pontuacoes) {
      const comResultado = atletas
        .map((a) => ({ id: a.id, r: porChave.get(`${p.id}|${a.id}`) }))
        .filter((x): x is { id: string; r: Resultado } => x.r !== undefined);
      const ranks = rankear(comResultado, (x, y) => compararResultados(p, x.r, y.r));
      for (const a of atletas) {
        const r = porChave.get(`${p.id}|${a.id}`);
        const colocacao = r ? (ranks.get(a.id) ?? null) : null;
        const pontos = colocacao ? pontosPorColocacao(colocacao) * p.peso : 0;
        itensPorAtleta.get(a.id)!.push({
          pontuacaoId: p.id,
          nome: p.nome,
          valorTexto: r ? formatarValor(p, r) : null,
          colocacao,
          pontos,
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
      (x, y) => y.pontos - x.pontos,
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
    for (const pr of provasAtivas) {
      const c = porProva[pr.id]?.colocacao;
      if (c) contagem[c - 1] = (contagem[c - 1] ?? 0) + 1;
    }
    for (let i = 0; i < contagem.length; i++) contagem[i] = contagem[i] ?? 0;
    return { id: a.id, nome: a.nome, total, contagem, provas: porProva };
  });

  const posicoes = rankear(linhasBase, (x, y) => y.total - x.total || compararContagem(x.contagem, y.contagem));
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
    }));

  return {
    nome,
    provas: provasAtivas.map((p) => ({ id: p.id, nome: p.nome, ordem: p.ordem })),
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
