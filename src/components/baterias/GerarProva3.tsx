"use client";

import { useMemo, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import { calcularPlacar } from "@/lib/ranking";
import type { DadosCampeonato } from "@/lib/supabase/dados";
import { distribuirProva3 } from "@/lib/agenda";
import type { ClassificacaoAtleta, CapacidadeBateria, RaiaProva3, DadosAgenda } from "@/lib/agenda";

interface GerarProva3Props {
  dados: DadosCampeonato;
  agenda: DadosAgenda;
  aoMudar: () => Promise<void>;
}

type Estado = "" | "gerando" | "erro";

export default function GerarProva3({ dados, agenda, aoMudar }: GerarProva3Props) {
  const prova3 = dados.provas.find((p) => p.ordem === 3);
  const prova1 = dados.provas.find((p) => p.ordem === 1);

  const divisoes = useMemo(() => {
    if (!prova3) return [];
    const baterasProva3 = agenda.baterias.filter((b) => b.provaId === prova3.id).sort((a, b) => a.numero - b.numero);
    const menorNumeroPorDivisao = new Map<string, number>();
    for (const b of baterasProva3) {
      if (!menorNumeroPorDivisao.has(b.divisao)) menorNumeroPorDivisao.set(b.divisao, b.numero);
    }
    return [...new Set(baterasProva3.map((b) => b.divisao))].sort(
      (a, b) => (menorNumeroPorDivisao.get(a) ?? 0) - (menorNumeroPorDivisao.get(b) ?? 0),
    );
  }, [agenda.baterias, prova3]);

  // classificação base (melhor -> pior) por divisão, calculada a partir do placar atual.
  const classificacaoBase = useMemo(() => {
    const mapa: Record<string, ClassificacaoAtleta[]> = {};
    if (!prova3) return mapa;
    const placar = calcularPlacar(dados);
    for (const divisao of divisoes) {
      const linhas = placar.divisoes.find((d) => d.nome === divisao)?.linhas ?? [];
      mapa[divisao] = linhas.map((l) => ({ atletaId: l.atletaId, nome: l.nome, posicao: l.posicao }));
    }
    return mapa;
  }, [dados, divisoes, prova3]);

  // Ajustes manuais de ordem (reordenação ↑/↓), por divisão.
  const [ajustes, setAjustes] = useState<Record<string, ClassificacaoAtleta[]>>({});
  const [estado, setEstado] = useState<Estado>("");
  const [erro, setErro] = useState("");
  const [confirmando, setConfirmando] = useState(false);
  const [confirmandoForte, setConfirmandoForte] = useState(false);

  const classificacaoPorDivisao: Record<string, ClassificacaoAtleta[]> = useMemo(() => {
    const mapa: Record<string, ClassificacaoAtleta[]> = {};
    for (const divisao of divisoes) {
      mapa[divisao] = ajustes[divisao] ?? classificacaoBase[divisao] ?? [];
    }
    return mapa;
  }, [ajustes, classificacaoBase, divisoes]);

  function mover(divisao: string, i: number, delta: -1 | 1) {
    const lista = classificacaoPorDivisao[divisao] ?? [];
    const j = i + delta;
    if (j < 0 || j >= lista.length) return;
    const nova = [...lista];
    [nova[i], nova[j]] = [nova[j], nova[i]];
    const renumerada = nova.map((a, k) => ({ ...a, posicao: k + 1 }));
    setAjustes((s) => ({ ...s, [divisao]: renumerada }));
    setConfirmando(false);
    setConfirmandoForte(false);
  }

  if (!prova3 || !prova1) {
    return <div className="msg">Cadastre as Provas 1 e 3 antes.</div>;
  }

  if (divisoes.length === 0) {
    return <div className="msg">Nenhuma bateria cadastrada para a Prova 3 ainda. Importe o CSV primeiro.</div>;
  }

  // Resultados já lançados na Prova 3 (trava para regeração).
  const idsPontuacoesProva3 = new Set(prova3.pontuacoes.map((p) => p.id));
  const totalResultadosProva3 = dados.resultados.filter((r) => idsPontuacoesProva3.has(r.pontuacaoId)).length;
  const temResultado = totalResultadosProva3 > 0;

  // Resultado da distribuição, por divisão, e a prévia combinada.
  const resultadosPorDivisao: Record<string, RaiaProva3[]> = {};
  const capacidadesPorDivisao: Record<string, CapacidadeBateria[]> = {};
  const semVagaPorDivisao: Record<string, ClassificacaoAtleta[]> = {};
  for (const divisao of divisoes) {
    const baterias1 = agenda.baterias
      .filter((b) => b.provaId === prova1.id && b.divisao === divisao)
      .sort((a, b) => a.numero - b.numero);
    const baterias3 = agenda.baterias
      .filter((b) => b.provaId === prova3.id && b.divisao === divisao)
      .sort((a, b) => a.numero - b.numero);
    const capacidades: CapacidadeBateria[] = baterias3
      .map((b, i) => ({ numero: b.numero, capacidade: baterias1[i]?.raias.length ?? 0 }))
      .sort((a, b) => a.numero - b.numero);
    capacidadesPorDivisao[divisao] = capacidades;

    const classificacao = [...(classificacaoPorDivisao[divisao] ?? [])].sort((a, b) => a.posicao - b.posicao);
    const resultado = distribuirProva3(classificacao, capacidades);
    resultadosPorDivisao[divisao] = resultado;
    semVagaPorDivisao[divisao] = classificacao.filter((c) => !resultado.some((r) => r.atletaId === c.atletaId));
  }

  const previa = divisoes.flatMap((divisao) =>
    resultadosPorDivisao[divisao].map((r) => ({ ...r, divisao })),
  ).sort((a, b) => a.bateriaNumero - b.bateriaNumero || a.raia - b.raia);

  async function gerar() {
    setEstado("gerando");
    setErro("");
    try {
      const db = supabase();
      for (const divisao of divisoes) {
        const baterias3 = agenda.baterias
          .filter((b) => b.provaId === prova3!.id && b.divisao === divisao)
          .sort((a, b) => a.numero - b.numero);
        const idsBaterias3 = baterias3.map((b) => b.id);
        if (idsBaterias3.length === 0) continue;

        const { error: erroDel } = await db.from("bateria_raias").delete().in("bateria_id", idsBaterias3);
        if (erroDel) throw erroDel;

        const porNumero = new Map(baterias3.map((b) => [b.numero, b.id]));
        const linhas = resultadosPorDivisao[divisao]
          .map((r) => {
            const bateriaId = porNumero.get(r.bateriaNumero);
            if (!bateriaId) return null;
            return { bateria_id: bateriaId, raia: r.raia, atleta_id: r.atletaId };
          })
          .filter((x): x is { bateria_id: string; raia: number; atleta_id: string } => x !== null);

        if (linhas.length > 0) {
          const { error: erroIns } = await db.from("bateria_raias").insert(linhas);
          if (erroIns) throw erroIns;
        }
      }
      setConfirmando(false);
      setConfirmandoForte(false);
      await aoMudar();
      setEstado("");
    } catch (e) {
      setErro(`Não foi possível gravar as raias: ${(e as { message?: string }).message ?? "erro"}`);
      setEstado("erro");
    }
  }

  return (
    <>
      <div className="painel sem-borda">
        <h3>Classificação (melhor → pior, após Provas 1 e 2)</h3>
        <p className="mudo pequeno">
          Reordene manualmente se precisar resolver algum empate antes de gerar as raias da Prova 3.
        </p>
      </div>

      {divisoes.map((divisao) => {
        const lista = classificacaoPorDivisao[divisao] ?? [];
        return (
          <section key={divisao} className="painel sem-borda">
            <h3>{divisao}</h3>
            {semVagaPorDivisao[divisao]?.length > 0 && (
              <div className="msg erro" role="alert">
                Atenção: não há vagas suficientes na Prova 3 para a categoria &quot;{divisao}&quot;.{" "}
                {semVagaPorDivisao[divisao].length} atleta(s) ficarão sem bateria:{" "}
                {semVagaPorDivisao[divisao].map((d) => d.nome).join(", ")}.
              </div>
            )}
            {lista.length === 0 ? (
              <p className="mudo pequeno">Nenhum atleta classificado nesta categoria ainda.</p>
            ) : (
              <table className="tabela-simples">
                <thead>
                  <tr>
                    <th style={{ width: 1 }}>Posição</th>
                    <th>Nome</th>
                    <th style={{ width: 1 }} />
                  </tr>
                </thead>
                <tbody>
                  {lista.map((a, i) => (
                    <tr key={a.atletaId}>
                      <td>{a.posicao}º</td>
                      <td>{a.nome}</td>
                      <td>
                        <div className="linha" style={{ flexWrap: "nowrap" }}>
                          <button
                            type="button"
                            className="btn sec mini"
                            disabled={i === 0}
                            onClick={() => mover(divisao, i, -1)}
                            aria-label={`Subir ${a.nome}`}
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            className="btn sec mini"
                            disabled={i === lista.length - 1}
                            onClick={() => mover(divisao, i, 1)}
                            aria-label={`Descer ${a.nome}`}
                          >
                            ↓
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <p className="mudo pequeno" style={{ marginTop: 6 }}>
              Capacidades das baterias da Prova 3 (herdadas da Prova 1, na mesma ordem):{" "}
              {capacidadesPorDivisao[divisao].map((c) => `#${c.numero} (${c.capacidade})`).join(", ") || "—"}
            </p>
          </section>
        );
      })}

      <div className="painel sem-borda">
        <h3>Prévia das raias da Prova 3</h3>
        {previa.length === 0 ? (
          <p className="mudo pequeno">Nada para distribuir.</p>
        ) : (
          <table className="tabela-simples">
            <thead>
              <tr>
                <th>Posição</th>
                <th>Nome</th>
                <th>Categoria</th>
                <th>Bateria</th>
                <th>Raia</th>
              </tr>
            </thead>
            <tbody>
              {previa.map((r) => (
                <tr key={`${r.divisao}:${r.atletaId}`}>
                  <td>{r.posicao}º</td>
                  <td>{r.nome}</td>
                  <td>{r.divisao}</td>
                  <td>#{r.bateriaNumero}</td>
                  <td>{r.raia}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {erro && <div className="msg erro" role="alert">{erro}</div>}

        {temResultado && (
          <div className="msg erro" style={{ marginTop: 10 }} role="alert">
            Atenção: a Prova 3 já tem {totalResultadosProva3} resultado{totalResultadosProva3 === 1 ? "" : "s"}{" "}
            lançado{totalResultadosProva3 === 1 ? "" : "s"}. Gerar novamente vai apagar e substituir as raias de todas
            as baterias da Prova 3 — se os resultados já lançados estiverem associados a atletas que mudam de raia,
            a pontuação pode ficar inconsistente. Só continue se tiver certeza.
          </div>
        )}

        <div className="linha" style={{ marginTop: 10 }}>
          {!confirmando ? (
            <button type="button" className="btn" disabled={estado === "gerando" || previa.length === 0} onClick={() => setConfirmando(true)}>
              Gerar raias da Prova 3
            </button>
          ) : temResultado ? (
            !confirmandoForte ? (
              <>
                <span className="pequeno" style={{ color: "var(--erro)" }}>
                  Confirmar que deseja regerar mesmo com resultados já lançados?
                </span>
                <button type="button" className="btn perigo mini" onClick={() => setConfirmandoForte(true)}>
                  Sim, entendo o risco
                </button>
                <button type="button" className="btn sec mini" onClick={() => setConfirmando(false)}>
                  Cancelar
                </button>
              </>
            ) : (
              <>
                <span className="pequeno" style={{ color: "var(--erro)", fontWeight: 700 }}>
                  ÚLTIMA CONFIRMAÇÃO: isso vai apagar as raias atuais da Prova 3 (que já tem resultados lançados) e
                  gravar as novas. Esta ação não pode ser desfeita.
                </span>
                <button type="button" className="btn perigo mini" disabled={estado === "gerando"} onClick={gerar}>
                  Sim, apagar e regravar
                </button>
                <button type="button" className="btn sec mini" onClick={() => { setConfirmando(false); setConfirmandoForte(false); }}>
                  Cancelar
                </button>
              </>
            )
          ) : (
            <>
              <span className="pequeno">Confirmar geração das raias da Prova 3?</span>
              <button type="button" className="btn perigo mini" disabled={estado === "gerando"} onClick={gerar}>
                Sim, gerar
              </button>
              <button type="button" className="btn sec mini" onClick={() => setConfirmando(false)}>
                Cancelar
              </button>
            </>
          )}
        </div>
      </div>
    </>
  );
}
