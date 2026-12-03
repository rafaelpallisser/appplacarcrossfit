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

  const [estadoLogo, setEstadoLogo] = useState<"" | "enviando" | "salvo" | "erro">("");
  const [erroLogo, setErroLogo] = useState("");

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

  const TIPOS_LOGO_ACEITOS = ["image/png", "image/jpeg", "image/webp"];
  const TAMANHO_MAX_LOGO = 3 * 1024 * 1024;

  async function enviarLogo(e: React.ChangeEvent<HTMLInputElement>) {
    const arquivo = e.target.files?.[0];
    e.target.value = "";
    if (!arquivo || !dados.campeonatoId) return;
    if (!TIPOS_LOGO_ACEITOS.includes(arquivo.type)) {
      setErroLogo("Use um arquivo PNG, JPG ou WEBP.");
      setEstadoLogo("erro");
      return;
    }
    if (arquivo.size > TAMANHO_MAX_LOGO) {
      setErroLogo("A imagem deve ter até 3 MB.");
      setEstadoLogo("erro");
      return;
    }
    setEstadoLogo("enviando");
    setErroLogo("");
    try {
      const db = supabase();
      const { error: erroUpload } = await db.storage
        .from("logos")
        .upload("campeonato-logo", arquivo, { upsert: true, contentType: arquivo.type });
      if (erroUpload) throw erroUpload;
      const { data } = db.storage.from("logos").getPublicUrl("campeonato-logo");
      const logoUrl = `${data.publicUrl}?v=${Date.now()}`;
      const { error: erroSalvar } = await db.from("campeonato").update({ logo_url: logoUrl }).eq("id", dados.campeonatoId);
      if (erroSalvar) throw erroSalvar;
      await recarregar();
      setEstadoLogo("salvo");
    } catch (err) {
      setErroLogo(`Não foi possível enviar: ${(err as { message?: string }).message ?? "erro"}`);
      setEstadoLogo("erro");
    }
  }

  async function removerLogo() {
    if (!dados.campeonatoId) return;
    setEstadoLogo("enviando");
    setErroLogo("");
    try {
      const db = supabase();
      await db.storage.from("logos").remove(["campeonato-logo"]);
      const { error } = await db.from("campeonato").update({ logo_url: null }).eq("id", dados.campeonatoId);
      if (error) throw error;
      await recarregar();
      setEstadoLogo("");
    } catch (err) {
      setErroLogo(`Não foi possível remover: ${(err as { message?: string }).message ?? "erro"}`);
      setEstadoLogo("erro");
    }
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

      <div className="painel">
        <h2>Logo da box</h2>
        <div className="linha" style={{ alignItems: "center" }}>
          {dados.logoUrl ? (
            <img
              src={dados.logoUrl}
              alt="Logo atual"
              style={{ height: 64, width: 64, objectFit: "contain", background: "var(--painel-2)", border: "1px solid var(--linha)" }}
            />
          ) : (
            <span className="mudo pequeno">Nenhuma logo enviada ainda.</span>
          )}
          <div className="campo espaco" style={{ minWidth: 220 }}>
            <label htmlFor="logo-upload">Enviar nova logo (PNG, JPG ou WEBP, até 3 MB)</label>
            <input
              id="logo-upload"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={enviarLogo}
              disabled={estadoLogo === "enviando" || !dados.campeonatoId}
            />
          </div>
          {dados.logoUrl && (
            <button type="button" className="btn perigo mini" onClick={removerLogo} disabled={estadoLogo === "enviando"}>
              Remover
            </button>
          )}
        </div>
        <p className="mudo pequeno" style={{ margin: 0 }}>
          Aparece no topo do app (área dos organizadores e placar público) e na imagem de resultado que os atletas
          podem baixar em &quot;Meu horário&quot;.
        </p>
        {estadoLogo === "enviando" && <div className="msg" role="status">Enviando…</div>}
        {estadoLogo === "salvo" && <div className="msg ok" role="status">Logo atualizada.</div>}
        {estadoLogo === "erro" && <div className="msg erro" role="alert">{erroLogo}</div>}
      </div>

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
