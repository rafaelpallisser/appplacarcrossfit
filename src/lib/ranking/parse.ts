import type { Pontuacao } from "./types";

export type Lancamento =
  | { vazio: true }
  | { vazio: false; ok: true; valor: number; terminou: boolean | null }
  | { vazio: false; ok: false; erro: string };

function num(texto: string): number | null {
  const t = texto.trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** "12:34" -> 754, "1:02:03" -> 3723, "12:34,5" -> 754.5. Exige ":" (segundos puros não são aceitos). */
export function parseTempo(texto: string): number | null {
  const partes = texto.trim().split(":");
  if (partes.length < 2 || partes.length > 3) return null;
  const seg = num(partes[partes.length - 1]);
  if (seg === null || seg >= 60) return null;
  const inteiros = partes.slice(0, -1);
  if (!inteiros.every((p) => /^\d+$/.test(p.trim()))) return null;
  const nums = inteiros.map(Number);
  let horas = 0;
  let minutos: number;
  if (nums.length === 2) {
    horas = nums[0];
    minutos = nums[1];
    if (minutos >= 60) return null;
  } else {
    minutos = nums[0];
  }
  return horas * 3600 + minutos * 60 + seg;
}

/** "5+12" com reps por round 15 -> 87. Sem "+", devolve o número como reps totais. */
export function parseReps(texto: string, repsPorRound: number | null): number | null {
  const t = texto.trim();
  if (t.includes("+")) {
    if (!repsPorRound || repsPorRound <= 0) return null;
    const [r, resto, ...sobra] = t.split("+");
    if (sobra.length > 0) return null;
    if (!/^\d+$/.test(r.trim()) || !/^\d+$/.test(resto.trim())) return null;
    return Number(r) * repsPorRound + Number(resto);
  }
  return num(t);
}

export function interpretarLancamento(p: Pontuacao, texto: string): Lancamento {
  const t = texto.trim();
  if (t === "") return { vazio: true };
  switch (p.tipo) {
    case "tempo": {
      const v = parseTempo(t);
      return v === null
        ? { vazio: false, ok: false, erro: "Use mm:ss (ex.: 07:30)" }
        : { vazio: false, ok: true, valor: v, terminou: null };
    }
    case "tempo_ou_reps": {
      if (t.includes(":")) {
        const v = parseTempo(t);
        return v === null
          ? { vazio: false, ok: false, erro: "Tempo inválido. Use mm:ss" }
          : { vazio: false, ok: true, valor: v, terminou: true };
      }
      const v = parseReps(t, p.repsPorRound);
      return v === null
        ? {
            vazio: false,
            ok: false,
            erro: p.repsPorRound
              ? "Use mm:ss se terminou, ou reps (ex.: 92 ou 5+12)"
              : "Use mm:ss se terminou, ou o número de reps",
          }
        : { vazio: false, ok: true, valor: v, terminou: false };
    }
    case "reps": {
      const v = parseReps(t, p.repsPorRound);
      return v === null
        ? { vazio: false, ok: false, erro: p.repsPorRound ? "Use reps (92) ou rounds+reps (5+12)" : "Use um número" }
        : { vazio: false, ok: true, valor: v, terminou: null };
    }
    default: {
      const v = num(t);
      return v === null
        ? { vazio: false, ok: false, erro: "Use um número" }
        : { vazio: false, ok: true, valor: v, terminou: null };
    }
  }
}
