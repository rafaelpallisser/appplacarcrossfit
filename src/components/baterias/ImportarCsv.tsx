"use client";

import { useMemo, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import { parseCsvBaterias, type BateriaImportada } from "@/lib/agenda";
import type { Atleta, Prova } from "@/lib/ranking";

interface ImportarCsvProps {
  campeonatoId: string;
  atletas: Atleta[];
  provas: Prova[];
  aoImportar: () => Promise<void>;
}

function rotuloRaia(linha: BateriaImportada, raia: BateriaImportada["raias"][number]): string {
  if (raia.atletaId === null) return `Raia ${raia.raia}: ${raia.nomeAtleta} (não encontrado)`;
  const repetido = linha.raias.filter((r) => r.atletaId === raia.atletaId).length > 1;
  return `Raia ${raia.raia}: ${raia.nomeAtleta}${repetido ? " (repetido)" : ""}`;
}

export default function ImportarCsv({ campeonatoId, atletas, provas, aoImportar }: ImportarCsvProps) {
  const [mostrarCsv, setMostrarCsv] = useState(false);
  const [novaProvaId, setNovaProvaId] = useState("");
  const [novoNumero, setNovoNumero] = useState("");
  const [novaCategoria, setNovaCategoria] = useState("");
  const [novoAquecimento, setNovoAquecimento] = useState("");
  const [novoInicio, setNovoInicio] = useState("");
  const [msgAdicionar, setMsgAdicionar] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const [adicionando, setAdicionando] = useState(false);
  const [texto, setTexto] = useState("");
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [confirmando, setConfirmando] = useState(false);

  const categorias = useMemo(
    () => [...new Set(atletas.map((a) => a.divisao.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR")),
    [atletas],
  );

  const linhas = useMemo(() => parseCsvBaterias(texto, atletas, provas), [texto, atletas, provas]);
  const temErro = linhas.some((l) => l.erros.length > 0);
  const podeImportar = linhas.length > 0 && !temErro;

  const erros = useMemo(
    () => linhas.flatMap((l) => l.erros.map((e) => `Prova ${l.provaNumero} / Bateria ${l.numero}: ${e}`)),
    [linhas],
  );

  async function adicionarBateria(e: React.FormEvent) {
    e.preventDefault();
    const numero = Number(novoNumero);
    if (!novaProvaId || !Number.isInteger(numero) || !novaCategoria.trim() || !novoAquecimento || !novoInicio) return;
    setAdicionando(true);
    setMsgAdicionar(null);
    try {
      const { error } = await supabase().from("baterias").insert({
        campeonato_id: campeonatoId,
        prova_id: novaProvaId,
        numero,
        divisao: novaCategoria.trim(),
        aquecimento: novoAquecimento,
        inicio: novoInicio,
      });
      if (error) throw error;
      setMsgAdicionar({ tipo: "ok", texto: `Bateria ${numero} adicionada.` });
      setNovoNumero("");
      setNovaCategoria("");
      setNovoAquecimento("");
      setNovoInicio("");
      await aoImportar();
    } catch (e) {
      setMsgAdicionar({ tipo: "erro", texto: `Não foi possível adicionar: ${(e as { message?: string }).message ?? "erro"}` });
    } finally {
      setAdicionando(false);
    }
  }

  async function confirmar() {
    if (!podeImportar) return;
    setOcupado(true);
    setMsg(null);
    try {
      const db = supabase();

      const { error: erroDelete } = await db.from("baterias").delete().eq("campeonato_id", campeonatoId);
      if (erroDelete) throw erroDelete;

      const { data: inseridas, error: erroInsert } = await db
        .from("baterias")
        .insert(
          linhas.map((l) => ({
            campeonato_id: campeonatoId,
            prova_id: l.provaId,
            numero: l.numero,
            divisao: l.divisao,
            aquecimento: l.aquecimento,
            inicio: l.inicio,
          })),
        )
        .select("id,numero");
      if (erroInsert) throw erroInsert;

      const idPorNumero = new Map<number, string>();
      for (const b of inseridas ?? []) idPorNumero.set(b.numero, b.id);

      const linhasRaia: { bateria_id: string; raia: number; atleta_id: string }[] = [];
      for (const l of linhas) {
        const bateriaId = idPorNumero.get(l.numero);
        if (!bateriaId) continue;
        for (const r of l.raias) {
          if (r.atletaId) linhasRaia.push({ bateria_id: bateriaId, raia: r.raia, atleta_id: r.atletaId });
        }
      }

      for (let i = 0; i < linhasRaia.length; i += 200) {
        const lote = linhasRaia.slice(i, i + 200);
        const { error } = await db.from("bateria_raias").insert(lote);
        if (error) throw error;
      }

      setMsg({ tipo: "ok", texto: `${linhas.length} bateria${linhas.length === 1 ? "" : "s"} importada${linhas.length === 1 ? "" : "s"}.` });
      setTexto("");
      setConfirmando(false);
      await aoImportar();
    } catch (e) {
      setMsg({ tipo: "erro", texto: `Não foi possível importar: ${(e as { message?: string }).message ?? "erro"}` });
    } finally {
      setOcupado(false);
    }
  }

  return (
    <>
      <form className="painel" onSubmit={adicionarBateria}>
        <h3>Adicionar bateria</h3>
        <div className="linha">
          <div className="campo" style={{ minWidth: 200 }}>
            <label htmlFor="nova-prova">Prova</label>
            <select id="nova-prova" value={novaProvaId} onChange={(e) => setNovaProvaId(e.target.value)}>
              <option value="">Selecione</option>
              {provas.map((p, i) => (
                <option key={p.id} value={p.id}>{i + 1}. {p.nome}</option>
              ))}
            </select>
          </div>
          <div className="campo" style={{ minWidth: 100 }}>
            <label htmlFor="novo-numero">Número</label>
            <input id="novo-numero" inputMode="numeric" value={novoNumero} onChange={(e) => setNovoNumero(e.target.value)} />
          </div>
          <div className="campo" style={{ minWidth: 180 }}>
            <label htmlFor="nova-categoria-bat">Categoria</label>
            <input
              id="nova-categoria-bat"
              list="lista-categorias-bat"
              value={novaCategoria}
              onChange={(e) => setNovaCategoria(e.target.value)}
              maxLength={60}
            />
          </div>
          <div className="campo" style={{ minWidth: 110 }}>
            <label htmlFor="novo-aquecimento">Aquecimento</label>
            <input id="novo-aquecimento" type="time" value={novoAquecimento} onChange={(e) => setNovoAquecimento(e.target.value)} />
          </div>
          <div className="campo" style={{ minWidth: 110 }}>
            <label htmlFor="novo-inicio">Início</label>
            <input id="novo-inicio" type="time" value={novoInicio} onChange={(e) => setNovoInicio(e.target.value)} />
          </div>
          <button
            className="btn"
            type="submit"
            disabled={adicionando || !novaProvaId || !novoNumero.trim() || !novaCategoria.trim() || !novoAquecimento || !novoInicio}
          >
            Adicionar
          </button>
        </div>
        {msgAdicionar && <div className={`msg ${msgAdicionar.tipo}`} role={msgAdicionar.tipo === "erro" ? "alert" : "status"}>{msgAdicionar.texto}</div>}
        <datalist id="lista-categorias-bat">{categorias.map((c) => <option key={c} value={c} />)}</datalist>
      </form>

      <div className="linha">
        <button type="button" className="btn sec mini" onClick={() => setMostrarCsv((v) => !v)}>
          {mostrarCsv ? "Ocultar importação em CSV" : "Importar CSV"}
        </button>
      </div>

      {mostrarCsv && (
        <section className="painel sem-borda">
          <h3>Importar agenda (CSV)</h3>
          <p className="mudo pequeno" style={{ margin: 0 }}>
            Uma linha por bateria, no formato <b>prova;bateria;aquecimento;inicio;categoria;raia1;raia2;raia3;raia4</b>. A importação substitui toda a agenda atual deste campeonato.
          </p>
          <div className="campo">
            <label htmlFor="csv-baterias">Agenda em CSV</label>
            <textarea
              id="csv-baterias"
              value={texto}
              onChange={(e) => {
                setTexto(e.target.value);
                setConfirmando(false);
              }}
              placeholder={"1;1;09:00;09:10;Amador Masculino;João Silva;Pedro Alves;;\n1;2;09:10;09:20;Amador Masculino;Maria Souza;;;"}
            />
          </div>

          {linhas.length > 0 && (
            <div className="tabela-rolagem">
              <table className="tabela-simples">
                <thead>
                  <tr>
                    <th>Bateria</th>
                    <th>Prova</th>
                    <th>Categoria</th>
                    <th>Aquecimento / Início</th>
                    <th>Raias</th>
                  </tr>
                </thead>
                <tbody>
                  {linhas.map((l, i) => (
                    <tr key={i}>
                      <td>{l.numero}</td>
                      <td>{`Prova ${l.provaNumero} → ${l.provaNome ?? "não encontrada"}`}</td>
                      <td>{l.divisao}</td>
                      <td>{`${l.aquecimento} / ${l.inicio}`}</td>
                      <td>
                        {l.raias.length === 0
                          ? <span className="mudo">Sem raias</span>
                          : l.raias.map((r) => <div key={r.raia}>{rotuloRaia(l, r)}</div>)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {erros.length > 0 && (
            <div className="msg erro" role="alert">
              {erros.map((e, i) => <div key={i}>{e}</div>)}
            </div>
          )}

          {confirmando ? (
            <div className="linha">
              <span className="pequeno" style={{ color: "var(--erro)" }}>
                Isso substitui toda a agenda de baterias já importada para este campeonato. Confirmar?
              </span>
              <button type="button" className="btn perigo mini" disabled={ocupado} onClick={confirmar}>Sim, importar</button>
              <button type="button" className="btn sec mini" disabled={ocupado} onClick={() => setConfirmando(false)}>Não</button>
            </div>
          ) : (
            <div className="linha">
              <button type="button" className="btn" disabled={ocupado || !podeImportar} onClick={() => setConfirmando(true)}>
                Confirmar importação
              </button>
            </div>
          )}

          {msg && <div className={`msg ${msg.tipo}`} role={msg.tipo === "erro" ? "alert" : "status"}>{msg.texto}</div>}
        </section>
      )}
    </>
  );
}
