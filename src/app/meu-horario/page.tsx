"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { bateriasDoAtleta, estadoDoAtleta, formatarHorario, horarioReal, provaEfetivaDaRaia, type Bateria, type DadosAgenda, type EstadoAtleta } from "@/lib/agenda";
import { deResposta, type RespostaAgenda } from "@/lib/agenda/wire";
import type { Placar as PlacarTipo, SistemaPontuacao } from "@/lib/ranking";
import CartaoResultado from "@/components/CartaoResultado";
import CartaoHorarios, { type ItemHorarioCartao } from "@/components/CartaoHorarios";

const CHAVE_LOCALSTORAGE = "placar:meuAtleta";
const INTERVALO_TICK_MS = 30_000;

interface RespostaPlacar {
  nome: string;
  sistemaPontuacao: SistemaPontuacao;
  logoUrl: string | null;
  placar: PlacarTipo;
  geradoEm: string;
}

interface OpcaoAtleta {
  id: string;
  nome: string;
  divisao: string;
}

function rotuloOpcao(o: OpcaoAtleta): string {
  return `${o.nome} — ${o.divisao}`;
}

function lerAtletaSalvo(): string | null {
  try {
    return localStorage.getItem(CHAVE_LOCALSTORAGE);
  } catch {
    return null;
  }
}

function salvarAtletaEscolhido(id: string) {
  try {
    localStorage.setItem(CHAVE_LOCALSTORAGE, id);
  } catch {
    // localStorage indisponível (modo privado, bloqueio de cookies, etc.) — segue sem persistir.
  }
}

function rotuloStatus(status: Bateria["status"]): string {
  if (status === "agendada") return "Agendada";
  if (status === "em_andamento") return "Em andamento";
  return "Concluída";
}

function raiaDoAtleta(bateria: Bateria, atletaId: string | null): number | null {
  if (!atletaId) return null;
  const r = bateria.raias.find((x) => x.atletaId === atletaId);
  return r ? r.raia : null;
}

function horarioOuCru(bateria: Bateria, dataEvento: string | null, atrasoMin: number): string {
  const { inicio } = horarioReal(bateria, dataEvento, atrasoMin);
  return formatarHorario(inicio, bateria.inicio);
}

function aquecimentoOuCru(bateria: Bateria, dataEvento: string | null, atrasoMin: number): string {
  const { aquecimento } = horarioReal(bateria, dataEvento, atrasoMin);
  return formatarHorario(aquecimento, bateria.aquecimento);
}

function mensagemEstado(estado: EstadoAtleta): string {
  switch (estado.tipo) {
    case "aquecer":
      return "Hora de aquecer";
    case "proxima":
      return "Você é a próxima";
    case "rolando":
      return "Sua bateria está rolando";
    case "concluida":
      return "Bateria concluída";
    case "aguardando":
      return `Faltam ${estado.antes} bateria${estado.antes === 1 ? "" : "s"} para sua próxima prova`;
    case "sem_bateria":
      return "";
  }
}

function MeuHorarioConteudo({ aoCarregarLogo }: { aoCarregarLogo: (url: string | null) => void }) {
  const searchParams = useSearchParams();
  const atletaUrl = searchParams.get("atleta");

  const [placarResp, setPlacarResp] = useState<RespostaPlacar | null>(null);
  const [agenda, setAgenda] = useState<DadosAgenda | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [atletaId, setAtletaId] = useState<string | null>(null);
  const [textoBusca, setTextoBusca] = useState("");
  const [agora, setAgora] = useState(() => new Date());

  // Busca os dados uma única vez (não há polling nesta página).
  useEffect(() => {
    let cancelado = false;
    async function carregar() {
      try {
        const [rp, ra] = await Promise.all([fetch("/api/placar"), fetch("/api/agenda")]);
        const [jp, ja] = await Promise.all([rp.json(), ra.json()]);
        if (!rp.ok) throw new Error(jp.erro ?? "Falha ao carregar o placar");
        if (!ra.ok) throw new Error(ja.erro ?? "Falha ao carregar a agenda");
        if (cancelado) return;
        setPlacarResp(jp as RespostaPlacar);
        setAgenda(deResposta(ja as RespostaAgenda));
        setErro(null);
        aoCarregarLogo((jp as RespostaPlacar).logoUrl ?? null);
      } catch (e) {
        if (cancelado) return;
        setErro(e instanceof Error ? e.message : "Falha ao carregar os dados");
      } finally {
        if (!cancelado) setCarregando(false);
      }
    }
    carregar();
    return () => {
      cancelado = true;
    };
  }, []);

  // Só recalcula o estado (aquecer/próxima/...) periodicamente; nunca refaz o fetch.
  useEffect(() => {
    const id = setInterval(() => setAgora(new Date()), INTERVALO_TICK_MS);
    return () => clearInterval(id);
  }, []);

  // Seleção inicial: ?atleta= na URL tem prioridade; senão, o que ficou salvo no navegador.
  useEffect(() => {
    if (atletaUrl) {
      setAtletaId(atletaUrl);
      return;
    }
    const salvo = lerAtletaSalvo();
    if (salvo) setAtletaId(salvo);
  }, [atletaUrl]);

  const opcoes = useMemo<OpcaoAtleta[]>(() => {
    if (!placarResp) return [];
    return placarResp.placar.divisoes.flatMap((d) =>
      d.linhas.map((l) => ({ id: l.atletaId, nome: l.nome, divisao: d.nome })),
    );
  }, [placarResp]);

  // Assim que o atleta selecionado é conhecido (por URL ou localStorage), mostra o nome dele no campo.
  useEffect(() => {
    if (!atletaId) return;
    const opc = opcoes.find((o) => o.id === atletaId);
    if (opc) setTextoBusca(rotuloOpcao(opc));
  }, [atletaId, opcoes]);

  function aoDigitar(valor: string) {
    setTextoBusca(valor);
    const opc = opcoes.find((o) => rotuloOpcao(o) === valor);
    if (opc) {
      setAtletaId(opc.id);
      salvarAtletaEscolhido(opc.id);
    }
  }

  const divisaoInfo = useMemo(() => {
    if (!placarResp || !atletaId) return null;
    for (const d of placarResp.placar.divisoes) {
      const linha = d.linhas.find((l) => l.atletaId === atletaId);
      if (linha) return { divisao: d, linha };
    }
    return null;
  }, [placarResp, atletaId]);

  const minhasBaterias = useMemo(() => {
    if (!agenda || !atletaId) return [];
    return bateriasDoAtleta(atletaId, agenda.baterias);
  }, [agenda, atletaId]);

  const estado = useMemo<EstadoAtleta | null>(() => {
    if (!agenda) return null;
    return estadoDoAtleta(minhasBaterias, agenda.baterias, agora, agenda.dataEvento, agenda.atrasoMin);
  }, [minhasBaterias, agenda, agora]);

  const horariosCartao = useMemo<ItemHorarioCartao[]>(() => {
    if (!agenda) return [];
    return minhasBaterias.map((b) => ({
      provaNome: provaEfetivaDaRaia(b, atletaId).nome,
      horario: horarioOuCru(b, agenda.dataEvento, agenda.atrasoMin),
      bateriaNumero: b.numero,
      raia: raiaDoAtleta(b, atletaId),
    }));
  }, [minhasBaterias, agenda, atletaId]);

  // Baterias da divisão ainda sem nenhuma raia preenchida (indica Prova 3 ainda não gerada).
  const bateriasSemRaiaNaDivisao = useMemo(() => {
    if (!agenda || !divisaoInfo) return [];
    return agenda.baterias.filter((b) => b.divisao === divisaoInfo.divisao.nome && b.raias.length === 0);
  }, [agenda, divisaoInfo]);

  const atletaNaoEncontrado = atletaId !== null && placarResp !== null && divisaoInfo === null;

  return (
    <main className="pagina" style={{ maxWidth: 720 }}>
      {erro && (
        <div className="msg erro" role="alert">
          Não foi possível carregar os dados agora ({erro}).
        </div>
      )}
      {!erro && carregando && <div className="msg">Carregando…</div>}

      <section className="painel">
        <div className="campo">
          <label htmlFor="busca-atleta">Seu nome</label>
          <input
            id="busca-atleta"
            list="lista-atletas"
            value={textoBusca}
            onChange={(e) => aoDigitar(e.target.value)}
            placeholder="Comece a digitar seu nome…"
            autoComplete="off"
          />
        </div>
        <datalist id="lista-atletas">
          {opcoes.map((o) => (
            <option key={o.id} value={rotuloOpcao(o)} />
          ))}
        </datalist>
        {!atletaId && !carregando && !erro && (
          <p className="mudo pequeno">Busque seu nome acima para ver sua categoria, posição e sua próxima bateria.</p>
        )}
      </section>

      {atletaNaoEncontrado && (
        <div className="msg erro" role="alert">
          Atleta não encontrado. Confira o nome na busca acima.
        </div>
      )}

      {divisaoInfo && agenda && estado && (
        <>
          <section className="painel">
            <div className="linha" style={{ justifyContent: "space-between" }}>
              <div>
                <div className="rotulo">{divisaoInfo.divisao.nome}</div>
                <h2>{divisaoInfo.linha.nome}</h2>
              </div>
              <div style={{ textAlign: "right" }}>
                <div className="rotulo">Posição</div>
                <div style={{ fontFamily: "var(--fonte-titulo)", fontStyle: "italic", fontWeight: 800, fontSize: "1.6rem", lineHeight: 1 }}>
                  {divisaoInfo.linha.posicao}º
                  {divisaoInfo.linha.empate && <span className="empate-marca" title="Posição empatada">*</span>}
                </div>
                <div className="mudo pequeno">{divisaoInfo.linha.total} pts</div>
                {divisaoInfo.linha.empate && (
                  <div className="mudo pequeno">* Posição empatada após todos os critérios de desempate.</div>
                )}
              </div>
            </div>

            {estado.tipo === "sem_bateria" ? (
              <div className="msg">
                Este atleta ainda não tem bateria cadastrada.
                {bateriasSemRaiaNaDivisao.length > 0 && " Raia definida após as Provas 1 e 2."}
              </div>
            ) : (
              <div className="cartao-prova">
                <div className="linha" style={{ justifyContent: "space-between" }}>
                  <h3>{mensagemEstado(estado)}</h3>
                  <span className="chip amarelo">{horarioOuCru(estado.bateria, agenda.dataEvento, agenda.atrasoMin)}</span>
                </div>
                <div className="mudo pequeno">
                  {provaEfetivaDaRaia(estado.bateria, atletaId).nome} · Bateria #{estado.bateria.numero}
                  {raiaDoAtleta(estado.bateria, atletaId) !== null ? ` · Raia ${raiaDoAtleta(estado.bateria, atletaId)}` : ""}
                </div>
              </div>
            )}
          </section>

          <CartaoResultado
            nomeCampeonato={placarResp?.nome ?? ""}
            logoUrl={placarResp?.logoUrl ?? null}
            nomeAtleta={divisaoInfo.linha.nome}
            categoria={divisaoInfo.divisao.nome}
            posicao={divisaoInfo.linha.posicao}
            total={divisaoInfo.linha.total}
          />

          {horariosCartao.length > 0 && (
            <CartaoHorarios
              nomeCampeonato={placarResp?.nome ?? ""}
              logoUrl={placarResp?.logoUrl ?? null}
              nomeAtleta={divisaoInfo.linha.nome}
              categoria={divisaoInfo.divisao.nome}
              horarios={horariosCartao}
            />
          )}

          {minhasBaterias.length > 0 && (
            <section className="painel sem-borda">
              <h3>Todas as suas baterias</h3>
              <div className="tabela-rolagem">
                <table className="tabela-simples">
                  <thead>
                    <tr>
                      <th>Prova</th>
                      <th>#</th>
                      <th>Aquecimento</th>
                      <th>Horário</th>
                      <th>Raia</th>
                      <th>Status</th>
                      <th>Resultado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {minhasBaterias.map((b) => {
                      const raia = raiaDoAtleta(b, atletaId);
                      const provaEfetiva = provaEfetivaDaRaia(b, atletaId);
                      const celula = divisaoInfo.linha.provas[provaEfetiva.id];
                      return (
                        <tr key={b.id}>
                          <td>{provaEfetiva.nome}</td>
                          <td>{b.numero}</td>
                          <td>{aquecimentoOuCru(b, agenda.dataEvento, agenda.atrasoMin)}</td>
                          <td>{horarioOuCru(b, agenda.dataEvento, agenda.atrasoMin)}</td>
                          <td>{raia !== null ? raia : <span className="mudo">—</span>}</td>
                          <td>{rotuloStatus(b.status)}</td>
                          <td>
                            {!celula || celula.colocacao === null ? (
                              <span className="mudo">—</span>
                            ) : placarResp?.sistemaPontuacao === "soma_colocacoes" ? (
                              celula.itens.map((i) => (
                                <div key={i.pontuacaoId} className="mudo pequeno">
                                  {celula.itens.length > 1 ? `${i.nome}: ` : ""}
                                  {i.colocacao ? `${i.colocacao}º — ` : ""}
                                  {i.valorTexto ?? "—"}
                                </div>
                              ))
                            ) : (
                              <>
                                {celula.colocacao}º
                                {celula.itens.map((i) => (
                                  <div key={i.pontuacaoId} className="mudo pequeno">
                                    {celula.itens.length > 1 ? `${i.nome}: ` : ""}
                                    {i.valorTexto ?? "—"}
                                  </div>
                                ))}
                              </>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
    </main>
  );
}

export default function MeuHorarioPagina() {
  const [logoUrl, setLogoUrl] = useState<string | null>(null);

  return (
    <>
      <header className="topo">
        <div className="topo-interno">
          <div className="linha">
            {logoUrl && <img src={logoUrl} alt="" className="logo-box" />}
            <div className="marca">
              <small>Agenda do atleta</small>
              <h1>Meu horário</h1>
            </div>
          </div>
          <Link className="btn sec mini" href="/">Ver placar</Link>
        </div>
      </header>
      <Suspense
        fallback={
          <main className="pagina" style={{ maxWidth: 720 }}>
            <div className="msg">Carregando…</div>
          </main>
        }
      >
        <MeuHorarioConteudo aoCarregarLogo={setLogoUrl} />
      </Suspense>
    </>
  );
}
