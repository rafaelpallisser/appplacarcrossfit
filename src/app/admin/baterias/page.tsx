"use client";

import { useState } from "react";
import { useAdmin } from "@/components/AdminProvider";
import ImportarCsv from "@/components/baterias/ImportarCsv";
import ListaBaterias from "@/components/baterias/ListaBaterias";
import ControleEvento from "@/components/baterias/ControleEvento";
import GerarProva3 from "@/components/baterias/GerarProva3";

type Aba = "controle" | "baterias" | "prova3";

const ABAS: { id: Aba; rotulo: string }[] = [
  { id: "controle", rotulo: "Controle" },
  { id: "baterias", rotulo: "Baterias" },
  { id: "prova3", rotulo: "Prova 3" },
];

export default function Baterias() {
  const { dados, agenda, recarregar } = useAdmin();
  const [aba, setAba] = useState<Aba>("controle");
  const [adicionando, setAdicionando] = useState(false);

  if (!dados.campeonatoId) {
    return <div className="msg erro">Nenhum campeonato no banco. Rode o script supabase/schema.sql.</div>;
  }

  return (
    <>
      <h2>Baterias</h2>
      <div className="abas" role="tablist" aria-label="Baterias">
        {ABAS.map((a) => (
          <button
            key={a.id}
            type="button"
            role="tab"
            className="aba"
            aria-selected={aba === a.id}
            onClick={() => setAba(a.id)}
          >
            {a.rotulo}
          </button>
        ))}
      </div>

      {aba === "controle" && (
        <ControleEvento
          campeonatoId={dados.campeonatoId}
          dataEvento={agenda.dataEvento}
          atrasoMin={agenda.atrasoMin}
          baterias={agenda.baterias}
          aoMudar={recarregar}
        />
      )}
      {aba === "baterias" && (
        <>
          <div className="linha">
            <span className="espaco" />
            <button type="button" className="btn sec mini" onClick={() => setAdicionando((v) => !v)}>
              {adicionando ? "Ocultar" : "+ Adicionar"}
            </button>
          </div>
          {adicionando && (
            <ImportarCsv campeonatoId={dados.campeonatoId} atletas={dados.atletas} provas={dados.provas} aoImportar={recarregar} />
          )}
          <ListaBaterias provas={dados.provas} atletas={dados.atletas} baterias={agenda.baterias} aoMudar={recarregar} />
        </>
      )}
      {aba === "prova3" && <GerarProva3 dados={dados} agenda={agenda} aoMudar={recarregar} />}
    </>
  );
}
