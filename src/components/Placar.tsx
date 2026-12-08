"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { DivisaoPlacar, Placar as PlacarTipo, SistemaPontuacao } from "@/lib/ranking";
import { rotuloPontuacao } from "@/lib/ranking";
import AgendaAgora from "./AgendaAgora";

interface Resposta {
  nome: string;
  sistemaPontuacao: SistemaPontuacao;
  logoUrl: string | null;
  placar: PlacarTipo;
  geradoEm: string;
}

const INTERVALO_MS = 10_000;

function hora(iso: string): string {
  return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export function TabelaDivisao({
  divisao,
  provaFiltro,
  sistemaPontuacao,
}: {
  divisao: DivisaoPlacar;
  provaFiltro: string | null;
  sistemaPontuacao: SistemaPontuacao;
}) {
  if (divisao.provas.length === 0) {
    return <div className="msg">Nenhum resultado lançado nesta categoria ainda.</div>;
  }
  const provas = provaFiltro ? divisao.provas.filter((p) => p.id === provaFiltro) : divisao.provas;

  if (sistemaPontuacao === "soma_colocacoes") {
    const colunas = provas.flatMap((p) =>
      p.pontuacoes.map((pt, i) => ({
        provaId: p.id,
        pontuacaoId: pt.id,
        rotulo: rotuloPontuacao(p.numero, i),
        nomePontuacao: pt.nome,
        titulo: `${p.nome} · ${pt.nome}`,
      })),
    );
    return (
      <div className="tabela-rolagem">
        <table className="placar">
          <thead>
            <tr>
              <th className="col-pos" scope="col">#</th>
              <th className="col-atleta" scope="col">Atleta</th>
              <th className="col-total" scope="col">Pontos</th>
              {colunas.map((c) => (
                <th key={c.pontuacaoId} scope="col" title={c.titulo}>
                  <div>{c.rotulo}</div>
                  <div
                    className="mudo"
                    style={{ fontSize: "0.72rem", fontWeight: 600, fontStyle: "normal", textTransform: "none", letterSpacing: "normal" }}
                  >
                    {c.nomePontuacao}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {divisao.linhas.map((l) => (
              <tr key={l.atletaId} className={l.posicao === 1 ? "podio-1" : undefined}>
                <td className="col-pos">
                  {l.posicao}º
                  {l.empate && <span className="empate-marca" title="Posição empatada">*</span>}
                </td>
                <td className="col-atleta"><span className="nome">{l.nome}</span></td>
                <td className="col-total"><span className="grande">{l.total}</span></td>
                {colunas.map((c) => {
                  const item = l.provas[c.provaId]?.itens.find((i) => i.pontuacaoId === c.pontuacaoId);
                  if (!item || item.colocacao === null) {
                    return (
                      <td key={c.pontuacaoId} className="col-prova"><span className="vazio">—</span></td>
                    );
                  }
                  return (
                    <td key={c.pontuacaoId} className="col-prova">
                      <div className="colocacao">
                        {item.colocacao}º<small>{item.pontos} pts</small>
                      </div>
                      <div className="item"><b>{item.valorTexto ?? "—"}</b></div>
                      {item.observacaoDesempate && (
                        <div className="mudo" style={{ fontSize: "0.78rem", fontStyle: "italic" }}>
                          Desempate: {item.observacaoDesempate}
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {divisao.linhas.some((l) => l.empate) && (
          <p className="mudo pequeno" style={{ margin: "6px 0 0" }}>
            * Posição empatada após todos os critérios de desempate calculados.
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="tabela-rolagem">
      <table className="placar">
        <thead>
          <tr>
            <th className="col-pos" scope="col">#</th>
            <th className="col-atleta" scope="col">Atleta</th>
            <th className="col-total" scope="col">Pontos</th>
            {provas.map((p) => (
              <th key={p.id} scope="col">{p.nome}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {divisao.linhas.map((l) => (
            <tr key={l.atletaId} className={l.posicao === 1 ? "podio-1" : undefined}>
              <td className="col-pos">
                {l.posicao}º
                {l.empate && <span className="empate-marca" title="Posição empatada">*</span>}
              </td>
              <td className="col-atleta"><span className="nome">{l.nome}</span></td>
              <td className="col-total"><span className="grande">{l.total}</span></td>
              {provas.map((p) => {
                const c = l.provas[p.id];
                if (!c || c.colocacao === null) {
                  return (
                    <td key={p.id} className="col-prova"><span className="vazio">—</span></td>
                  );
                }
                return (
                  <td key={p.id} className="col-prova">
                    <div className="colocacao">
                      {c.colocacao}º<small>{c.pontos} pts</small>
                    </div>
                    {c.itens.map((i) => (
                      <div className="item" key={i.pontuacaoId}>
                        {c.itens.length > 1 ? `${i.nome}: ` : ""}
                        <b>{i.valorTexto ?? "—"}</b>
                        {i.colocacao ? ` (${i.colocacao}º)` : ""}
                        {i.observacaoDesempate && (
                          <div className="mudo" style={{ fontSize: "0.78rem", fontStyle: "italic" }}>
                            Desempate: {i.observacaoDesempate}
                          </div>
                        )}
                      </div>
                    ))}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {divisao.linhas.some((l) => l.empate) && (
        <p className="mudo pequeno" style={{ margin: "6px 0 0" }}>
          * Posição empatada após todos os critérios de desempate calculados.
        </p>
      )}
    </div>
  );
}

export default function PlacarPublico() {
  const [dados, setDados] = useState<Resposta | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [selecionada, setSelecionada] = useState<string | null>(null);
  const [provaFiltro, setProvaFiltro] = useState<string | null>(null);
  const [ativo, setAtivo] = useState(true);
  const busca = useRef<AbortController | null>(null);

  const carregar = useCallback(async () => {
    busca.current?.abort();
    const ctrl = new AbortController();
    busca.current = ctrl;
    try {
      const r = await fetch("/api/placar", { signal: ctrl.signal });
      const json = await r.json();
      if (!r.ok) throw new Error(json.erro ?? "Falha ao carregar o placar");
      setDados(json as Resposta);
      setErro(null);
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      setErro(e instanceof Error ? e.message : "Falha ao carregar o placar");
    }
  }, []);

  useEffect(() => {
    carregar();
    const id = setInterval(() => {
      if (document.visibilityState === "visible") carregar();
    }, INTERVALO_MS);
    const aoVoltar = () => {
      setAtivo(document.visibilityState === "visible");
      if (document.visibilityState === "visible") carregar();
    };
    document.addEventListener("visibilitychange", aoVoltar);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", aoVoltar);
      busca.current?.abort();
    };
  }, [carregar]);

  const divisoes = dados?.placar.divisoes ?? [];
  const atual = divisoes.find((d) => d.nome === selecionada) ?? divisoes[0];
  const provaFiltroValido = atual && provaFiltro && atual.provas.some((p) => p.id === provaFiltro) ? provaFiltro : null;

  return (
    <>
      <header className="topo">
        <div className="topo-interno">
          <div className="linha">
            {dados?.logoUrl && <img src={dados.logoUrl} alt="" className="logo-box" />}
            <div className="marca">
              <small>Placar ao vivo</small>
              <h1>{dados?.nome ?? "Campeonato"}</h1>
            </div>
          </div>
          <div className="linha">
            <div className={`ao-vivo ${erro || !ativo ? "parado" : ""}`}>
              {erro ? "Sem conexão" : dados ? `Atualizado ${hora(dados.geradoEm)}` : "Carregando"}
            </div>
            <Link className="btn sec mini" href="/meu-horario">Meu horário</Link>
            <Link className="btn sec mini" href="/entrar">Área dos organizadores</Link>
          </div>
        </div>
      </header>
      <main className="pagina">
        {erro && (
          <div className="msg erro" role="alert">
            Não foi possível atualizar agora ({erro}). {dados ? "Mostrando o último placar recebido." : "Tentando de novo em instantes."}
          </div>
        )}
        {!dados && !erro && <div className="msg">Carregando o placar…</div>}
        {dados && divisoes.length === 0 && <div className="msg">Nenhum atleta cadastrado ainda.</div>}
        <AgendaAgora />
        {divisoes.length > 0 && atual && (
          <>
            <div className="abas" role="tablist" aria-label="Categorias">
              {divisoes.map((d) => (
                <button
                  key={d.nome}
                  role="tab"
                  type="button"
                  className="aba"
                  aria-selected={d.nome === atual.nome}
                  onClick={() => setSelecionada(d.nome)}
                >
                  {d.nome}
                </button>
              ))}
            </div>
            <div className="linha">
              <label className="rotulo" htmlFor="filtro-prova">Prova</label>
              <select
                id="filtro-prova"
                value={provaFiltroValido ?? ""}
                onChange={(e) => setProvaFiltro(e.target.value || null)}
                style={{ width: "auto" }}
              >
                <option value="">Todas</option>
                {atual.provas.map((p) => (
                  <option key={p.id} value={p.id}>{p.nome}</option>
                ))}
              </select>
            </div>
            <TabelaDivisao divisao={atual} provaFiltro={provaFiltroValido} sistemaPontuacao={dados?.sistemaPontuacao ?? "tabela_b"} />
            <p className="mudo pequeno">
              {dados?.sistemaPontuacao === "soma_colocacoes"
                ? "Pontos: 1º = 1 ponto, 2º = 2 pontos e assim por diante. Menos pontos lidera."
                : "Pontos: 1º = 100, 2º = 95, 3º = 90 e assim por diante. Mais pontos lidera. Empate no total: mais 1º lugares nas provas."}
            </p>
          </>
        )}
      </main>
    </>
  );
}
