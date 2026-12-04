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

export interface ItemHorarioCartao {
  provaNome: string;
  horario: string;
  bateriaNumero: number;
  raia: number | null;
}

interface Props {
  nomeCampeonato: string;
  logoUrl: string | null;
  nomeAtleta: string;
  categoria: string;
  horarios: ItemHorarioCartao[];
}

const ALTURA_MINIMA = 1920;

/** Painel com um bloco por prova: faixa amarela (prova + horário) e, abaixo, bateria/raia em branco. */
function desenharListaHorarios(ctx: CanvasRenderingContext2D, itens: ItemHorarioCartao[], topo: number, altura: number) {
  const x = 80;
  const w = LARGURA - 160;
  caminhoRetanguloArredondado(ctx, x, topo, w, altura, 22);
  ctx.fillStyle = COR_PAINEL;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.5)";
  ctx.stroke();

  const padding = 26;
  const alturaBanner = 72;
  const vaoBannerTexto = 12;
  const alturaTexto = 40;
  const vaoEntrada = 26;
  let y = topo + padding;

  itens.forEach((item, i) => {
    ctx.fillStyle = COR_AMARELO;
    ctx.fillRect(x + padding, y, w - padding * 2, alturaBanner);
    ctx.fillStyle = "#000000";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = 'italic 800 42px "Barlow Condensed"';
    ctx.fillText(`${item.provaNome.toUpperCase()} — ${item.horario}`, LARGURA / 2, y + alturaBanner / 2 + 2);
    y += alturaBanner + vaoBannerTexto;

    ctx.fillStyle = COR_TEXTO;
    ctx.font = '700 34px "Barlow"';
    const raiaTexto = item.raia !== null ? ` | RAIA ${item.raia}` : "";
    ctx.fillText(`BATERIA #${item.bateriaNumero}${raiaTexto}`, LARGURA / 2, y + alturaTexto / 2);
    y += alturaTexto;

    if (i < itens.length - 1) {
      y += vaoEntrada / 2;
      ctx.strokeStyle = COR_AMARELO;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + padding + 40, y);
      ctx.lineTo(x + w - padding - 40, y);
      ctx.stroke();
      y += vaoEntrada / 2;
    }
  });
}

function alturaDaLista(n: number): number {
  const padding = 26;
  const alturaBanner = 72;
  const vaoBannerTexto = 12;
  const alturaTexto = 40;
  const vaoEntrada = 26;
  return padding * 2 + n * (alturaBanner + vaoBannerTexto + alturaTexto) + Math.max(0, n - 1) * vaoEntrada;
}

async function desenharCartao(props: Props, comLogo: boolean): Promise<HTMLCanvasElement> {
  const temLogo = comLogo && !!props.logoUrl;
  const alturaRibbon = 100;
  const alturaSubtitulo = 64;
  const alturaPainel = 300;
  const alturaLista = alturaDaLista(props.horarios.length);
  const alturaLogo = temLogo ? 220 : 0;
  const vaoRibbon = 26;
  const vaoSubtitulo = 30;
  const vaoPainel = 34;
  const vaoLista = 34;
  const vaoLogo = 34;

  const total =
    alturaRibbon +
    vaoRibbon +
    alturaSubtitulo +
    vaoSubtitulo +
    alturaPainel +
    vaoPainel +
    alturaLista +
    (temLogo ? vaoLista + alturaLogo + vaoLogo : vaoLista);
  const altura = Math.max(ALTURA_MINIMA, total + 80);

  const canvas = document.createElement("canvas");
  canvas.width = LARGURA;
  canvas.height = altura;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas não suportado neste navegador");

  await Promise.all([
    carregarFonte('italic 800 60px "Barlow Condensed"'),
    carregarFonte('italic 700 60px "Barlow Condensed"'),
    carregarFonte('700 60px "Barlow"'),
  ]);

  ctx.fillStyle = COR_FUNDO;
  ctx.fillRect(0, 0, LARGURA, altura);
  desenharListrasCanto(ctx, "tl", altura);
  desenharListrasCanto(ctx, "br", altura);
  ctx.fillStyle = COR_AMARELO;
  ctx.fillRect(0, 0, LARGURA, 20);
  ctx.fillRect(0, altura - 20, LARGURA, 20);

  const usavel = altura - 40;
  const y0 = 20 + Math.max(30, (usavel - total) / 2);

  let y = y0;
  desenharFita(ctx, props.nomeCampeonato.toUpperCase(), y);
  y += alturaRibbon + vaoRibbon;

  y += desenharCampeonato(ctx, "MEUS HORÁRIOS", y, COR_TEXTO) + vaoSubtitulo;

  desenharPainelAtleta(ctx, props.nomeAtleta, props.categoria, y, alturaPainel);
  y += alturaPainel + vaoPainel;

  desenharListaHorarios(ctx, props.horarios, y, alturaLista);
  y += alturaLista + vaoLista;

  if (temLogo && props.logoUrl) {
    await desenharLogo(ctx, props.logoUrl, y, alturaLogo);
  }

  return canvas;
}

type Estado = "" | "gerando" | "pronta" | "erro";

export default function CartaoHorarios(props: Props) {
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
      <h3>Compartilhar meus horários</h3>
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
          <img src={imagemUrl} alt="Cartão de horários" style={{ maxWidth: 320, width: "100%", border: "1px solid var(--linha)" }} />
          {avisoSemLogo && (
            <p className="mudo pequeno" style={{ margin: 0 }}>Não foi possível incluir a logo nesta imagem.</p>
          )}
          <div className="linha">
            <a className="btn" href={imagemUrl} download={`horarios-${props.nomeAtleta.replace(/\s+/g, "-").toLowerCase()}.png`}>
              Baixar imagem
            </a>
            <button type="button" className="btn sec mini" onClick={() => setEstado("")}>Gerar de novo</button>
          </div>
        </>
      )}
    </section>
  );
}
