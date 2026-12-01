export interface LinhaLista {
  nome: string;
  divisao: string;
}

/**
 * Cada linha: "Nome; Divisão". Aceita também tabulação (colar do Excel/Sheets)
 * e, se não houver nenhum dos dois, vírgula. O separador é o primeiro que aparecer
 * nesta ordem de prioridade: ";" , tabulação, ",".
 */
export function lerLista(texto: string): LinhaLista[] {
  const saida: LinhaLista[] = [];
  for (const bruta of texto.split(/\r?\n/)) {
    const l = bruta.trim();
    if (!l) continue;
    const sep = [";", "\t", ","].find((s) => l.includes(s));
    let nome = l;
    let divisao = "";
    if (sep) {
      const i = l.indexOf(sep);
      nome = l.slice(0, i).trim();
      divisao = l.slice(i + 1).trim();
    }
    if (nome) saida.push({ nome, divisao });
  }
  return saida;
}
