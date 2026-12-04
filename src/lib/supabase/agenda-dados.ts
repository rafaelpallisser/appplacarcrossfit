import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizarHora, type Bateria, type DadosAgenda, type RaiaOcupada, type StatusBateria } from "@/lib/agenda";
import { lerTudo, type DadosCampeonato } from "./dados";

/* Linhas como vêm do banco */
interface BateriaRow {
  id: string;
  campeonato_id: string;
  prova_id: string;
  numero: number;
  divisao: string;
  aquecimento: string;
  inicio: string;
  status: StatusBateria;
}
interface BateriaRaiaRow {
  id: string;
  bateria_id: string;
  raia: number;
  atleta_id: string;
  prova_id: string | null;
}
interface CampeonatoRow {
  data_evento: string | null;
  atraso_min: number;
}

export async function carregarAgenda(db: SupabaseClient, campeonato: DadosCampeonato): Promise<DadosAgenda> {
  if (campeonato.campeonatoId === null) {
    return { dataEvento: null, atrasoMin: 0, baterias: [] };
  }

  const { data: camp, error: erroCamp } = await db
    .from("campeonato")
    .select("data_evento,atraso_min")
    .eq("id", campeonato.campeonatoId)
    .maybeSingle<CampeonatoRow>();
  if (erroCamp) throw new Error(erroCamp.message);

  const [bateriasRows, raiasRows] = await Promise.all([
    lerTudo<BateriaRow>((a, b) =>
      db
        .from("baterias")
        .select("id,campeonato_id,prova_id,numero,divisao,aquecimento,inicio,status")
        .order("id")
        .range(a, b),
    ),
    lerTudo<BateriaRaiaRow>((a, b) =>
      db.from("bateria_raias").select("id,bateria_id,raia,atleta_id,prova_id").order("id").range(a, b),
    ),
  ]);

  const nomeProva = new Map(campeonato.provas.map((p) => [p.id, p.nome]));
  const nomeAtleta = new Map(campeonato.atletas.map((a) => [a.id, a.nome]));

  const baterias: Bateria[] = bateriasRows.map((b) => ({
    id: b.id,
    campeonatoId: b.campeonato_id,
    provaId: b.prova_id,
    provaNome: nomeProva.get(b.prova_id) ?? "",
    numero: b.numero,
    divisao: b.divisao,
    aquecimento: normalizarHora(b.aquecimento),
    inicio: normalizarHora(b.inicio),
    status: b.status,
    raias: raiasRows
      .filter((r) => r.bateria_id === b.id)
      .map((r): RaiaOcupada => ({
        raia: r.raia,
        atletaId: r.atleta_id,
        nome: nomeAtleta.get(r.atleta_id) ?? "",
        provaId: r.prova_id,
        provaNome: r.prova_id ? nomeProva.get(r.prova_id) ?? null : null,
      }))
      .sort((x, y) => x.raia - y.raia),
  }));

  return {
    dataEvento: camp?.data_evento ?? null,
    atrasoMin: camp?.atraso_min ?? 0,
    baterias,
  };
}
