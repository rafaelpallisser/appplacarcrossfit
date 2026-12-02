"use client";

import { useState } from "react";
import { useAdmin } from "@/components/AdminProvider";
import ImportarCsv from "@/components/baterias/ImportarCsv";
import ListaBaterias from "@/components/baterias/ListaBaterias";
import ControleEvento from "@/components/baterias/ControleEvento";
import GerarProva3 from "@/components/baterias/GerarProva3";

type Aba = "importar" | "baterias" | "controle" | "prova3";

const ABAS: { id: Aba; rotulo: string }[] = [
  { id: "importar", rotulo: "Adicionar" },
  { id: "baterias", rotulo: "Baterias" },
  { id: "controle", rotulo: "Controle" },
  { id: "prova3", rotulo: "Prova 3" },
];

export default function Baterias() {
  const { dados, agenda, recarregar } = useAdmin();
  const [aba, setAba] = useState<Aba>("importar");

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

      {aba === "importar" && (
        <ImportarCsv campeonatoId={dados.campeonatoId} atletas={dados.atletas} provas={dados.provas} aoImportar={recarregar} />
      )}
      {aba === "baterias" && (
        <ListaBaterias provas={dados.provas} atletas={dados.atletas} baterias={agenda.baterias} aoMudar={recarregar} />
      )}
      {aba === "controle" && (
        <ControleEvento
          campeonatoId={dados.campeonatoId}
          dataEvento={agenda.dataEvento}
          atrasoMin={agenda.atrasoMin}
          baterias={agenda.baterias}
          aoMudar={recarregar}
        />
      )}
      {aba === "prova3" && <GerarProva3 dados={dados} agenda={agenda} aoMudar={recarregar} />}
    </>
  );
}
