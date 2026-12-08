"use client";

import { useMemo, useState } from "react";
import { useAdmin } from "@/components/AdminProvider";
import { TabelaDivisao } from "@/components/Placar";
import { calcularPlacar } from "@/lib/ranking";

export default function PlacarCompleto() {
  const { dados } = useAdmin();
  const [selecionada, setSelecionada] = useState<string | null>(null);
  const [provaFiltro, setProvaFiltro] = useState<string | null>(null);

  const placar = useMemo(() => {
    const dadosCompletos = {
      ...dados,
      provas: dados.provas.map((p) => ({ ...p, mostrarNoPlacar: true })),
    };
    return calcularPlacar(dadosCompletos);
  }, [dados]);

  const provasOcultas = dados.provas.filter((p) => !p.mostrarNoPlacar);

  const divisoes = placar.divisoes;
  const atual = divisoes.find((d) => d.nome === selecionada) ?? divisoes[0];
  const provaFiltroValido = atual && provaFiltro && atual.provas.some((p) => p.id === provaFiltro) ? provaFiltro : null;

  return (
    <>
      <div className="painel">
        <h2>Placar completo</h2>
        <p className="mudo pequeno" style={{ margin: 0 }}>
          Esta tela mostra o total real de cada atleta, incluindo provas que estejam ocultas do placar público.
          Use para conferir e anunciar o resultado final — o público continua vendo só o que está liberado em{" "}
          <b>Lançar</b>.
        </p>
      </div>

      {provasOcultas.length > 0 && (
        <div className="msg" role="status">
          Provas ainda ocultas do público: {provasOcultas.map((p) => p.nome).join(", ")}. Elas já entram no total
          abaixo, mas o público não vê os pontos até você liberar em <b>Lançar</b>.
        </div>
      )}

      {divisoes.length === 0 && <div className="msg">Nenhum atleta cadastrado ainda.</div>}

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
            <label className="rotulo" htmlFor="filtro-prova-completo">Prova</label>
            <select
              id="filtro-prova-completo"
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
          <TabelaDivisao divisao={atual} provaFiltro={provaFiltroValido} sistemaPontuacao={dados.sistemaPontuacao} />
        </>
      )}
    </>
  );
}
