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
const COR_AMARELO_ESCURO = "#9a7c05";
const COR_PAINEL = "#151515";
const COR_LINHA = "#2b2b2b";
const COR_TEXTO = "#ffffff";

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

/** Quebra o texto em linhas que cabem em larguraMax e desenha centralizado em volta de (x, yCentro). Devolve a altura total ocupada. */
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

/** Leque de faixas diagonais num canto do cartão, atrás do conteúdo — mesmo efeito das artes de divulgação do campeonato. */
function desenharListrasCanto(ctx: CanvasRenderingContext2D, canto: "tl" | "br") {
  const tamanho = 480;
  const regiaoX = canto === "tl" ? 0 : LARGURA - tamanho;
  const regiaoY = canto === "tl" ? 0 : ALTURA - tamanho;
  ctx.save();
  ctx.beginPath();
  ctx.rect(regiaoX, regiaoY, tamanho, tamanho);
  ctx.clip();
  ctx.translate(canto === "tl" ? 0 : LARGURA, canto === "tl" ? 0 : ALTURA);
  ctx.rotate(((canto === "tl" ? -32 : 148) * Math.PI) / 180);
  const larguras = [74, 34, 96, 28, 58, 40];
  let offset = -80;
  for (const largura of larguras) {
    ctx.fillStyle = "rgba(246, 201, 14, 0.12)";
    ctx.fillRect(offset, -80, largura, 1100);
    offset += largura + 46;
  }
  ctx.restore();
}

/** Caminho de retângulo com cantos arredondados, para preencher ou contornar. */
function caminhoRetanguloArredondado(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/** Faixa de fita inclinada (como as artes do campeonato) com o rótulo do cartão. */
function desenharFita(ctx: CanvasRenderingContext2D, texto: string, topo: number) {
  const cx = LARGURA / 2;
  const cy = topo + 50;
  const w = 460;
  const h = 86;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((-3 * Math.PI) / 180);
  ctx.fillStyle = COR_AMARELO_ESCURO;
  ctx.fillRect(-w / 2 + 7, -h / 2 + 7, w, h);
  ctx.fillStyle = COR_AMARELO;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.fillStyle = COR_FUNDO;
  ctx.beginPath();
  ctx.moveTo(-w / 2, -h / 2);
  ctx.lineTo(-w / 2 + 20, 0);
  ctx.lineTo(-w / 2, h / 2);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(w / 2, -h / 2);
  ctx.lineTo(w / 2 - 20, 0);
  ctx.lineTo(w / 2, h / 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = COR_FUNDO;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = 'italic 800 52px "Barlow Condensed"';
  ctx.fillText(texto, 0, 4);
  ctx.restore();
}

/** Nome do campeonato com uma régua amarela de cada lado, quando ele cabe numa linha só. */
function desenharCampeonato(ctx: CanvasRenderingContext2D, nomeCampeonato: string, topo: number): number {
  const altura = 64;
  const texto = nomeCampeonato.toUpperCase();
  ctx.textAlign = "center";
  ctx.fillStyle = COR_AMARELO;
  ctx.font = 'italic 700 34px "Barlow Condensed"';
  const larguraMax = LARGURA - 260;
  const larguraTexto = ctx.measureText(texto).width;
  const cy = topo + 36;
  if (larguraTexto <= larguraMax) {
    ctx.fillText(texto, LARGURA / 2, cy);
    const vao = 26;
    const comprimentoRegua = Math.min(80, (LARGURA - larguraTexto) / 2 - vao - 24);
    if (comprimentoRegua > 12) {
      const yRegua = cy - 11;
      ctx.strokeStyle = COR_AMARELO;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(LARGURA / 2 - larguraTexto / 2 - vao - comprimentoRegua, yRegua);
      ctx.lineTo(LARGURA / 2 - larguraTexto / 2 - vao, yRegua);
      ctx.moveTo(LARGURA / 2 + larguraTexto / 2 + vao, yRegua);
      ctx.lineTo(LARGURA / 2 + larguraTexto / 2 + vao + comprimentoRegua, yRegua);
      ctx.stroke();
    }
  } else {
    desenharTextoCentralizado(ctx, texto, LARGURA / 2, topo + 30, larguraMax, 42);
  }
  return altura;
}

/** Logo dentro de um anel amarelo, igual ao emblema das artes de divulgação. */
async function desenharLogo(ctx: CanvasRenderingContext2D, url: string, topo: number, altura: number): Promise<void> {
  const img = await carregarImagem(url);
  const tam = 190;
  const escala = Math.min(tam / img.width, tam / img.height, 1);
  const w = img.width * escala;
  const h = img.height * escala;
  const cx = LARGURA / 2;
  const cy = topo + altura / 2;
  ctx.strokeStyle = COR_AMARELO;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, tam / 2 + 14, 0, Math.PI * 2);
  ctx.stroke();
  ctx.drawImage(img, cx - w / 2, cy - h / 2, w, h);
}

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

/** Painel com nome e categoria do atleta, separados por uma linha fina. */
function desenharPainelAtleta(ctx: CanvasRenderingContext2D, nomeAtleta: string, categoria: string, topo: number, altura: number) {
  const x = 80;
  const w = LARGURA - 160;
  caminhoRetanguloArredondado(ctx, x, topo, w, altura, 18);
  ctx.fillStyle = "#000000";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = COR_AMARELO;
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = COR_TEXTO;
  ctx.font = '700 52px "Barlow"';
  desenharTextoCentralizado(ctx, nomeAtleta, LARGURA / 2, topo + 95, w - 100, 58);

  const yRegua = topo + 185;
  ctx.strokeStyle = COR_LINHA;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + 50, yRegua);
  ctx.lineTo(x + w - 50, yRegua);
  ctx.stroke();

  ctx.fillStyle = COR_AMARELO;
  ctx.font = 'italic 700 34px "Barlow Condensed"';
  ctx.fillText(categoria.toUpperCase(), LARGURA / 2, topo + 230);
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
  desenharListrasCanto(ctx, "tl");
  desenharListrasCanto(ctx, "br");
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
