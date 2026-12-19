// Odontograma Ilustrado Automático e Interativo (v2)
// Inspirado em laudos panorâmicos clínicos (ex.: Fenelon), com 32 silhuetas anatômicas em SVG,
// preenchimento automático pela IA v3, ajustes manuais por dente e exportação em PNG de alta resolução.

export const ARCADA_SUPERIOR = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28];
export const ARCADA_INFERIOR = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38];
export const TODOS_FDI = [...ARCADA_SUPERIOR, ...ARCADA_INFERIOR];

const NOMES_POSICAO = {
  1: "Incisivo Central",
  2: "Incisivo Lateral",
  3: "Canino",
  4: "1º Pré-molar",
  5: "2º Pré-molar",
  6: "1º Molar",
  7: "2º Molar",
  8: "3º Molar (Siso)",
};

const NOMES_QUADRANTE = {
  1: "Superior Direito",
  2: "Superior Esquerdo",
  3: "Inferior Esquerdo",
  4: "Inferior Direito",
};

export function nomeDenteFDI(fdi) {
  const q = Math.floor(fdi / 10);
  const n = fdi % 10;
  return `${NOMES_POSICAO[n] || "Dente"} ${NOMES_QUADRANTE[q] || ""}`.trim();
}

export function confiancaSimples(conf) {
  const pct = Math.round((conf || 0) * 100);
  if (conf >= 0.75) return `alta (${pct}%)`;
  if (conf >= 0.45) return `moderada (${pct}%)`;
  return `inicial (${pct}%)`;
}

// Geometria anatômica de cada dente (largura visual, altura total e tipo de silhueta)
function specDente(fdi) {
  const q = Math.floor(fdi / 10);
  const n = fdi % 10;
  const superior = q === 1 || q === 2;
  if (superior) {
    if (n >= 6) return { tipo: "upperMolar", w: n === 8 ? 42 : 46, h: 118, coroaH: 48 };
    if (n === 5) return { tipo: "upperPremolar1", w: 34, h: 116, coroaH: 46 };
    if (n === 4) return { tipo: "upperPremolar2", w: 35, h: 118, coroaH: 46 };
    if (n === 3) return { tipo: "upperCanine", w: 33, h: 128, coroaH: 48 };
    if (n === 2) return { tipo: "upperLateral", w: 29, h: 116, coroaH: 46 };
    return { tipo: "upperCentral", w: 36, h: 120, coroaH: 50 };
  } else {
    if (n >= 6) return { tipo: "lowerMolar", w: n === 8 ? 42 : 46, h: 116, coroaH: 46 };
    if (n === 5 || n === 4) return { tipo: "lowerPremolar", w: 33, h: 114, coroaH: 44 };
    if (n === 3) return { tipo: "lowerCanine", w: 32, h: 124, coroaH: 46 };
    return { tipo: "lowerIncisor", w: 26, h: 112, coroaH: 43 };
  }
}

// Gera os caminhos SVG da raiz, da coroa, dos canais radiculares e do ponto de ápice
// Coordenadas locais com centro X = 0; para superior: y=0 é borda oclusal (embaixo) e y=-h é ápice (em cima).
// Para inferior: y=0 é borda oclusal (em cima) e y=+h é ápice (embaixo).
function geometriaDente(fdi) {
  const s = specDente(fdi);
  const hw = s.w / 2;
  const ch = s.coroaH;
  const h = s.h;
  const dir = (fdi < 30) ? -1 : 1; // -1 = raiz para cima (superior), +1 = raiz para baixo (inferior)
  const yC = dir * ch;
  const yR = dir * h;

  let raizPath = "";
  let coroaPath = "";
  let canais = [];
  let apices = [];

  if (s.tipo === "upperMolar") {
    // 3 raízes: mesial, distal e palatina central
    raizPath = `
      M ${-hw * 0.78} ${yC}
      C ${-hw * 0.92} ${dir * (ch + 28)}, ${-hw * 0.85} ${dir * (h - 14)}, ${-hw * 0.56} ${dir * (h - 4)}
      C ${-hw * 0.34} ${dir * (h - 2)}, ${-hw * 0.28} ${dir * (ch + 32)}, ${-hw * 0.16} ${dir * (ch + 20)}
      C ${-hw * 0.18} ${dir * (h - 18)}, ${-hw * 0.08} ${yR}, 0 ${yR}
      C ${hw * 0.08} ${yR}, ${hw * 0.18} ${dir * (h - 18)}, ${hw * 0.16} ${dir * (ch + 20)}
      C ${hw * 0.28} ${dir * (ch + 32)}, ${hw * 0.34} ${dir * (h - 2)}, ${hw * 0.56} ${dir * (h - 4)}
      C ${hw * 0.85} ${dir * (h - 14)}, ${hw * 0.92} ${dir * (ch + 28)}, ${hw * 0.78} ${yC}
      Z`;
    coroaPath = `
      M ${-hw * 0.80} ${yC}
      C ${-hw * 1.02} ${dir * (ch * 0.55)}, ${-hw * 0.98} ${dir * 10}, ${-hw * 0.55} ${dir * 3}
      C ${-hw * 0.28} ${dir * -1}, ${-hw * 0.12} ${dir * 8}, 0 ${dir * 7}
      C ${hw * 0.12} ${dir * 8}, ${hw * 0.28} ${dir * -1}, ${hw * 0.55} ${dir * 3}
      C ${hw * 0.98} ${dir * 10}, ${hw * 1.02} ${dir * (ch * 0.55)}, ${hw * 0.80} ${yC}
      Q 0 ${dir * (ch + 5)} ${-hw * 0.80} ${yC} Z`;
    canais = [
      `M ${-hw * 0.44} ${dir * (ch - 8)} Q ${-hw * 0.62} ${dir * (ch + 32)} ${-hw * 0.56} ${dir * (h - 10)}`,
      `M 0 ${dir * (ch - 10)} L 0 ${dir * (h - 8)}`,
      `M ${hw * 0.44} ${dir * (ch - 8)} Q ${hw * 0.62} ${dir * (ch + 32)} ${hw * 0.56} ${dir * (h - 10)}`,
    ];
    apices = [{ x: 0, y: yR }];
  } else if (s.tipo === "lowerMolar") {
    // 2 raízes distintas apontando para baixo
    raizPath = `
      M ${-hw * 0.78} ${yC}
      C ${-hw * 0.88} ${dir * (ch + 28)}, ${-hw * 0.76} ${dir * (h - 8)}, ${-hw * 0.46} ${yR}
      C ${-hw * 0.22} ${dir * (h - 2)}, ${-hw * 0.14} ${dir * (ch + 26)}, 0 ${dir * (ch + 16)}
      C ${hw * 0.14} ${dir * (ch + 26)}, ${hw * 0.22} ${dir * (h - 2)}, ${hw * 0.46} ${yR}
      C ${hw * 0.76} ${dir * (h - 8)}, ${hw * 0.88} ${dir * (ch + 28)}, ${hw * 0.78} ${yC}
      Z`;
    coroaPath = `
      M ${-hw * 0.80} ${yC}
      C ${-hw * 1.02} ${dir * (ch * 0.52)}, ${-hw * 0.96} ${dir * 10}, ${-hw * 0.52} ${dir * 3}
      C ${-hw * 0.24} ${dir * -1}, ${-hw * 0.12} ${dir * 7}, 0 ${dir * 6}
      C ${hw * 0.12} ${dir * 7}, ${hw * 0.24} ${dir * -1}, ${hw * 0.52} ${dir * 3}
      C ${hw * 0.96} ${dir * 10}, ${hw * 1.02} ${dir * (ch * 0.52)}, ${hw * 0.80} ${yC}
      Q 0 ${dir * (ch + 5)} ${-hw * 0.80} ${yC} Z`;
    canais = [
      `M ${-hw * 0.38} ${dir * (ch - 8)} Q ${-hw * 0.54} ${dir * (ch + 32)} ${-hw * 0.46} ${dir * (h - 8)}`,
      `M ${hw * 0.38} ${dir * (ch - 8)} Q ${hw * 0.54} ${dir * (ch + 32)} ${hw * 0.46} ${dir * (h - 8)}`,
    ];
    apices = [{ x: -hw * 0.44, y: yR }, { x: hw * 0.44, y: yR }];
  } else if (s.tipo === "upperPremolar2") {
    // 2 raízes estreitas
    raizPath = `
      M ${-hw * 0.72} ${yC}
      C ${-hw * 0.76} ${dir * (ch + 30)}, ${-hw * 0.62} ${dir * (h - 8)}, ${-hw * 0.34} ${yR}
      C ${-hw * 0.14} ${dir * (h - 4)}, ${-hw * 0.08} ${dir * (ch + 28)}, 0 ${dir * (ch + 20)}
      C ${hw * 0.08} ${dir * (ch + 28)}, ${hw * 0.14} ${dir * (h - 4)}, ${hw * 0.34} ${yR}
      C ${hw * 0.62} ${dir * (h - 8)}, ${hw * 0.76} ${dir * (ch + 30)}, ${hw * 0.72} ${yC}
      Z`;
    coroaPath = `
      M ${-hw * 0.74} ${yC}
      C ${-hw * 0.98} ${dir * (ch * 0.52)}, ${-hw * 0.92} ${dir * 10}, ${-hw * 0.38} ${dir * 2}
      Q 0 ${dir * 8} ${hw * 0.38} ${dir * 2}
      C ${hw * 0.92} ${dir * 10}, ${hw * 0.98} ${dir * (ch * 0.52)}, ${hw * 0.74} ${yC}
      Q 0 ${dir * (ch + 4)} ${-hw * 0.74} ${yC} Z`;
    canais = [
      `M ${-hw * 0.28} ${dir * (ch - 8)} L ${-hw * 0.34} ${dir * (h - 8)}`,
      `M ${hw * 0.28} ${dir * (ch - 8)} L ${hw * 0.34} ${dir * (h - 8)}`,
    ];
    apices = [{ x: 0, y: yR }];
  } else if (s.tipo === "upperCanine" || s.tipo === "lowerCanine") {
    // Raiz longa cônica + coroa pontiaguda
    raizPath = `
      M ${-hw * 0.72} ${yC}
      C ${-hw * 0.70} ${dir * (ch + 36)}, ${-hw * 0.40} ${dir * (h - 14)}, 0 ${yR}
      C ${hw * 0.40} ${dir * (h - 14)}, ${hw * 0.70} ${dir * (ch + 36)}, ${hw * 0.72} ${yC}
      Z`;
    coroaPath = `
      M ${-hw * 0.74} ${yC}
      C ${-hw * 0.98} ${dir * (ch * 0.52)}, ${-hw * 0.88} ${dir * 16}, 0 ${dir * 0}
      C ${hw * 0.88} ${dir * 16}, ${hw * 0.98} ${dir * (ch * 0.52)}, ${hw * 0.74} ${yC}
      Q 0 ${dir * (ch + 5)} ${-hw * 0.74} ${yC} Z`;
    canais = [`M 0 ${dir * (ch - 10)} L 0 ${dir * (h - 8)}`];
    apices = [{ x: 0, y: yR }];
  } else if (s.tipo === "upperCentral" || s.tipo === "upperLateral" || s.tipo === "lowerIncisor") {
    // Coroa de incisivo (borda incisal reta suavemente arredondada) + raiz única
    raizPath = `
      M ${-hw * 0.70} ${yC}
      C ${-hw * 0.66} ${dir * (ch + 30)}, ${-hw * 0.36} ${dir * (h - 12)}, 0 ${yR}
      C ${hw * 0.36} ${dir * (h - 12)}, ${hw * 0.66} ${dir * (ch + 30)}, ${hw * 0.70} ${yC}
      Z`;
    coroaPath = `
      M ${-hw * 0.72} ${yC}
      C ${-hw * 0.92} ${dir * (ch * 0.58)}, ${-hw * 0.94} ${dir * 12}, ${-hw * 0.76} ${dir * 3}
      Q 0 ${dir * 0} ${hw * 0.76} ${dir * 3}
      C ${hw * 0.94} ${dir * 12}, ${hw * 0.92} ${dir * (ch * 0.58)}, ${hw * 0.72} ${yC}
      Q 0 ${dir * (ch + 4)} ${-hw * 0.72} ${yC} Z`;
    canais = [`M 0 ${dir * (ch - 8)} L 0 ${dir * (h - 8)}`];
    apices = [{ x: 0, y: yR }];
  } else {
    // Pré-molar unirradicular (upperPremolar1 / lowerPremolar)
    raizPath = `
      M ${-hw * 0.70} ${yC}
      C ${-hw * 0.68} ${dir * (ch + 30)}, ${-hw * 0.38} ${dir * (h - 12)}, 0 ${yR}
      C ${hw * 0.38} ${dir * (h - 12)}, ${hw * 0.68} ${dir * (ch + 30)}, ${hw * 0.70} ${yC}
      Z`;
    coroaPath = `
      M ${-hw * 0.72} ${yC}
      C ${-hw * 0.96} ${dir * (ch * 0.52)}, ${-hw * 0.90} ${dir * 12}, ${-hw * 0.32} ${dir * 3}
      Q 0 ${dir * 0} ${hw * 0.32} ${dir * 3}
      C ${hw * 0.90} ${dir * 12}, ${hw * 0.96} ${dir * (ch * 0.52)}, ${hw * 0.72} ${yC}
      Q 0 ${dir * (ch + 4)} ${-hw * 0.72} ${yC} Z`;
    canais = [`M 0 ${dir * (ch - 8)} L 0 ${dir * (h - 8)}`];
    apices = [{ x: 0, y: yR }];
  }

  return { spec: s, dir, raizPath, coroaPath, canais, apices };
}

// Calcula posição X e pequena curvatura Y natural para os 16 dentes de cada arcada
function calcularLayoutArcada(listaFdi, isSuperior) {
  const specs = listaFdi.map(fdi => ({ fdi, ...specDente(fdi) }));
  const gap = 8;
  const midlineGap = 14;
  let totalW = 0;
  specs.forEach((s, i) => {
    totalW += s.w;
    if (i < specs.length - 1) totalW += (i === 7 ? midlineGap : gap);
  });

  const startX = (1120 - totalW) / 2;
  let cursor = startX;
  return specs.map((s, i) => {
    const cx = cursor + s.w / 2;
    cursor += s.w + (i === 7 ? midlineGap : gap);
    // Suave curva panorâmica (incisivos levemente mais próximos do centro; molares acompanham o arco)
    const distNorm = Math.abs(i - 7.5) / 7.5; // 0 no centro, 1 nos sisos
    const curva = distNorm * distNorm * 10;
    const baseY = isSuperior ? (194 - curva) : (226 + curva);
    return { ...s, cx, baseY };
  });
}

const LAYOUT_SUP = calcularLayoutArcada(ARCADA_SUPERIOR, true);
const LAYOUT_INF = calcularLayoutArcada(ARCADA_INFERIOR, false);
const LAYOUT_TODOS = [...LAYOUT_SUP, ...LAYOUT_INF];

function construirSvgOdontograma(estadoPorDente, selecionadoFdi) {
  const dentesMarkup = LAYOUT_TODOS.map((item) => {
    const { fdi, cx, baseY, w, h, coroaH } = item;
    const isSup = fdi < 30;
    const st = estadoPorDente.get(fdi) || { ausente: true, achadosIA: [], manual: {} };
    const geom = geometriaDente(fdi);
    const dir = geom.dir;
    const ausente = st.ausente;
    const selecionado = selecionadoFdi === fdi;

    const classesIA = new Set(st.achadosIA.map(a => a.classe));
    const temCarie = !ausente && classesIA.has("Caries");
    const temCarieProf = !ausente && classesIA.has("Deep Caries");
    const temLesaoRaiz = !ausente && classesIA.has("Periapical Lesion");
    const temIncluso = !ausente && classesIA.has("Impacted");
    const temRestauracao = !ausente && Boolean(st.manual.restauracao);
    const temCanal = !ausente && Boolean(st.manual.canal);

    // Cores do dente
    const fillRaiz = ausente ? "#f4f2ec" : "url(#gradRaiz)";
    const fillCoroa = ausente ? "#f9f8f4" : "url(#gradCoroa)";
    const strokeDente = ausente ? "#c9c2b2" : "#8b7a60";
    const strokeDash = ausente ? 'stroke-dasharray="3 2.5"' : "";
    const opacityGroup = ausente ? "0.42" : "1";

    // Posição do número FDI (fora do dente, sempre legível e sem sobrepor)
    const labelY = isSup ? 42 : 386;
    const labelFill = selecionado ? "#0284c7" : (ausente ? "#94a3b8" : "#1e293b");
    const labelWeight = selecionado ? "800" : "700";

    // Marcações visuais sobre o dente
    let marcas = "";

    // 1. Canal tratado (manual) — linha verde-petróleo dentro dos canais radiculares
    if (temCanal) {
      marcas += geom.canais.map(d =>
        `<path d="${d}" fill="none" stroke="#0d9488" stroke-width="3.2" stroke-linecap="round" />`
      ).join("");
    }

    // 2. Possível lesão na raiz (Periapical Lesion) — arco terracota na ponta da raiz
    if (temLesaoRaiz) {
      marcas += geom.apices.map(ap => {
        const arcR = w >= 42 ? 12 : 9.5;
        const ay = ap.y + dir * 2;
        const sweep = isSup ? 1 : 0;
        const dArc = `M ${ap.x - arcR} ${ay - dir * 4} A ${arcR} ${arcR} 0 0 ${sweep} ${ap.x + arcR} ${ay - dir * 4}`;
        return `
          <path d="${dArc}" fill="none" stroke="#fed7aa" stroke-width="8" stroke-linecap="round" opacity="0.85" />
          <path d="${dArc}" fill="none" stroke="#c2410c" stroke-width="4.2" stroke-linecap="round" />
        `;
      }).join("");
    }

    // 3. Possível cárie profunda (vermelho intenso na coroa) e/ou Possível cárie (coral/laranja na coroa)
    if (temCarieProf) {
      const cy = dir * (coroaH * 0.44);
      const rx = Math.min(11, w * 0.28);
      const ry = 8.5;
      marcas += `
        <ellipse cx="0" cy="${cy}" rx="${rx + 2}" ry="${ry + 2}" fill="#fecaca" opacity="0.9" />
        <ellipse cx="0" cy="${cy}" rx="${rx}" ry="${ry}" fill="#dc2626" stroke="#991b1b" stroke-width="1.4" />
      `;
    }
    if (temCarie) {
      const offsetX = temCarieProf ? Math.min(9, w * 0.22) : 0;
      const cy = dir * (coroaH * (temCarieProf ? 0.28 : 0.42));
      const r = Math.min(7.5, w * 0.22);
      marcas += `
        <circle cx="${offsetX}" cy="${cy}" r="${r + 1.6}" fill="#ffedd5" opacity="0.9" />
        <circle cx="${offsetX}" cy="${cy}" r="${r}" fill="#f97316" stroke="#c2410c" stroke-width="1.2" />
      `;
    }

    // 4. Restauração (manual) — selo magenta "R" discreto na coroa
    if (temRestauracao) {
      const rxPos = (temCarie || temCarieProf) ? -Math.min(10, w * 0.24) : 0;
      const ryPos = dir * (coroaH * 0.68);
      marcas += `
        <circle cx="${rxPos}" cy="${ryPos}" r="8.5" fill="#fdf2f8" stroke="#db2777" stroke-width="1.6" />
        <text x="${rxPos}" y="${ryPos + 3.5}" text-anchor="middle" font-size="10.5" font-weight="800" fill="#be185d" font-family="system-ui, -apple-system, sans-serif">R</text>
      `;
    }

    // 5. Possível dente incluso/retido — etiqueta verde suave "INC"
    if (temIncluso) {
      const by = dir * (coroaH * 0.56);
      marcas += `
        <rect x="-15" y="${by - 9}" width="30" height="18" rx="6" fill="#dcfce7" stroke="#15803d" stroke-width="1.5" />
        <text x="0" y="${by + 3.5}" text-anchor="middle" font-size="9.5" font-weight="800" fill="#15803d" font-family="system-ui, -apple-system, sans-serif">INC</text>
      `;
    }

    // Destaque de seleção
    const boxTop = isSup ? (baseY - h - 10) : (baseY - 6);
    const boxH = h + 16;
    const selRect = selecionado
      ? `<rect x="${cx - w / 2 - 4}" y="${boxTop}" width="${w + 8}" height="${boxH}" rx="10" fill="rgba(14,165,233,0.10)" stroke="#0ea5e9" stroke-width="2.2" />`
      : "";

    const tituloAria = `Dente ${fdi} - ${nomeDenteFDI(fdi)}`;

    return `
      <g class="odonto-tooth${selecionado ? " is-selected" : ""}${ausente ? " is-absent" : ""}" data-fdi="${fdi}" role="button" tabindex="0" aria-label="${tituloAria}" style="cursor:pointer">
        ${selRect}
        <rect x="${cx - w / 2 - 3}" y="${boxTop}" width="${w + 6}" height="${boxH}" fill="transparent" />
        <g transform="translate(${cx.toFixed(1)}, ${baseY.toFixed(1)})" opacity="${opacityGroup}">
          <path d="${geom.raizPath}" fill="${fillRaiz}" stroke="${strokeDente}" stroke-width="1.5" ${strokeDash} stroke-linejoin="round" />
          <path d="${geom.coroaPath}" fill="${fillCoroa}" stroke="${strokeDente}" stroke-width="1.6" ${strokeDash} stroke-linejoin="round" />
          ${marcas}
        </g>
        <text x="${cx.toFixed(1)}" y="${labelY}" text-anchor="middle" font-size="13" font-weight="${labelWeight}" fill="${labelFill}" font-family="system-ui, -apple-system, sans-serif">${fdi}</text>
      </g>
    `;
  }).join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1120 420" width="1120" height="420" class="odonto-svg" role="img" aria-label="Odontograma ilustrado dos 32 dentes">
  <defs>
    <linearGradient id="gradCoroa" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#fdfbf5" />
      <stop offset="100%" stop-color="#efe3c6" />
    </linearGradient>
    <linearGradient id="gradRaiz" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#f3e6c7" />
      <stop offset="100%" stop-color="#e3cfa4" />
    </linearGradient>
    <linearGradient id="gradOsso" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#f9f5e8" />
      <stop offset="100%" stop-color="#f1ead5" />
    </linearGradient>
  </defs>

  <rect x="0" y="0" width="1120" height="420" rx="12" fill="#ffffff" />

  <!-- Contorno anatômico suave das arcadas (maxila e mandíbula), inspirado no laudo Fenelon -->
  <g class="odonto-anatomy" pointer-events="none">
    <!-- Maxila e base dos seios maxilares -->
    <path d="M 118 22 C 160 16, 225 18, 285 26 C 365 34, 445 36, 515 30 C 538 14, 582 14, 605 30 C 675 36, 755 34, 835 26 C 895 18, 960 16, 1002 22 C 1028 45, 1036 96, 1024 148 C 1012 184, 985 204, 946 206 L 174 206 C 135 204, 108 184, 96 148 C 84 96, 92 45, 118 22 Z"
          fill="url(#gradOsso)" stroke="#b8a88d" stroke-width="1.5" opacity="0.72" />
    <!-- Silhueta sutil da cavidade nasal central -->
    <path d="M 544 12 C 534 32, 532 48, 548 54 C 556 56, 560 44, 560 32 C 560 44, 564 56, 572 54 C 588 48, 586 32, 576 12 Z"
          fill="#e7dec9" stroke="#b8a88d" stroke-width="1.1" opacity="0.75" />
    <!-- Mandíbula com ramos laterais -->
    <path d="M 78 135 C 94 128, 112 142, 120 178 C 126 210, 146 216, 180 216 L 940 216 C 974 216, 994 210, 1000 178 C 1008 142, 1026 128, 1042 135 C 1064 176, 1066 254, 1040 318 C 1016 376, 948 402, 835 406 L 285 406 C 172 402, 104 376, 80 318 C 54 254, 56 176, 78 135 Z"
          fill="url(#gradOsso)" stroke="#b8a88d" stroke-width="1.6" opacity="0.78" />
    <!-- Linha oclusal central discreta -->
    <line x1="158" y1="210" x2="962" y2="210" stroke="#d5cab3" stroke-width="1" stroke-dasharray="4 5" />
    <!-- Linha mediana vertical discreta -->
    <line x1="560" y1="54" x2="560" y2="364" stroke="#d5cab3" stroke-width="1.1" stroke-dasharray="4 4" />
    <!-- Marcadores anatômicos D (Direita do paciente) e E (Esquerda do paciente) -->
    <text x="92" y="382" text-anchor="middle" font-size="24" font-weight="800" fill="#1e293b" font-family="system-ui, -apple-system, sans-serif">D</text>
    <text x="1028" y="382" text-anchor="middle" font-size="24" font-weight="800" fill="#1e293b" font-family="system-ui, -apple-system, sans-serif">E</text>
    <text x="92" y="398" text-anchor="middle" font-size="10" font-weight="600" fill="#64748b" font-family="system-ui, -apple-system, sans-serif">Direita</text>
    <text x="1028" y="398" text-anchor="middle" font-size="10" font-weight="600" fill="#64748b" font-family="system-ui, -apple-system, sans-serif">Esquerda</text>
  </g>

  <!-- 32 Dentes anatômicos -->
  <g class="odonto-teeth">
    ${dentesMarkup}
  </g>
</svg>`;
}

// Mini-ícones SVG para a legenda (mesmo estilo visual do odontograma)
export const LEGENDA_ITENS = [
  {
    id: "ausente",
    titulo: "Dente ausente",
    sub: "Não identificado na panorâmica",
    icon: `<svg viewBox="0 0 32 32" width="28" height="28"><path d="M10 6 C8 12 9 20 11 26 C13 28 15 24 16 20 C17 24 19 28 21 26 C23 20 24 12 22 6 Z" fill="#f6f4ee" stroke="#bfb8a8" stroke-width="1.5" stroke-dasharray="2.5 2" opacity="0.7"/></svg>`,
  },
  {
    id: "carie",
    titulo: "Possível cárie",
    sub: "Marcação coral na coroa",
    icon: `<svg viewBox="0 0 32 32" width="28" height="28"><rect x="7" y="6" width="18" height="20" rx="6" fill="#f7eed7" stroke="#8b7a60" stroke-width="1.5"/><circle cx="16" cy="17" r="5" fill="#f97316" stroke="#c2410c" stroke-width="1.2"/></svg>`,
  },
  {
    id: "carie_prof",
    titulo: "Possível cárie profunda",
    sub: "Marcação vermelha intensa na coroa",
    icon: `<svg viewBox="0 0 32 32" width="28" height="28"><rect x="7" y="6" width="18" height="20" rx="6" fill="#f7eed7" stroke="#8b7a60" stroke-width="1.5"/><ellipse cx="16" cy="17" rx="6.5" ry="5.5" fill="#dc2626" stroke="#991b1b" stroke-width="1.3"/></svg>`,
  },
  {
    id: "lesao_raiz",
    titulo: "Possível lesão na raiz",
    sub: "Arco terracota na ponta da raiz",
    icon: `<svg viewBox="0 0 32 32" width="28" height="28"><path d="M11 26 L13 10 Q16 5 19 10 L21 26 Z" fill="#f3e6c7" stroke="#8b7a60" stroke-width="1.5"/><path d="M9 11 A7 7 0 0 1 23 11" fill="none" stroke="#c2410c" stroke-width="3.2" stroke-linecap="round"/></svg>`,
  },
  {
    id: "incluso",
    titulo: "Possível dente incluso / retido",
    sub: "Etiqueta verde no dente",
    icon: `<svg viewBox="0 0 32 32" width="28" height="28"><rect x="2" y="7" width="28" height="18" rx="6" fill="#dcfce7" stroke="#15803d" stroke-width="1.5"/><text x="16" y="19.5" text-anchor="middle" font-size="9.5" font-weight="800" fill="#15803d" font-family="system-ui,sans-serif">INC</text></svg>`,
  },
  {
    id: "normal",
    titulo: "Sem achado aparente",
    sub: "Dente identificado sem alteração",
    icon: `<svg viewBox="0 0 32 32" width="28" height="28"><path d="M10 6 C8 12 9 20 11 26 C13 28 15 24 16 20 C17 24 19 28 21 26 C23 20 24 12 22 6 Z" fill="#f7eed7" stroke="#8b7a60" stroke-width="1.5"/></svg>`,
  },
  {
    id: "restauracao",
    titulo: "Restauração (manual)",
    sub: "Marcado manualmente pelo dentista",
    icon: `<svg viewBox="0 0 32 32" width="28" height="28"><circle cx="16" cy="16" r="10" fill="#fdf2f8" stroke="#db2777" stroke-width="1.8"/><text x="16" y="20" text-anchor="middle" font-size="12" font-weight="800" fill="#be185d" font-family="system-ui,sans-serif">R</text></svg>`,
  },
  {
    id: "canal",
    titulo: "Canal tratado (manual)",
    sub: "Marcado manualmente pelo dentista",
    icon: `<svg viewBox="0 0 32 32" width="28" height="28"><path d="M11 26 L13 8 Q16 4 19 8 L21 26 Z" fill="#f3e6c7" stroke="#8b7a60" stroke-width="1.5"/><line x1="16" y1="8" x2="16" y2="24" stroke="#0d9488" stroke-width="3.2" stroke-linecap="round"/></svg>`,
  },
];

function formatarResumo(sum) {
  const d = sum.presentes === 1 ? "1 dente identificado" : `${sum.presentes} dentes identificados`;
  const a = sum.ausentes === 1 ? "1 ausente" : `${sum.ausentes} ausentes`;
  const f = sum.achados === 1 ? "1 possível achado" : `${sum.achados} possíveis achados`;
  const m = sum.ajustes > 0 ? ` · ${sum.ajustes} ajuste${sum.ajustes > 1 ? "s" : ""} manual${sum.ajustes > 1 ? "is" : ""}` : "";
  return `${d} · ${a} · ${f}${m}`;
}

export class OdontogramaController {
  constructor(els, callbacks = {}) {
    this.els = els;
    this.onSelectTooth = callbacks.onSelectTooth || (() => {});
    this.onStateChange = callbacks.onStateChange || (() => {});
    this.result = null;
    this.manualByFdi = new Map(); // fdi -> { ausenteOverride?: boolean, restauracao?: boolean, canal?: boolean }
    this.selectedFdi = null;
    this._renderLegend();
  }

  setResult(result) {
    this.result = result;
    this.manualByFdi.clear();
    this.selectedFdi = null;
    this.render();
  }

  selectTooth(fdi) {
    this.selectedFdi = this.selectedFdi === fdi ? null : fdi;
    this.render();
    this.onSelectTooth(this.selectedFdi);
  }

  focusTooth(fdi) {
    if (!fdi) return;
    this.selectedFdi = fdi;
    this.render();
  }

  _buildStateMap() {
    const map = new Map();
    const detectedMap = new Map();
    const findingsMap = new Map();

    if (this.result) {
      for (const d of this.result.dentes) detectedMap.set(d.fdi, d);
      for (const a of this.result.achados) {
        if (!a.dente) continue;
        if (!findingsMap.has(a.dente)) findingsMap.set(a.dente, []);
        findingsMap.get(a.dente).push(a);
      }
    }

    for (const fdi of TODOS_FDI) {
      const det = detectedMap.get(fdi) || null;
      const achadosIA = findingsMap.get(fdi) || [];
      const manual = this.manualByFdi.get(fdi) || {};
      const iaAusente = !det;
      const ausente = typeof manual.ausenteOverride === "boolean" ? manual.ausenteOverride : iaAusente;
      map.set(fdi, { fdi, det, iaAusente, ausente, achadosIA, manual });
    }
    return map;
  }

  getSummary() {
    const map = this._buildStateMap();
    let presentes = 0, ausentes = 0, achados = 0, ajustes = 0;
    for (const st of map.values()) {
      if (st.ausente) ausentes++;
      else {
        presentes++;
        achados += st.achadosIA.length;
      }
      if (typeof st.manual.ausenteOverride === "boolean" || st.manual.restauracao || st.manual.canal) {
        ajustes++;
      }
    }
    return { presentes, ausentes, achados, ajustes };
  }

  _renderLegend() {
    if (!this.els.legendGrid) return;
    this.els.legendGrid.innerHTML = LEGENDA_ITENS.map(item => `
      <div class="odonto-legend-item">
        <div class="odonto-legend-icon" aria-hidden="true">${item.icon}</div>
        <div>
          <strong>${item.titulo}</strong>
          <span>${item.sub}</span>
        </div>
      </div>
    `).join("");
  }

  render() {
    const stateMap = this._buildStateMap();
    const sum = this.getSummary();

    if (this.els.summaryBar) {
      this.els.summaryBar.textContent = formatarResumo(sum);
    }

    if (this.els.svgWrap) {
      this.els.svgWrap.innerHTML = construirSvgOdontograma(stateMap, this.selectedFdi);
      this.els.svgWrap.querySelectorAll(".odonto-tooth").forEach((g) => {
        const fdi = Number(g.dataset.fdi);
        g.addEventListener("click", () => this.selectTooth(fdi));
        g.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            this.selectTooth(fdi);
          }
        });
      });
    }

    this._renderInspector(stateMap);
    this.onStateChange(sum);
  }

  _renderInspector(stateMap) {
    const panel = this.els.inspector;
    if (!panel) return;
    if (!this.selectedFdi) {
      panel.classList.add("hidden");
      panel.innerHTML = "";
      return;
    }

    const fdi = this.selectedFdi;
    const st = stateMap.get(fdi);
    const temManual = typeof st.manual.ausenteOverride === "boolean" || Boolean(st.manual.restauracao) || Boolean(st.manual.canal);

    const statusIA = st.det
      ? `Identificado pela IA (confiança ${confiancaSimples(st.det.confianca)})`
      : "Não identificado na imagem (possível dente ausente)";

    const achadosHtml = st.achadosIA.length > 0
      ? `<ul class="inspector-findings">${st.achadosIA.map(a => `
          <li>
            <span class="chip" style="background:${a.cor}">${a.nome_curto}</span>
            <span>${a.nome} — confiança ${confiancaSimples(a.confianca)}</span>
          </li>`).join("")}</ul>`
      : `<p class="inspector-none">${st.ausente ? "Dente marcado como ausente." : "Sem achado aparente detectado pela IA neste dente."}</p>`;

    panel.classList.remove("hidden");
    panel.innerHTML = `
      <div class="inspector-head">
        <div>
          <span class="inspector-fdi">Dente ${fdi}</span>
          <strong>${nomeDenteFDI(fdi)}</strong>
          <p class="inspector-status">${statusIA}</p>
        </div>
        <button type="button" class="btn btn-ghost btn-sm inspector-close" aria-label="Fechar painel do dente">Fechar</button>
      </div>
      <div class="inspector-body">
        ${achadosHtml}
        <div class="inspector-actions">
          <span class="inspector-actions-label">Ajustes manuais do dentista:</span>
          <div class="inspector-btn-row">
            <button type="button" class="btn-tag${st.ausente ? " is-on" : ""}" data-action="ausente">
              ${st.ausente ? "✓ Dente ausente" : "Marcar ausente"}
            </button>
            <button type="button" class="btn-tag${st.manual.restauracao && !st.ausente ? " is-on" : ""}" data-action="restauracao" ${st.ausente ? "disabled" : ""}>
              ${st.manual.restauracao ? "✓ Restauração" : "+ Restauração"}
            </button>
            <button type="button" class="btn-tag${st.manual.canal && !st.ausente ? " is-on" : ""}" data-action="canal" ${st.ausente ? "disabled" : ""}>
              ${st.manual.canal ? "✓ Canal tratado" : "+ Canal tratado"}
            </button>
            <button type="button" class="btn-tag btn-tag-reset" data-action="limpar" ${temManual ? "" : "disabled"}>
              Limpar ajustes manuais
            </button>
          </div>
        </div>
      </div>
    `;

    panel.querySelector(".inspector-close")?.addEventListener("click", () => {
      this.selectedFdi = null;
      this.render();
      this.onSelectTooth(null);
    });

    panel.querySelectorAll("[data-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const act = btn.dataset.action;
        const cur = { ...(this.manualByFdi.get(fdi) || {}) };
        if (act === "ausente") {
          const proximoAusente = !st.ausente;
          if (proximoAusente === st.iaAusente) delete cur.ausenteOverride;
          else cur.ausenteOverride = proximoAusente;
          if (proximoAusente) {
            delete cur.restauracao;
            delete cur.canal;
          }
          this.manualByFdi.set(fdi, cur);
        } else if (act === "restauracao") {
          cur.restauracao = !cur.restauracao;
          this.manualByFdi.set(fdi, cur);
        } else if (act === "canal") {
          cur.canal = !cur.canal;
          this.manualByFdi.set(fdi, cur);
        } else if (act === "limpar") {
          this.manualByFdi.delete(fdi);
        }
        this.render();
      });
    });
  }

  /**
   * Renderiza o odontograma completo (título + resumo + SVG anatômico + legenda + aviso)
   * em um PNG de alta resolução com fundo branco limpo e inicia o download.
   */
  async exportarPng(nomeArquivo = "panoramica") {
    const stateMap = this._buildStateMap();
    const sum = this.getSummary();
    const svgString = construirSvgOdontograma(stateMap, null); // exporta limpo, sem caixa de seleção

    const svgBlob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
    const svgUrl = URL.createObjectURL(svgBlob);

    try {
      const img = new Image();
      img.src = svgUrl;
      await img.decode();

      const W = 2240;
      const headerH = 148;
      const svgH = 840; // 1120x420 * 2
      const legendBarH = 66;
      const legendBodyH = 260;
      const footerH = 92;
      const H = headerH + svgH + legendBarH + legendBodyH + footerH;

      const canvas = document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext("2d", { alpha: false });

      // Fundo branco limpo
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, W, H);

      // Cabeçalho
      ctx.fillStyle = "#0f172a";
      ctx.font = "800 40px system-ui, -apple-system, sans-serif";
      ctx.fillText("Odontograma Ilustrado — Pré-diagnóstico de Apoio (IA v3)", 64, 68);

      ctx.fillStyle = "#475569";
      ctx.font = "600 26px system-ui, -apple-system, sans-serif";
      ctx.fillText(`${nomeArquivo}  •  ${formatarResumo(sum)}`, 64, 112);

      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(64, headerH - 12);
      ctx.lineTo(W - 64, headerH - 12);
      ctx.stroke();

      // SVG do odontograma
      ctx.drawImage(img, 0, headerH, W, svgH);

      // Faixa azul-marinho da legenda (inspirada no laudo Fenelon)
      const barY = headerH + svgH + 8;
      ctx.fillStyle = "#14233c";
      ctx.fillRect(64, barY, W - 128, legendBarH);
      ctx.fillStyle = "#ffffff";
      ctx.font = "700 26px system-ui, -apple-system, sans-serif";
      ctx.fillText("Pré-diagnóstico visual de apoio — áreas assinaladas no odontograma:", 92, barY + 42);

      // Grade de legenda (4 colunas x 2 linhas)
      const gridY = barY + legendBarH + 34;
      const colW = (W - 128) / 4;
      const rowH = 110;
      const dotColors = {
        ausente: { fill: "#f4f2ec", stroke: "#bfb8a8", label: "" },
        carie: { fill: "#f97316", stroke: "#c2410c", label: "" },
        carie_prof: { fill: "#dc2626", stroke: "#991b1b", label: "" },
        lesao_raiz: { fill: "#fed7aa", stroke: "#c2410c", label: "⌒" },
        incluso: { fill: "#dcfce7", stroke: "#15803d", label: "INC" },
        normal: { fill: "#f7eed7", stroke: "#8b7a60", label: "" },
        restauracao: { fill: "#fdf2f8", stroke: "#db2777", label: "R" },
        canal: { fill: "#ccfbf1", stroke: "#0d9488", label: "|" },
      };

      LEGENDA_ITENS.forEach((item, idx) => {
        const col = idx % 4;
        const row = Math.floor(idx / 4);
        const x = 64 + col * colW;
        const y = gridY + row * rowH;
        const stIcon = dotColors[item.id] || { fill: "#e2e8f0", stroke: "#64748b", label: "" };

        ctx.fillStyle = stIcon.fill;
        ctx.strokeStyle = stIcon.stroke;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(x + 8, y + 6, 48, 48, 12);
        ctx.fill();
        ctx.stroke();

        if (stIcon.label) {
          ctx.fillStyle = stIcon.stroke;
          ctx.font = "800 18px system-ui, -apple-system, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText(stIcon.label, x + 32, y + 37);
          ctx.textAlign = "left";
        }

        ctx.fillStyle = "#0f172a";
        ctx.font = "700 22px system-ui, -apple-system, sans-serif";
        ctx.fillText(item.titulo, x + 72, y + 28);
        ctx.fillStyle = "#64748b";
        ctx.font = "500 18px system-ui, -apple-system, sans-serif";
        ctx.fillText(item.sub, x + 72, y + 54);
      });

      // Aviso final de apoio clínico
      const footY = H - footerH + 22;
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(64, footY - 22, W - 128, 66);
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(64, footY - 22, W - 128, 66);
      ctx.fillStyle = "#334155";
      ctx.font = "600 20px system-ui, -apple-system, sans-serif";
      ctx.fillText(
        "Aviso: pré-diagnóstico visual de apoio gerado por IA (modelo v3). Os itens indicam possíveis achados e não substituem avaliação nem diagnóstico de um cirurgião-dentista.",
        86,
        footY + 18
      );

      const dataUrl = canvas.toDataURL("image/png");
      const safeName = String(nomeArquivo || "panoramica").replace(/[^a-zA-Z0-9_-]+/g, "_");
      const link = document.createElement("a");
      link.download = `odontograma_${safeName}.png`;
      link.href = dataUrl;
      link.click();
      return { width: W, height: H, bytes: Math.round(dataUrl.length * 0.75) };
    } finally {
      URL.revokeObjectURL(svgUrl);
    }
  }
}
