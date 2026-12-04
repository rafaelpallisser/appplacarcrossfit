/** Peças de desenho compartilhadas entre os cartões gerados em /meu-horario (resultado e horários) — mesmo visual das artes de divulgação do campeonato. */

export const LARGURA = 1080;
export const COR_FUNDO = "#0b0b0b";
export const COR_AMARELO = "#f6c90e";
export const COR_AMARELO_ESCURO = "#9a7c05";
export const COR_PAINEL = "#151515";
export const COR_LINHA = "#2b2b2b";
export const COR_TEXTO = "#ffffff";

export async function carregarFonte(spec: string) {
  try {
    await document.fonts.load(spec);
  } catch {
    // Sem travar: se a fonte não carregar a tempo, o canvas cai no fallback do sistema.
  }
}

export function carregarImagem(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Falha ao carregar a logo"));
    img.src = url;
  });
}

/** Quebra o texto em linhas que cabem em larguraMax e desenha centralizado em volta de (x, yCentro). Devolve a altura total ocupada. */
export function desenharTextoCentralizado(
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
export function desenharListrasCanto(ctx: CanvasRenderingContext2D, canto: "tl" | "br", alturaCanvas: number) {
  const tamanho = 480;
  const regiaoX = canto === "tl" ? 0 : LARGURA - tamanho;
  const regiaoY = canto === "tl" ? 0 : alturaCanvas - tamanho;
  ctx.save();
  ctx.beginPath();
  ctx.rect(regiaoX, regiaoY, tamanho, tamanho);
  ctx.clip();
  ctx.translate(canto === "tl" ? 0 : LARGURA, canto === "tl" ? 0 : alturaCanvas);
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
export function caminhoRetanguloArredondado(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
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

/** Faixa de fita inclinada (como as artes do campeonato) com o rótulo do cartão. Reduz a fonte se o texto não couber. */
export function desenharFita(ctx: CanvasRenderingContext2D, texto: string, topo: number) {
  const cx = LARGURA / 2;
  const cy = topo + 50;
  const w = 460;
  const h = 86;

  let tamanhoFonte = 52;
  do {
    ctx.font = `italic 800 ${tamanhoFonte}px "Barlow Condensed"`;
    if (ctx.measureText(texto).width <= w - 80 || tamanhoFonte <= 24) break;
    tamanhoFonte -= 2;
  } while (true);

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
  ctx.font = `italic 800 ${tamanhoFonte}px "Barlow Condensed"`;
  ctx.fillText(texto, 0, 4);
  ctx.restore();
}

/** Texto com uma régua de cada lado, quando ele cabe numa linha só. */
export function desenharCampeonato(ctx: CanvasRenderingContext2D, texto: string, topo: number, cor: string = COR_AMARELO): number {
  const altura = 64;
  const textoMaiusculo = texto.toUpperCase();
  ctx.textAlign = "center";
  ctx.fillStyle = cor;
  ctx.font = 'italic 700 34px "Barlow Condensed"';
  const larguraMax = LARGURA - 260;
  const larguraTexto = ctx.measureText(textoMaiusculo).width;
  const cy = topo + 36;
  if (larguraTexto <= larguraMax) {
    ctx.fillText(textoMaiusculo, LARGURA / 2, cy);
    const vao = 26;
    const comprimentoRegua = Math.min(80, (LARGURA - larguraTexto) / 2 - vao - 24);
    if (comprimentoRegua > 12) {
      const yRegua = cy - 11;
      ctx.strokeStyle = cor;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(LARGURA / 2 - larguraTexto / 2 - vao - comprimentoRegua, yRegua);
      ctx.lineTo(LARGURA / 2 - larguraTexto / 2 - vao, yRegua);
      ctx.moveTo(LARGURA / 2 + larguraTexto / 2 + vao, yRegua);
      ctx.lineTo(LARGURA / 2 + larguraTexto / 2 + vao + comprimentoRegua, yRegua);
      ctx.stroke();
    }
  } else {
    desenharTextoCentralizado(ctx, textoMaiusculo, LARGURA / 2, topo + 30, larguraMax, 42);
  }
  return altura;
}

/** Logo dentro de um anel amarelo, igual ao emblema das artes de divulgação. */
export async function desenharLogo(ctx: CanvasRenderingContext2D, url: string, topo: number, altura: number): Promise<void> {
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

/** Nome em palavras: duas (ou mais) palavras viram duas linhas balanceadas; uma palavra só fica numa linha. */
function linhasDoNome(nome: string): string[] {
  const palavras = nome.trim().split(/\s+/).filter(Boolean);
  if (palavras.length < 2) return [nome.trim()];
  const meio = Math.ceil(palavras.length / 2);
  return [palavras.slice(0, meio).join(" "), palavras.slice(meio).join(" ")];
}

/** Quebra uma linha em sublinhas que cabem em larguraMax, sem desenhar (mesma lógica de desenharTextoCentralizado). */
function quebrarEmLargura(ctx: CanvasRenderingContext2D, texto: string, larguraMax: number): string[] {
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
  return linhas;
}

/** Painel com nome e categoria do atleta, separados por uma linha fina. Nome com duas palavras ou mais sempre em duas linhas. */
export function desenharPainelAtleta(ctx: CanvasRenderingContext2D, nomeAtleta: string, categoria: string, topo: number, altura: number) {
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
  ctx.font = '700 64px "Barlow"';
  const larguraMaxNome = w - 100;
  const linhas = linhasDoNome(nomeAtleta).flatMap((l) =>
    ctx.measureText(l).width > larguraMaxNome ? quebrarEmLargura(ctx, l, larguraMaxNome) : [l],
  );
  const altLinha = 68;
  const yCentroNome = topo + 110;
  const inicio = yCentroNome - ((linhas.length - 1) * altLinha) / 2;
  linhas.forEach((l, i) => ctx.fillText(l, LARGURA / 2, inicio + i * altLinha));

  const yRegua = topo + 205;
  ctx.strokeStyle = COR_LINHA;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + 50, yRegua);
  ctx.lineTo(x + w - 50, yRegua);
  ctx.stroke();

  ctx.fillStyle = COR_AMARELO;
  ctx.font = 'italic 700 34px "Barlow Condensed"';
  ctx.fillText(categoria.toUpperCase(), LARGURA / 2, topo + 255);
}
