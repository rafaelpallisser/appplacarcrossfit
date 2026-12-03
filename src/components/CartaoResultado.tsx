"use client";

import { useState } from "react";

interface Props {
  nomeCampeonato: string;
  logoUrl: string | null;
  nomeAtleta: string;
  categoria: string;
  posicao: number;
  total: number;
  empate: boolean;
}

const LARGURA = 1080;
const ALTURA = 1350;
const COR_FUNDO = "#0b0b0b";
const COR_AMARELO = "#f6c90e";
const COR_TEXTO = "#ffffff";
const COR_MUDO = "#a3a3a3";

async function carregarFonte(spec: string) {
  try {
    await document.fonts.load(spec);
  } catch {
    // Sem travar: se a fonte não carregar a tempo, o canvas cai no fallback do sistema.
  }
}

function carregarImagem(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Falha ao carregar a logo"));
    img.src = url;
  });
}

/** Quebra o texto em linhas que cabem em larguraMax e desenha centralizado em volta de (x, yCentro). */
function desenharTextoCentralizado(
  ctx: CanvasRenderingContext2D,
  texto: string,
  x: number,
  yCentro: number,
  larguraMax: number,
  altLinha: number,
): number {
  const palavras = texto.split(" ");
  const linhas: string[] = [];
  let linha = "";
  for (const p of palavras) {
    const teste = linha ? `${linha} ${p}` : p;
    if (linha && ctx.measureText(teste).width > larguraMax) {
      linhas.push(linha);
      linha = p;
    } else {
      linha = teste;
    }
  }
  if (linha) linhas.push(linha);
  const inicio = yCentro - ((linhas.length - 1) * altLinha) / 2;
  linhas.forEach((l, i) => ctx.fillText(l, x, inicio + i * altLinha));
  return linhas.length * altLinha;
}

async function desenharCartao(props: Props, comLogo: boolean): Promise<HTMLCanvasElement> {
  const canvas = document.createElement("canvas");
  canvas.width = LARGURA;
  canvas.height = ALTURA;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas não suportado neste navegador");

  await Promise.all([carregarFonte('italic 800 60px "Barlow Condensed"'), carregarFonte('700 60px "Barlow"')]);

  ctx.fillStyle = COR_FUNDO;
  ctx.fillRect(0, 0, LARGURA, ALTURA);
  ctx.fillStyle = COR_AMARELO;
  ctx.fillRect(0, 0, LARGURA, 16);
  ctx.fillRect(0, ALTURA - 16, LARGURA, 16);

  ctx.textAlign = "center";
  let y = 130;

  if (comLogo && props.logoUrl) {
    const img = await carregarImagem(props.logoUrl);
    const tam = 160;
    const escala = Math.min(tam / img.width, tam / img.height, 1);
    const w = img.width * escala;
    const h = img.height * escala;
    ctx.drawImage(img, (LARGURA - w) / 2, y, w, h);
    y += h + 50;
  }

  ctx.fillStyle = COR_AMARELO;
  ctx.font = 'italic 700 42px "Barlow Condensed"';
  y += desenharTextoCentralizado(ctx, props.nomeCampeonato.toUpperCase(), LARGURA / 2, y + 30, LARGURA - 140, 48) + 30;

  ctx.fillStyle = COR_MUDO;
  ctx.font = '600 28px "Barlow"';
  ctx.fillText("RESULTADO FINAL", LARGURA / 2, y + 20);
  y += 70;

  ctx.fillStyle = COR_TEXTO;
  ctx.font = 'italic 800 260px "Barlow Condensed"';
  ctx.fillText(`${props.posicao}º`, LARGURA / 2, y + 230);
  y += 260;

  if (props.empate) {
    ctx.fillStyle = COR_MUDO;
    ctx.font = '400 26px "Barlow"';
    ctx.fillText("posição empatada", LARGURA / 2, y + 20);
    y += 50;
  } else {
    y += 40;
  }

  ctx.fillStyle = COR_TEXTO;
  ctx.font = '700 60px "Barlow"';
  y += desenharTextoCentralizado(ctx, props.nomeAtleta, LARGURA / 2, y + 40, LARGURA - 140, 68) + 40;

  ctx.fillStyle = COR_AMARELO;
  ctx.font = 'italic 700 36px "Barlow Condensed"';
  ctx.fillText(props.categoria.toUpperCase(), LARGURA / 2, y + 10);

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
