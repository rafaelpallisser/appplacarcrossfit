"use client";

import Link from "next/link";
import { useState } from "react";
import { useAdmin } from "@/components/AdminProvider";
import { supabase } from "@/lib/supabase/client";

export default function Inicio() {
  const { dados, recarregar } = useAdmin();
  const [nome, setNome] = useState(dados.nome);
  const [estado, setEstado] = useState<"" | "salvando" | "salvo" | "erro">("");
  const [erro, setErro] = useState("");

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!dados.campeonatoId || !nome.trim()) return;
    setEstado("salvando");
    const { error } = await supabase().from("campeonato").update({ nome: nome.trim() }).eq("id", dados.campeonatoId);
    if (error) {
      setErro(error.message);
      setEstado("erro");
      return;
    }
    await recarregar();
    setEstado("salvo");
  }

  const divisoes = new Set(dados.atletas.map((a) => a.divisao.trim()).filter(Boolean)).size;

  return (
    <>
      {!dados.campeonatoId && (
        <div className="msg erro" role="alert">
          Nenhum campeonato encontrado no banco. Rode o script supabase/schema.sql no Supabase (ele cria o campeonato).
        </div>
      )}
      <form className="painel" onSubmit={salvar}>
        <h2>Nome do campeonato</h2>
        <div className="linha">
          <div className="campo espaco" style={{ minWidth: 220 }}>
            <label htmlFor="nome-camp">Aparece no topo do placar</label>
            <input id="nome-camp" value={nome} onChange={(e) => { setNome(e.target.value); setEstado(""); }} maxLength={80} />
          </div>
          <button className="btn" type="submit" disabled={estado === "salvando" || !dados.campeonatoId}>Salvar</button>
        </div>
        {estado === "salvo" && <div className="msg ok" role="status">Nome atualizado.</div>}
        {estado === "erro" && <div className="msg erro" role="alert">Não foi possível salvar: {erro}</div>}
      </form>

      <div className="grade-2">
        <div className="painel sem-borda"><span className="rotulo">Provas</span><h2>{dados.provas.length}</h2></div>
        <div className="painel sem-borda"><span className="rotulo">Atletas</span><h2>{dados.atletas.length}</h2></div>
        <div className="painel sem-borda"><span className="rotulo">Categorias</span><h2>{divisoes}</h2></div>
        <div className="painel sem-borda"><span className="rotulo">Resultados lançados</span><h2>{dados.resultados.length}</h2></div>
      </div>

      <div className="painel">
        <h2>Como usar</h2>
        <ol style={{ margin: 0, paddingLeft: "1.2em", display: "flex", flexDirection: "column", gap: 6 }}>
          <li><Link href="/admin/provas">Provas</Link>: cadastre cada prova e suas pontuações (tempo, reps, carga, tempo ou reps...).</li>
          <li><Link href="/admin/atletas">Atletas</Link>: cole a lista de inscritos no formato <b>Nome; Categoria</b>.</li>
          <li><Link href="/admin/lancar">Lançar</Link>: escolha a prova e a categoria e digite os resultados. O placar público atualiza a cada 10 segundos.</li>
        </ol>
      </div>
    </>
  );
}
