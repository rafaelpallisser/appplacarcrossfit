"use client";

import { useState } from "react";
import { useAdmin } from "@/components/AdminProvider";
import { supabase } from "@/lib/supabase/client";
import type { Melhor, Prova, Tipo } from "@/lib/ranking";

export const ROTULO_TIPO: Record<Tipo, string> = {
  tempo: "Tempo (mm:ss)",
  tempo_ou_reps: "Tempo ou reps (com time cap)",
  reps: "Repetições",
  carga: "Carga (kg)",
  distancia: "Distância (m)",
  pontos: "Pontos",
};

const AJUDA_TIPO: Record<Tipo, string> = {
  tempo: "Menor tempo vence.",
  tempo_ou_reps: "Quem termina fica à frente (menor tempo). Quem não termina é ordenado pelas reps feitas (maior vence).",
  reps: "Mais repetições vence (ou o contrário, se você trocar).",
  carga: "Maior carga vence (ou o contrário, se você trocar).",
  distancia: "Maior distância vence (ou o contrário, se você trocar).",
  pontos: "Mais pontos vence (ou o contrário, se você trocar).",
};

interface LinhaForm {
  chave: string;
  id: string | null;
  nome: string;
  tipo: Tipo;
  melhor: Melhor;
  peso: string;
  repsPorRound: string;
}

let contador = 0;
const novaChave = () => `n${++contador}`;

function linhaVazia(): LinhaForm {
  return { chave: novaChave(), id: null, nome: "", tipo: "reps", melhor: "maior", peso: "1", repsPorRound: "" };
}

interface Props {
  campeonatoId: string;
  prova: Prova | null;
  proximaOrdem: number;
  aoSalvar: () => Promise<void>;
  aoCancelar: () => void;
}

export default function ProvaForm({ campeonatoId, prova, proximaOrdem, aoSalvar, aoCancelar }: Props) {
  const { dados } = useAdmin();
  const [nome, setNome] = useState(prova?.nome ?? "");
  const [linhas, setLinhas] = useState<LinhaForm[]>(
    prova && prova.pontuacoes.length > 0
      ? prova.pontuacoes.map((p) => ({
          chave: novaChave(),
          id: p.id,
          nome: p.nome,
          tipo: p.tipo,
          melhor: p.melhor,
          peso: String(p.peso).replace(".", ","),
          repsPorRound: p.repsPorRound ? String(p.repsPorRound) : "",
        }))
      : [linhaVazia()],
  );
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const mudar = (chave: string, parte: Partial<LinhaForm>) =>
    setLinhas((ls) => ls.map((l) => (l.chave === chave ? { ...l, ...parte } : l)));

  function mudarTipo(chave: string, tipo: Tipo) {
    mudar(chave, { tipo, melhor: tipo === "tempo" || tipo === "tempo_ou_reps" ? "menor" : "maior" });
  }

  const removidas = prova ? prova.pontuacoes.filter((p) => !linhas.some((l) => l.id === p.id)) : [];

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    if (!nome.trim()) return setErro("Dê um nome para a prova.");
    if (linhas.length === 0) return setErro("A prova precisa de pelo menos uma pontuação.");
    const prontas: Array<{ linha: LinhaForm; peso: number; reps: number | null }> = [];
    for (const [i, l] of linhas.entries()) {
      if (!l.nome.trim()) return setErro(`Dê um nome para a pontuação ${i + 1} (ex.: Tempo, Carga máxima).`);
      const peso = Number(l.peso.replace(",", "."));
      if (!Number.isFinite(peso) || peso <= 0) return setErro(`O peso da pontuação "${l.nome}" deve ser um número maior que zero.`);
      let reps: number | null = null;
      if (l.repsPorRound.trim() !== "") {
        reps = Number(l.repsPorRound);
        if (!Number.isInteger(reps) || reps <= 0) return setErro(`Reps por round de "${l.nome}" deve ser um número inteiro maior que zero.`);
      }
      prontas.push({ linha: l, peso, reps });
    }

    setOcupado(true);
    try {
      const db = supabase();
      let provaId = prova?.id ?? null;
      if (provaId) {
        const { error } = await db.from("provas").update({ nome: nome.trim() }).eq("id", provaId);
        if (error) throw error;
      } else {
        const { data, error } = await db
          .from("provas")
          .insert({ campeonato_id: campeonatoId, nome: nome.trim(), ordem: proximaOrdem, mostrar_no_placar: false })
          .select("id")
          .single();
        if (error) throw error;
        provaId = data.id as string;
      }

      if (removidas.length > 0) {
        const { error } = await db.from("pontuacoes").delete().in("id", removidas.map((r) => r.id));
        if (error) throw error;
      }

      for (const [i, { linha, peso, reps }] of prontas.entries()) {
        const campos = {
          nome: linha.nome.trim(),
          tipo: linha.tipo,
          melhor: linha.tipo === "tempo_ou_reps" ? "menor" : linha.melhor,
          peso,
          reps_por_round: linha.tipo === "reps" || linha.tipo === "tempo_ou_reps" ? reps : null,
          ordem: i,
        };
        if (linha.id) {
          const { error } = await db.from("pontuacoes").update(campos).eq("id", linha.id);
          if (error) throw error;
        } else {
          const { error } = await db.from("pontuacoes").insert({ ...campos, prova_id: provaId });
          if (error) throw error;
        }
      }
      await aoSalvar();
    } catch (err) {
      const m = err instanceof Error ? err.message : (err as { message?: string })?.message;
      setErro(`Não foi possível salvar: ${m ?? "erro desconhecido"}`);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <form className="painel" onSubmit={salvar}>
      <h2>{prova ? "Editar prova" : "Nova prova"}</h2>
      <div className="campo">
        <label htmlFor="prova-nome">Nome da prova</label>
        <input id="prova-nome" value={nome} onChange={(e) => setNome(e.target.value)} maxLength={80} placeholder="Ex.: Prova 1 - EMOM Wall Ball" autoFocus />
      </div>
      {!prova && (
        <p className="mudo pequeno" style={{ margin: 0 }}>
          Esta prova começa oculta do placar público. Depois de lançar os resultados, habilite a exibição na tela
          &quot;Lançar&quot;.
        </p>
      )}

      <span className="rotulo">Pontuações da prova</span>
      {dados.sistemaPontuacao === "soma_colocacoes" && (
        <p className="mudo pequeno" style={{ margin: 0 }}>
          Sistema &quot;Soma das colocações&quot; ativo: a ordem das pontuações abaixo importa para o desempate — a
          1ª cadastrada é a &quot;A&quot;, a 2ª é a &quot;B&quot;.
        </p>
      )}
      {linhas.map((l, i) => (
        <div key={l.chave} className="pont-linha">
          <div className="campo" style={{ gridColumn: "span 1" }}>
            <label htmlFor={`pn-${l.chave}`}>Nome</label>
            <input id={`pn-${l.chave}`} value={l.nome} onChange={(e) => mudar(l.chave, { nome: e.target.value })} maxLength={60} placeholder={i === 0 ? "Ex.: Tempo" : "Ex.: Carga máxima"} />
          </div>
          <div className="campo">
            <label htmlFor={`pt-${l.chave}`}>Tipo</label>
            <select id={`pt-${l.chave}`} value={l.tipo} onChange={(e) => mudarTipo(l.chave, e.target.value as Tipo)}>
              {(Object.keys(ROTULO_TIPO) as Tipo[]).map((t) => (
                <option key={t} value={t}>{ROTULO_TIPO[t]}</option>
              ))}
            </select>
          </div>
          <div className="campo">
            <label htmlFor={`pm-${l.chave}`}>Quem vence</label>
            <select
              id={`pm-${l.chave}`}
              value={l.tipo === "tempo_ou_reps" ? "menor" : l.melhor}
              disabled={l.tipo === "tempo_ou_reps"}
              onChange={(e) => mudar(l.chave, { melhor: e.target.value as Melhor })}
            >
              <option value="menor">Menor valor</option>
              <option value="maior">Maior valor</option>
            </select>
          </div>
          <div className="campo">
            <label htmlFor={`pp-${l.chave}`}>Peso</label>
            <input id={`pp-${l.chave}`} inputMode="decimal" value={l.peso} onChange={(e) => mudar(l.chave, { peso: e.target.value })} />
          </div>
          {(l.tipo === "reps" || l.tipo === "tempo_ou_reps") && (
            <div className="campo">
              <label htmlFor={`pr-${l.chave}`}>Reps por round (opcional)</label>
              <input id={`pr-${l.chave}`} inputMode="numeric" value={l.repsPorRound} onChange={(e) => mudar(l.chave, { repsPorRound: e.target.value })} placeholder="Ex.: 15" />
            </div>
          )}
          <button
            type="button"
            className="btn perigo mini"
            disabled={linhas.length === 1}
            onClick={() => setLinhas((ls) => ls.filter((x) => x.chave !== l.chave))}
            aria-label={`Remover pontuação ${l.nome || i + 1}`}
          >
            Remover
          </button>
          <p className="mudo pequeno" style={{ gridColumn: "1 / -1", margin: 0 }}>
            {AJUDA_TIPO[l.tipo]}
            {l.repsPorRound ? " No lançamento, aceita rounds+reps (ex.: 5+12)." : ""}
          </p>
        </div>
      ))}
      <div>
        <button type="button" className="btn sec mini" onClick={() => setLinhas((ls) => [...ls, linhaVazia()])}>
          + Adicionar pontuação
        </button>
      </div>
      <p className="mudo pequeno" style={{ margin: 0 }}>
        Cada pontuação é ranqueada separadamente. Os pontos da prova são a soma dos pontos de cada pontuação multiplicados pelo peso.
      </p>

      {removidas.length > 0 && (
        <div className="msg erro" role="alert">
          Atenção: ao salvar, {removidas.length === 1 ? "a pontuação" : "as pontuações"} {removidas.map((r) => `"${r.nome}"`).join(", ")} e os resultados já lançados nela serão apagados.
        </div>
      )}
      {erro && <div className="msg erro" role="alert">{erro}</div>}
      <div className="linha">
        <button className="btn" type="submit" disabled={ocupado}>{ocupado ? "Salvando…" : "Salvar prova"}</button>
        <button className="btn sec" type="button" onClick={aoCancelar} disabled={ocupado}>Cancelar</button>
      </div>
    </form>
  );
}
