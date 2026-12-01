"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { supabase, supabaseConfigurado } from "@/lib/supabase/client";

export default function Entrar() {
  const router = useRouter();
  const [modo, setModo] = useState<"entrar" | "criar">("entrar");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setAviso(null);
    if (!supabaseConfigurado) {
      setErro("O Supabase ainda não foi configurado (veja o README).");
      return;
    }
    if (modo === "criar" && senha.length < 8) {
      setErro("Use uma senha com pelo menos 8 caracteres.");
      return;
    }
    setOcupado(true);
    try {
      if (modo === "entrar") {
        const { error } = await supabase().auth.signInWithPassword({ email: email.trim(), password: senha });
        if (error) throw new Error(traduzir(error.message));
        router.push("/admin");
      } else {
        const { data, error } = await supabase().auth.signUp({ email: email.trim(), password: senha });
        if (error) throw new Error(traduzir(error.message));
        if (data.session) {
          router.push("/admin");
        } else {
          setAviso("Conta criada. Se o Supabase pediu confirmação, abra o e-mail que você recebeu e confirme. Depois, aguarde o administrador aprovar o seu acesso e entre.");
          setModo("entrar");
        }
      }
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Algo deu errado. Tente de novo.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <>
      <header className="topo">
        <div className="topo-interno">
          <div className="marca">
            <small>Área dos organizadores</small>
            <h1>Entrar</h1>
          </div>
          <Link className="btn sec mini" href="/">Ver placar</Link>
        </div>
      </header>
      <main className="pagina" style={{ maxWidth: 480 }}>
        <div className="abas" role="tablist" aria-label="Acesso">
          <button type="button" role="tab" className="aba" aria-selected={modo === "entrar"} onClick={() => setModo("entrar")}>Entrar</button>
          <button type="button" role="tab" className="aba" aria-selected={modo === "criar"} onClick={() => setModo("criar")}>Criar conta</button>
        </div>
        <form className="painel" onSubmit={enviar}>
          {modo === "criar" && (
            <p className="mudo pequeno">
              Depois de criar a conta, o administrador precisa aprovar o seu acesso antes de você cadastrar provas ou lançar resultados.
            </p>
          )}
          <div className="campo">
            <label htmlFor="email">E-mail</label>
            <input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="campo">
            <label htmlFor="senha">Senha</label>
            <input
              id="senha"
              type="password"
              autoComplete={modo === "entrar" ? "current-password" : "new-password"}
              required
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
            />
          </div>
          {erro && <div className="msg erro" role="alert">{erro}</div>}
          {aviso && <div className="msg ok" role="status">{aviso}</div>}
          <button className="btn" type="submit" disabled={ocupado}>
            {ocupado ? "Aguarde…" : modo === "entrar" ? "Entrar" : "Criar conta"}
          </button>
        </form>
      </main>
    </>
  );
}

function traduzir(msg: string): string {
  const m = msg.toLowerCase();
  if (m.includes("invalid login")) return "E-mail ou senha incorretos.";
  if (m.includes("email not confirmed")) return "Confirme o e-mail pelo link que enviamos antes de entrar.";
  if (m.includes("already registered")) return "Este e-mail já tem conta. Use a aba Entrar.";
  if (m.includes("rate limit")) return "Muitas tentativas. Espere alguns minutos e tente de novo.";
  if (m.includes("password")) return "Senha inválida. Use pelo menos 8 caracteres.";
  return msg;
}
