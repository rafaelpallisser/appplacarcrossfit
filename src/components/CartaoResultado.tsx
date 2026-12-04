"use client";

import { useState } from "react";
import {
  LARGURA,
  COR_FUNDO,
  COR_AMARELO,
  COR_PAINEL,
  COR_TEXTO,
  carregarFonte,
  desenharListrasCanto,
  caminhoRetanguloArredondado,
  desenharFita,
  desenharCampeonato,
  desenharLogo,
  desenharPainelAtleta,
} from "./cartao/canvasUtils";

interface Props {
  nomeCampeonato: string;
  logoUrl: string | null;
  nomeAtleta: string;
  categoria: string;
  posicao: number;
  total: number;
  empate: boolean;
}

const ALTURA = 1350;

/** Caixa com borda amarela grossa e a colocação em destaque — o elemento principal do cartão. */
function desenharCaixaPosicao(ctx: CanvasRenderingContext2D, posicao: number, empate: boolean, topo: number, altura: number) {
  const x = 80;
  const w = LARGURA - 160;
  caminhoRetanguloArredondado(ctx, x, topo, w, altura, 26);
  ctx.fillStyle = COR_PAINEL;
  ctx.fill();
  ctx.lineWidth = 9;
  ctx.strokeStyle = COR_AMARELO;
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = COR_TEXTO;
  ctx.font = 'italic 800 230px "Barlow Condensed"';
  ctx.fillText(`${posicao}º`, LARGURA / 2, topo + altura / 2 + 78);

  ctx.fillStyle = COR_AMARELO;
  ctx.font = 'italic 700 30px "Barlow Condensed"';
  ctx.fillText(empate ? "LUGAR GERAL · POSIÇÃO EMPATADA" : "LUGAR GERAL", LARGURA / 2, topo + altura - 34);
}

async function desenharCartao(props: Props, comLogo: boolean): Promise<HTMLCanvasElement> {
  const canvas = document.createElement("canvas");
  canvas.width = LARGURA;
  canvas.height = ALTURA;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas não suportado neste navegador");

  await Promise.all([
    carregarFonte('italic 800 60px "Barlow Condensed"'),
    carregarFonte('italic 700 60px "Barlow Condensed"'),
    carregarFonte('700 60px "Barlow"'),
  ]);

  ctx.fillStyle = COR_FUNDO;
  ctx.fillRect(0, 0, LARGURA, ALTURA);
  desenharListrasCanto(ctx, "tl", ALTURA);
  desenharListrasCanto(ctx, "br", ALTURA);
  ctx.fillStyle = COR_AMARELO;
  ctx.fillRect(0, 0, LARGURA, 20);
  ctx.fillRect(0, ALTURA - 20, LARGURA, 20);

  const temLogo = comLogo && !!props.logoUrl;
  const alturaRibbon = 100;
  const alturaCampeonato = 64;
  const alturaLogo = 220;
  const alturaBox = 380;
  const alturaPainel = 260;
  const vaoRibbon = 26;
  const vaoCampeonato = 30;
  const vaoLogo = 34;
  const vaoBox = 34;

  const total =
    alturaRibbon +
    vaoRibbon +
    alturaCampeonato +
    vaoCampeonato +
    (temLogo ? alturaLogo + vaoLogo : 0) +
    alturaBox +
    vaoBox +
    alturaPainel;
  const usavel = ALTURA - 40;
  const y0 = 20 + Math.max(30, (usavel - total) / 2);

  let y = y0;
  desenharFita(ctx, "RESULTADO", y);
  y += alturaRibbon + vaoRibbon;

  y += desenharCampeonato(ctx, props.nomeCampeonato, y) + vaoCampeonato;

  if (temLogo && props.logoUrl) {
    await desenharLogo(ctx, props.logoUrl, y, alturaLogo);
    y += alturaLogo + vaoLogo;
  }

  desenharCaixaPosicao(ctx, props.posicao, props.empate, y, alturaBox);
  y += alturaBox + vaoBox;

  desenharPainelAtleta(ctx, props.nomeAtleta, props.categoria, y, alturaPainel);

  return canvas;
}

type Estado = "" | "gerando" | "pronta" | "erro";

export default function CartaoResultado(props: Props) {
  const [estado, setEstado] = useState<Estado>("");
  const [erro, setErro] = useState("");
  const [imagemUrl, setImagemUrl] = useState<string | null>(null);
  const [avisoSemLogo, setAvisoSemLogo] = useState(false);

  async function gerar() {
    setEstado("gerando");
    setErro("");
    setAvisoSemLogo(false);
    try {
      let canvas: HTMLCanvasElement;
      let semLogo = false;
      try {
        canvas = await desenharCartao(props, true);
      } catch {
        // Provável bloqueio de CORS ao carregar a logo — gera de novo sem ela, em vez de falhar tudo.
        canvas = await desenharCartao(props, false);
        semLogo = true;
      }
      let url: string;
      try {
        url = canvas.toDataURL("image/png");
      } catch {
        // Canvas "contaminado" pela logo (CORS) — a única saída é refazer sem ela.
        canvas = await desenharCartao(props, false);
        url = canvas.toDataURL("image/png");
        semLogo = true;
      }
      setImagemUrl(url);
      setAvisoSemLogo(semLogo && !!props.logoUrl);
      setEstado("pronta");
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível gerar a imagem");
      setEstado("erro");
    }
  }

  return (
    <section className="painel sem-borda">
      <h3>Compartilhar resultado</h3>
      {estado !== "pronta" && (
        <div className="linha">
          <button type="button" className="btn" onClick={gerar} disabled={estado === "gerando"}>
            {estado === "gerando" ? "Gerando…" : "Gerar imagem para compartilhar"}
          </button>
        </div>
      )}
      {estado === "erro" && <div className="msg erro" role="alert">{erro}</div>}
      {estado === "pronta" && imagemUrl && (
        <>
          <img src={imagemUrl} alt="Cartão de resultado" style={{ maxWidth: 320, width: "100%", border: "1px solid var(--linha)" }} />
          {avisoSemLogo && (
            <p className="mudo pequeno" style={{ margin: 0 }}>Não foi possível incluir a logo nesta imagem.</p>
          )}
          <div className="linha">
            <a className="btn" href={imagemUrl} download={`resultado-${props.nomeAtleta.replace(/\s+/g, "-").toLowerCase()}.png`}>
              Baixar imagem
            </a>
            <button type="button" className="btn sec mini" onClick={() => setEstado("")}>Gerar de novo</button>
          </div>
        </>
      )}
    </section>
  );
}
