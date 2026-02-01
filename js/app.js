(() => {
  const svg = document.getElementById("dnaSvg");
  const info = document.getElementById("info");

  const elPairs = document.getElementById("pairs");
  const elPairsVal = document.getElementById("pairsVal");
  const elSpeed = document.getElementById("speed");
  const elSpeedVal = document.getElementById("speedVal");

  const elAnim = document.getElementById("anim");
  const elLabels = document.getElementById("labels");
  const elBonds = document.getElementById("bonds");
  const elColorMode = document.getElementById("colorMode");

  const btnShuffle = document.getElementById("shuffle");
  const btnReset = document.getElementById("reset");

  // -----------------------------
  // Данные и утилиты
  // -----------------------------

  const BASES = ["A", "T", "G", "C"];
  const COMP = { A: "T", T: "A", G: "C", C: "G" };
  const HBONDS = { A: 2, T: 2, G: 3, C: 3 };

  const baseNames = {
    A: "Аденин (A)",
    T: "Тимин (T)",
    G: "Гуанин (G)",
    C: "Цитозин (C)"
  };

  // Цвета (обычный режим)
  const palette = {
    phosphate: "#ffb04a",
    sugar: "#57e0d7",
    A: "#7aa2ff",
    T: "#ff6fa3",
    G: "#69f0ae",
    C: "#ffd36a",
    backbone: "rgba(255,255,255,.55)",
    hbond: "rgba(255,255,255,.55)",
    text: "rgba(255,255,255,.92)"
  };

  // Дальтоник‑режим (контраст + разная текстура через штриховку)
  const cbPalette = {
    phosphate: "#f0b35c",
    sugar: "#7fc7ff",
    A: "#c8b6ff",
    T: "#ffadad",
    G: "#b8f2e6",
    C: "#fde4a6",
    backbone: "rgba(255,255,255,.55)",
    hbond: "rgba(255,255,255,.6)",
    text: "rgba(255,255,255,.92)"
  };

  function randBase() {
    return BASES[Math.floor(Math.random() * BASES.length)];
  }

  function makeSequence(nPairs) {
    // Генерируем левую цепь, правую — комплементарно
    const left = Array.from({ length: nPairs }, randBase);
    const right = left.map(b => COMP[b]);
    return { left, right };
  }

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  // -----------------------------
  // Рендер модели (SVG)
  // -----------------------------

  const state = {
    pairs: Number(elPairs.value),
    speed: Number(elSpeed.value),
    anim: elAnim.checked,
    labels: elLabels.checked,
    bonds: elBonds.checked,
    colorMode: elColorMode.checked,
    rot: 0,
    seq: makeSequence(Number(elPairs.value))
  };

  const geom = {
    W: 900,
    H: 720,
    cx: 450,
    top: 70,
    bottom: 650,
    amp: 160,      // амплитуда "закрутки"
    twist: 0.62,   // шаг закрутки (рад/пара)
    strandShift: Math.PI, // фаза второй цепи
  };

  function clearSvg() {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
  }

  function svgEl(name, attrs = {}) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", name);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
  }

  function addDefs(colors) {
    const defs = svgEl("defs");

    // Тень для передних элементов
    const filter = svgEl("filter", { id: "softShadow", x: "-30%", y: "-30%", width: "160%", height: "160%" });
    filter.appendChild(svgEl("feDropShadow", { dx: "0", dy: "6", stdDeviation: "8", floodColor: "rgba(0,0,0,.35)" }));
    defs.appendChild(filter);

    // Маленькая штриховка (для дальтоник‑режима — у оснований)
    const hatch = svgEl("pattern", { id: "hatch", width: "6", height: "6", patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" });
    hatch.appendChild(svgEl("line", { x1: "0", y1: "0", x2: "0", y2: "6", stroke: "rgba(0,0,0,.18)", "stroke-width": "2" }));
    defs.appendChild(hatch);

    // Градиент фона
    const grad = svgEl("linearGradient", { id: "bgGrad", x1: "0", y1: "0", x2: "0", y2: "1" });
    grad.appendChild(svgEl("stop", { offset: "0%", "stop-color": "rgba(255,255,255,.04)" }));
    grad.appendChild(svgEl("stop", { offset: "100%", "stop-color": "rgba(0,0,0,.10)" }));
    defs.appendChild(grad);

    svg.appendChild(defs);
  }

  function posFor(i, strand, rot) {
    const t = i / Math.max(1, state.pairs - 1);
    const y = geom.top + t * (geom.bottom - geom.top);
    const phase = i * geom.twist + rot + (strand === 0 ? 0 : geom.strandShift);

    // x — закрутка, z — глубина (для масштаба/прозрачности)
    const x = geom.amp * Math.sin(phase);
    const z = Math.cos(phase); // [-1..1]
    return { x, y, z, phase };
  }

  function baseColor(colors, b) {
    return colors[b] || "#fff";
  }

  function render() {
    const colors = state.colorMode ? cbPalette : palette;

    clearSvg();
    addDefs(colors);

    // Фоновая рамка
    svg.appendChild(svgEl("rect", {
      x: 22, y: 22, width: geom.W - 44, height: geom.H - 44,
      rx: 18, fill: "url(#bgGrad)", stroke: "rgba(255,255,255,.10)"
    }));

    // Оси (тонко, чтобы понимать центр)
    svg.appendChild(svgEl("line", {
      x1: geom.cx, y1: geom.top - 30, x2: geom.cx, y2: geom.bottom + 30,
      stroke: "rgba(255,255,255,.07)", "stroke-width": 2
    }));

    const gBack = svgEl("g", { id: "backLayer" });
    const gFront = svgEl("g", { id: "frontLayer" });
    const gLabels = svgEl("g", { id: "labelsLayer" });

    // Полилинии остова (для фосфодиэфирных связей)
    const backbonePoints = [[], []];
    const sugarPoints = [[], []];

    // Предварительные точки
    for (let s = 0; s < 2; s++) {
      for (let i = 0; i < state.pairs; i++) {
        const p = posFor(i, s, state.rot);
        const sign = s === 0 ? 1 : -1;

        // Внешняя точка фосфата и внутренняя точка сахара
        const px = geom.cx + sign * (p.x * 0.92);
        const sx = geom.cx + sign * (p.x * 0.68);

        backbonePoints[s].push([px, p.y]);
        sugarPoints[s].push([sx, p.y]);
      }
    }

    // Рисуем остов (фосфодиэфирные связи) — сначала задний слой
    if (state.bonds) {
      for (let s = 0; s < 2; s++) {
        const path = svgEl("path", {
          d: polylinePath(sugarPoints[s]),
          fill: "none",
          stroke: colors.backbone,
          "stroke-width": 3.2,
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
          opacity: 0.65
        });

        const path2 = svgEl("path", {
          d: polylinePath(backbonePoints[s]),
          fill: "none",
          stroke: colors.backbone,
          "stroke-width": 2.2,
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
          opacity: 0.45
        });

        gBack.appendChild(path);
        gBack.appendChild(path2);
      }
    }

    // Нуклеотиды
    for (let i = 0; i < state.pairs; i++) {
      const leftBase = state.seq.left[i];
      const rightBase = state.seq.right[i];

      // Связь между основаниями (водородные) — по центру
      if (state.bonds) {
        const hb = HBONDS[leftBase]; // 2 или 3
        const pL = posFor(i, 0, state.rot);
        const pR = posFor(i, 1, state.rot);

        const xL = geom.cx + (pL.x * 0.34);
        const xR = geom.cx - (pR.x * 0.34);

        const y = (pL.y + pR.y) / 2;

        const spread = 9;
        for (let k = 0; k < hb; k++) {
          const dy = (k - (hb - 1) / 2) * spread;
          const line = svgEl("line", {
            x1: xL, y1: y + dy,
            x2: xR, y2: y + dy,
            stroke: colors.hbond,
            "stroke-width": 2,
            "stroke-dasharray": "5 6",
            opacity: 0.65
          });
          // ближе к переду — чуть ярче
          const depth = (pL.z + pR.z) / 2;
          line.setAttribute("opacity", String(0.42 + 0.28 * (depth + 1) / 2));
          gBack.appendChild(line);
        }
      }

      // Левый и правый нуклеотид
      drawNucleotide({ i, strand: 0, base: leftBase, colors, gBack, gFront, gLabels });
      drawNucleotide({ i, strand: 1, base: rightBase, colors, gBack, gFront, gLabels });
    }

    svg.appendChild(gBack);
    svg.appendChild(gFront);
    if (state.labels) svg.appendChild(gLabels);

    // Подпись цепей
    if (state.labels) {
      const title = svgEl("text", {
        x: geom.cx, y: 46, "text-anchor": "middle",
        fill: "rgba(255,255,255,.86)",
        "font-size": 14,
        "font-family": "ui-monospace, Menlo, Consolas, monospace"
      });
      title.textContent = "Двойная спираль ДНК (2 цепи) • A–T / G–C";
      svg.appendChild(title);
    }
  }

  function polylinePath(points) {
    // Сглаживаем через Q‑кривые (простое сглаживание)
    if (!points.length) return "";
    const [x0, y0] = points[0];
    let d = `M ${x0.toFixed(2)} ${y0.toFixed(2)}`;
    for (let i = 1; i < points.length; i++) {
      const [x, y] = points[i];
      const [px, py] = points[i - 1];
      const cx = (px + x) / 2;
      const cy = (py + y) / 2;
      d += ` Q ${px.toFixed(2)} ${py.toFixed(2)} ${cx.toFixed(2)} ${cy.toFixed(2)}`;
    }
    const [xn, yn] = points[points.length - 1];
    d += ` T ${xn.toFixed(2)} ${yn.toFixed(2)}`;
    return d;
  }

  function drawNucleotide({ i, strand, base, colors, gBack, gFront, gLabels }) {
    const p = posFor(i, strand, state.rot);
    const sign = strand === 0 ? 1 : -1;

    const xP = geom.cx + sign * (p.x * 0.92); // фосфат
    const xS = geom.cx + sign * (p.x * 0.68); // сахар
    const xB = geom.cx + sign * (p.x * 0.36); // основание (ближе к центру)

    const y = p.y;

    // depth → масштаб/прозрачность
    const depth = (p.z + 1) / 2; // 0..1
    const scale = 0.78 + depth * 0.36; // ~0.78..1.14
    const alpha = 0.35 + depth * 0.65;

    const isFront = depth > 0.5;
    const layer = isFront ? gFront : gBack;

    const g = svgEl("g", {
      transform: `translate(0 0) scale(1)`,
      "data-i": String(i),
      "data-strand": String(strand),
      "data-kind": "nucleotide",
      "data-base": base
    });

    // Линия фосфат—сахар (внутри нуклеотида)
    if (state.bonds) {
      const bond = svgEl("line", {
        x1: xP, y1: y,
        x2: xS, y2: y,
        stroke: colors.backbone,
        "stroke-width": 2.2,
        "stroke-linecap": "round",
        opacity: 0.55 * alpha
      });
      g.appendChild(bond);
    }

    // Фосфат (кружок)
    const phosphate = svgEl("circle", {
      cx: xP, cy: y, r: 14 * scale,
      fill: colors.phosphate,
      opacity: alpha,
      filter: isFront ? "url(#softShadow)" : "none"
    });
    phosphate.style.cursor = "pointer";
    phosphate.setAttribute("data-kind", "phosphate");

    // Дезоксирибоза (пятиугольник)
    const sugar = svgEl("path", {
      d: pentagonPath(xS, y, 16 * scale),
      fill: colors.sugar,
      opacity: alpha,
      filter: isFront ? "url(#softShadow)" : "none"
    });
    sugar.style.cursor = "pointer";
    sugar.setAttribute("data-kind", "sugar");

    // Основание (плашка)
    const baseW = 44 * scale;
    const baseH = 22 * scale;
    const baseX = xB - (sign === 1 ? baseW : 0);
    const baseY = y - baseH / 2;

    const baseRect = svgEl("rect", {
      x: baseX, y: baseY, width: baseW, height: baseH,
      rx: 8 * scale,
      fill: baseColor(colors, base),
      opacity: alpha,
      filter: isFront ? "url(#softShadow)" : "none"
    });
    baseRect.style.cursor = "pointer";
    baseRect.setAttribute("data-kind", "base");

    // Текст основания (буква)
    const baseText = svgEl("text", {
      x: baseX + baseW / 2, y: y + 4 * scale,
      "text-anchor": "middle",
      fill: "rgba(0,0,0,.75)",
      "font-size": 14 * scale,
      "font-weight": 900,
      "font-family": "ui-monospace, Menlo, Consolas, monospace",
      opacity: clamp(alpha, 0.35, 1)
    });
    baseText.textContent = base;

    g.appendChild(phosphate);
    g.appendChild(sugar);
    g.appendChild(baseRect);
    // Дальтоник‑режим: добавим штриховку поверх основания
    if (state.colorMode) {
      const hatchRect = svgEl("rect", {
        x: baseX, y: baseY, width: baseW, height: baseH,
        rx: 8 * scale,
        fill: "url(#hatch)",
        opacity: clamp(alpha - 0.12, 0.15, 0.65)
      });
      g.appendChild(hatchRect);
    }
    g.appendChild(baseText);

    // Подписи (компоненты)
    if (state.labels) {
      const labelStyle = {
        fill: colors.text,
        "font-size": 11,
        "font-family": "ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial",
        opacity: clamp(0.40 + depth * 0.55, 0.25, 0.92)
      };

      // Подпись фосфата
      gLabels.appendChild(svgEl("text", {
        x: xP + sign * 18, y: y - 12,
        ...labelStyle
      })).textContent = "фосфат";

      // Подпись сахара
      gLabels.appendChild(svgEl("text", {
        x: xS + sign * 18, y: y + 22,
        ...labelStyle
      })).textContent = "дезоксирибоза";

      // Подпись основания (только иногда, чтобы не было каши)
      if (i % 2 === 0) {
        gLabels.appendChild(svgEl("text", {
          x: baseX + baseW / 2, y: y - 22,
          "text-anchor": "middle",
          ...labelStyle
        })).textContent = "основание";
      }
    }

    // Клик → инфо
    g.addEventListener("click", (e) => {
      const target = e.target;
      const kind = target.getAttribute("data-kind") || g.getAttribute("data-kind");
      showInfo({ kind, i, strand, base });
      e.stopPropagation();
    });

    layer.appendChild(g);
  }

  function pentagonPath(cx, cy, r) {
    const pts = [];
    for (let k = 0; k < 5; k++) {
      const a = (Math.PI * 2) * (k / 5) - Math.PI / 2;
      pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
    return `M ${pts.map(p => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join(" L ")} Z`;
  }

  function showInfo({ kind, i, strand, base }) {
    const strandName = strand === 0 ? "Цепь 1 (левая)" : "Цепь 2 (правая)";
    const comp = COMP[base];
    const h = HBONDS[base];
    const pairText = `${base}–${comp} (${h} водородн. связи)`;

    const titleMap = {
      nucleotide: "Нуклеотид",
      phosphate: "Фосфат (PO₄³⁻)",
      sugar: "Дезоксирибоза",
      base: "Азотистое основание"
    };

    const body = {
      nucleotide: `Состоит из фосфата, дезоксирибозы и основания. Это «кирпичик» ДНК.`,
      phosphate: `Фосфат входит в сахар‑фосфатный остов и участвует в фосфодиэфирных связях.`,
      sugar: `Дезоксирибоза — сахар. К ней крепится основание и фосфат, формируя остов цепи.`,
      base: `Основания образуют комплементарные пары: A с T (2 связи), G с C (3 связи).`
    };

    const extra =
      kind === "base"
        ? `<div class="pill">Пара: <b>${pairText}</b></div>
           <div class="pill">${baseNames[base]}</div>`
        : kind === "nucleotide"
        ? `<div class="pill">Основание: <b>${base}</b> → пара с <b>${comp}</b></div>
           <div class="pill">Фосфодиэфирные связи: вдоль остова</div>`
        : kind === "phosphate"
        ? `<div class="pill">Тип связей: <b>фосфодиэфирные</b></div>`
        : `<div class="pill">Часть нуклеотида</div>`;

    info.innerHTML = `
      <h4>${titleMap[kind] || "Элемент"}</h4>
      <p><span class="pill">${strandName}</span> <span class="pill">Пара № ${i + 1}</span></p>
      <p>${body[kind] || ""}</p>
      ${extra}
    `;
  }

  function showIntroInfo() {
    info.innerHTML = `
      <p class="muted">Выбери элемент на модели.</p>
      <p class="muted">Подсказка: основания — прямоугольники с буквами A/T/G/C.</p>
    `;
  }

  // Клик по пустому месту — очистка инфо
  svg.addEventListener("click", () => showIntroInfo());

  // -----------------------------
  // Анимация
  // -----------------------------
  let lastTs = 0;

  function tick(ts) {
    if (!lastTs) lastTs = ts;
    const dt = (ts - lastTs) / 1000;
    lastTs = ts;

    if (state.anim) {
      const s = clamp(state.speed, 0, 3);
      state.rot += dt * 1.25 * s;
    }
    render();
    requestAnimationFrame(tick);
  }

  // -----------------------------
  // UI события
  // -----------------------------

  function syncUI() {
    elPairs.value = String(state.pairs);
    elPairsVal.textContent = String(state.pairs);

    elSpeed.value = String(state.speed);
    elSpeedVal.textContent = `${state.speed.toFixed(2)}×`;

    elAnim.checked = state.anim;
    elLabels.checked = state.labels;
    elBonds.checked = state.bonds;
    elColorMode.checked = state.colorMode;
  }

  elPairs.addEventListener("input", () => {
    state.pairs = Number(elPairs.value);
    elPairsVal.textContent = String(state.pairs);
    state.seq = makeSequence(state.pairs);
    render();
  });

  elSpeed.addEventListener("input", () => {
    state.speed = Number(elSpeed.value);
    elSpeedVal.textContent = `${state.speed.toFixed(2)}×`;
  });

  elAnim.addEventListener("change", () => {
    state.anim = elAnim.checked;
  });

  elLabels.addEventListener("change", () => {
    state.labels = elLabels.checked;
    render();
  });

  elBonds.addEventListener("change", () => {
    state.bonds = elBonds.checked;
    render();
  });

  elColorMode.addEventListener("change", () => {
    state.colorMode = elColorMode.checked;
    render();
  });

  btnShuffle.addEventListener("click", () => {
    state.seq = makeSequence(state.pairs);
    render();
  });

  btnReset.addEventListener("click", () => {
    state.pairs = 14;
    state.speed = 1.15;
    state.anim = true;
    state.labels = true;
    state.bonds = true;
    state.colorMode = false;
    state.rot = 0;
    state.seq = makeSequence(state.pairs);
    syncUI();
    showIntroInfo();
    render();
  });

  // -----------------------------
  // Старт
  // -----------------------------
  syncUI();
  showIntroInfo();
  render();
  requestAnimationFrame(tick);
})();
