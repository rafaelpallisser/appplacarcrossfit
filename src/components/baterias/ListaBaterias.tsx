"use client";

import { useMemo, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import type { Bateria, StatusBateria } from "@/lib/agenda";
import type { Atleta, Prova } from "@/lib/ranking";

interface ListaBateriasProps {
  provas: Prova[];
  atletas: Atleta[];
  baterias: Bateria[];
  aoMudar: () => Promise<void>;
}

type Estado = { tipo: "salvando" | "salvo" | "erro"; msg?: string };

const STATUS: { valor: StatusBateria; rotulo: string }[] = [
  { valor: "agendada", rotulo: "Agendada" },
  { valor: "em_andamento", rotulo: "Em andamento" },
  { valor: "concluida", rotulo: "Concluída" },
];

const MAX_RAIAS = 20;

function maiorRaiaAtual(b: Bateria): number {
  return b.raias.reduce((m, r) => Math.max(m, r.raia), 0);
}

export default function ListaBaterias({ provas, atletas, baterias, aoMudar }: ListaBateriasProps) {
  const [provaId, setProvaId] = useState("");
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [estados, setEstados] = useState<Record<string, Estado>>({});
  const [raiaEstados, setRaiaEstados] = useState<Record<string, Estado>>({});
  const [provaRaiaAberta, setProvaRaiaAberta] = useState<Record<string, boolean>>({});
  const [extraRaias, setExtraRaias] = useState<Record<string, number>>({});
  const [origemCopia, setOrigemCopia] = useState<Record<string, string>>({});
  const [confirmandoCopia, setConfirmandoCopia] = useState<string | null>(null);
  const [copiaOcupado, setCopiaOcupado] = useState(false);
  const [erroCopia, setErroCopia] = useState<string | null>(null);

  const provaAtual = provas.find((p) => p.id === provaId) ?? provas[0];

  const atletasPorDivisao = useMemo(() => {
    const mapa = new Map<string, Atleta[]>();
    for (const a of atletas) {
      const lista = mapa.get(a.divisao) ?? [];
      lista.push(a);
      mapa.set(a.divisao, lista);
    }
    for (const lista of mapa.values()) lista.sort((x, y) => x.nome.localeCompare(y.nome, "pt-BR"));
    return mapa;
  }, [atletas]);

  const marcar = (mapa: "campo" | "raia", chave: string, e: Estado | null) => {
    const setFn = mapa === "campo" ? setEstados : setRaiaEstados;
    setFn((s) => {
      const novo = { ...s };
      if (e) novo[chave] = e;
      else delete novo[chave];
      return novo;
    });
  };

  const limparDraft = (chave: string) =>
    setDraft((d) => {
      const n = { ...d };
      delete n[chave];
      return n;
    });

  async function salvarCampo(bateria: Bateria, campo: "aquecimento" | "inicio" | "divisao", valor: string) {
    const chave = `${bateria.id}:${campo}`;
    const atual = campo === "divisao" ? bateria.divisao : campo === "aquecimento" ? bateria.aquecimento : bateria.inicio;
    if (valor === atual) {
      limparDraft(chave);
      return;
    }
    marcar("campo", chave, { tipo: "salvando" });
    const { error } = await supabase().from("baterias").update({ [campo]: valor }).eq("id", bateria.id);
    if (error) {
      marcar("campo", chave, { tipo: "erro", msg: error.message });
      return;
    }
    limparDraft(chave);
    marcar("campo", chave, { tipo: "salvo" });
    await aoMudar();
  }

  async function definirStatus(bateria: Bateria, status: StatusBateria) {
    if (status === bateria.status) return;
    const chave = `${bateria.id}:status`;
    marcar("campo", chave, { tipo: "salvando" });
    const { error } = await supabase().from("baterias").update({ status }).eq("id", bateria.id);
    if (error) {
      marcar("campo", chave, { tipo: "erro", msg: error.message });
      return;
    }
    marcar("campo", chave, null);
    await aoMudar();
  }

  async function definirRaia(bateria: Bateria, raia: number, atletaId: string) {
    const chave = `${bateria.id}:${raia}`;
    marcar("raia", chave, { tipo: "salvando" });
    try {
      const db = supabase();
      if (!atletaId) {
        const { error } = await db.from("bateria_raias").delete().eq("bateria_id", bateria.id).eq("raia", raia);
        if (error) throw error;
      } else {
        // Remove qualquer linha anterior deste atleta nesta bateria (em outra raia),
        // já que bateria_raias tem unique(bateria_id, atleta_id) além de unique(bateria_id, raia).
        const { error: erroDel } = await db.from("bateria_raias").delete().eq("bateria_id", bateria.id).eq("atleta_id", atletaId);
        if (erroDel) throw erroDel;
        const { error: erroUp } = await db
          .from("bateria_raias")
          .upsert({ bateria_id: bateria.id, raia, atleta_id: atletaId }, { onConflict: "bateria_id,raia" });
        if (erroUp) throw erroUp;
      }
      marcar("raia", chave, null);
      await aoMudar();
    } catch (e) {
      marcar("raia", chave, { tipo: "erro", msg: (e as { message?: string }).message ?? "erro" });
    }
  }

  async function definirProvaDaRaia(bateria: Bateria, raia: number, provaId: string) {
    const chave = `${bateria.id}:${raia}:prova`;
    marcar("raia", chave, { tipo: "salvando" });
    const { error } = await supabase()
      .from("bateria_raias")
      .update({ prova_id: provaId || null })
      .eq("bateria_id", bateria.id)
      .eq("raia", raia);
    if (error) {
      marcar("raia", chave, { tipo: "erro", msg: error.message });
      return;
    }
    marcar("raia", chave, null);
    await aoMudar();
  }

  async function copiarRaias(divisao: string, destino: Bateria[], origemProvaId: string) {
    setCopiaOcupado(true);
    setErroCopia(null);
    try {
      const origem = baterias
        .filter((b) => b.provaId === origemProvaId && b.divisao === divisao)
        .sort((a, b) => a.numero - b.numero);
      const db = supabase();
      const n = Math.min(destino.length, origem.length);
      for (let i = 0; i < n; i++) {
        const dest = destino[i];
        const src = origem[i];
        const { error: erroDel } = await db.from("bateria_raias").delete().eq("bateria_id", dest.id);
        if (erroDel) throw erroDel;
        if (src.raias.length > 0) {
          const linhas = src.raias.map((r) => ({ bateria_id: dest.id, raia: r.raia, atleta_id: r.atletaId }));
          const { error: erroIns } = await db.from("bateria_raias").insert(linhas);
          if (erroIns) throw erroIns;
        }
      }
      setConfirmandoCopia(null);
      await aoMudar();
    } catch (e) {
      setErroCopia(`Não foi possível copiar as raias: ${(e as { message?: string }).message ?? "erro"}`);
    } finally {
      setCopiaOcupado(false);
    }
  }

  if (provas.length === 0) {
    return <div className="msg">Cadastre ao menos uma prova na aba Provas.</div>;
  }
  if (!provaAtual) return null;

  const baterasDaProva = baterias.filter((b) => b.provaId === provaAtual.id).sort((a, b) => a.numero - b.numero);
  const menorNumeroPorDivisao = new Map<string, number>();
  for (const b of baterasDaProva) {
    if (!menorNumeroPorDivisao.has(b.divisao)) menorNumeroPorDivisao.set(b.divisao, b.numero);
  }
  const divisoes = [...new Set(baterasDaProva.map((b) => b.divisao))].sort(
    (a, b) => (menorNumeroPorDivisao.get(a) ?? 0) - (menorNumeroPorDivisao.get(b) ?? 0),
  );
  const outrasProvas = provas.filter((p) => p.id !== provaAtual.id);

  return (
    <>
      <div className="painel sem-borda">
        <div className="campo" style={{ maxWidth: 360 }}>
          <label htmlFor="sel-prova-bat">Prova</label>
          <select id="sel-prova-bat" value={provaAtual.id} onChange={(e) => setProvaId(e.target.value)}>
            {provas.map((p, i) => (
              <option key={p.id} value={p.id}>
                {i + 1}. {p.nome}
              </option>
            ))}
          </select>
        </div>
      </div>

      {erroCopia && <div className="msg erro" role="alert">{erroCopia}</div>}

      {divisoes.length === 0 && <div className="msg">Nenhuma bateria cadastrada para esta prova.</div>}

      {divisoes.map((divisao) => {
        const grupo = baterasDaProva.filter((b) => b.divisao === divisao);
        const origemSelecionada = origemCopia[divisao] ?? outrasProvas[0]?.id ?? "";

        return (
          <section key={divisao} className="painel sem-borda">
            <div className="linha">
              <h3 className="espaco">{divisao}</h3>
              {outrasProvas.length > 0 && (
                <>
                  <div className="campo" style={{ minWidth: 200 }}>
                    <label htmlFor={`origem-${divisao}`}>Copiar raias de</label>
                    <select
                      id={`origem-${divisao}`}
                      value={origemSelecionada}
                      onChange={(e) => {
                        setOrigemCopia((o) => ({ ...o, [divisao]: e.target.value }));
                        setConfirmandoCopia(null);
                      }}
                    >
                      {outrasProvas.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.nome}
                        </option>
                      ))}
                    </select>
                  </div>
                  {confirmandoCopia === divisao ? (
                    <>
                      <span className="pequeno" style={{ color: "var(--erro)" }}>
                        Isso sobrescreve as raias já definidas nesta categoria. Confirmar?
                      </span>
                      <button
                        type="button"
                        className="btn perigo mini"
                        disabled={copiaOcupado}
                        onClick={() => copiarRaias(divisao, grupo, origemSelecionada)}
                      >
                        Sim, copiar
                      </button>
                      <button type="button" className="btn sec mini" disabled={copiaOcupado} onClick={() => setConfirmandoCopia(null)}>
                        Não
                      </button>
                    </>
                  ) : (
                    <button type="button" className="btn sec mini" onClick={() => setConfirmandoCopia(divisao)}>
                      Copiar raias desta prova
                    </button>
                  )}
                </>
              )}
            </div>

            {grupo.map((b) => {
              const atletasDaDivisao = atletasPorDivisao.get(b.divisao) ?? [];
              const outrasCategorias = [...atletasPorDivisao.keys()]
                .filter((d) => d !== b.divisao)
                .sort((x, y) => x.localeCompare(y, "pt-BR"));
              const totalRaias = Math.min(MAX_RAIAS, extraRaias[b.id] ?? Math.max(4, maiorRaiaAtual(b)));
              const chaveAquec = `${b.id}:aquecimento`;
              const chaveInicio = `${b.id}:inicio`;
              const chaveDivisao = `${b.id}:divisao`;
              const chaveStatus = `${b.id}:status`;

              return (
                <article key={b.id} className="cartao-prova">
                  <div className="linha" style={{ alignItems: "flex-start", flexWrap: "nowrap" }}>
                    <span className="num">{b.numero}</span>
                    <div className="espaco">
                      <div className="linha">
                        <div className="campo" style={{ minWidth: 140 }}>
                          <label htmlFor={`aquec-${b.id}`}>Aquecimento</label>
                          <input
                            id={`aquec-${b.id}`}
                            type="time"
                            value={draft[chaveAquec] ?? b.aquecimento}
                            onChange={(e) => setDraft((d) => ({ ...d, [chaveAquec]: e.target.value }))}
                            onBlur={(e) => {
                              if (chaveAquec in draft) salvarCampo(b, "aquecimento", e.target.value);
                            }}
                          />
                        </div>
                        <div className="campo" style={{ minWidth: 140 }}>
                          <label htmlFor={`inicio-${b.id}`}>Início</label>
                          <input
                            id={`inicio-${b.id}`}
                            type="time"
                            value={draft[chaveInicio] ?? b.inicio}
                            onChange={(e) => setDraft((d) => ({ ...d, [chaveInicio]: e.target.value }))}
                            onBlur={(e) => {
                              if (chaveInicio in draft) salvarCampo(b, "inicio", e.target.value);
                            }}
                          />
                        </div>
                        <div className="campo" style={{ minWidth: 160 }}>
                          <label htmlFor={`div-${b.id}`}>Categoria</label>
                          <input
                            id={`div-${b.id}`}
                            value={draft[chaveDivisao] ?? b.divisao}
                            onChange={(e) => setDraft((d) => ({ ...d, [chaveDivisao]: e.target.value }))}
                            onBlur={(e) => {
                              if (chaveDivisao in draft) salvarCampo(b, "divisao", e.target.value.trim());
                            }}
                          />
                        </div>
                        <div className="campo">
                          <span className="rotulo">Status</span>
                          <div className="linha" style={{ flexWrap: "nowrap" }}>
                            {STATUS.map((s) => (
                              <button
                                key={s.valor}
                                type="button"
                                className={b.status === s.valor ? "btn mini" : "btn sec mini"}
                                disabled={estados[chaveStatus]?.tipo === "salvando"}
                                onClick={() => definirStatus(b, s.valor)}
                              >
                                {s.rotulo}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                      {(estados[chaveAquec] ?? estados[chaveInicio] ?? estados[chaveDivisao] ?? estados[chaveStatus])?.tipo === "erro" && (
                        <p className="pequeno" style={{ color: "var(--erro)", margin: "4px 0 0" }}>
                          Não foi possível salvar: {(estados[chaveAquec] ?? estados[chaveInicio] ?? estados[chaveDivisao] ?? estados[chaveStatus])?.msg}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="linha">
                    {Array.from({ length: totalRaias }, (_, i) => i + 1).map((raia) => {
                      const chaveRaia = `${b.id}:${raia}`;
                      const ocupante = b.raias.find((r) => r.raia === raia);
                      const estadoRaia = raiaEstados[chaveRaia];
                      const estadoProva = raiaEstados[`${chaveRaia}:prova`];
                      const temOverride = !!ocupante?.provaId;
                      return (
                        <div className="campo" key={raia} style={{ minWidth: 180 }}>
                          <label htmlFor={`raia-${b.id}-${raia}`}>Raia {raia}</label>
                          <select
                            id={`raia-${b.id}-${raia}`}
                            value={ocupante?.atletaId ?? ""}
                            disabled={estadoRaia?.tipo === "salvando"}
                            onChange={(e) => definirRaia(b, raia, e.target.value)}
                          >
                            <option value="">—</option>
                            <optgroup label={b.divisao}>
                              {atletasDaDivisao.map((a) => (
                                <option key={a.id} value={a.id}>
                                  {a.nome}
                                </option>
                              ))}
                            </optgroup>
                            {outrasCategorias.map((divisao) => (
                              <optgroup key={divisao} label={divisao}>
                                {(atletasPorDivisao.get(divisao) ?? []).map((a) => (
                                  <option key={a.id} value={a.id}>
                                    {a.nome}
                                  </option>
                                ))}
                              </optgroup>
                            ))}
                          </select>
                          {estadoRaia?.tipo === "erro" && (
                            <span className="pequeno" style={{ color: "var(--erro)" }}>
                              {estadoRaia.msg}
                            </span>
                          )}
                          {ocupante && (temOverride || provaRaiaAberta[chaveRaia]) && (
                            <>
                              <label htmlFor={`raia-prova-${b.id}-${raia}`} className="pequeno mudo" style={{ marginTop: 4 }}>
                                Prova desta raia
                              </label>
                              <select
                                id={`raia-prova-${b.id}-${raia}`}
                                value={ocupante.provaId ?? ""}
                                disabled={estadoProva?.tipo === "salvando"}
                                onChange={(e) => definirProvaDaRaia(b, raia, e.target.value)}
                              >
                                <option value="">{b.provaNome} (padrão da bateria)</option>
                                {provas.filter((p) => p.id !== b.provaId).map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.nome}
                                  </option>
                                ))}
                              </select>
                              {estadoProva?.tipo === "erro" && (
                                <span className="pequeno" style={{ color: "var(--erro)" }}>
                                  {estadoProva.msg}
                                </span>
                              )}
                            </>
                          )}
                          {ocupante && !temOverride && !provaRaiaAberta[chaveRaia] && (
                            <button
                              type="button"
                              className="btn sec mini"
                              style={{ alignSelf: "flex-start" }}
                              onClick={() => setProvaRaiaAberta((m) => ({ ...m, [chaveRaia]: true }))}
                            >
                              Prova diferente aqui?
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <div className="linha">
                    <button
                      type="button"
                      className="btn sec mini"
                      disabled={totalRaias >= MAX_RAIAS}
                      onClick={() => setExtraRaias((ex) => ({ ...ex, [b.id]: totalRaias + 1 }))}
                    >
                      + raia
                    </button>
                  </div>
                </article>
              );
            })}
          </section>
        );
      })}
    </>
  );
}
