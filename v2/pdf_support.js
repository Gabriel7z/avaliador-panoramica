// Suporte a PDF v2: renderiza a página com pdf.js (local, em ../vendor/pdfjs/)
// e recorta automaticamente margens brancas, faixas cinzas e cabeçalhos/rodapés escuros (ex.: laudos Fenelon).
// Tudo roda no próprio navegador; o PDF nunca sai do aparelho.

if (typeof Promise.withResolvers !== "function") {
  Promise.withResolvers = function () {
    let resolve, reject;
    const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
    return { promise, resolve, reject };
  };
}

export const PDF_ALVO_LADO_MAIOR = 2400;
const PDF_MAX_PIXELS = 12e6;
const PDF_MAX_LADO = 4096;

let pdfjsPromise = null;
function carregarPdfJs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import("../vendor/pdfjs/pdf.min.mjs").then((lib) => {
      lib.GlobalWorkerOptions.workerSrc = new URL("../vendor/pdfjs/pdf.worker.min.mjs", import.meta.url).href;
      return lib;
    }).catch((err) => { pdfjsPromise = null; throw err; });
  }
  return pdfjsPromise;
}

export async function ehPdf(blob) {
  if (blob.type === "application/pdf") return true;
  if (/\.pdf$/i.test(blob.name || "")) return true;
  try {
    const head = new Uint8Array(await blob.slice(0, 1024).arrayBuffer());
    const txt = String.fromCharCode(...head);
    return txt.includes("%PDF-");
  } catch {
    return false;
  }
}

export async function abrirPdf(blob) {
  const lib = await carregarPdfJs();
  const data = new Uint8Array(await blob.arrayBuffer());
  const task = lib.getDocument({
    data,
    isEvalSupported: false,
    useSystemFonts: true,
  });
  try {
    return await task.promise;
  } catch (err) {
    if (err && err.name === "PasswordException") {
      throw new Error("Este PDF está protegido por senha. Salve uma cópia sem senha e tente de novo.");
    }
    throw new Error("Não foi possível abrir o PDF: " + (err?.message || err));
  }
}

async function renderizarComEscala(page, escalaDesejada) {
  let scale = escalaDesejada;
  let vp = page.getViewport({ scale });
  const pixels = vp.width * vp.height;
  if (pixels > PDF_MAX_PIXELS) scale *= Math.sqrt(PDF_MAX_PIXELS / pixels);
  vp = page.getViewport({ scale });
  const maior = Math.max(vp.width, vp.height);
  if (maior > PDF_MAX_LADO) { scale *= PDF_MAX_LADO / maior; vp = page.getViewport({ scale }); }

  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(vp.width));
  canvas.height = Math.max(1, Math.round(vp.height));
  const ctx = canvas.getContext("2d", { willReadFrequently: true, alpha: false });
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport: vp, background: "#ffffff" }).promise;
  return { canvas, scale };
}

/**
 * Renderiza a página do PDF e aplica recorte automático conservador.
 * Devolve tanto o canvas recortado quanto o fullCanvas (página inteira) e a caixa normalizada (0..1)
 * para permitir ajuste manual de recorte sem precisar re-renderizar o PDF.
 */
export async function prepararPaginaPdf(pdf, numero) {
  const page = await pdf.getPage(numero);
  try {
    const base = page.getViewport({ scale: 1 });
    const escalaBase = PDF_ALVO_LADO_MAIOR / Math.max(base.width, base.height);
    let { canvas, scale } = await renderizarComEscala(page, escalaBase);
    let res = recortarMargensPdf(canvas);
    let fullCanvas = canvas;
    if (res.info.recortado) {
      const maiorCorte = Math.max(res.canvas.width, res.canvas.height);
      const fator = PDF_ALVO_LADO_MAIOR / maiorCorte;
      if (fator > 1.08) {
        const novo = await renderizarComEscala(page, scale * fator);
        const res2 = recortarMargensPdf(novo.canvas);
        if (res2.info.recortado) {
          res = res2;
          fullCanvas = novo.canvas;
        }
      }
    }
    return { canvas: res.canvas, fullCanvas, info: res.info };
  } finally {
    page.cleanup();
  }
}

/**
 * Recorta um canvas usando coordenadas normalizadas { left, top, right, bottom } em [0..1].
 */
export function recortarCanvasNormalizado(srcCanvas, box) {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const x0 = Math.max(0, Math.min(w - 2, Math.round(box.left * w)));
  const y0 = Math.max(0, Math.min(h - 2, Math.round(box.top * h)));
  const x1 = Math.max(x0 + 2, Math.min(w, Math.round(box.right * w)));
  const y1 = Math.max(y0 + 2, Math.min(h, Math.round(box.bottom * h)));
  const cw = x1 - x0;
  const ch = y1 - y0;
  const out = document.createElement("canvas");
  out.width = cw;
  out.height = ch;
  const ctx = out.getContext("2d", { alpha: false });
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, cw, ch);
  ctx.drawImage(srcCanvas, x0, y0, cw, ch, 0, 0, cw, ch);
  return out;
}

// ----------------------------------------------------------------------------- recorte automático aprimorado
function classificarVazio(data, n) {
  const vazio = new Uint8Array(n);
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    const r = data[p], g = data[p + 1], b = data[p + 2];
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    if ((mn >= 232 && mx - mn <= 18) || mx <= 22) vazio[i] = 1;
  }
  return vazio;
}

function perfilLinhas(vazio, w, x0, x1, y0, y1) {
  const largura = x1 - x0 + 1;
  const perfil = new Float32Array(y1 - y0 + 1);
  for (let y = y0; y <= y1; y++) {
    let c = 0;
    const off = y * w;
    for (let x = x0; x <= x1; x++) if (!vazio[off + x]) c++;
    perfil[y - y0] = c / largura;
  }
  return perfil;
}

function perfilColunas(vazio, w, x0, x1, y0, y1) {
  const altura = y1 - y0 + 1;
  const perfil = new Float32Array(x1 - x0 + 1);
  for (let x = x0; x <= x1; x++) {
    let c = 0;
    for (let y = y0; y <= y1; y++) if (!vazio[y * w + x]) c++;
    perfil[x - x0] = c / altura;
  }
  return perfil;
}

function suavizar(perfil, janela) {
  const n = perfil.length;
  const out = new Float32Array(n);
  const acc = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) acc[i + 1] = acc[i] + perfil[i];
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - janela), b = Math.min(n, i + janela + 1);
    out[i] = (acc[b] - acc[a]) / (b - a);
  }
  return out;
}

function faixaPrincipal(perfil, limiarConteudo, lacunaMin) {
  const n = perfil.length;
  const faixas = [];
  let ini = -1, vaziosSeguidos = 0;
  for (let i = 0; i < n; i++) {
    const conteudo = perfil[i] > limiarConteudo;
    if (conteudo) {
      if (ini < 0) ini = i;
      vaziosSeguidos = 0;
      if (i === n - 1) faixas.push([ini, i]);
    } else if (ini >= 0) {
      vaziosSeguidos++;
      if (vaziosSeguidos >= lacunaMin || i === n - 1) {
        faixas.push([ini, i - vaziosSeguidos]);
        ini = -1;
        vaziosSeguidos = 0;
      }
    }
  }
  let melhor = null, melhorMassa = -1;
  for (const [a, b] of faixas) {
    let massa = 0;
    for (let i = a; i <= b; i++) massa += perfil[i];
    if (massa > melhorMassa) { melhorMassa = massa; melhor = [a, b]; }
  }
  return melhor;
}

/**
 * Analisa cada linha para distinguir a radiografia panorâmica de:
 * - faixas cinzas sólidas (ex.: barra superior "Panoramica" da Fenelon)
 * - cabeçalhos e rodapés escuros/pretos com texto branco (alta fração de preto + pouquíssimos tons médios)
 * - margens brancas com texto de laudo.
 */
function detectarFaixaRadiografiaVertical(data, w, h, x0, x1, y0, y1) {
  const rows = y1 - y0 + 1;
  const largura = x1 - x0 + 1;
  if (rows < 40 || largura < 40) return null;

  const scoreLinha = new Float32Array(rows);
  const passoX = Math.max(1, Math.floor(largura / 360));
  const hist = new Uint16Array(32);

  for (let y = y0; y <= y1; y++) {
    hist.fill(0);
    let n = 0;
    let midGray = 0;     // tons radiográficos (26..218)
    let transicoes = 0;  // variação suave típica de radiografia vs barra lisa
    let prevLum = -1;
    const rowOff = y * w;

    for (let x = x0; x <= x1; x += passoX) {
      const p = (rowOff + x) * 4;
      const r = data[p], g = data[p + 1], b = data[p + 2];
      const lum = (r * 77 + g * 150 + b * 29) >> 8;
      const bin = lum >> 3;
      hist[bin]++;
      n++;
      if (lum >= 26 && lum <= 218) midGray++;
      if (prevLum >= 0) {
        const diff = Math.abs(lum - prevLum);
        if (diff >= 3 && diff <= 45) transicoes++;
      }
      prevLum = lum;
    }

    // Verifica se a linha é uma barra uniforme (ex.: cinza sólida no topo ou preta/branca sólida)
    let maxBin = 0, maxCount = 0;
    for (let b = 0; b < 32; b++) {
      if (hist[b] > maxCount) { maxCount = hist[b]; maxBin = b; }
    }
    let vizinhos = maxCount;
    if (maxBin > 0) vizinhos += hist[maxBin - 1];
    if (maxBin < 31) vizinhos += hist[maxBin + 1];
    const fracaoUniforme = vizinhos / Math.max(1, n);

    const fracaoMid = midGray / Math.max(1, n);
    const fracaoTrans = transicoes / Math.max(1, n - 1);

    // Barra uniforme sólida (cinza lisa, preta lisa ou branca lisa) -> não é radiografia
    const ehBarraLisa = fracaoUniforme >= 0.78 && fracaoTrans < 0.08;
    // Cabeçalho/rodapé preto com texto branco: >72% preto (bins 0..2) e poucos tons médios
    const pretos = (hist[0] + hist[1] + hist[2]) / Math.max(1, n);
    const brancos = (hist[29] + hist[30] + hist[31]) / Math.max(1, n);
    const ehTextoSobreEscuro = pretos >= 0.68 && fracaoMid < 0.14;
    const ehTextoSobreClaro = brancos >= 0.72 && fracaoMid < 0.12;

    if (!ehBarraLisa && !ehTextoSobreEscuro && !ehTextoSobreClaro && fracaoMid >= 0.14) {
      scoreLinha[y - y0] = fracaoMid;
    } else {
      scoreLinha[y - y0] = 0;
    }
  }

  const janela = Math.max(1, Math.round(rows * 0.004));
  const suav = suavizar(scoreLinha, janela);
  const lacunaMin = Math.max(8, Math.round(rows * 0.015));
  const faixa = faixaPrincipal(suav, 0.08, lacunaMin);
  if (!faixa) return null;

  const fh = faixa[1] - faixa[0] + 1;
  // Segurança conservadora: a radiografia deve ter altura plausível (>= 18% da área)
  if (fh < rows * 0.18) return null;
  return [y0 + faixa[0], y0 + faixa[1]];
}

/**
 * Recorta margens externas vazias, barras cinzas de cabeçalho e faixas pretas de texto (como Fenelon).
 * Conservador: nunca corta dentes; na dúvida devolve a página inteira.
 */
export function recortarMargensPdf(canvas) {
  const w = canvas.width, h = canvas.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const img = ctx.getImageData(0, 0, w, h);
  const data = img.data;
  const vazio = classificarVazio(data, w * h);

  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    const off = y * w;
    for (let x = 0; x < w; x++) {
      if (!vazio[off + x]) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }

  const info = {
    recortado: false,
    original: [w, h],
    caixa: [0, 0, w - 1, h - 1],
    norm: { left: 0, top: 0, right: 1, bottom: 1 },
    motivo: "",
  };
  if (x1 <= x0 || y1 <= y0) {
    info.motivo = "página vazia";
    return { canvas, info };
  }

  const lado = Math.max(w, h);
  const lacunaMin = Math.max(6, Math.round(lado * 0.012));
  const janela = Math.max(1, Math.round(lado * 0.002));

  // 1) Tenta isolar a faixa vertical da radiografia (remove barras cinzas e cabeçalhos/rodapés escuros)
  const faixaRadio = detectarFaixaRadiografiaVertical(data, w, h, x0, x1, y0, y1);
  if (faixaRadio) {
    y0 = faixaRadio[0];
    y1 = faixaRadio[1];
    info.motivo = "radiografia isolada (cabeçalho/rodapé removidos)";
  } else {
    // Fallback v1: faixas horizontais separadas por espaço em branco/preto
    const linhas = suavizar(perfilLinhas(vazio, w, x0, x1, y0, y1), janela);
    const faixaY = faixaPrincipal(linhas, 0.004, lacunaMin);
    if (faixaY) { const ny0 = y0 + faixaY[0], ny1 = y0 + faixaY[1]; y0 = ny0; y1 = ny1; }
  }

  // 2) Dentro da faixa vertical escolhida, recorta laterais vazias
  const cols = suavizar(perfilColunas(vazio, w, x0, x1, y0, y1), janela);
  const faixaX = faixaPrincipal(cols, 0.006, lacunaMin);
  if (faixaX) { const nx0 = x0 + faixaX[0], nx1 = x0 + faixaX[1]; x0 = nx0; x1 = nx1; }

  // 3) Refina topo/base dentro das colunas escolhidas (se não usou faixaRadio)
  if (!faixaRadio) {
    const linhas2 = suavizar(perfilLinhas(vazio, w, x0, x1, y0, y1), janela);
    const faixaY2 = faixaPrincipal(linhas2, 0.004, lacunaMin);
    if (faixaY2) { const ny0 = y0 + faixaY2[0], ny1 = y0 + faixaY2[1]; y0 = ny0; y1 = ny1; }
  }

  // Margem de segurança generosa para nunca cortar dentes ou côndilos
  const folga = Math.max(6, Math.round(lado * 0.008));
  x0 = Math.max(0, x0 - folga); y0 = Math.max(0, y0 - folga);
  x1 = Math.min(w - 1, x1 + folga); y1 = Math.min(h - 1, y1 + folga);

  const cw = x1 - x0 + 1, ch = y1 - y0 + 1;
  if (cw < w * 0.2 || ch < h * 0.1 || cw * ch < w * h * 0.06) {
    info.motivo = "recorte descartado por segurança";
    return { canvas, info };
  }
  if (cw >= w - 2 && ch >= h - 2) {
    info.motivo = "sem margens";
    return { canvas, info };
  }

  const out = document.createElement("canvas");
  out.width = cw; out.height = ch;
  const octx = out.getContext("2d", { alpha: false });
  octx.fillStyle = "#000000";
  octx.fillRect(0, 0, cw, ch);
  octx.drawImage(canvas, x0, y0, cw, ch, 0, 0, cw, ch);
  info.recortado = true;
  info.caixa = [x0, y0, x1, y1];
  info.norm = {
    left: x0 / w,
    top: y0 / h,
    right: (x1 + 1) / w,
    bottom: (y1 + 1) / h,
  };
  return { canvas: out, info };
}
