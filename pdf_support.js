// Suporte a PDF: renderiza a página com pdf.js (local, em ./vendor/pdfjs/) e recorta margens externas vazias.
// Tudo roda no próprio navegador; o PDF nunca sai do aparelho.

// Polyfills pequenos para navegadores um pouco mais antigos (Promise.withResolvers: Safari 17.4+ / Chrome 119+).
if (typeof Promise.withResolvers !== "function") {
  Promise.withResolvers = function () {
    let resolve, reject;
    const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
    return { promise, resolve, reject };
  };
}

export const PDF_ALVO_LADO_MAIOR = 2400;   // resolução alvo (lado maior) da página renderizada
const PDF_MAX_PIXELS = 12e6;              // limite seguro de memória em celular
const PDF_MAX_LADO = 4096;                // limite de tamanho de canvas em navegadores móveis

let pdfjsPromise = null;
function carregarPdfJs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import("./vendor/pdfjs/pdf.min.mjs").then((lib) => {
      lib.GlobalWorkerOptions.workerSrc = new URL("./vendor/pdfjs/pdf.worker.min.mjs", import.meta.url).href;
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
    if (err && (err.name === "PasswordException")) {
      throw new Error("Este PDF está protegido por senha. Salve uma cópia sem senha e tente de novo.");
    }
    throw new Error("Não foi possível abrir o PDF: " + (err?.message || err));
  }
}

async function renderizarComEscala(page, escalaDesejada) {
  const base = page.getViewport({ scale: 1 });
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
 * Renderiza a página e recorta margens. Se a radiografia ocupar só parte da página (laudo),
 * renderiza de novo em resolução maior para que a área recortada fique com ~2400 px no lado maior.
 */
export async function prepararPaginaPdf(pdf, numero) {
  const page = await pdf.getPage(numero);
  try {
    const base = page.getViewport({ scale: 1 });
    const escalaBase = PDF_ALVO_LADO_MAIOR / Math.max(base.width, base.height);
    let { canvas, scale } = await renderizarComEscala(page, escalaBase);
    let res = recortarMargensPdf(canvas);
    if (res.info.recortado) {
      const maiorCorte = Math.max(res.canvas.width, res.canvas.height);
      const fator = PDF_ALVO_LADO_MAIOR / maiorCorte;
      if (fator > 1.08) {
        const novo = await renderizarComEscala(page, scale * fator);
        const res2 = recortarMargensPdf(novo.canvas);
        if (res2.info.recortado) res = res2;
      }
    }
    return res;
  } finally {
    page.cleanup();
  }
}

// ----------------------------------------------------------------------------- recorte conservador
// "Vazio" = pixel quase branco (margem) ou quase preto (bordas pretas comuns em panorâmicas exportadas).
function classificarVazio(data, n) {
  const vazio = new Uint8Array(n);
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    const r = data[p], g = data[p + 1], b = data[p + 2];
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    if ((mn >= 232 && mx - mn <= 18) || mx <= 22) vazio[i] = 1;
  }
  return vazio;
}

function maiorSequencia(flags) {
  // maior sequência de "true" em flags; devolve [ini, fim] inclusivo ou null
  let best = null, ini = -1;
  for (let i = 0; i <= flags.length; i++) {
    if (i < flags.length && flags[i]) { if (ini < 0) ini = i; }
    else if (ini >= 0) { if (!best || i - ini > best[1] - best[0] + 1) best = [ini, i - 1]; ini = -1; }
  }
  return best;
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

// Faixas de conteúdo separadas por lacunas vazias; devolve a de maior "massa" (soma do conteúdo).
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
 * Recorta margens externas vazias e, em laudos, isola a faixa da radiografia (separada de
 * cabeçalho/rodapé por espaço em branco). Conservador: nunca corta conteúdo; na dúvida devolve a página inteira.
 */
export function recortarMargensPdf(canvas) {
  const w = canvas.width, h = canvas.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const img = ctx.getImageData(0, 0, w, h);
  const vazio = classificarVazio(img.data, w * h);

  // 1) caixa do conteúdo (tudo que não é margem branca/preta)
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    const off = y * w;
    for (let x = 0; x < w; x++) {
      if (!vazio[off + x]) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  const info = { original: [w, h], recortado: false, motivo: "" };
  if (maxX < 0) { info.motivo = "página vazia"; return { canvas, info }; }

  let x0 = minX, x1 = maxX, y0 = minY, y1 = maxY;
  const lado = Math.max(w, h);
  const lacunaMin = Math.max(6, Math.round(lado * 0.012));
  const janela = Math.max(1, Math.round(lado * 0.002));

  // 2) faixas horizontais (separa cabeçalho/rodapé de laudo)
  const linhas = suavizar(perfilLinhas(vazio, w, x0, x1, y0, y1), janela);
  const faixaY = faixaPrincipal(linhas, 0.004, lacunaMin);
  if (faixaY) { const ny0 = y0 + faixaY[0], ny1 = y0 + faixaY[1]; y0 = ny0; y1 = ny1; }

  // 3) dentro da faixa, recorta laterais vazias e eventuais blocos laterais separados
  const cols = suavizar(perfilColunas(vazio, w, x0, x1, y0, y1), janela);
  const faixaX = faixaPrincipal(cols, 0.004, lacunaMin);
  if (faixaX) { const nx0 = x0 + faixaX[0], nx1 = x0 + faixaX[1]; x0 = nx0; x1 = nx1; }

  // 4) refina topo/base dentro das colunas escolhidas
  const linhas2 = suavizar(perfilLinhas(vazio, w, x0, x1, y0, y1), janela);
  const faixaY2 = faixaPrincipal(linhas2, 0.004, lacunaMin);
  if (faixaY2) { const ny0 = y0 + faixaY2[0], ny1 = y0 + faixaY2[1]; y0 = ny0; y1 = ny1; }

  // margem de segurança
  const folga = Math.max(4, Math.round(lado * 0.006));
  x0 = Math.max(0, x0 - folga); y0 = Math.max(0, y0 - folga);
  x1 = Math.min(w - 1, x1 + folga); y1 = Math.min(h - 1, y1 + folga);

  const cw = x1 - x0 + 1, ch = y1 - y0 + 1;
  // segurança: não aceitar recorte minúsculo (provável erro) nem recorte irrelevante
  if (cw < w * 0.2 || ch < h * 0.08 || cw * ch < w * h * 0.05) {
    info.motivo = "recorte descartado por segurança";
    return { canvas, info };
  }
  if (cw >= w - 2 && ch >= h - 2) { info.motivo = "sem margens"; return { canvas, info }; }

  const out = document.createElement("canvas");
  out.width = cw; out.height = ch;
  const octx = out.getContext("2d", { alpha: false });
  octx.fillStyle = "#ffffff";
  octx.fillRect(0, 0, cw, ch);
  octx.drawImage(canvas, x0, y0, cw, ch, 0, 0, cw, ch);
  info.recortado = true;
  info.caixa = [x0, y0, x1, y1];
  return { canvas: out, info };
}
