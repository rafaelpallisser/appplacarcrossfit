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
  tempo: { exemplo: "07:30 ou 1:02:03", obs: "Sempre com « : »." },
  tempo_ou_reps: {
    exemplo: "07:30 ou 92",
    obs: "Com « : » = terminou naquele tempo. Só número = não terminou, fez essas reps.",
  },
  reps: { exemplo: "92", obs: "Número de repetições." },
  carga: { exemplo: "102,5", obs: "Aceita vírgula. Em kg." },
  distancia: { exemplo: "102,5", obs: "Aceita vírgula. Em metros." },
  pontos: { exemplo: "102,5", obs: "Aceita vírgula." },
};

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
  const [atualizando, setAtualizando] = useState(false);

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

  const marcar = (k: string, e: Estado | null) =>
    setEstados((s) => {
      const novo = { ...s };
      if (e) novo[k] = e;
      else delete novo[k];
      return novo;
    });

  async function gravar(p: Pontuacao, atletaId: string, texto: string) {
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

  async function atualizar() {
    setAtualizando(true);
    try {
      await recarregar();
      setOverrides({});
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
        </div>
        <p className="mudo pequeno" style={{ margin: 0 }}>
          O resultado é salvo ao sair do campo ou ao apertar Enter (que pula para o próximo atleta). Apagar o campo remove o resultado.
        </p>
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
                    return (
                      <td key={p.id}>
                        <div className="cel-lanca">
                          <input
                            aria-label={`${a.nome}, ${p.nome}`}
                            data-col={p.id}
                            className={est?.tipo === "erro" ? "invalido" : undefined}
                            inputMode={p.tipo === "tempo" ? "numeric" : "decimal"}
                            autoComplete="off"
                            value={valor}
                            placeholder={DICA[p.tipo]}
                            onChange={(e) => {
                              setRascunho((s) => ({ ...s, [k]: e.target.value }));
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
        </section>
      )}
    </>
  );
}
