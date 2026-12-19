import { AnalisadorWebV3 } from "./inference.js";
import { ehPdf, abrirPdf, prepararPaginaPdf } from "./pdf_support.js";

const analisador = new AnalisadorWebV3();

const els = {
  modelPill: document.getElementById("modelPill"),
  modelPillText: document.getElementById("modelPillText"),
  progressCard: document.getElementById("progressCard"),
  progressLabel: document.getElementById("progressLabel"),
  progressPct: document.getElementById("progressPct"),
  progressFill: document.getElementById("progressFill"),
  progressHint: document.getElementById("progressHint"),
  dropzone: document.getElementById("dropzone"),
  fileInput: document.getElementById("fileInput"),
  btnChoose: document.getElementById("btnChoose"),
  sampleBtns: Array.from(document.querySelectorAll(".sample-btn")),
  errorBox: document.getElementById("errorBox"),
  workspace: document.getElementById("workspace"),
  imageTitle: document.getElementById("imageTitle"),
  imageMeta: document.getElementById("imageMeta"),
  chkAchados: document.getElementById("chkAchados"),
  chkDentes: document.getElementById("chkDentes"),
  chkRotulos: document.getElementById("chkRotulos"),
  btnDownload: document.getElementById("btnDownload"),
  canvas: document.getElementById("panoCanvas"),
  busyOverlay: document.getElementById("busyOverlay"),
  busyText: document.getElementById("busyText"),
  statDentes: document.getElementById("statDentes"),
  statAchados: document.getElementById("statAchados"),
  statTempo: document.getElementById("statTempo"),
  findingsList: document.getElementById("findingsList"),
  teethGrid: document.getElementById("teethGrid"),
  budgetBox: document.getElementById("budgetBox"),
  pdfBar: document.getElementById("pdfBar"),
  pdfName: document.getElementById("pdfName"),
  pdfPager: document.getElementById("pdfPager"),
  pdfPageLabel: document.getElementById("pdfPageLabel"),
  btnPdfPrev: document.getElementById("btnPdfPrev"),
  btnPdfNext: document.getElementById("btnPdfNext"),
  pdfNote: document.getElementById("pdfNote"),
};

let currentBitmap = null;
let currentResult = null;
let selectedFindingIdx = null;
let currentName = "panoramica";
let isAnalyzing = false;
let pdfAtual = null;      // documento PDF aberto (pdf.js)
let pdfPagina = 1;
let pdfNome = "";

function showError(msg) {
  els.errorBox.textContent = msg;
  els.errorBox.classList.remove("hidden");
}

function clearError() {
  els.errorBox.classList.add("hidden");
  els.errorBox.textContent = "";
}

function formatMB(bytes) {
  return (bytes / (1024 * 1024)).toFixed(1).replace(".", ",") + " MB";
}

function formatBRL(v) {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

async function ensureModelsLoaded() {
  if (analisador.ready) return;
  els.progressCard.classList.remove("hidden");
  els.modelPill.dataset.state = "loading";
  els.modelPillText.textContent = "Carregando modelos...";
  try {
    await analisador.init(({ phase, loaded, total, pct }) => {
      els.progressLabel.textContent = total > 0 && pct < 99
        ? `${phase} (${formatMB(loaded)} / ${formatMB(total)})`
        : phase;
      els.progressPct.textContent = `${pct}%`;
      els.progressFill.style.width = `${pct}%`;
    });
    els.modelPill.dataset.state = "ready";
    els.modelPillText.textContent = "Modelos prontos";
    setTimeout(() => els.progressCard.classList.add("hidden"), 700);
  } catch (err) {
    els.modelPill.dataset.state = "error";
    els.modelPillText.textContent = "Erro ao carregar";
    showError("Não foi possível carregar os modelos de IA: " + err.message);
    throw err;
  }
}

async function loadBitmapFromBlob(blob) {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(blob, { imageOrientation: "from-image" });
    } catch {
      return await createImageBitmap(blob);
    }
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function extractImageData(bitmap) {
  const w = bitmap.width;
  const h = bitmap.height;
  const off = document.createElement("canvas");
  off.width = w;
  off.height = h;
  const ctx = off.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h);
}

function renderCanvas() {
  if (!currentBitmap) return;
  const canvas = els.canvas;
  const w = currentBitmap.width;
  const h = currentBitmap.height;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(currentBitmap, 0, 0, w, h);

  if (!currentResult) return;

  const showDentes = els.chkDentes.checked;
  const showAchados = els.chkAchados.checked;
  const showRotulos = els.chkRotulos.checked;
  const scale = Math.max(1, Math.min(w, h) / 900);
  const fontSize = Math.round(14 * scale);

  // 1. Dentes FDI
  if (showDentes) {
    ctx.save();
    ctx.lineWidth = Math.max(1.5, 1.8 * scale);
    ctx.font = `600 ${Math.round(12 * scale)}px system-ui, sans-serif`;
    for (const d of currentResult.dentes) {
      const [x1, y1, x2, y2] = d.caixa;
      ctx.strokeStyle = "rgba(56, 189, 248, 0.55)";
      ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
      if (showRotulos) {
        const txt = String(d.fdi);
        const tw = ctx.measureText(txt).width;
        const pad = 4 * scale;
        const bh = 16 * scale;
        ctx.fillStyle = "rgba(11, 18, 32, 0.78)";
        ctx.fillRect(x1, Math.max(0, y1 - bh), tw + pad * 2, bh);
        ctx.fillStyle = "#7dd3fc";
        ctx.fillText(txt, x1 + pad, Math.max(12 * scale, y1 - 3 * scale));
      }
    }
    ctx.restore();
  }

  // 2. Achados
  if (showAchados) {
    ctx.save();
    ctx.font = `700 ${fontSize}px system-ui, sans-serif`;
    currentResult.achados.forEach((a, idx) => {
      const [x1, y1, x2, y2] = a.caixa;
      const isSelected = selectedFindingIdx === idx;
      const dimmed = selectedFindingIdx !== null && !isSelected;

      ctx.globalAlpha = dimmed ? 0.25 : 1.0;
      ctx.lineWidth = isSelected ? Math.max(4, 5 * scale) : Math.max(2.5, 3 * scale);
      ctx.strokeStyle = a.cor;
      ctx.fillStyle = a.cor + (isSelected ? "38" : "1c");
      ctx.fillRect(x1, y1, x2 - x1, y2 - y1);
      ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);

      if (showRotulos) {
        const label = `${a.dente ? "D" + a.dente + " · " : ""}${a.nome_curto} ${Math.round(a.confianca * 100)}%`;
        const tw = ctx.measureText(label).width;
        const padX = 6 * scale;
        const boxH = fontSize + 8 * scale;
        const lx = Math.min(x1, Math.max(0, w - tw - padX * 2));
        const ly = y2 + boxH < h ? y2 + 2 * scale : Math.max(0, y1 - boxH - 2 * scale);

        ctx.fillStyle = a.cor;
        ctx.fillRect(lx, ly, tw + padX * 2, boxH);
        ctx.fillStyle = "#0b1220";
        ctx.fillText(label, lx + padX, ly + fontSize + 2 * scale);
      }
    });
    ctx.restore();
  }
}

function renderResults(res) {
  els.statDentes.textContent = String(res.dentes.length);
  els.statAchados.textContent = String(res.achados.length);
  els.statTempo.textContent = res.tempos.total.toFixed(1).replace(".", ",") + "s";

  // Lista de achados
  els.findingsList.innerHTML = "";
  if (res.achados.length === 0) {
    els.findingsList.innerHTML = '<p class="empty-state">Nenhum possível achado acima dos limiares de confiança nesta imagem.</p>';
  } else {
    res.achados.forEach((a, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "finding-item" + (selectedFindingIdx === idx ? " active" : "");
      btn.innerHTML = `
        <div class="finding-left">
          <div class="finding-top">
            <span class="chip" style="background:${a.cor}">${a.nome_curto}</span>
            <span class="tooth-tag">${a.dente ? "Dente " + a.dente : "Dente não identificado"}</span>
          </div>
          <span class="finding-desc">${a.nome}</span>
        </div>
        <span class="conf-pill">${Math.round(a.confianca * 100)}%</span>
      `;
      btn.addEventListener("click", () => {
        selectedFindingIdx = selectedFindingIdx === idx ? null : idx;
        renderCanvas();
        renderResults(res);
      });
      els.findingsList.appendChild(btn);
    });
  }

  // Resumo por dente
  const dentesComAchado = new Set(res.achados.filter(a => a.dente).map(a => a.dente));
  els.teethGrid.innerHTML = "";
  if (res.dentes.length === 0) {
    els.teethGrid.innerHTML = '<p class="empty-state">Nenhum dente detectado.</p>';
  } else {
    for (const d of res.dentes) {
      const tag = document.createElement("span");
      tag.className = "tooth-badge" + (dentesComAchado.has(d.fdi) ? " has-finding" : "");
      tag.textContent = `FDI ${d.fdi}`;
      tag.title = `Confiança: ${Math.round(d.confianca * 100)}%`;
      els.teethGrid.appendChild(tag);
    }
  }

  // Rascunho de orçamento
  if (res.orcamento.length === 0) {
    els.budgetBox.innerHTML = '<p class="empty-state">Sem procedimentos sugeridos para esta análise.</p>';
  } else {
    const rows = res.orcamento.map(l => `
      <tr>
        <td>Dente ${l.dente}</td>
        <td>${l.procedimento}</td>
        <td>${formatBRL(l.valor)}</td>
      </tr>
    `).join("");
    els.budgetBox.innerHTML = `
      <table class="budget-table">
        <thead><tr><th>Dente</th><th>Procedimento sugerido</th><th>Ref.</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <div class="budget-total"><span>Total de referência</span><span>${formatBRL(res.totalOrcamento)}</span></div>
      <p class="budget-note">Valores meramente ilustrativos; a clínica define sua própria tabela.</p>
    `;
  }
}

async function analisarFonte(obterBitmap, label) {
  if (isAnalyzing) return;
  isAnalyzing = true;
  clearError();
  selectedFindingIdx = null;
  currentResult = null;
  currentName = label;
  els.btnDownload.disabled = true;
  els.workspace.classList.remove("hidden");
  els.imageTitle.textContent = label;
  els.statDentes.textContent = "—";
  els.statAchados.textContent = "—";
  els.statTempo.textContent = "—";
  els.busyOverlay.classList.remove("hidden");
  els.busyText.textContent = "Carregando imagem...";

  try {
    const bitmap = await obterBitmap((t) => { els.busyText.textContent = t; });
    if (currentBitmap && currentBitmap !== bitmap && typeof currentBitmap.close === "function") currentBitmap.close();
    currentBitmap = bitmap;
    els.imageMeta.textContent = `${bitmap.width} × ${bitmap.height}px`;
    renderCanvas();

    if (!analisador.ready) {
      els.busyText.textContent = "Aguardando carregamento dos modelos de IA...";
      await ensureModelsLoaded();
    }

    const imageData = extractImageData(bitmap);
    const res = await analisador.analisarImageData(imageData, (stage) => {
      els.busyText.textContent = stage;
    });
    currentResult = res;
    renderCanvas();
    renderResults(res);
    els.btnDownload.disabled = false;
  } catch (err) {
    console.error(err);
    showError("Erro durante a análise: " + (err?.message || String(err)));
  } finally {
    els.busyOverlay.classList.add("hidden");
    isAnalyzing = false;
  }
}

function esconderPdfBar() {
  els.pdfBar.classList.add("hidden");
  if (pdfAtual) { try { pdfAtual.destroy(); } catch {} }
  pdfAtual = null;
}

async function analyzeBlob(blob, label) {
  if (isAnalyzing) return;
  if (await ehPdf(blob)) return analyzePdf(blob, label);
  esconderPdfBar();
  return analisarFonte(() => loadBitmapFromBlob(blob), label);
}

function atualizarPdfBar(info) {
  const n = pdfAtual.numPages;
  els.pdfBar.classList.remove("hidden");
  els.pdfName.textContent = pdfNome;
  els.pdfPager.classList.toggle("hidden", n <= 1);
  els.pdfPageLabel.textContent = `Página ${pdfPagina} de ${n}`;
  els.btnPdfPrev.disabled = pdfPagina <= 1;
  els.btnPdfNext.disabled = pdfPagina >= n;
  els.pdfNote.textContent = info?.recortado
    ? "Margens/áreas vazias ao redor da radiografia foram recortadas automaticamente antes da análise."
    : "";
}

async function analisarPaginaPdf() {
  const pagina = pdfPagina;
  let infoRecorte = null;
  await analisarFonte(async (stage) => {
    stage(`Lendo PDF (página ${pagina})...`);
    const { canvas, info } = await prepararPaginaPdf(pdfAtual, pagina);
    infoRecorte = info;
    if (typeof createImageBitmap === "function") return await createImageBitmap(canvas);
    return canvas;
  }, pdfAtual.numPages > 1 ? `${pdfNome} — página ${pagina}` : pdfNome);
  if (pdfAtual) atualizarPdfBar(infoRecorte);
}

async function analyzePdf(blob, label) {
  clearError();
  esconderPdfBar();
  try {
    pdfAtual = await abrirPdf(blob);
  } catch (err) {
    showError(err?.message || String(err));
    return;
  }
  pdfPagina = 1;
  pdfNome = label || "documento.pdf";
  await analisarPaginaPdf();
}

async function irParaPaginaPdf(nova) {
  if (!pdfAtual || isAnalyzing) return;
  if (nova < 1 || nova > pdfAtual.numPages || nova === pdfPagina) return;
  pdfPagina = nova;
  await analisarPaginaPdf();
}

// Eventos
els.btnChoose.addEventListener("click", (e) => {
  e.stopPropagation();
  els.fileInput.click();
});
els.dropzone.addEventListener("click", () => els.fileInput.click());
els.dropzone.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") { e.preventDefault(); els.fileInput.click(); }
});
els.dropzone.addEventListener("dragover", (e) => {
  e.preventDefault();
  els.dropzone.classList.add("dragover");
});
els.dropzone.addEventListener("dragleave", () => els.dropzone.classList.remove("dragover"));
els.dropzone.addEventListener("drop", (e) => {
  e.preventDefault();
  els.dropzone.classList.remove("dragover");
  const file = e.dataTransfer?.files?.[0];
  if (file) analyzeBlob(file, file.name);
});

els.fileInput.addEventListener("change", () => {
  const file = els.fileInput.files?.[0];
  if (file) analyzeBlob(file, file.name);
  els.fileInput.value = "";
});

for (const btn of els.sampleBtns) {
  btn.addEventListener("click", async () => {
    const url = btn.dataset.sample;
    const label = btn.dataset.label || "Exemplo";
    try {
      const resp = await fetch(url);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const blob = await resp.blob();
      if (isAnalyzing) return;
      esconderPdfBar();
      await analisarFonte(() => loadBitmapFromBlob(blob), label);
    } catch (err) {
      showError("Não foi possível abrir o exemplo: " + err.message);
    }
  });
}

for (const chk of [els.chkAchados, els.chkDentes, els.chkRotulos]) {
  chk.addEventListener("change", renderCanvas);
}

els.btnDownload.addEventListener("click", () => {
  if (!currentBitmap) return;
  const link = document.createElement("a");
  const safeName = currentName.replace(/[^a-zA-Z0-9_-]+/g, "_");
  link.download = `anotada_${safeName}.png`;
  link.href = els.canvas.toDataURL("image/png");
  link.click();
});

els.btnPdfPrev.addEventListener("click", () => irParaPaginaPdf(pdfPagina - 1));
els.btnPdfNext.addEventListener("click", () => irParaPaginaPdf(pdfPagina + 1));

// Pré-carrega os modelos assim que a página abre
window.addEventListener("DOMContentLoaded", () => {
  ensureModelsLoaded().catch(() => {});
});
