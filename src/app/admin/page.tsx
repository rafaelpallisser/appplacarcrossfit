"use client";

import Link from "next/link";
import { useState } from "react";
import { useAdmin } from "@/components/AdminProvider";
import { supabase } from "@/lib/supabase/client";

export default function Inicio() {
  const { dados, agenda, recarregar } = useAdmin();
  const [nome, setNome] = useState(dados.nome);
  const [estado, setEstado] = useState<"" | "salvando" | "salvo" | "erro">("");
  const [erro, setErro] = useState("");

  const [sistema, setSistema] = useState(dados.sistemaPontuacao);
  const [estadoSistema, setEstadoSistema] = useState<"" | "salvando" | "salvo" | "erro">("");
  const [erroSistema, setErroSistema] = useState("");

  const [resetAlvo, setResetAlvo] = useState<null | "resultados" | "baterias">(null);
  const [estadoReset, setEstadoReset] = useState<"" | "resetando" | "erro">("");
  const [erroReset, setErroReset] = useState("");

  async function zerarResultados() {
    setEstadoReset("resetando");
    setErroReset("");
    const { error } = await supabase().from("resultados").delete().not("id", "is", null);
    if (error) {
      setErroReset(error.message);
      setEstadoReset("erro");
      return;
    }
    await recarregar();
    setResetAlvo(null);
    setEstadoReset("");
  }

  async function zerarBaterias() {
    if (!dados.campeonatoId) return;
    setEstadoReset("resetando");
    setErroReset("");
    const { error } = await supabase()
      .from("baterias")
      .update({ status: "agendada" })
      .eq("campeonato_id", dados.campeonatoId);
    if (error) {
      setErroReset(error.message);
      setEstadoReset("erro");
      return;
    }
    await recarregar();
    setResetAlvo(null);
    setEstadoReset("");
  }

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!dados.campeonatoId || !nome.trim()) return;
    setEstado("salvando");
    const { error } = await supabase().from("campeonato").update({ nome: nome.trim() }).eq("id", dados.campeonatoId);
    if (error) {
      setErro(error.message);
      setEstado("erro");
      return;
    }
    await recarregar();
    setEstado("salvo");
  }

  async function salvarSistema(e: React.FormEvent) {
    e.preventDefault();
    if (!dados.campeonatoId) return;
    setEstadoSistema("salvando");
    const { error } = await supabase()
      .from("campeonato")
      .update({ sistema_pontuacao: sistema })
      .eq("id", dados.campeonatoId);
    if (error) {
      setErroSistema(error.message);
      setEstadoSistema("erro");
      return;
    }
    await recarregar();
    setEstadoSistema("salvo");
  }

  const divisoes = new Set(dados.atletas.map((a) => a.divisao.trim()).filter(Boolean)).size;

  const provasForaDoFormato =
    sistema === "soma_colocacoes" &&
    (dados.provas.length !== 3 || dados.provas.some((p) => p.pontuacoes.length !== 2));

  return (
    <>
      {!dados.campeonatoId && (
        <div className="msg erro" role="alert">
          Nenhum campeonato encontrado no banco. Rode o script supabase/schema.sql no Supabase (ele cria o campeonato).
        </div>
      )}
      <form className="painel" onSubmit={salvar}>
        <h2>Nome do campeonato</h2>
        <div className="linha">
          <div className="campo espaco" style={{ minWidth: 220 }}>
            <label htmlFor="nome-camp">Aparece no topo do placar</label>
            <input id="nome-camp" value={nome} onChange={(e) => { setNome(e.target.value); setEstado(""); }} maxLength={80} />
          </div>
          <button className="btn" type="submit" disabled={estado === "salvando" || !dados.campeonatoId}>Salvar</button>
        </div>
        {estado === "salvo" && <div className="msg ok" role="status">Nome atualizado.</div>}
        {estado === "erro" && <div className="msg erro" role="alert">Não foi possível salvar: {erro}</div>}
      </form>

      <form className="painel" onSubmit={salvarSistema}>
        <h2>Sistema de pontuação</h2>
        <div className="linha">
          <div className="campo espaco" style={{ minWidth: 220 }}>
            <label htmlFor="sistema-pontuacao">Como somar e desempatar</label>
            <select
              id="sistema-pontuacao"
              value={sistema}
              onChange={(e) => { setSistema(e.target.value as typeof sistema); setEstadoSistema(""); }}
            >
              <option value="tabela_b">Tabela B (padrão: 1º=100, 2º=95... maior pontos vence)</option>
              <option value="soma_colocacoes">Soma das colocações (regulamento: 1º=1pt, 2º=2pts... menor pontos vence)</option>
            </select>
          </div>
          <button className="btn" type="submit" disabled={estadoSistema === "salvando" || !dados.campeonatoId}>Salvar</button>
        </div>
        <p className="pequeno">
          No modo &quot;Soma das colocações&quot;, a ordem de cadastro importa: a 1ª prova (por ordem) é a Prova 1, a
          2ª é a Prova 2 e a 3ª é a Prova 3; dentro de cada prova, a 1ª pontuação cadastrada é a &quot;A&quot; e a 2ª
          é a &quot;B&quot;. Esses nomes não precisam aparecer no cadastro — é só a posição que conta.
        </p>
        {provasForaDoFormato && (
          <div className="msg erro" role="alert">
            Atenção: o modo &quot;Soma das colocações&quot; espera exatamente 3 provas, cada uma com 2 pontuações.
            Hoje há {dados.provas.length} prova(s) cadastrada(s){dados.provas.length > 0 && " (" +
              dados.provas.map((p) => `${p.nome}: ${p.pontuacoes.length}`).join(", ") + ")"}. Os critérios de
            desempate que dependem desse formato não serão aplicados até o cadastro ser ajustado.
          </div>
        )}
        {estadoSistema === "salvo" && <div className="msg ok" role="status">Sistema de pontuação atualizado.</div>}
        {estadoSistema === "erro" && <div className="msg erro" role="alert">Não foi possível salvar: {erroSistema}</div>}
      </form>

      <div className="grade-2">
        <div className="painel sem-borda"><span className="rotulo">Provas</span><h2>{dados.provas.length}</h2></div>
        <div className="painel sem-borda"><span className="rotulo">Atletas</span><h2>{dados.atletas.length}</h2></div>
        <div className="painel sem-borda"><span className="rotulo">Categorias</span><h2>{divisoes}</h2></div>
        <div className="painel sem-borda"><span className="rotulo">Resultados lançados</span><h2>{dados.resultados.length}</h2></div>
      </div>

      <div className="painel" style={{ borderLeftColor: "var(--erro)" }}>
        <h2>Zona de risco</h2>
        <p className="mudo pequeno" style={{ margin: 0 }}>
          Ações sem volta. Use para recomeçar após um teste, ou corrigir um lançamento feito errado em massa.
        </p>

        <div className="linha" style={{ alignItems: "center" }}>
          <span className="espaco">Zerar todos os resultados lançados ({dados.resultados.length})</span>
          {resetAlvo === "resultados" ? (
            <div className="linha" style={{ flexWrap: "nowrap" }}>
              <span className="pequeno" style={{ color: "var(--erro)", whiteSpace: "nowrap" }}>Tem certeza que quer resetar?</span>
              <button type="button" className="btn perigo mini" disabled={estadoReset === "resetando"} onClick={zerarResultados}>Sim, zerar</button>
              <button type="button" className="btn sec mini" onClick={() => setResetAlvo(null)}>Cancelar</button>
            </div>
          ) : (
            <button type="button" className="btn perigo mini" onClick={() => setResetAlvo("resultados")}>Zerar resultados</button>
          )}
        </div>

        <div className="linha" style={{ alignItems: "center" }}>
          <span className="espaco">Resetar todas as baterias para &quot;Agendada&quot; ({agenda.baterias.length})</span>
          {resetAlvo === "baterias" ? (
            <div className="linha" style={{ flexWrap: "nowrap" }}>
              <span className="pequeno" style={{ color: "var(--erro)", whiteSpace: "nowrap" }}>Tem certeza que quer resetar?</span>
              <button type="button" className="btn perigo mini" disabled={estadoReset === "resetando"} onClick={zerarBaterias}>Sim, resetar</button>
              <button type="button" className="btn sec mini" onClick={() => setResetAlvo(null)}>Cancelar</button>
            </div>
          ) : (
            <button type="button" className="btn perigo mini" onClick={() => setResetAlvo("baterias")}>Resetar baterias</button>
          )}
        </div>

        {estadoReset === "erro" && <div className="msg erro" role="alert">Não foi possível resetar: {erroReset}</div>}
      </div>

      <div className="painel">
        <h2>Como usar</h2>
        <ol style={{ margin: 0, paddingLeft: "1.2em", display: "flex", flexDirection: "column", gap: 6 }}>
          <li><Link href="/admin/provas">Provas</Link>: cadastre cada prova e suas pontuações (tempo, reps, carga, tempo ou reps...).</li>
          <li><Link href="/admin/atletas">Atletas</Link>: cole a lista de inscritos no formato <b>Nome; Categoria</b>.</li>
          <li><Link href="/admin/lancar">Lançar</Link>: escolha a prova e a categoria e digite os resultados. O placar público atualiza a cada 10 segundos.</li>
        </ol>
      </div>
    </>
  );
}
