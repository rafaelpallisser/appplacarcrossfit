"use client";

import { useMemo, useState } from "react";
import { useAdmin } from "@/components/AdminProvider";
import { supabase } from "@/lib/supabase/client";
import { interpretarLancamento, valorParaCampo, type Pontuacao, type Resultado, type Tipo } from "@/lib/ranking";

type Estado = { tipo: "salvando" | "salvo" | "erro"; msg?: string };

const chave = (pontuacaoId: string, atletaId: string) => `${pontuacaoId}|${atletaId}`;

const DICA: Record<string, string> = {
  tempo: "mm:ss",
  tempo_ou_reps: "mm:ss ou reps",
  reps: "reps",
  carga: "kg",
  distancia: "m",
  pontos: "pts",
};

const AJUDA_TIPO: Record<Tipo, { exemplo: string; obs: string }> = {
  tempo: { exemplo: "07:30 ou 1:02:03", obs: "No celular, digite só os números — o « : » aparece sozinho." },
  tempo_ou_reps: {
    exemplo: "07:30 ou 92",
    obs: "Use o botão “Terminou”/“Reps” acima do campo para escolher o que digitar — com “Terminou”, o « : » aparece sozinho conforme você digita os números.",
  },
  reps: { exemplo: "92", obs: "Número de repetições." },
  carga: { exemplo: "102,5", obs: "Aceita vírgula. Em kg." },
  distancia: { exemplo: "102,5", obs: "Aceita vírgula. Em metros." },
  pontos: { exemplo: "102,5", obs: "Aceita vírgula." },
};

/**
 * Formata dígitos puros como mm:ss (ou h:mm:ss) enquanto o organizador digita — o teclado
 * numérico do celular não tem “:”, então os dois últimos dígitos viram sempre os segundos.
 */
function mascararTempoDigitado(bruto: string): string {
  const digitos = bruto.replace(/\D/g, "").slice(0, 6);
  if (digitos.length <= 2) return digitos;
  if (digitos.length <= 4) return `${digitos.slice(0, -2)}:${digitos.slice(-2)}`;
  return `${digitos.slice(0, -4)}:${digitos.slice(-4, -2)}:${digitos.slice(-2)}`;
}

/** Exemplo concreto de "rounds+reps" para a primeira pontuação da prova que tiver reps por round. */
function notaRepsPorRound(pontuacoes: Pontuacao[], tipo: Tipo): string | null {
  const p = pontuacoes.find((x) => x.tipo === tipo && x.repsPorRound);
  if (!p || !p.repsPorRound) return null;
  const rounds = 2;
  const resto = Math.max(1, Math.min(p.repsPorRound - 1, Math.floor(p.repsPorRound / 3)));
  const total = rounds * p.repsPorRound + resto;
  return `"${p.nome}" tem ${p.repsPorRound} reps por round: digite ${rounds}+${resto} para ${rounds} rounds completos e mais ${resto} reps (= ${total} reps no total).`;
}

export default function Lancar() {
  const { dados, recarregar } = useAdmin();
  const [provaId, setProvaId] = useState<string>("");
  const [divisao, setDivisao] = useState<string>("");
  const [rascunho, setRascunho] = useState<Record<string, string>>({});
  const [estados, setEstados] = useState<Record<string, Estado>>({});
  const [overrides, setOverrides] = useState<Record<string, Resultado | null>>({});
  const [terminouOverrides, setTerminouOverrides] = useState<Record<string, boolean>>({});
  const [desempateRascunho, setDesempateRascunho] = useState<Record<string, { ordem: string; obs: string }>>({});
  const [estadosDesempate, setEstadosDesempate] = useState<Record<string, Estado>>({});
  const [atualizando, setAtualizando] = useState(false);
  const [salvandoVisibilidade, setSalvandoVisibilidade] = useState(false);

  const divisoes = useMemo(
    () => [...new Set(dados.atletas.map((a) => a.divisao.trim() || "Sem categoria"))].sort((a, b) => a.localeCompare(b, "pt-BR")),
    [dados.atletas],
  );
  const prova = dados.provas.find((p) => p.id === provaId) ?? dados.provas[0];
  const tiposNaProva = useMemo(() => {
    if (!prova) return [];
    const vistos = new Set<Tipo>();
    const lista: Tipo[] = [];
    for (const p of prova.pontuacoes) {
      if (!vistos.has(p.tipo)) {
        vistos.add(p.tipo);
        lista.push(p.tipo);
      }
    }
    return lista;
  }, [prova]);
  const divAtual = divisoes.includes(divisao) ? divisao : (divisoes[0] ?? "");
  const atletas = dados.atletas
    .filter((a) => (a.divisao.trim() || "Sem categoria") === divAtual)
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

  const resultadoAtual = (pontuacaoId: string, atletaId: string): Resultado | null => {
    const k = chave(pontuacaoId, atletaId);
    if (k in overrides) return overrides[k];
    return dados.resultados.find((r) => r.pontuacaoId === pontuacaoId && r.atletaId === atletaId) ?? null;
  };

  /** true = campo se comporta como "tempo" (máscara mm:ss, sem precisar digitar ":"). */
  const ehModoTempo = (p: Pontuacao, atletaId: string): boolean => {
    if (p.tipo === "tempo") return true;
    if (p.tipo !== "tempo_ou_reps") return false;
    const k = chave(p.id, atletaId);
    if (k in terminouOverrides) return terminouOverrides[k];
    return resultadoAtual(p.id, atletaId)?.terminou === true;
  };

  const definirTerminou = (p: Pontuacao, atletaId: string, valor: boolean) =>
    setTerminouOverrides((s) => ({ ...s, [chave(p.id, atletaId)]: valor }));

  const marcar = (k: string, e: Estado | null) =>
    setEstados((s) => {
      const novo = { ...s };
      if (e) novo[k] = e;
      else delete novo[k];
      return novo;
    });

  const marcarDesempate = (k: string, e: Estado | null) =>
    setEstadosDesempate((s) => {
      const novo = { ...s };
      if (e) novo[k] = e;
      else delete novo[k];
      return novo;
    });

  /** Atletas da categoria/prova atual que lançaram exatamente o mesmo valor numa pontuação. */
  const empatadosPorPontuacao = useMemo(() => {
    const mapa = new Map<string, Set<string>>();
    if (!prova) return mapa;
    for (const p of prova.pontuacoes) {
      const porChave = new Map<string, string[]>();
      for (const a of atletas) {
        const r = resultadoAtual(p.id, a.id);
        if (!r) continue;
        const chaveValor = `${r.valor}|${r.terminou ?? ""}`;
        const lista = porChave.get(chaveValor) ?? [];
        lista.push(a.id);
        porChave.set(chaveValor, lista);
      }
      const idsEmpatados = new Set<string>();
      for (const lista of porChave.values()) {
        if (lista.length >= 2) for (const id of lista) idsEmpatados.add(id);
      }
      if (idsEmpatados.size > 0) mapa.set(p.id, idsEmpatados);
    }
    return mapa;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prova, atletas, dados.resultados, overrides]);

  function valorDesempate(p: Pontuacao, atletaId: string): { ordem: string; obs: string } {
    const k = chave(p.id, atletaId);
    if (k in desempateRascunho) return desempateRascunho[k];
    const r = resultadoAtual(p.id, atletaId);
    return { ordem: r?.ordemDesempate != null ? String(r.ordemDesempate) : "", obs: r?.observacaoDesempate ?? "" };
  }

  async function gravarDesempate(p: Pontuacao, atletaId: string, draft: { ordem: string; obs: string }) {
    const k = chave(p.id, atletaId);
    const atual = resultadoAtual(p.id, atletaId);
    if (!atual) return;
    const ordemTexto = draft.ordem.trim();
    if (ordemTexto !== "" && !/^\d+$/.test(ordemTexto)) {
      marcarDesempate(k, { tipo: "erro", msg: "Use um número" });
      return;
    }
    const ordem = ordemTexto === "" ? null : Number(ordemTexto);
    const obs = draft.obs.trim() === "" ? null : draft.obs.trim();
    if ((atual.ordemDesempate ?? null) === ordem && (atual.observacaoDesempate ?? null) === obs) return;

    marcarDesempate(k, { tipo: "salvando" });
    try {
      const { error } = await supabase()
        .from("resultados")
        .update({ ordem_desempate: ordem, observacao_desempate: obs })
        .eq("pontuacao_id", p.id)
        .eq("atleta_id", atletaId);
      if (error) throw error;
      setOverrides((o) => ({ ...o, [k]: { ...atual, ordemDesempate: ordem, observacaoDesempate: obs } }));
      setDesempateRascunho((s) => {
        const n = { ...s };
        delete n[k];
        return n;
      });
      marcarDesempate(k, { tipo: "salvo" });
    } catch (e) {
      marcarDesempate(k, { tipo: "erro", msg: `Não salvou: ${(e as { message?: string }).message ?? "erro"}` });
    }
  }

  async function gravar(p: Pontuacao, atletaId: string, textoBruto: string) {
    // Tempo abaixo de 1 minuto digitado só com 1-2 dígitos (sem ":" ainda, pois a máscara
    // só insere o ":" a partir do 3º dígito) — completa com "0:" antes de interpretar.
    const texto =
      ehModoTempo(p, atletaId) && /^\d{1,2}$/.test(textoBruto.trim()) ? `0:${textoBruto.trim()}` : textoBruto;
    const k = chave(p.id, atletaId);
    const lanc = interpretarLancamento(p, texto);
    const atual = resultadoAtual(p.id, atletaId);
    const limpar = () =>
      setRascunho((r) => {
        const n = { ...r };
        delete n[k];
        return n;
      });

    if (!lanc.vazio && !lanc.ok) {
      marcar(k, { tipo: "erro", msg: lanc.erro });
      return;
    }
    if (lanc.vazio && !atual) {
      limpar();
      marcar(k, null);
      return;
    }
    if (!lanc.vazio && atual && atual.valor === lanc.valor && atual.terminou === lanc.terminou) {
      limpar();
      marcar(k, null);
      return;
    }

    marcar(k, { tipo: "salvando" });
    const db = supabase();
    try {
      if (lanc.vazio) {
        const { error } = await db.from("resultados").delete().eq("pontuacao_id", p.id).eq("atleta_id", atletaId);
        if (error) throw error;
        setOverrides((o) => ({ ...o, [k]: null }));
      } else {
        const { error } = await db.from("resultados").upsert(
          {
            pontuacao_id: p.id,
            atleta_id: atletaId,
            valor: lanc.valor,
            terminou: lanc.terminou,
            atualizado_em: new Date().toISOString(),
          },
          { onConflict: "pontuacao_id,atleta_id" },
        );
        if (error) throw error;
        setOverrides((o) => ({
          ...o,
          [k]: { pontuacaoId: p.id, atletaId, valor: lanc.valor, terminou: lanc.terminou },
        }));
      }
      limpar();
      marcar(k, { tipo: "salvo" });
    } catch (e) {
      marcar(k, { tipo: "erro", msg: `Não salvou: ${(e as { message?: string }).message ?? "erro"}` });
    }
  }

  async function alternarVisibilidade() {
    if (!prova) return;
    setSalvandoVisibilidade(true);
    try {
      const { error } = await supabase()
        .from("provas")
        .update({ mostrar_no_placar: !prova.mostrarNoPlacar })
        .eq("id", prova.id);
      if (error) throw error;
      await recarregar();
    } finally {
      setSalvandoVisibilidade(false);
    }
  }

  async function atualizar() {
    setAtualizando(true);
    try {
      await recarregar();
      setOverrides({});
      setTerminouOverrides({});
      setDesempateRascunho({});
    } finally {
      setAtualizando(false);
    }
  }

  function irParaProximo(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const col = e.currentTarget.dataset.col;
    const campos = Array.from(document.querySelectorAll<HTMLInputElement>(`input[data-col="${col}"]`));
    const i = campos.indexOf(e.currentTarget);
    e.currentTarget.blur();
    campos[i + 1]?.focus();
  }

  if (dados.provas.length === 0 || dados.atletas.length === 0) {
    return (
      <>
        <h2>Lançar resultados</h2>
        <div className="msg">
          {dados.provas.length === 0 ? "Cadastre ao menos uma prova na aba Provas. " : ""}
          {dados.atletas.length === 0 ? "Cadastre os atletas na aba Atletas." : ""}
        </div>
      </>
    );
  }

  return (
    <>
      <div className="linha">
        <h2 className="espaco">Lançar resultados</h2>
        <button type="button" className="btn sec mini" onClick={atualizar} disabled={atualizando}>
          {atualizando ? "Atualizando…" : "Atualizar dados"}
        </button>
      </div>

      <div className="painel sem-borda">
        <div className="grade-2">
          <div className="campo">
            <label htmlFor="sel-prova">Prova</label>
            <select id="sel-prova" value={prova?.id ?? ""} onChange={(e) => setProvaId(e.target.value)}>
              {dados.provas.map((p, i) => <option key={p.id} value={p.id}>{i + 1}. {p.nome}</option>)}
            </select>
          </div>
          <div className="campo">
            <label htmlFor="sel-div">Categoria</label>
            <select id="sel-div" value={divAtual} onChange={(e) => setDivisao(e.target.value)}>
              {divisoes.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
          {prova && (
            <div className="campo">
              <label>Visibilidade no placar</label>
              <button
                type="button"
                className={`btn mini ${prova.mostrarNoPlacar ? "" : "sec"}`}
                aria-pressed={prova.mostrarNoPlacar}
                onClick={alternarVisibilidade}
                disabled={salvandoVisibilidade}
              >
                {salvandoVisibilidade ? "Salvando…" : prova.mostrarNoPlacar ? "Visível no placar público" : "Oculta do placar público"}
              </button>
            </div>
          )}
        </div>
        <p className="mudo pequeno" style={{ margin: 0 }}>
          O resultado é salvo ao sair do campo ou ao apertar Enter (que pula para o próximo atleta). Apagar o campo remove o resultado.
        </p>
        {prova && !prova.mostrarNoPlacar && (
          <p className="mudo pequeno" style={{ margin: 0 }}>
            Os resultados de &quot;{prova.nome}&quot; ainda não aparecem no placar público. Clique em &quot;Oculta do
            placar público&quot; acima para publicá-los quando terminar de lançar.
          </p>
        )}
      </div>

      {prova && (
        <div className="tabela-rolagem">
          <table className="tabela-simples">
            <thead>
              <tr>
                <th>Atleta</th>
                {prova.pontuacoes.map((p) => (
                  <th key={p.id}>{p.nome} <span className="mudo">({DICA[p.tipo]})</span></th>
                ))}
              </tr>
            </thead>
            <tbody>
              {atletas.map((a) => (
                <tr key={a.id}>
                  <td style={{ fontWeight: 700 }}>{a.nome}</td>
                  {prova.pontuacoes.map((p) => {
                    const k = chave(p.id, a.id);
                    const r = resultadoAtual(p.id, a.id);
                    const valor = k in rascunho ? rascunho[k] : r ? valorParaCampo(p, r) : "";
                    const est = estados[k];
                    const modoTempo = ehModoTempo(p, a.id);
                    const empatado = empatadosPorPontuacao.get(p.id)?.has(a.id) ?? false;
                    const draftDesempate = valorDesempate(p, a.id);
                    const estDesempate = estadosDesempate[k];
                    return (
                      <td key={p.id}>
                        <div className="cel-lanca">
                          {p.tipo === "tempo_ou_reps" && (
                            <div className="linha" style={{ gap: 4, flexWrap: "nowrap" }}>
                              <button
                                type="button"
                                className={`btn mini ${modoTempo ? "" : "sec"}`}
                                aria-pressed={modoTempo}
                                onClick={() => definirTerminou(p, a.id, true)}
                              >
                                Terminou
                              </button>
                              <button
                                type="button"
                                className={`btn mini ${modoTempo ? "sec" : ""}`}
                                aria-pressed={!modoTempo}
                                onClick={() => definirTerminou(p, a.id, false)}
                              >
                                Reps
                              </button>
                            </div>
                          )}
                          <input
                            aria-label={`${a.nome}, ${p.nome}`}
                            data-col={p.id}
                            className={est?.tipo === "erro" ? "invalido" : undefined}
                            inputMode={modoTempo ? "numeric" : "decimal"}
                            autoComplete="off"
                            value={valor}
                            placeholder={p.tipo === "tempo_ou_reps" ? (modoTempo ? "mm:ss" : "reps") : DICA[p.tipo]}
                            onChange={(e) => {
                              const v = modoTempo ? mascararTempoDigitado(e.target.value) : e.target.value;
                              setRascunho((s) => ({ ...s, [k]: v }));
                              if (est) marcar(k, null);
                            }}
                            onBlur={(e) => {
                              if (k in rascunho) gravar(p, a.id, e.target.value);
                            }}
                            onKeyDown={irParaProximo}
                          />
                          <span className={`estado ${est?.tipo ?? ""}`} aria-live="polite">
                            {est?.tipo === "salvando" && "Salvando…"}
                            {est?.tipo === "salvo" && "Salvo"}
                            {est?.tipo === "erro" && est.msg}
                          </span>
                          {empatado && (
                            <div className="linha" style={{ flexDirection: "column", gap: 4, marginTop: 2 }}>
                              <span className="chip" style={{ borderColor: "var(--erro)", color: "var(--erro)" }}>
                                Empate nesta pontuação
                              </span>
                              <div className="linha" style={{ flexWrap: "nowrap", gap: 4 }}>
                                <input
                                  aria-label={`Ordem de desempate, ${a.nome}, ${p.nome}`}
                                  type="number"
                                  min={1}
                                  style={{ width: 54 }}
                                  placeholder="Ordem"
                                  value={draftDesempate.ordem}
                                  onChange={(e) => {
                                    setDesempateRascunho((s) => ({ ...s, [k]: { ...draftDesempate, ordem: e.target.value } }));
                                    if (estDesempate) marcarDesempate(k, null);
                                  }}
                                  onBlur={(e) =>
                                    gravarDesempate(p, a.id, { ...draftDesempate, ordem: e.target.value })
                                  }
                                />
                                <input
                                  aria-label={`Critério de desempate, ${a.nome}, ${p.nome}`}
                                  placeholder="Critério (ex.: mais burpees)"
                                  style={{ minWidth: 150 }}
                                  value={draftDesempate.obs}
                                  onChange={(e) => {
                                    setDesempateRascunho((s) => ({ ...s, [k]: { ...draftDesempate, obs: e.target.value } }));
                                    if (estDesempate) marcarDesempate(k, null);
                                  }}
                                  onBlur={(e) =>
                                    gravarDesempate(p, a.id, { ...draftDesempate, obs: e.target.value })
                                  }
                                />
                              </div>
                              <span className={`estado ${estDesempate?.tipo ?? ""}`} aria-live="polite">
                                {estDesempate?.tipo === "salvando" && "Salvando…"}
                                {estDesempate?.tipo === "salvo" && "Salvo"}
                                {estDesempate?.tipo === "erro" && estDesempate.msg}
                              </span>
                            </div>
                          )}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {prova && tiposNaProva.length > 0 && (
        <section className="painel sem-borda">
          <h3>Como digitar o resultado de &quot;{prova.nome}&quot;</h3>
          <table className="tabela-simples">
            <thead>
              <tr>
                <th>Tipo</th>
                <th>Exemplo</th>
                <th>Observação</th>
              </tr>
            </thead>
            <tbody>
              {tiposNaProva.map((t) => (
                <tr key={t}>
                  <td>{DICA[t]}</td>
                  <td>{AJUDA_TIPO[t].exemplo}</td>
                  <td>{AJUDA_TIPO[t].obs}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {(["reps", "tempo_ou_reps"] as Tipo[])
            .filter((t) => tiposNaProva.includes(t))
            .map((t) => notaRepsPorRound(prova.pontuacoes, t))
            .filter((nota): nota is string => nota !== null)
            .map((nota, i) => (
              <p key={i} className="mudo pequeno" style={{ margin: 0 }}>{nota}</p>
            ))}
          <p className="mudo pequeno" style={{ margin: 0 }}>Campo vazio apaga o resultado. Enter salva e vai para o próximo atleta.</p>
          <p className="mudo pequeno" style={{ margin: 0 }}>
            Quando dois ou mais atletas lançarem exatamente o mesmo valor numa pontuação, aparecem campos extras
            para você definir a ordem entre eles (número, menor vem primeiro) e o critério usado — isso é mostrado
            no placar público junto ao resultado.
          </p>
        </section>
      )}
    </>
  );
}
