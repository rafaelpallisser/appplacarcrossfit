"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { deResposta, type RespostaAgenda } from "@/lib/agenda/wire";
import { formatarHorario, horarioReal, proximasBaterias, type Bateria, type DadosAgenda, type RaiaOcupada } from "@/lib/agenda";

const INTERVALO_MS = 10_000;

function horarioDaBateria(bateria: Bateria, dataEvento: string | null, atrasoMin: number): string {
  const { inicio } = horarioReal(bateria, dataEvento, atrasoMin);
  return formatarHorario(inicio, bateria.inicio);
}

function Raias({ raias, provaIdPadrao }: { raias: RaiaOcupada[]; provaIdPadrao: string }) {
  if (raias.length === 0) return null;
  return (
    <div className="agenda-raias">
      {raias
        .slice()
        .sort((a, b) => a.raia - b.raia)
        .map((r) => (
          <span key={r.raia} className="chip">
            {r.raia}: {r.nome}
            {r.provaId && r.provaId !== provaIdPadrao ? ` (${r.provaNome})` : ""}
          </span>
        ))}
    </div>
  );
}

function CabecalhoBateria({ bateria }: { bateria: Bateria }) {
  return (
    <div className="agenda-cabecalho">
      <span className="chip amarelo">
        {bateria.provaNome} · #{bateria.numero}
      </span>
      <span className="mudo pequeno">{bateria.divisao}</span>
    </div>
  );
}

export default function AgendaAgora() {
  const [dados, setDados] = useState<DadosAgenda | null>(null);
  const busca = useRef<AbortController | null>(null);

  const carregar = useCallback(async () => {
    busca.current?.abort();
    const ctrl = new AbortController();
    busca.current = ctrl;
    try {
      const r = await fetch("/api/agenda", { signal: ctrl.signal });
      const json = await r.json();
      if (!r.ok) throw new Error(json.erro ?? "Falha ao carregar a agenda");
      setDados(deResposta(json as RespostaAgenda));
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      // Bloco secundário: em falha, mantém silenciosamente o último estado conhecido.
    }
  }, []);

  useEffect(() => {
    carregar();
    const id = setInterval(() => {
      if (document.visibilityState === "visible") carregar();
    }, INTERVALO_MS);
    const aoVoltar = () => {
      if (document.visibilityState === "visible") carregar();
    };
    document.addEventListener("visibilitychange", aoVoltar);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", aoVoltar);
      busca.current?.abort();
    };
  }, [carregar]);

  if (dados === null || dados.baterias.length === 0) return null;

  const { baterias, dataEvento, atrasoMin } = dados;
  const agora = baterias.find((b) => b.status === "em_andamento");
  const todasConcluidas = baterias.every((b) => b.status === "concluida");
  const proximas = proximasBaterias(baterias, 3);

  return (
    <section className="painel agenda-agora">
      <div className="agenda-bloco">
        <h2>Agora</h2>
        {agora ? (
          <div className="agenda-bateria">
            <CabecalhoBateria bateria={agora} />
            <Raias raias={agora.raias} provaIdPadrao={agora.provaId} />
          </div>
        ) : (
          <div className="mudo pequeno">Nenhuma bateria em andamento</div>
        )}
      </div>
      <div className="agenda-bloco">
        <h2>Próximas</h2>
        {todasConcluidas ? (
          <div className="mudo pequeno">Todas as baterias foram concluídas</div>
        ) : proximas.length === 0 ? (
          <div className="mudo pequeno">Nenhuma bateria agendada</div>
        ) : (
          <div className="agenda-lista">
            {proximas.map((b) => (
              <div key={b.id} className="agenda-bateria">
                <CabecalhoBateria bateria={b} />
                <span className="chip">{horarioDaBateria(b, dataEvento, atrasoMin)}</span>
                <Raias raias={b.raias} provaIdPadrao={b.provaId} />
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
