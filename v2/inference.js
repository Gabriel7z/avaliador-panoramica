// Pipeline v3 fiel ao infer_v3.py rodando 100% no navegador via onnxruntime-web (WASM, 1 thread)
export const CONFIG = {
  IMGSZ: 1024,
  PAD_VALUE: 114,
  CONF_DENTE: 0.25,
  CONF_MIN_ACHADO: 0.01,
  NMS_IOU: 0.5,
  MAX_DET_DENTES: 1000,
  MAX_DET_ACHADOS: 300,
  SOBREPOSICAO_MIN: 0.30,
};

export const FDI = [];
for (const q of [1, 2, 3, 4]) {
  for (let n = 1; n <= 8; n++) FDI.push(q * 10 + n);
}

export const NOMES_ACHADO_EN = ["Impacted", "Caries", "Periapical Lesion", "Deep Caries"];

export const NOMES_ACHADO_PT = {
  "Impacted": "Possível dente incluso/impactado",
  "Caries": "Possível cárie",
  "Periapical Lesion": "Possível lesão periapical (avaliar canal)",
  "Deep Caries": "Possível cárie profunda (avaliar canal)",
};

export const CURTO_PT = {
  "Impacted": "Incluso",
  "Caries": "Cárie",
  "Periapical Lesion": "Lesão periapical",
  "Deep Caries": "Cárie profunda",
};

export const CORES_ACHADO = {
  "Caries": "#f59e0b",
  "Deep Caries": "#f97316",
  "Periapical Lesion": "#ef4444",
  "Impacted": "#a855f7",
};

export const LIMIARES = {
  "Impacted": 0.06,
  "Caries": 0.31,
  "Periapical Lesion": 0.33,
  "Deep Caries": 0.25,
};

export const PROCEDIMENTO_POR_ACHADO = {
  "Caries": "Restauração",
  "Deep Caries": "Avaliar tratamento de canal",
  "Periapical Lesion": "Avaliar tratamento de canal",
  "Impacted": "Avaliar extração",
};

export const PRECOS_EXEMPLO = {
  "Restauração": 100.0,
  "Avaliar tratamento de canal": 500.0,
  "Avaliar extração": 200.0,
};

function coeffs(srcLen, dstLen) {
  const scale = srcLen / dstLen;
  const s0 = new Int32Array(dstLen);
  const s1 = new Int32Array(dstLen);
  const a0 = new Int32Array(dstLen);
  const a1 = new Int32Array(dstLen);
  for (let d = 0; d < dstLen; d++) {
    const f = (d + 0.5) * scale - 0.5;
    const s = Math.floor(f);
    const frac = Math.fround(f - s);
    s0[d] = Math.max(0, Math.min(srcLen - 1, s));
    s1[d] = Math.max(0, Math.min(srcLen - 1, s + 1));
    const w1 = Math.round(frac * 2048);
    a1[d] = w1;
    a0[d] = 2048 - w1;
  }
  return { s0, s1, a0, a1 };
}

// Replica cv2.resize(INTER_LINEAR) + letterbox 1024x1024 (borda 114) a partir de RGBA Uint8ClampedArray
export function letterboxRGBA(rgba, w0, h0, size = CONFIG.IMGSZ) {
  const r = Math.min(size / h0, size / w0);
  const nw = Math.max(Math.round(w0 * r), 1);
  const nh = Math.max(Math.round(h0 * r), 1);
  const dw = (size - nw) / 2;
  const dh = (size - nh) / 2;
  const left = Math.round(dw - 0.1);
  const top = Math.round(dh - 0.1);

  const area = size * size;
  const out = new Float32Array(3 * area);
  out.fill(CONFIG.PAD_VALUE / 255.0);

  if (nw === w0 && nh === h0) {
    for (let y = 0; y < nh; y++) {
      const srcRow = y * w0 * 4;
      const dy = (top + y) * size + left;
      for (let x = 0; x < nw; x++) {
        const i = srcRow + x * 4;
        const idx = dy + x;
        out[idx] = rgba[i] / 255.0;
        out[area + idx] = rgba[i + 1] / 255.0;
        out[2 * area + idx] = rgba[i + 2] / 255.0;
      }
    }
    return { data: out, r, left, top };
  }

  const { s0: x0, s1: x1, a0: ax0, a1: ax1 } = coeffs(w0, nw);
  const { s0: y0, s1: y1, a0: ay0, a1: ay1 } = coeffs(h0, nh);

  const rowBuf = new Int32Array(h0 * nw * 3);
  for (let y = 0; y < h0; y++) {
    const srcRow = y * w0 * 4;
    const dstRow = y * nw * 3;
    for (let x = 0; x < nw; x++) {
      const i0 = srcRow + x0[x] * 4;
      const i1 = srcRow + x1[x] * 4;
      const wA = ax0[x], wB = ax1[x];
      const o = dstRow + x * 3;
      rowBuf[o]     = rgba[i0]     * wA + rgba[i1]     * wB;
      rowBuf[o + 1] = rgba[i0 + 1] * wA + rgba[i1 + 1] * wB;
      rowBuf[o + 2] = rgba[i0 + 2] * wA + rgba[i1 + 2] * wB;
    }
  }

  for (let y = 0; y < nh; y++) {
    const r0 = y0[y] * nw * 3;
    const r1 = y1[y] * nw * 3;
    const wA = ay0[y], wB = ay1[y];
    const dy = (top + y) * size + left;
    for (let x = 0; x < nw; x++) {
      const i0 = r0 + x * 3;
      const i1 = r1 + x * 3;
      let c0 = (rowBuf[i0]     * wA + rowBuf[i1]     * wB + (1 << 21)) >> 22;
      let c1 = (rowBuf[i0 + 1] * wA + rowBuf[i1 + 1] * wB + (1 << 21)) >> 22;
      let c2 = (rowBuf[i0 + 2] * wA + rowBuf[i1 + 2] * wB + (1 << 21)) >> 22;
      if (c0 < 0) c0 = 0; else if (c0 > 255) c0 = 255;
      if (c1 < 0) c1 = 0; else if (c1 > 255) c1 = 255;
      if (c2 < 0) c2 = 0; else if (c2 > 255) c2 = 255;
      const idx = dy + x;
      out[idx] = c0 / 255.0;
      out[area + idx] = c1 / 255.0;
      out[2 * area + idx] = c2 / 255.0;
    }
  }
  return { data: out, r, left, top };
}

function iou(a, b) {
  const x0 = Math.max(a[0], b[0]), y0 = Math.max(a[1], b[1]);
  const x1 = Math.min(a[2], b[2]), y1 = Math.min(a[3], b[3]);
  const inter = Math.max(0, x1 - x0) * Math.max(0, y1 - y0);
  const aa = (a[2] - a[0]) * (a[3] - a[1]);
  const ab = (b[2] - b[0]) * (b[3] - b[1]);
  return inter / Math.max(aa + ab - inter, 1e-9);
}

function decodificar(tensor, confMin, maxDet, r, left, top, w0, h0) {
  const [, C, N] = tensor.dims;
  const d = tensor.data;
  const nc = C - 4;
  const byCls = new Map();

  for (let i = 0; i < N; i++) {
    let bestC = 0, bestS = -1;
    for (let c = 0; c < nc; c++) {
      const s = d[(4 + c) * N + i];
      if (s > bestS) { bestS = s; bestC = c; }
    }
    if (bestS <= confMin) continue;
    const cx = d[i], cy = d[N + i], w = d[2 * N + i], h = d[3 * N + i];
    const box = [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2];
    if (!byCls.has(bestC)) byCls.set(bestC, []);
    byCls.get(bestC).push({ box, conf: bestS, cls: bestC });
  }

  const kept = [];
  for (const [, list] of byCls) {
    list.sort((a, b) => b.conf - a.conf);
    const sup = new Uint8Array(list.length);
    for (let i = 0; i < list.length; i++) {
      if (sup[i]) continue;
      kept.push(list[i]);
      for (let j = i + 1; j < list.length; j++) {
        if (!sup[j] && iou(list[i].box, list[j].box) > CONFIG.NMS_IOU) sup[j] = 1;
      }
    }
  }

  kept.sort((a, b) => b.conf - a.conf);
  return kept.slice(0, maxDet).map(k => ({
    caixa: [
      Math.max(0, Math.min(w0, (k.box[0] - left) / r)),
      Math.max(0, Math.min(h0, (k.box[1] - top) / r)),
      Math.max(0, Math.min(w0, (k.box[2] - left) / r)),
      Math.max(0, Math.min(h0, (k.box[3] - top) / r)),
    ],
    conf: k.conf,
    cls: k.cls,
  }));
}

function sobreposicao(a, d) {
  const x0 = Math.max(a[0], d[0]), y0 = Math.max(a[1], d[1]);
  const x1 = Math.min(a[2], d[2]), y1 = Math.min(a[3], d[3]);
  const inter = Math.max(0, x1 - x0) * Math.max(0, y1 - y0);
  const area = Math.max(1e-6, (a[2] - a[0]) * (a[3] - a[1]));
  return inter / area;
}

function ligarV2(caixa, dentesMap) {
  let best = null, bestS = 0;
  for (const [fdi, obj] of dentesMap) {
    const s = sobreposicao(caixa, obj.caixa);
    if (s > bestS) { bestS = s; best = fdi; }
  }
  return bestS >= CONFIG.SOBREPOSICAO_MIN ? best : null;
}

async function fetchWithProgress(url, onChunk) {
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`Falha ao baixar ${url} (HTTP ${resp.status})`);
  const total = Number(resp.headers.get("content-length") || 0);
  if (!resp.body) {
    const buf = new Uint8Array(await resp.arrayBuffer());
    onChunk(buf.byteLength, buf.byteLength);
    return buf;
  }
  const reader = resp.body.getReader();
  const chunks = [];
  let loaded = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.byteLength;
    onChunk(loaded, total);
  }
  const merged = new Uint8Array(loaded);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  return merged;
}

// Os modelos são publicados compactados (.onnx.gz) e descompactados aqui no navegador.
async function gunzipIfNeeded(buf) {
  if (!(buf.length >= 2 && buf[0] === 0x1f && buf[1] === 0x8b)) return buf; // ja veio descompactado
  if (typeof DecompressionStream !== "function") {
    throw new Error("Este navegador é antigo demais para abrir os modelos compactados. Atualize o navegador (iOS 16.4+ ou Chrome recente).");
  }
  const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export class AnalisadorWebV3 {
  constructor() {
    this.sDentes = null;
    this.sAchados = null;
    this.loadingPromise = null;
  }

  get ready() {
    return Boolean(this.sDentes && this.sAchados);
  }

  async init(onProgress = () => {}) {
    if (this.ready) return;
    if (this.loadingPromise) return this.loadingPromise;

    this.loadingPromise = (async () => {
      const ort = window.ort;
      if (!ort) throw new Error("onnxruntime-web não carregou.");
      ort.env.wasm.wasmPaths = new URL("../vendor/ort/", window.location.href).href;
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.proxy = false;

      const bytes = { d: 0, dTot: 6456164, a: 0, aTot: 14231405 };
      const emit = (phase) => {
        const loaded = bytes.d + bytes.a;
        const total = bytes.dTot + bytes.aTot;
        const pct = Math.min(99, Math.round((loaded / Math.max(total, 1)) * 100));
        onProgress({ phase, loaded, total, pct });
      };

      emit("Baixando modelos de IA (~21 MB na 1ª abertura)...");
      let [bufDentes, bufAchados] = await Promise.all([
        fetchWithProgress("../models/modelo_dentes_fdi.onnx.gz", (l, t) => {
          bytes.d = l; if (t > 0) bytes.dTot = t; emit("Baixando modelos de IA...");
        }),
        fetchWithProgress("../models/modelo_achados.onnx.gz", (l, t) => {
          bytes.a = l; if (t > 0) bytes.aTot = t; emit("Baixando modelos de IA...");
        }),
      ]);

      bufDentes = await gunzipIfNeeded(bufDentes);
      bufAchados = await gunzipIfNeeded(bufAchados);

      onProgress({ phase: "Inicializando motor WASM no navegador...", loaded: bytes.d + bytes.a, total: bytes.dTot + bytes.aTot, pct: 99 });
      this.sDentes = await ort.InferenceSession.create(bufDentes, { executionProviders: ["wasm"] });
      this.sAchados = await ort.InferenceSession.create(bufAchados, { executionProviders: ["wasm"] });
      onProgress({ phase: "Modelos prontos", loaded: bytes.d + bytes.a, total: bytes.dTot + bytes.aTot, pct: 100 });
    })();

    try {
      await this.loadingPromise;
    } catch (err) {
      this.loadingPromise = null;
      throw err;
    }
  }

  async analisarImageData(imageData, onStage = () => {}) {
    if (!this.ready) throw new Error("Modelos ainda não foram carregados.");
    const ort = window.ort;
    const t0 = performance.now();
    const { width: w0, height: h0, data: rgba } = imageData;

    onStage("Preparando imagem (1024×1024)...");
    await new Promise(r => setTimeout(r, 15));
    const { data, r, left, top } = letterboxRGBA(rgba, w0, h0);
    const tensor = new ort.Tensor("float32", data, [1, 3, CONFIG.IMGSZ, CONFIG.IMGSZ]);
    const t1 = performance.now();

    onStage("Detectando dentes (numeração FDI)...");
    await new Promise(r => setTimeout(r, 15));
    const outD = await this.sDentes.run({ [this.sDentes.inputNames[0]]: tensor });
    const t2 = performance.now();

    onStage("Analisando possíveis achados...");
    await new Promise(r => setTimeout(r, 15));
    const outA = await this.sAchados.run({ [this.sAchados.inputNames[0]]: tensor });
    const t3 = performance.now();

    const detD = decodificar(outD[this.sDentes.outputNames[0]], CONFIG.CONF_DENTE, CONFIG.MAX_DET_DENTES, r, left, top, w0, h0);
    const dentesMap = new Map();
    for (const d of detD) {
      const fdi = FDI[d.cls];
      if (!dentesMap.has(fdi) || d.conf > dentesMap.get(fdi).conf) {
        dentesMap.set(fdi, d);
      }
    }

    const detA = decodificar(outA[this.sAchados.outputNames[0]], CONFIG.CONF_MIN_ACHADO, CONFIG.MAX_DET_ACHADOS, r, left, top, w0, h0);
    const achados = [];
    for (const a of detA) {
      const classe = NOMES_ACHADO_EN[a.cls];
      if (a.conf < (LIMIARES[classe] ?? 0.25)) continue;
      achados.push({
        classe,
        nome: NOMES_ACHADO_PT[classe],
        nome_curto: CURTO_PT[classe],
        cor: CORES_ACHADO[classe],
        dente: ligarV2(a.caixa, dentesMap),
        caixa: a.caixa.map(v => Math.round(v * 10) / 10),
        confianca: Math.round(a.conf * 10000) / 10000,
      });
    }
    achados.sort((a, b) => (a.dente === null) - (b.dente === null) || (a.dente || 0) - (b.dente || 0) || b.confianca - a.confianca);

    const dentes = Array.from(dentesMap.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([fdi, obj]) => ({
        fdi,
        caixa: obj.caixa.map(v => Math.round(v * 10) / 10),
        confianca: Math.round(obj.conf * 10000) / 10000,
      }));

    // Rascunho de procedimentos (valores de exemplo)
    const orcamento = [];
    const vistos = new Set();
    for (const a of achados) {
      if (!a.dente) continue;
      const proc = PROCEDIMENTO_POR_ACHADO[a.classe];
      const key = `${a.dente}|${proc}`;
      if (vistos.has(key)) continue;
      vistos.add(key);
      orcamento.push({
        dente: a.dente,
        achado: a.nome,
        procedimento: proc,
        valor: PRECOS_EXEMPLO[proc] || 0,
      });
    }
    orcamento.sort((a, b) => a.dente - b.dente);
    const totalOrcamento = orcamento.reduce((s, l) => s + l.valor, 0);

    return {
      imagem: { largura: w0, altura: h0 },
      dentes,
      achados,
      orcamento,
      totalOrcamento,
      tempos: {
        prep: (t1 - t0) / 1000,
        dentes: (t2 - t1) / 1000,
        achados: (t3 - t2) / 1000,
        total: (t3 - t0) / 1000,
      },
    };
  }
}
