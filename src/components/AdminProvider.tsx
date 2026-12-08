"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { supabase, supabaseConfigurado } from "@/lib/supabase/client";
import { carregarCampeonato, type DadosCampeonato } from "@/lib/supabase/dados";
import { carregarAgenda } from "@/lib/supabase/agenda-dados";
import type { DadosAgenda } from "@/lib/agenda";

export type Papel = "pendente" | "organizador" | "admin";

interface Perfil {
  id: string;
  email: string | null;
  papel: Papel;
}

interface Contexto {
  perfil: Perfil;
  dados: DadosCampeonato;
  agenda: DadosAgenda;
  recarregar: () => Promise<void>;
}

const Ctx = createContext<Contexto | null>(null);

export function useAdmin(): Contexto {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAdmin fora do AdminProvider");
  return c;
}

const VAZIO: DadosCampeonato = {
  campeonatoId: null,
  nome: "Campeonato",
  sistemaPontuacao: "tabela_b",
  logoUrl: null,
  provas: [],
  atletas: [],
  resultados: [],
};
const VAZIO_AGENDA: DadosAgenda = { dataEvento: null, atrasoMin: 0, baterias: [] };

type Estado =
  | { tipo: "carregando" }
  | { tipo: "sem-config" }
  | { tipo: "deslogado" }
  | { tipo: "erro"; mensagem: string }
  | { tipo: "pendente"; email: string | null }
  | { tipo: "pronto"; perfil: Perfil };

const LINKS = [
  { href: "/admin", rotulo: "Início" },
  { href: "/admin/provas", rotulo: "Provas" },
  { href: "/admin/atletas", rotulo: "Atletas" },
  { href: "/admin/lancar", rotulo: "Lançar" },
  { href: "/admin/baterias", rotulo: "Baterias" },
  { href: "/admin/placar", rotulo: "Placar completo" },
];

export default function AdminProvider({ children }: { children: React.ReactNode }) {
  const caminho = usePathname();
  const [estado, setEstado] = useState<Estado>({ tipo: "carregando" });
  const [dados, setDados] = useState<DadosCampeonato>(VAZIO);
  const [agenda, setAgenda] = useState<DadosAgenda>(VAZIO_AGENDA);

  const recarregar = useCallback(async () => {
    const d = await carregarCampeonato(supabase());
    setDados(d);
    const a = await carregarAgenda(supabase(), d);
    setAgenda(a);
  }, []);

  const avaliar = useCallback(
    async (userId: string | null) => {
      if (!userId) {
        setEstado({ tipo: "deslogado" });
        return;
      }
      const { data, error } = await supabase()
        .from("perfis")
        .select("id,email,papel")
        .eq("id", userId)
        .maybeSingle();
      if (error) {
        setEstado({ tipo: "erro", mensagem: error.message });
        return;
      }
      if (!data) {
        setEstado({
          tipo: "erro",
          mensagem: "Seu perfil não foi encontrado. Confirme que o script supabase/schema.sql foi executado.",
        });
        return;
      }
      const perfil = data as Perfil;
      if (perfil.papel === "pendente") {
        setEstado({ tipo: "pendente", email: perfil.email });
        return;
      }
      try {
        await recarregar();
        setEstado({ tipo: "pronto", perfil });
      } catch (e) {
        setEstado({ tipo: "erro", mensagem: e instanceof Error ? e.message : "Falha ao carregar os dados" });
      }
    },
    [recarregar],
  );

  useEffect(() => {
    if (!supabaseConfigurado) {
      setEstado({ tipo: "sem-config" });
      return;
    }
    const db = supabase();
    db.auth.getSession().then(({ data }) => avaliar(data.session?.user.id ?? null));
    const { data: sub } = db.auth.onAuthStateChange((evento, sessao) => {
      if (evento === "INITIAL_SESSION" || evento === "TOKEN_REFRESHED") return;
      avaliar(sessao?.user.id ?? null);
    });
    return () => sub.subscription.unsubscribe();
  }, [avaliar]);

  const sair = async () => {
    await supabase().auth.signOut();
    setEstado({ tipo: "deslogado" });
  };

  const valor = useMemo<Contexto | null>(
    () => (estado.tipo === "pronto" ? { perfil: estado.perfil, dados, agenda, recarregar } : null),
    [estado, dados, agenda, recarregar],
  );

  const cabecalho = (extra?: React.ReactNode) => (
    <header className="topo">
      <div className="topo-interno">
        <div className="linha">
          {dados.logoUrl && <img src={dados.logoUrl} alt="" className="logo-box" />}
          <div className="marca">
            <small>Área dos organizadores</small>
            <h1>{dados.nome}</h1>
          </div>
        </div>
        <div className="linha">
          <Link className="btn sec mini" href="/">Ver placar</Link>
          {extra}
        </div>
      </div>
    </header>
  );

  if (estado.tipo === "pronto" && valor) {
    const links = estado.perfil.papel === "admin" ? [...LINKS, { href: "/admin/organizadores", rotulo: "Organizadores" }] : LINKS;
    return (
      <Ctx.Provider value={valor}>
        {cabecalho(
          <button type="button" className="btn sec mini" onClick={sair}>
            Sair
          </button>,
        )}
        <main className="pagina">
          <nav className="nav" aria-label="Seções">
            {links.map((l) => (
              <Link key={l.href} href={l.href} aria-current={caminho === l.href ? "page" : undefined}>
                {l.rotulo}
              </Link>
            ))}
          </nav>
          {children}
        </main>
      </Ctx.Provider>
    );
  }

  return (
    <>
      {cabecalho()}
      <main className="pagina">
        {estado.tipo === "carregando" && <div className="msg">Carregando…</div>}
        {estado.tipo === "sem-config" && (
          <div className="msg erro">
            O Supabase ainda não foi configurado. Defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY (veja o README).
          </div>
        )}
        {estado.tipo === "deslogado" && (
          <div className="painel">
            <h2>Entre para continuar</h2>
            <p className="mudo">Esta área é só para organizadores aprovados.</p>
            <div className="linha">
              <Link className="btn" href="/entrar">Entrar ou criar conta</Link>
            </div>
          </div>
        )}
        {estado.tipo === "pendente" && (
          <div className="painel">
            <h2>Aguardando aprovação</h2>
            <p>
              Sua conta{estado.email ? ` (${estado.email})` : ""} foi criada, mas ainda não foi aprovada. Peça ao administrador para liberar o seu acesso e atualize esta página.
            </p>
            <div className="linha">
              <button type="button" className="btn" onClick={() => window.location.reload()}>Atualizar</button>
              <button type="button" className="btn sec" onClick={sair}>Sair</button>
            </div>
          </div>
        )}
        {estado.tipo === "erro" && <div className="msg erro" role="alert">{estado.mensagem}</div>}
      </main>
    </>
  );
}
