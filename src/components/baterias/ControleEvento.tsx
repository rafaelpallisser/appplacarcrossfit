"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase/client";
import type { Bateria } from "@/lib/agenda";

interface ControleEventoProps {
  campeonatoId: string;
  dataEvento: string | null;
  atrasoMin: number;
  baterias: Bateria[];
  aoMudar: () => Promise<void>;
}

type Estado = "" | "salvando" | "salvo" | "erro";

export default function ControleEvento({ campeonatoId, dataEvento, atrasoMin, baterias, aoMudar }: ControleEventoProps) {
  const [dataDraft, setDataDraft] = useState(dataEvento ?? "");
  const [atrasoDraft, setAtrasoDraft] = useState(String(atrasoMin));
  const [estadoForm, setEstadoForm] = useState<Estado>("");
  const [erroForm, setErroForm] = useState("");
  const [estadoIniciar, setEstadoIniciar] = useState<Estado>("");
  const [erroIniciar, setErroIniciar] = useState("");

  async function salvarEvento() {
    setEstadoForm("salvando");
    const { error } = await supabase()
      .from("campeonato")
      .update({ data_evento: dataDraft || null, atraso_min: Math.max(0, Number(atrasoDraft) || 0) })
      .eq("id", campeonatoId);
    if (error) {
      setErroForm(error.message);
      setEstadoForm("erro");
      return;
    }
    await aoMudar();
    setEstadoForm("salvo");
  }

  function aoSubmeter(e: React.FormEvent) {
    e.preventDefault();
    salvarEvento();
  }

  const proxima = baterias
    .filter((b) => b.status === "agendada")
    .sort((a, b) => a.numero - b.numero)[0];
  const atual = baterias.find((b) => b.status === "em_andamento");

  // Três estados possíveis:
  // (a) nada em andamento e nada agendado -> evento encerrado, botão desabilitado;
  // (b) uma bateria em andamento e há próxima agendada -> fluxo normal (concluir atual + iniciar próxima);
  // (c) uma bateria em andamento e NÃO há próxima agendada -> é a última bateria do evento;
  //     o clique deve apenas concluí-la, sem tentar iniciar nada.
  const nadaParaFazer = !atual && !proxima;

  async function iniciarProxima() {
    if (nadaParaFazer) return;
    setEstadoIniciar("salvando");
    setErroIniciar("");
    const db = supabase();
    if (atual) {
      const { error } = await db.from("baterias").update({ status: "concluida" }).eq("id", atual.id);
      if (error) {
        setErroIniciar(error.message);
        setEstadoIniciar("erro");
        return;
      }
    }
    if (proxima) {
      const { error } = await db.from("baterias").update({ status: "em_andamento" }).eq("id", proxima.id);
      if (error) {
        setErroIniciar(error.message);
        setEstadoIniciar("erro");
        return;
      }
    }
    await aoMudar();
    setEstadoIniciar("");
  }

  return (
    <>
      <form className="painel" onSubmit={aoSubmeter}>
        <h2>Data e atraso do evento</h2>
        <div className="linha">
          <div className="campo" style={{ minWidth: 180 }}>
            <label htmlFor="data-evento">Data do evento</label>
            <input
              id="data-evento"
              type="date"
              value={dataDraft}
              onChange={(e) => { setDataDraft(e.target.value); setEstadoForm(""); }}
              onBlur={() => { if (dataDraft !== (dataEvento ?? "")) salvarEvento(); }}
            />
          </div>
          <div className="campo" style={{ minWidth: 140 }}>
            <label htmlFor="atraso-min">Atraso (min)</label>
            <input
              id="atraso-min"
              type="number"
              min={0}
              value={atrasoDraft}
              onChange={(e) => { setAtrasoDraft(e.target.value); setEstadoForm(""); }}
              onBlur={() => { if (atrasoDraft !== String(atrasoMin)) salvarEvento(); }}
            />
          </div>
          <button className="btn" type="submit" disabled={estadoForm === "salvando"}>Salvar</button>
        </div>
        {estadoForm === "salvo" && <div className="msg ok" role="status">Dados atualizados.</div>}
        {estadoForm === "erro" && <div className="msg erro" role="alert">Não foi possível salvar: {erroForm}</div>}
      </form>

      <div className="painel">
        <h2>Controle da agenda</h2>
        {atual && <p className="pequeno">Bateria em andamento: #{atual.numero} — {atual.provaNome} ({atual.divisao})</p>}
        {proxima && <p className="pequeno">Próxima bateria: #{proxima.numero} — {proxima.provaNome} ({proxima.divisao})</p>}
        {nadaParaFazer && <p className="pequeno">Todas as baterias foram concluídas.</p>}
        <div className="linha">
          <button
            type="button"
            className="btn"
            style={{ fontSize: "1.3rem", padding: "14px 28px" }}
            disabled={nadaParaFazer || estadoIniciar === "salvando"}
            onClick={iniciarProxima}
          >
            {proxima ? "Iniciar próxima bateria" : "Concluir última bateria"}
          </button>
        </div>
        {estadoIniciar === "erro" && <div className="msg erro" role="alert">Não foi possível atualizar: {erroIniciar}</div>}
      </div>
    </>
  );
}
