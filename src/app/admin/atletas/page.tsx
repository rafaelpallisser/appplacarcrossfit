"use client";

import { useMemo, useState } from "react";
import { useAdmin } from "@/components/AdminProvider";
import { supabase } from "@/lib/supabase/client";
import { lerLista, type LinhaLista as Linha } from "@/lib/lerLista";
import { calcularPlacar, type Atleta } from "@/lib/ranking";

const chave = (a: Linha) => `${a.nome.toLowerCase()}|${a.divisao.toLowerCase()}`;

export default function Atletas() {
  const { dados, recarregar } = useAdmin();
  const [mostrarImportar, setMostrarImportar] = useState(false);
  const [novoNome, setNovoNome] = useState("");
  const [novaCategoria, setNovaCategoria] = useState("");
  const [msgAdicionar, setMsgAdicionar] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const [adicionando, setAdicionando] = useState(false);
  const [texto, setTexto] = useState("");
  const [busca, setBusca] = useState("");
  const [filtroDiv, setFiltroDiv] = useState("");
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [editNome, setEditNome] = useState("");
  const [editDiv, setEditDiv] = useState("");
  const [editDesempate, setEditDesempate] = useState("");
  const [confirmando, setConfirmando] = useState<string | null>(null);

  const atletasEmpatados = useMemo(() => {
    const placar = calcularPlacar(dados);
    const ids = new Set<string>();
    for (const divisao of placar.divisoes) {
      for (const linha of divisao.linhas) {
        if (linha.empate) ids.add(linha.atletaId);
      }
    }
    return ids;
  }, [dados]);

  const existentes = useMemo(() => new Set(dados.atletas.map(chave)), [dados.atletas]);
  const lidas = useMemo(() => lerLista(texto), [texto]);
  const novas = useMemo(() => {
    const vistos = new Set(existentes);
    return lidas.filter((l) => {
      const k = chave(l);
      if (vistos.has(k)) return false;
      vistos.add(k);
      return true;
    });
  }, [lidas, existentes]);
  const divisoes = useMemo(
    () => [...new Set(dados.atletas.map((a) => a.divisao.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR")),
    [dados.atletas],
  );
  const resultadosPorAtleta = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of dados.resultados) m.set(r.atletaId, (m.get(r.atletaId) ?? 0) + 1);
    return m;
  }, [dados.resultados]);

  const filtrados = dados.atletas
    .filter((a) => (filtroDiv ? a.divisao.trim() === filtroDiv : true))
    .filter((a) => a.nome.toLowerCase().includes(busca.trim().toLowerCase()))
    .sort((a, b) => a.divisao.localeCompare(b.divisao, "pt-BR") || a.nome.localeCompare(b.nome, "pt-BR"));

  async function adicionarAtleta(e: React.FormEvent) {
    e.preventDefault();
    if (!dados.campeonatoId || !novoNome.trim()) return;
    setAdicionando(true);
    setMsgAdicionar(null);
    try {
      const { error } = await supabase()
        .from("atletas")
        .insert({ campeonato_id: dados.campeonatoId, nome: novoNome.trim(), divisao: novaCategoria.trim() });
      if (error) throw error;
      setMsgAdicionar({ tipo: "ok", texto: `${novoNome.trim()} adicionado(a).` });
      setNovoNome("");
      setNovaCategoria("");
      await recarregar();
    } catch (e) {
      setMsgAdicionar({ tipo: "erro", texto: `Não foi possível adicionar: ${(e as { message?: string }).message ?? "erro"}` });
    } finally {
      setAdicionando(false);
    }
  }

  async function importar() {
    if (!dados.campeonatoId || novas.length === 0) return;
    setOcupado(true);
    setMsg(null);
    try {
      const db = supabase();
      for (let i = 0; i < novas.length; i += 200) {
        const lote = novas.slice(i, i + 200).map((n) => ({ campeonato_id: dados.campeonatoId, nome: n.nome, divisao: n.divisao }));
        const { error } = await db.from("atletas").insert(lote);
        if (error) throw error;
      }
      const ignoradas = lidas.length - novas.length;
      setMsg({
        tipo: "ok",
        texto: `${novas.length} atleta${novas.length === 1 ? "" : "s"} importado${novas.length === 1 ? "" : "s"}.${ignoradas > 0 ? ` ${ignoradas} repetido${ignoradas === 1 ? "" : "s"} ignorado${ignoradas === 1 ? "" : "s"}.` : ""}`,
      });
      setTexto("");
      await recarregar();
    } catch (e) {
      setMsg({ tipo: "erro", texto: `Não foi possível importar: ${(e as { message?: string }).message ?? "erro"}` });
    } finally {
      setOcupado(false);
    }
  }

  function iniciarEdicao(a: Atleta) {
    setEditId(a.id);
    setEditNome(a.nome);
    setEditDiv(a.divisao);
    setEditDesempate(a.ordemDesempateManual != null ? String(a.ordemDesempateManual) : "");
    setConfirmando(null);
  }

  async function salvarEdicao(id: string) {
    if (!editNome.trim()) return setMsg({ tipo: "erro", texto: "O nome não pode ficar vazio." });
    const desempate = editDesempate.trim() === "" ? null : Number(editDesempate.trim());
    if (desempate !== null && !Number.isFinite(desempate)) {
      return setMsg({ tipo: "erro", texto: "O desempate manual precisa ser um número." });
    }
    setOcupado(true);
    setMsg(null);
    const { error } = await supabase()
      .from("atletas")
      .update({ nome: editNome.trim(), divisao: editDiv.trim(), ordem_desempate_manual: desempate })
      .eq("id", id);
    setOcupado(false);
    if (error) return setMsg({ tipo: "erro", texto: `Não foi possível salvar: ${error.message}` });
    setEditId(null);
    await recarregar();
  }

  async function excluir(id: string) {
    setOcupado(true);
    setMsg(null);
    const { error } = await supabase().from("atletas").delete().eq("id", id);
    setOcupado(false);
    if (error) return setMsg({ tipo: "erro", texto: `Não foi possível excluir: ${error.message}` });
    setConfirmando(null);
    await recarregar();
  }

  if (!dados.campeonatoId) {
    return <div className="msg erro">Nenhum campeonato no banco. Rode o script supabase/schema.sql.</div>;
  }

  return (
    <>
      <h2>Atletas</h2>
      <form className="painel" onSubmit={adicionarAtleta}>
        <h3>Adicionar atleta</h3>
        <div className="linha">
          <div className="campo espaco" style={{ minWidth: 200 }}>
            <label htmlFor="novo-nome">Nome</label>
            <input id="novo-nome" value={novoNome} onChange={(e) => setNovoNome(e.target.value)} maxLength={80} />
          </div>
          <div className="campo" style={{ minWidth: 200 }}>
            <label htmlFor="nova-categoria">Categoria</label>
            <input
              id="nova-categoria"
              list="lista-divisoes"
              value={novaCategoria}
              onChange={(e) => setNovaCategoria(e.target.value)}
              maxLength={60}
            />
          </div>
          <button className="btn" type="submit" disabled={adicionando || !novoNome.trim()}>Adicionar</button>
        </div>
        {msgAdicionar && <div className={`msg ${msgAdicionar.tipo}`} role={msgAdicionar.tipo === "erro" ? "alert" : "status"}>{msgAdicionar.texto}</div>}
      </form>

      <div className="linha">
        <button type="button" className="btn sec mini" onClick={() => setMostrarImportar((v) => !v)}>
          {mostrarImportar ? "Ocultar importação em lista" : "Importar lista"}
        </button>
      </div>

      {mostrarImportar && (
        <section className="painel sem-borda">
          <h3>Importar lista</h3>
          <p className="mudo pequeno" style={{ margin: 0 }}>
            Uma linha por atleta, no formato <b>Nome; Categoria</b> (ex.: <i>João Silva; Amador Masculino</i>). Dá para colar direto de uma planilha com duas colunas.
          </p>
          <div className="campo">
            <label htmlFor="lista">Lista de atletas</label>
            <textarea id="lista" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={"João Silva; Amador Masculino\nMaria Souza; Amador Feminino"} />
          </div>
          <div className="linha">
            <button type="button" className="btn" onClick={importar} disabled={ocupado || novas.length === 0}>
              {novas.length === 0 ? "Importar" : `Importar ${novas.length} atleta${novas.length === 1 ? "" : "s"}`}
            </button>
            {lidas.length > novas.length && (
              <span className="mudo pequeno">{lidas.length - novas.length} linha(s) já cadastrada(s) ou repetida(s) serão ignoradas.</span>
            )}
            {lidas.some((l) => !l.divisao) && <span className="pequeno" style={{ color: "var(--amarelo)" }}>Linhas sem categoria vão para “Sem categoria”.</span>}
          </div>
          {msg && <div className={`msg ${msg.tipo}`} role={msg.tipo === "erro" ? "alert" : "status"}>{msg.texto}</div>}
        </section>
      )}

      <section className="painel sem-borda">
        <div className="linha">
          <h3 className="espaco">Cadastrados ({filtrados.length}{filtrados.length !== dados.atletas.length ? ` de ${dados.atletas.length}` : ""})</h3>
          <div className="campo" style={{ minWidth: 180 }}>
            <label htmlFor="f-div">Categoria</label>
            <select id="f-div" value={filtroDiv} onChange={(e) => setFiltroDiv(e.target.value)}>
              <option value="">Todas</option>
              {divisoes.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
          <div className="campo" style={{ minWidth: 180 }}>
            <label htmlFor="f-busca">Buscar nome</label>
            <input id="f-busca" value={busca} onChange={(e) => setBusca(e.target.value)} />
          </div>
        </div>
        {dados.atletas.length === 0 ? (
          <div className="msg">Nenhum atleta cadastrado ainda.</div>
        ) : (
          <>
          <p className="mudo pequeno" style={{ margin: "0 0 8px" }}>
            &quot;Desempate&quot; é opcional e só é usado como último critério, quando dois ou mais atletas empatam em
            tudo o mais — quem tiver o menor número fica na frente dentro do grupo empatado.
          </p>
          <div className="tabela-rolagem">
            <table className="tabela-simples">
              <thead>
                <tr><th>Nome</th><th>Categoria</th><th>Desempate</th><th style={{ width: 1 }} /></tr>
              </thead>
              <tbody>
                {filtrados.map((a) =>
                  editId === a.id ? (
                    <tr key={a.id}>
                      <td><input aria-label="Nome" value={editNome} onChange={(e) => setEditNome(e.target.value)} /></td>
                      <td><input aria-label="Categoria" list="lista-divisoes" value={editDiv} onChange={(e) => setEditDiv(e.target.value)} /></td>
                      <td>
                        <input
                          aria-label="Desempate"
                          type="number"
                          style={{ width: 70 }}
                          value={editDesempate}
                          onChange={(e) => setEditDesempate(e.target.value)}
                        />
                      </td>
                      <td>
                        <div className="linha" style={{ flexWrap: "nowrap" }}>
                          <button type="button" className="btn mini" disabled={ocupado} onClick={() => salvarEdicao(a.id)}>Salvar</button>
                          <button type="button" className="btn sec mini" onClick={() => setEditId(null)}>Cancelar</button>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    <tr key={a.id}>
                      <td>
                        {a.nome}
                        {atletasEmpatados.has(a.id) && (
                          <span className="chip" style={{ marginLeft: 6, color: "var(--amarelo)" }} title="Posição empatada com outro(s) atleta(s) — preencha o Desempate para resolver.">
                            Empate
                          </span>
                        )}
                      </td>
                      <td>{a.divisao || <span className="mudo">Sem categoria</span>}</td>
                      <td>{a.ordemDesempateManual ?? <span className="mudo">—</span>}</td>
                      <td>
                        {confirmando === a.id ? (
                          <div className="linha" style={{ flexWrap: "nowrap" }}>
                            <span className="pequeno" style={{ color: "var(--erro)", whiteSpace: "nowrap" }}>
                              Apagar{(resultadosPorAtleta.get(a.id) ?? 0) > 0 ? ` e ${resultadosPorAtleta.get(a.id)} resultado(s)` : ""}?
                            </span>
                            <button type="button" className="btn perigo mini" disabled={ocupado} onClick={() => excluir(a.id)}>Sim</button>
                            <button type="button" className="btn sec mini" onClick={() => setConfirmando(null)}>Não</button>
                          </div>
                        ) : (
                          <div className="linha" style={{ flexWrap: "nowrap" }}>
                            <button type="button" className="btn sec mini" onClick={() => iniciarEdicao(a)}>Editar</button>
                            <button type="button" className="btn perigo mini" onClick={() => setConfirmando(a.id)}>Excluir</button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>
          </>
        )}
        <datalist id="lista-divisoes">{divisoes.map((d) => <option key={d} value={d} />)}</datalist>
      </section>
    </>
  );
}
