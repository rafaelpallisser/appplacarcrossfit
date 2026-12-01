"use client";

import { useCallback, useEffect, useState } from "react";
import { useAdmin, type Papel } from "@/components/AdminProvider";
import { supabase } from "@/lib/supabase/client";

interface Linha {
  id: string;
  email: string | null;
  papel: Papel;
  criado_em: string;
}

const ROTULO: Record<Papel, string> = { pendente: "Pendente", organizador: "Organizador", admin: "Administrador" };

export default function Organizadores() {
  const { perfil } = useAdmin();
  const [linhas, setLinhas] = useState<Linha[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    const { data, error } = await supabase().from("perfis").select("id,email,papel,criado_em").order("criado_em", { ascending: false });
    if (error) return setErro(error.message);
    setLinhas(data as Linha[]);
  }, []);

  useEffect(() => {
    if (perfil.papel === "admin") carregar();
  }, [perfil.papel, carregar]);

  async function definir(id: string, papel: Papel) {
    setOcupado(id);
    setErro(null);
    const { error } = await supabase().from("perfis").update({ papel }).eq("id", id);
    setOcupado(null);
    if (error) return setErro(`Não foi possível alterar: ${error.message}`);
    await carregar();
  }

  if (perfil.papel !== "admin") {
    return <div className="msg erro">Só administradores acessam esta página.</div>;
  }

  const ordem: Record<Papel, number> = { pendente: 0, organizador: 1, admin: 2 };
  const lista = [...(linhas ?? [])].sort((a, b) => ordem[a.papel] - ordem[b.papel]);
  const pendentes = lista.filter((l) => l.papel === "pendente").length;

  return (
    <>
      <h2>Organizadores</h2>
      <p className="mudo" style={{ margin: 0 }}>
        {pendentes > 0 ? `${pendentes} pedido${pendentes === 1 ? "" : "s"} aguardando aprovação.` : "Nenhum pedido pendente."}
      </p>
      {erro && <div className="msg erro" role="alert">{erro}</div>}
      {!linhas && !erro && <div className="msg">Carregando…</div>}
      {linhas && (
        <div className="tabela-rolagem">
          <table className="tabela-simples">
            <thead>
              <tr><th>E-mail</th><th>Situação</th><th style={{ width: 1 }} /></tr>
            </thead>
            <tbody>
              {lista.map((l) => {
                const eu = l.id === perfil.id;
                return (
                  <tr key={l.id}>
                    <td>{l.email ?? "(sem e-mail)"}{eu ? " (você)" : ""}</td>
                    <td><span className={`chip ${l.papel === "pendente" ? "amarelo" : ""}`}>{ROTULO[l.papel]}</span></td>
                    <td>
                      <div className="linha" style={{ flexWrap: "nowrap" }}>
                        {l.papel === "pendente" && (
                          <button type="button" className="btn mini" disabled={ocupado === l.id} onClick={() => definir(l.id, "organizador")}>Aprovar</button>
                        )}
                        {l.papel === "organizador" && (
                          <>
                            <button type="button" className="btn sec mini" disabled={ocupado === l.id} onClick={() => definir(l.id, "admin")}>Tornar admin</button>
                            <button type="button" className="btn perigo mini" disabled={ocupado === l.id} onClick={() => definir(l.id, "pendente")}>Revogar</button>
                          </>
                        )}
                        {l.papel === "admin" && !eu && (
                          <button type="button" className="btn perigo mini" disabled={ocupado === l.id} onClick={() => definir(l.id, "organizador")}>Rebaixar</button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
