"use client";

import { useState } from "react";
import { useAdmin } from "@/components/AdminProvider";
import ProvaForm, { ROTULO_TIPO } from "@/components/ProvaForm";
import { supabase } from "@/lib/supabase/client";
import type { Prova } from "@/lib/ranking";

export default function Provas() {
  const { dados, recarregar } = useAdmin();
  const [editando, setEditando] = useState<Prova | "nova" | null>(null);
  const [confirmando, setConfirmando] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const proximaOrdem = dados.provas.reduce((m, p) => Math.max(m, p.ordem), 0) + 1;
  const resultadosPorProva = (p: Prova) => {
    const ids = new Set(p.pontuacoes.map((x) => x.id));
    return dados.resultados.filter((r) => ids.has(r.pontuacaoId)).length;
  };

  async function mover(i: number, delta: -1 | 1) {
    const a = dados.provas[i];
    const b = dados.provas[i + delta];
    if (!a || !b) return;
    setErro(null);
    setOcupado(true);
    try {
      const db = supabase();
      // Garante ordens distintas mesmo se duas provas tiverem o mesmo número.
      const ordemA = i + delta + 1;
      const ordemB = i + 1;
      const r1 = await db.from("provas").update({ ordem: ordemA }).eq("id", a.id);
      if (r1.error) throw r1.error;
      const r2 = await db.from("provas").update({ ordem: ordemB }).eq("id", b.id);
      if (r2.error) throw r2.error;
      // Renumera o restante para manter a sequência.
      for (const [k, p] of dados.provas.entries()) {
        if (p.id === a.id || p.id === b.id) continue;
        if (p.ordem !== k + 1) {
          const r = await db.from("provas").update({ ordem: k + 1 }).eq("id", p.id);
          if (r.error) throw r.error;
        }
      }
      await recarregar();
    } catch (e) {
      setErro(`Não foi possível reordenar: ${(e as { message?: string }).message ?? "erro"}`);
    } finally {
      setOcupado(false);
    }
  }

  async function excluir(p: Prova) {
    setErro(null);
    setOcupado(true);
    try {
      const { error } = await supabase().from("provas").delete().eq("id", p.id);
      if (error) throw error;
      setConfirmando(null);
      await recarregar();
    } catch (e) {
      setErro(`Não foi possível excluir: ${(e as { message?: string }).message ?? "erro"}`);
    } finally {
      setOcupado(false);
    }
  }

  if (!dados.campeonatoId) {
    return <div className="msg erro">Nenhum campeonato no banco. Rode o script supabase/schema.sql.</div>;
  }

  return (
    <>
      <div className="linha">
        <h2 className="espaco">Provas</h2>
        {editando === null && (
          <button type="button" className="btn" onClick={() => setEditando("nova")}>+ Nova prova</button>
        )}
      </div>

      {erro && <div className="msg erro" role="alert">{erro}</div>}

      {dados.sistemaPontuacao === "soma_colocacoes" && (
        <p className="mudo pequeno" style={{ margin: "0 0 12px" }}>
          Sistema de pontuação atual: <b>Soma das colocações</b>. A ordem das provas abaixo importa para o
          desempate: a 1ª é a Prova 1, a 2ª é a Prova 2, a 3ª é a Prova 3; dentro de cada prova, a 1ª pontuação
          cadastrada é a &quot;A&quot; e a 2ª é a &quot;B&quot;.
        </p>
      )}

      {editando !== null && (
        <ProvaForm
          key={editando === "nova" ? "nova" : editando.id}
          campeonatoId={dados.campeonatoId}
          prova={editando === "nova" ? null : editando}
          proximaOrdem={proximaOrdem}
          aoSalvar={async () => {
            await recarregar();
            setEditando(null);
          }}
          aoCancelar={() => setEditando(null)}
        />
      )}

      {dados.provas.length === 0 && editando === null && (
        <div className="msg">Nenhuma prova cadastrada ainda. Clique em “Nova prova” para começar.</div>
      )}

      {dados.provas.map((p, i) => {
        const n = resultadosPorProva(p);
        return (
          <article className="cartao-prova" key={p.id}>
            <div className="linha" style={{ alignItems: "flex-start", flexWrap: "nowrap" }}>
              <span className="num">{i + 1}</span>
              <div className="espaco">
                <h3>{p.nome}</h3>
                <div className="linha" style={{ marginTop: 6 }}>
                  {p.pontuacoes.map((x) => (
                    <span key={x.id} className="chip amarelo">
                      {x.nome} · {ROTULO_TIPO[x.tipo].split(" (")[0]}
                      {x.peso !== 1 ? ` · peso ${String(x.peso).replace(".", ",")}` : ""}
                    </span>
                  ))}
                </div>
                <p className="mudo pequeno" style={{ margin: "6px 0 0" }}>
                  {n === 0 ? "Sem resultados lançados." : `${n} resultado${n === 1 ? "" : "s"} lançado${n === 1 ? "" : "s"}.`}
                  {" "}
                  {p.mostrarNoPlacar ? "Visível no placar público." : "Oculta do placar público (ajuste em “Lançar”)."}
                </p>
              </div>
            </div>
            <div className="linha">
              <button type="button" className="btn sec mini" disabled={ocupado || i === 0} onClick={() => mover(i, -1)} aria-label={`Subir ${p.nome}`}>↑</button>
              <button type="button" className="btn sec mini" disabled={ocupado || i === dados.provas.length - 1} onClick={() => mover(i, 1)} aria-label={`Descer ${p.nome}`}>↓</button>
              <button type="button" className="btn sec mini" disabled={ocupado || editando !== null} onClick={() => setEditando(p)}>Editar</button>
              <span className="espaco" />
              {confirmando === p.id ? (
                <>
                  <span className="pequeno" style={{ color: "var(--erro)" }}>
                    Apagar esta prova{n > 0 ? ` e seus ${n} resultados` : ""}?
                  </span>
                  <button type="button" className="btn perigo mini" disabled={ocupado} onClick={() => excluir(p)}>Sim, apagar</button>
                  <button type="button" className="btn sec mini" onClick={() => setConfirmando(null)}>Não</button>
                </>
              ) : (
                <button type="button" className="btn perigo mini" disabled={ocupado} onClick={() => setConfirmando(p.id)}>Excluir</button>
              )}
            </div>
          </article>
        );
      })}
    </>
  );
}
