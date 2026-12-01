import type { Pontuacao, Resultado } from "./types";

const pad = (n: number) => String(n).padStart(2, "0");

/** 754 -> "12:34"; 3723 -> "1:02:03"; casas decimais só quando existirem. */
export function formatarTempo(segundos: number): string {
  const negativo = segundos < 0;
  let s = Math.abs(segundos);
  const decimais = Math.round((s - Math.floor(s)) * 100);
  s = Math.floor(s);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const seg = s % 60;
  let texto = h > 0 ? `${h}:${pad(m)}:${pad(seg)}` : `${pad(m)}:${pad(seg)}`;
  if (decimais > 0) {
    texto += "." + String(decimais).padStart(2, "0").replace(/0$/, "");
  }
  return (negativo ? "-" : "") + texto;
}

function numeroBr(n: number): string {
  return String(Math.round(n * 100) / 100).replace(".", ",");
}

/** Texto para exibir no placar. */
export function formatarValor(p: Pontuacao, r: Resultado): string {
  switch (p.tipo) {
    case "tempo":
      return formatarTempo(r.valor);
    case "tempo_ou_reps":
      return r.terminou ? formatarTempo(r.valor) : `${numeroBr(r.valor)} reps`;
    case "reps":
      return `${numeroBr(r.valor)} reps`;
    case "carga":
      return `${numeroBr(r.valor)} kg`;
    case "distancia":
      return `${numeroBr(r.valor)} m`;
    case "pontos":
      return `${numeroBr(r.valor)} pts`;
  }
}

/** Texto para preencher o campo de lançamento (sem unidade). */
export function valorParaCampo(p: Pontuacao, r: Resultado): string {
  if (p.tipo === "tempo" || (p.tipo === "tempo_ou_reps" && r.terminou)) {
    return formatarTempo(r.valor);
  }
  if (p.tipo === "tempo_ou_reps" || p.tipo === "reps") {
    if (p.repsPorRound && p.repsPorRound > 0 && Number.isInteger(r.valor)) {
      const rounds = Math.floor(r.valor / p.repsPorRound);
      const resto = r.valor % p.repsPorRound;
      if (rounds > 0) return `${rounds}+${resto}`;
    }
  }
  return String(r.valor).replace(".", ",");
}
