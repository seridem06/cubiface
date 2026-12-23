"use strict";

/* ============================================================
   Rostros con dados
   1. Convertir   foto -> brillo por celda -> cara del dado (1 a 6)
   2. Diseñar     encuadre, tamaño, tipo de dado
   3. Armar       guía por tramos, voz, impresión y avance guardado
   ============================================================ */

const $ = id => document.getElementById(id);
const nf = new Intl.NumberFormat("es-PE");
const DEFECTO = {
  cols: 60, formato: "1.6", mm: 8, precio: 0.1, tipo: "negro",
  girar: true, tramar: true, zoom: 1, luz: 0, contraste: 15, detalle: 45, fondo: 0
};
const CLAVE = "rostros-con-dados";
const PALABRAS = ["", "uno", "dos", "tres", "cuatro", "cinco", "seis"];
const PLURAL = ["", "unos", "doses", "treses", "cuatros", "cincos", "seises"];

let aj = { ...DEFECTO };
let foto = null, esDemo = true;
let centro = { x: .5, y: .5 };
let diseno = null;     // resultado en vivo
let plan = null;       // copia congelada que se arma
let voces = [];

/* ---------- almacenamiento (puede fallar en modo privado) ---------- */
const guardarLocal = (k, v) => { try { localStorage.setItem(`${CLAVE}:${k}`, JSON.stringify(v)); return true; } catch { return false; } };
const leerLocal = k => { try { return JSON.parse(localStorage.getItem(`${CLAVE}:${k}`)); } catch { return null; } };

/* ============================================================
   DADOS: dibujo
   Un dado se guarda en un entero: cara (1-6) + 8 si es blanco + 16 si va girado
   ============================================================ */
const cara = d => d & 7, blanco = d => (d & 8) > 0, girado = d => (d & 16) > 0;
const RADIO = .12, A = .25, B = .75, M = .5;
const PUNTOS = {
  1: [[M, M]],
  2: [[A, A], [B, B]],
  3: [[A, A], [M, M], [B, B]],
  4: [[A, A], [B, A], [A, B], [B, B]],
  5: [[A, A], [B, A], [M, M], [A, B], [B, B]],
  6: [[A, A], [A, M], [A, B], [B, A], [B, M], [B, B]]
};

function dibujarDado(g, d, x, y, t) {
  const esBlanco = blanco(d), junta = t >= 7 ? Math.max(.5, t * .03) : 0;
  g.fillStyle = esBlanco ? "#f1f1ec" : "#161718";
  g.beginPath();
  if (t >= 10 && g.roundRect) g.roundRect(x + junta, y + junta, t - junta * 2, t - junta * 2, t * .13);
  else g.rect(x + junta, y + junta, t - junta * 2, t - junta * 2);
  g.fill();
  if (t >= 28) {
    g.strokeStyle = esBlanco ? "#c9c9c1" : "#3b3d40";
    g.lineWidth = Math.max(1, t * .018); g.stroke();
  }
  g.fillStyle = esBlanco ? "#161718" : "#f6f6f2";
  g.beginPath();
  for (const [px, py] of PUNTOS[cara(d)]) {
    const cx = x + (girado(d) ? 1 - py : px) * t, cy = y + (girado(d) ? px : py) * t;
    g.moveTo(cx + t * RADIO, cy);
    g.arc(cx, cy, t * RADIO, 0, 7);
  }
  g.fill();
}

const moldes = new Map();
function molde(d, t) {
  const k = d * 1000 + t;
  if (!moldes.has(k)) {
    if (moldes.size > 400) moldes.clear();
    const c = document.createElement("canvas");
    c.width = c.height = t;
    dibujarDado(c.getContext("2d"), d, 0, 0, t);
    moldes.set(k, c);
  }
  return moldes.get(k);
}

function pintarMosaico(canvas, m, t, x0 = 0, y0 = 0, ancho = m.cols, alto = m.filas) {
  canvas.width = ancho * t; canvas.height = alto * t;
  const g = canvas.getContext("2d");
  g.fillStyle = m.tipo === "blanco" ? "#b9b9b1" : "#050505";
  g.fillRect(0, 0, canvas.width, canvas.height);
  for (let y = 0; y < alto; y++) for (let x = 0; x < ancho; x++)
    g.drawImage(molde(m.dados[(y + y0) * m.cols + x + x0], t), x * t, y * t);
}

/* ============================================================
   CONVERTIR
   ============================================================ */

// Brillo percibido de cada cara vista de lejos, según el área que cubren sus puntos.
function paleta(tipo) {
  const area = Math.PI * RADIO * RADIO, L = [];
  const claridad = v => Math.pow(v, 1 / 2.4);
  if (tipo !== "blanco") for (let n = 1; n <= 6; n++) L.push([claridad(.012 * (1 - n * area) + .9 * n * area), n]);
  if (tipo !== "negro") for (let n = 6; n >= 1; n--) L.push([claridad(.86 * (1 - n * area) + .012 * n * area), n | 8]);
  const a = L[0][0], b = L[L.length - 1][0];
  return L.map(([v, d]) => [(v - a) / (b - a), d]);
}

function encuadre(filas) {
  const prop = aj.cols / filas, fw = foto.width, fh = foto.height;
  let w = fw, h = fw / prop;
  if (h > fh) { h = fh; w = fh * prop; }
  w /= aj.zoom; h /= aj.zoom;
  centro.x = Math.min(1 - w / 2 / fw, Math.max(w / 2 / fw, centro.x));
  centro.y = Math.min(1 - h / 2 / fh, Math.max(h / 2 / fh, centro.y));
  return { x: centro.x * fw - w / 2, y: centro.y * fh - h / 2, w, h };
}

function desenfocar(v, w, h, r) {
  const pasada = (src, dst, n, m, sn, sm) => {
    for (let j = 0; j < m; j++) {
      let s = 0;
      const en = i => src[j * sm + Math.min(n - 1, Math.max(0, i)) * sn];
      for (let i = -r; i <= r; i++) s += en(i);
      for (let i = 0; i < n; i++) { dst[j * sm + i * sn] = s / (2 * r + 1); s += en(i + r + 1) - en(i - r); }
    }
  };
  let a = Float32Array.from(v), b = new Float32Array(v.length);
  for (let k = 0; k < 2; k++) { pasada(a, b, w, h, 1, w); pasada(b, a, h, w, w, 1); }
  return a;
}

const lienzo = document.createElement("canvas");
function convertir() {
  const cols = aj.cols, filas = Math.round(cols * +aj.formato), S = 4;
  const r = encuadre(filas), W = cols * S, H = filas * S, N = cols * filas;
  lienzo.width = W; lienzo.height = H;
  const g = lienzo.getContext("2d", { willReadFrequently: true });
  g.imageSmoothingQuality = "high";
  g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
  g.drawImage(foto, r.x, r.y, r.w, r.h, 0, 0, W, H);
  const px = g.getImageData(0, 0, W, H).data;

  // promedio de cada celda
  let v = new Float32Array(N);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 4;
    v[(y / S | 0) * cols + (x / S | 0)] += (px[o] * .299 + px[o + 1] * .587 + px[o + 2] * .114) / 255 / (S * S);
  }

  // rasgos: refuerza lo que se separa de su entorno
  const amplio = desenfocar(v, cols, filas, Math.max(2, Math.round(cols / 9)));
  const fino = desenfocar(v, cols, filas, 1), det = aj.detalle / 100;
  for (let i = 0; i < N; i++) v[i] += det * (.75 * (v[i] - amplio[i]) + .9 * (v[i] - fino[i]));

  // estira al rango completo ignorando extremos
  const orden = Float32Array.from(v).sort();
  const lo = orden[N * .02 | 0], hi = Math.max(lo + .02, orden[N * .985 | 0]);
  const k = 1 + aj.contraste / 100, luz = aj.luz / 100;
  for (let y = 0, i = 0; y < filas; y++) for (let x = 0; x < cols; x++, i++) {
    let t = ((v[i] - lo) / (hi - lo) - .5) * k + .5 + luz;
    if (aj.fondo) {
      const e = Math.hypot((x + .5) / cols - .5, ((y + .5) / filas - .5) * .82) / .5;
      const f = Math.min(1, Math.max(0, (e - .62) / .4));
      t *= 1 - aj.fondo / 100 * f * f * (3 - 2 * f);
    }
    v[i] = Math.min(1, Math.max(0, t));
  }

  // elige la cara más cercana; el error se reparte entre los vecinos
  const niveles = paleta(aj.tipo), dados = new Uint8Array(N), e = Float32Array.from(v);
  for (let y = 0; y < filas; y++) {
    const dir = y % 2 ? -1 : 1;
    for (let q = 0; q < cols; q++) {
      const x = dir > 0 ? q : cols - 1 - q, i = y * cols + x;
      let mejor = niveles[0];
      for (const n of niveles) if (Math.abs(n[0] - e[i]) < Math.abs(mejor[0] - e[i])) mejor = n;
      let d = mejor[1];
      if (aj.tramar) {
        const er = (e[i] - mejor[0]) * .85, ok = X => X >= 0 && X < cols;
        if (ok(x + dir)) e[i + dir] += er * 7 / 16;
        if (y + 1 < filas) {
          if (ok(x - dir)) e[i + cols - dir] += er * 3 / 16;
          e[i + cols] += er * 5 / 16;
          if (ok(x + dir)) e[i + cols + dir] += er / 16;
        }
      }
      // giro: la línea de puntos sigue el borde de la imagen
      if (aj.girar && [2, 3, 6].includes(cara(d))) {
        const P = (X, Y) => fino[Math.min(filas - 1, Math.max(0, Y)) * cols + Math.min(cols - 1, Math.max(0, X))];
        const gx = P(x + 1, y) - P(x - 1, y), gy = P(x, y + 1) - P(x, y - 1);
        if (cara(d) === 6 ? Math.abs(gy) > Math.abs(gx) : gx * gy > 0) d |= 16;
      }
      dados[i] = d;
    }
  }
  return { cols, filas, dados, tipo: aj.tipo, mm: aj.mm };
}

/* ============================================================
   DISEÑAR
   ============================================================ */
let celda = 8, pendiente = 0;
const actualizar = () => { if (!pendiente) pendiente = requestAnimationFrame(() => { pendiente = 0; dibujarDiseno(); }); };

function dibujarDiseno() {
  if (!foto) return;
  diseno = convertir();
  const { cols, filas, dados } = diseno;
  const caja = $("lamina").getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
  if (caja.width) {
    const angosto = innerWidth <= 860;
    const libreW = caja.width - 32 - (angosto ? 48 : 56), libreH = caja.height - 24 - (angosto ? 8 : 24);
    celda = Math.max(1, Math.min(libreW / cols, libreH / filas));
    const c = $("mosaico"), t = Math.max(4, Math.round(celda * dpr));
    pintarMosaico(c, diseno, t);
    c.style.width = cols * celda + "px"; c.style.height = filas * celda + "px";
    reglas(cols, filas, dpr);
  }

  const n = dados.length, cm = v => nf.format(Math.round(v * aj.mm) / 10);
  $("rTotal").textContent = nf.format(n);
  $("rMedida").textContent = `${cm(cols)} × ${cm(filas)} cm`;
  $("rCosto").textContent = "S/ " + new Intl.NumberFormat("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n * aj.precio);
  let txt = "";
  if (aj.tipo === "mixto") {
    const b = dados.reduce((s, d) => s + (blanco(d) ? 1 : 0), 0);
    txt = `${nf.format(n - b)} negros y ${nf.format(b)} blancos. `;
  }
  if (cols < 40) txt += "Con menos de 40 dados por fila cuesta reconocer a la persona.";
  else if (n > 8000) txt += "Es un proyecto grande: prueba primero con 60 por fila.";
  else txt += `Compra unos ${nf.format(Math.ceil(n * 1.03 / 50) * 50)} para tener repuesto.`;
  $("aviso").textContent = txt;
  mostrarValores();
}

function reglas(cols, filas, dpr) {
  const dib = (c, largo, vertical) => {
    const grueso = vertical ? 32 : 24, w = vertical ? grueso : largo * celda + 24, h = vertical ? largo * celda + 8 : grueso;
    c.width = w * dpr; c.height = h * dpr; c.style.width = w + "px"; c.style.height = h + "px";
    c.style.marginRight = vertical ? 0 : "-24px"; c.style.marginBottom = vertical ? "-8px" : 0;
    const g = c.getContext("2d"); g.scale(dpr, dpr);
    g.fillStyle = g.strokeStyle = "#f5d04c"; g.font = "600 11px Archivo, sans-serif";
    const pxcm = celda * 10 / aj.mm, total = largo * aj.mm / 10;
    const paso = [1, 2, 5, 10, 20, 50, 100].find(p => p * pxcm >= 34) || 100;
    const menor = paso * pxcm / 10 >= 4 ? paso / 10 : paso / 5;
    g.beginPath();
    for (let i = 0; i * menor <= total + 1e-6; i++) {
      const p = Math.min(largo * celda - .5, i * menor * pxcm + .5), may = i % Math.round(paso / menor) === 0, l = may ? 9 : 4;
      if (vertical) { g.moveTo(grueso - 2, p); g.lineTo(grueso - 2 - l, p); }
      else { g.moveTo(p, grueso - 2); g.lineTo(p, grueso - 2 - l); }
      if (may) {
        const s = String(Math.round(i * menor));
        if (vertical) { g.textAlign = "right"; g.textBaseline = i ? "middle" : "top"; g.fillText(s, grueso - 14, p); }
        else { g.textAlign = i ? "center" : "left"; g.textBaseline = "top"; g.fillText(i ? s : "0 cm", p, 1); }
      }
    }
    g.stroke();
  };
  dib($("reglaX"), cols, false); dib($("reglaY"), filas, true);
}

function mostrarValores() {
  $("oCols").textContent = aj.cols;
  $("oZoom").textContent = nf.format(aj.zoom) + "×";
  for (const [k, o] of [["luz", "oLuz"], ["contraste", "oContraste"], ["detalle", "oDetalle"], ["fondo", "oFondo"]]) $(o).textContent = aj[k];
}

function ponerControles() {
  for (const k of ["cols", "formato", "mm", "precio", "zoom", "luz", "contraste", "detalle", "fondo"]) $(k).value = aj[k];
  for (const k of ["girar", "tramar"]) $(k).checked = aj[k];
  document.querySelector(`[name=tipo][value=${aj.tipo}]`).checked = true;
}

function error(t) { $("error").textContent = t; $("error").hidden = !t; }

async function cargarFoto(f) {
  error("");
  if (!f) return;
  const url = URL.createObjectURL(f);
  try {
    const im = new Image(); im.src = url; await im.decode();
    // copia reducida por mitades: rápida de mover y sin dientes de sierra
    let c = document.createElement("canvas"); c.width = im.naturalWidth; c.height = im.naturalHeight;
    if (!c.width || !c.height) throw 0;
    let w = c.width, h = c.height, src = im;
    const MAX = 1400;
    do {
      const s = Math.max(w, h) > MAX ? Math.max(.5, MAX / Math.max(w, h)) : 1;
      w = Math.max(1, Math.round(w * s)); h = Math.max(1, Math.round(h * s));
      c = document.createElement("canvas"); c.width = w; c.height = h;
      const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(src, 0, 0, w, h); src = c;
    } while (Math.max(w, h) > MAX);
    foto = c; esDemo = false; aj.zoom = 1; centro = { x: .5, y: .5 };
    ponerControles();
    $("subir").textContent = "Cambiar la foto";
    $("ayudaMesa").textContent = "Arrastra el mosaico para encuadrar el rostro.";
    $("notaFoto").textContent = "Acerca el rostro hasta que llene el cuadro: cada dado cuenta. La foto no sale de tu equipo.";
    guardarLocal("ajustes", aj);
    actualizar();
  } catch {
    error("No se pudo abrir ese archivo. Prueba con una foto JPG o PNG.");
  } finally { URL.revokeObjectURL(url); }
}

function descargar(blob, nombre) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = nombre; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

function iniciarDiseno() {
  document.querySelector(".panel").addEventListener("input", ev => {
    const el = ev.target;
    if (el.name === "tipo") aj.tipo = el.value;
    else if (el.type === "checkbox") aj[el.id] = el.checked;
    else if (el.id === "formato") aj.formato = el.value;
    else if (el.id in aj) {
      const n = parseFloat(el.value);
      if (!Number.isFinite(n) || n < +el.min || n > +el.max) return;
      aj[el.id] = n;
    } else return;
    guardarLocal("ajustes", aj);
    actualizar();
  });
  for (const id of ["mm", "precio"]) $(id).addEventListener("change", ponerControles);
  $("archivo").addEventListener("change", ev => { cargarFoto(ev.target.files[0]); ev.target.value = ""; });
  $("restablecer").onclick = () => { aj = { ...DEFECTO }; centro = { x: .5, y: .5 }; ponerControles(); guardarLocal("ajustes", aj); actualizar(); };
  $("lejos").onclick = ev => {
    const on = $("lamina").classList.toggle("lejos");
    ev.currentTarget.setAttribute("aria-pressed", on);
    ev.currentTarget.textContent = on ? "Volver a acercar" : "Ver de lejos";
  };
  $("png").onclick = () => {
    const c = document.createElement("canvas");
    pintarMosaico(c, diseno, Math.min(24, Math.floor(8000 / Math.max(diseno.cols, diseno.filas))));
    c.toBlob(b => descargar(b, "mosaico-dados.png"));
  };
  $("empezar").onclick = () => {
    if (plan && plan.hechos > 0 && !confirm(`Ya llevas ${nf.format(plan.hechos)} dados colocados en otro plano. ¿Reemplazarlo por este diseño?`)) return;
    plan = { ...diseno, hechos: 0, tam: innerWidth < 600 ? 5 : 10, ms: 0, contados: 0 };
    guardarPlan(true); ir("armar");
  };

  // arrastrar y soltar, pegar
  const mesa = $("mesa");
  addEventListener("dragover", ev => { ev.preventDefault(); mesa.classList.add("soltar"); });
  addEventListener("dragleave", ev => { if (!ev.relatedTarget) mesa.classList.remove("soltar"); });
  addEventListener("drop", ev => {
    ev.preventDefault(); mesa.classList.remove("soltar");
    if (document.body.dataset.vista === "disenar") cargarFoto(ev.dataTransfer.files[0]);
  });
  addEventListener("paste", ev => {
    const f = [...(ev.clipboardData?.files || [])].find(x => x.type.startsWith("image/"));
    if (f && document.body.dataset.vista === "disenar") cargarFoto(f);
  });

  // encuadrar moviendo la foto
  const c = $("mosaico"); let ult = null;
  const mover = (dx, dy) => {
    const r = encuadre(diseno.filas);
    centro.x -= dx / (diseno.cols * celda) * r.w / foto.width;
    centro.y -= dy / (diseno.filas * celda) * r.h / foto.height;
    actualizar();
  };
  c.addEventListener("pointerdown", ev => { ult = [ev.clientX, ev.clientY]; c.setPointerCapture(ev.pointerId); c.classList.add("arrastrando"); });
  c.addEventListener("pointermove", ev => { if (ult) { mover(ev.clientX - ult[0], ev.clientY - ult[1]); ult = [ev.clientX, ev.clientY]; } });
  for (const t of ["pointerup", "pointercancel"]) c.addEventListener(t, () => { ult = null; c.classList.remove("arrastrando"); });
  c.addEventListener("keydown", ev => {
    const d = { ArrowLeft: [celda, 0], ArrowRight: [-celda, 0], ArrowUp: [0, celda], ArrowDown: [0, -celda] }[ev.key];
    if (d) { ev.preventDefault(); mover(...d); }
  });
  new ResizeObserver(actualizar).observe($("lamina"));
}

/* ============================================================
   ARMAR
   plan.hechos = dados ya colocados, contando de izquierda a derecha y de arriba abajo
   ============================================================ */
let desde = 0, avisoGuardado = false;

function planATexto() { return { ...plan, dados: [...plan.dados].map(d => String.fromCharCode(48 + d)).join("") }; }
function textoAPlan(o) {
  if (!o || typeof o.dados !== "string" || !Number.isInteger(o.cols) || !Number.isInteger(o.filas)) return null;
  const dados = Uint8Array.from(o.dados, c => c.charCodeAt(0) - 48);
  if (o.cols < 1 || o.cols > 400 || o.filas < 1 || o.filas > 800 || dados.length !== o.cols * o.filas) return null;
  if (dados.some(d => d > 31 || cara(d) < 1 || cara(d) > 6)) return null;
  const num = v => Number.isFinite(v) && v > 0 ? v : 0;
  return {
    cols: o.cols, filas: o.filas, dados, tipo: ["negro", "blanco", "mixto"].includes(o.tipo) ? o.tipo : "negro", mm: num(o.mm) || 8,
    hechos: Math.min(dados.length, Math.floor(num(o.hechos))), tam: [5, 10, 20].includes(o.tam) ? o.tam : 10,
    ms: num(o.ms), contados: num(o.contados)
  };
}
function guardarPlan(completo) {
  const ok = (!completo || guardarLocal("plan", planATexto())) &&
    guardarLocal("avance", { hechos: plan.hechos, tam: plan.tam, ms: plan.ms, contados: plan.contados });
  avisoGuardado = !ok;
}

// Tramo que empieza en la posición i: nunca cruza de una fila a otra
function tramo(i) {
  const fila = Math.floor(i / plan.cols), col = i % plan.cols;
  const ini = col - col % plan.tam, fin = Math.min(plan.cols, ini + plan.tam);
  return { fila, ini, fin, a: fila * plan.cols + ini, b: fila * plan.cols + fin };
}

function agrupar(a, b) {
  const g = [];
  for (let i = a; i < b; i++) {
    const d = plan.dados[i] & 15, u = g[g.length - 1];
    if (u && u.d === d) u.n++; else g.push({ d, n: 1 });
  }
  return g.map(({ d, n }) => {
    const c = cara(d), color = plan.tipo === "mixto" ? (blanco(d) ? " blanco" : " negro") + (n > 1 ? "s" : "") : "";
    return (n === 1 ? "un " + (c === 1 ? "uno" : PALABRAS[c]) : (PALABRAS[n] || n) + " " + PLURAL[c]) + color;
  }).join(", ");
}

function dibujarGuia() {
  const hay = !!plan;
  $("sinPlan").hidden = hay; $("guia").hidden = !hay;
  if (!hay) return;
  const N = plan.dados.length, fin = plan.hechos >= N;
  $("tam").value = plan.tam;
  $("atras").disabled = plan.hechos === 0;
  $("listo").hidden = fin; $("tira").hidden = fin;

  if (fin) {
    $("pFila").textContent = "Mosaico terminado";
    $("pTramo").textContent = `Colocaste ${nf.format(N)} dados.`;
    $("grupos").textContent = "Aléjate unos metros para ver aparecer el rostro.";
    $("sigue").hidden = true;
  } else {
    const t = tramo(plan.hechos);
    $("pFila").textContent = `Fila ${t.fila + 1} de ${plan.filas}`;
    $("pTramo").textContent = `Dados ${t.ini + 1} a ${t.fin}, de izquierda a derecha`;
    const tira = $("tira"); tira.textContent = "";
    tira.style.gridTemplateColumns = `repeat(${plan.tam}, minmax(0, 1fr))`;
    for (let i = t.a; i < t.b; i++) {
      const f = document.createElement("figure"), c = document.createElement("canvas"), k = document.createElement("figcaption");
      c.width = c.height = 200; dibujarDado(c.getContext("2d"), plan.dados[i], 0, 0, 200);
      k.textContent = cara(plan.dados[i]); f.append(c, k); tira.append(f);
    }
    const s = agrupar(t.a, t.b);
    $("grupos").textContent = s[0].toUpperCase() + s.slice(1) + ".";
    $("sigue").hidden = t.b >= N;
    if (t.b < N) {
      const u = tramo(t.b), c = $("tiraSig"), z = 28;
      c.width = (u.fin - u.ini) * z * 2; c.height = z * 2; c.style.width = `min(100%, ${(u.fin - u.ini) * z}px)`;
      const g = c.getContext("2d");
      for (let i = u.a; i < u.b; i++) dibujarDado(g, plan.dados[i], (i - u.a) * z * 2, 0, z * 2);
      $("sigue").firstElementChild.textContent = u.fila > t.fila ? `Después, al inicio de la fila ${u.fila + 1}` : "Después";
    }
  }

  dibujarMapa();
  $("barra").value = plan.hechos / N;
  $("pAvance").textContent = `${nf.format(plan.hechos)} de ${nf.format(N)} dados (${Math.floor(plan.hechos / N * 100)} %)`;
  let r = "";
  if (avisoGuardado) r = "Este navegador no deja guardar el avance. Usa «Guardar proyecto».";
  else if (!fin && plan.contados >= 50) {
    const min = plan.ms / plan.contados * (N - plan.hechos) / 60000;
    r = `A tu ritmo faltan unos ${min < 60 ? Math.max(1, Math.round(min)) + " min" : nf.format(Math.round(min / 6) / 10) + " h"}.`;
  }
  $("pRitmo").textContent = r;
}

let baseMapa = null, basePlan = null;
function dibujarMapa() {
  const c = $("mapa"), t = Math.max(4, Math.min(12, Math.floor(1100 / plan.filas)));
  if (basePlan !== plan) { baseMapa = document.createElement("canvas"); pintarMosaico(baseMapa, plan, t); basePlan = plan; }
  const W = c.width = baseMapa.width, H = c.height = baseMapa.height, g = c.getContext("2d");
  const esc = Math.min(328 / W, Math.min(460, innerHeight * .5) / H);
  c.style.width = W * esc + "px"; c.style.height = H * esc + "px";
  g.drawImage(baseMapa, 0, 0);
  const f = Math.floor(plan.hechos / plan.cols), x = plan.hechos % plan.cols;
  g.fillStyle = "rgba(15,84,71,.8)";                    // lo pendiente queda bajo el tapete
  g.fillRect(x * t, f * t, W - x * t, t); g.fillRect(0, (f + 1) * t, W, H);
  if (plan.hechos < plan.dados.length) {
    const k = tramo(plan.hechos), b = 2 / esc;
    g.strokeStyle = "#f5d04c"; g.lineWidth = b;
    g.globalAlpha = .5; g.beginPath(); g.moveTo(0, (f + .5) * t); g.lineTo(k.ini * t, (f + .5) * t);
    g.moveTo(k.fin * t, (f + .5) * t); g.lineTo(W, (f + .5) * t); g.stroke(); g.globalAlpha = 1;
    g.strokeRect(k.ini * t + b / 2, Math.min(H - t - b * 1.5, Math.max(b / 2, f * t - b / 2)), (k.fin - k.ini) * t - b, t + b);
  }
}

function irA(i) {
  plan.hechos = Math.max(0, Math.min(plan.dados.length, i));
  desde = performance.now(); guardarPlan(false); dibujarGuia();
  if ($("voz").checked) dictar();
}
function siguiente() {
  if (!plan || plan.hechos >= plan.dados.length) return;
  const b = tramo(plan.hechos).b, ms = performance.now() - desde;
  if (ms > 1000 && ms < 180000) { plan.ms += ms; plan.contados += b - plan.hechos; }  // ignora pausas y toques rápidos
  irA(b);
}
function anterior() { if (plan && plan.hechos > 0) irA(tramo(plan.hechos - 1).a); }

function dictar() {
  if (!("speechSynthesis" in window) || !plan) return;
  speechSynthesis.cancel();
  let txt = "Mosaico terminado";
  if (plan.hechos < plan.dados.length) {
    const t = tramo(plan.hechos);
    txt = (t.ini === 0 ? `Fila ${t.fila + 1}. ` : "") + agrupar(t.a, t.b);
  }
  const u = new SpeechSynthesisUtterance(txt);
  voces = speechSynthesis.getVoices();
  u.voice = voces.find(v => /^es[-_](PE|MX|US|419)/i.test(v.lang)) || voces.find(v => /^es/i.test(v.lang)) || null;
  u.lang = u.voice?.lang || "es-MX"; u.rate = .9;
  speechSynthesis.speak(u);
}

async function imprimir() {
  const AN = 20, AL = 25, Z = 40, MG = 44, hojas = $("hojas");
  hojas.textContent = "";
  // los dados negros se imprimen en claro para no gastar tinta
  const claro = plan.tipo === "negro", papel = claro ? { ...plan, tipo: "blanco", dados: plan.dados.map(d => d | 8) } : plan;
  const nx = Math.ceil(plan.cols / AN), ny = Math.ceil(plan.filas / AL), imgs = [];
  for (let py = 0; py < ny; py++) for (let px = 0; px < nx; px++) {
    const x0 = px * AN, y0 = py * AL, w = Math.min(AN, plan.cols - x0), h = Math.min(AL, plan.filas - y0);
    const m = document.createElement("canvas"); pintarMosaico(m, papel, Z, x0, y0, w, h);
    const c = document.createElement("canvas"); c.width = AN * Z + MG; c.height = h * Z + MG;
    const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(m, MG, MG);
    g.fillStyle = "#000"; g.font = "600 17px Archivo, sans-serif"; g.textBaseline = "middle"; g.textAlign = "center";
    for (let x = 0; x < w; x++) g.fillText(x0 + x + 1, MG + (x + .5) * Z, MG / 2);
    for (let y = 0; y < h; y++) g.fillText(y0 + y + 1, MG / 2, MG + (y + .5) * Z);
    const s = document.createElement("section"), t = document.createElement("h2"), p = document.createElement("p"), im = new Image();
    s.className = "hoja";
    t.textContent = `Hoja ${py * nx + px + 1} de ${nx * ny}`;
    p.textContent = `Filas ${y0 + 1} a ${y0 + h}, columnas ${x0 + 1} a ${x0 + w}.${claro ? " Impreso en claro para ahorrar tinta: usa tus dados negros." : ""}`;
    im.src = c.toDataURL("image/png"); im.alt = ""; imgs.push(im.decode());
    s.append(t, p, im); hojas.append(s);
  }
  await Promise.all(imgs);
  print();
}

async function abrirProyecto(f) {
  if (!f) return;
  let p = null;
  try { p = textoAPlan(JSON.parse(await f.text())); } catch { /* se avisa abajo */ }
  if (!p) { alert("Ese archivo no es un proyecto de Rostros con dados."); return; }
  if (plan && plan.hechos > 0 && !confirm("Se reemplazará el plano que tienes abierto. ¿Continuar?")) return;
  plan = p; guardarPlan(true); desde = performance.now(); dibujarGuia();
}

function iniciarGuia() {
  $("listo").onclick = siguiente; $("atras").onclick = anterior;
  $("tam").onchange = ev => { plan.tam = +ev.target.value; irA(plan.hechos === plan.dados.length ? plan.hechos : tramo(plan.hechos).a); };
  $("voz").onchange = ev => ev.target.checked ? dictar() : window.speechSynthesis?.cancel();
  if (!("speechSynthesis" in window)) $("voz").disabled = true;
  $("imprimir").onclick = imprimir;
  $("guardar").onclick = () => descargar(new Blob([JSON.stringify(planATexto())], { type: "application/json" }), "proyecto-dados.json");
  document.querySelectorAll(".abrirProyecto").forEach(b => b.onclick = () => $("archivoProyecto").click());
  $("archivoProyecto").onchange = ev => { abrirProyecto(ev.target.files[0]); ev.target.value = ""; };
  $("mapa").onclick = ev => {
    const r = ev.currentTarget.getBoundingClientRect();
    const x = Math.min(plan.cols - 1, Math.floor((ev.clientX - r.left) / r.width * plan.cols));
    const y = Math.min(plan.filas - 1, Math.floor((ev.clientY - r.top) / r.height * plan.filas));
    const a = tramo(Math.max(0, y) * plan.cols + Math.max(0, x)).a;
    if (Math.abs(a - plan.hechos) <= plan.cols * 2 || confirm(`¿Ir a la fila ${y + 1}? Todo lo anterior se marcará como colocado.`)) irA(a);
  };
  addEventListener("keydown", ev => {
    if (document.body.dataset.vista !== "armar" || !plan || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (ev.target.closest("select, input, #sinPlan")) return;
    if (ev.key === " " && ev.target.closest("button")) return;   // el botón enfocado ya responde
    if (ev.key === " " || ev.key === "ArrowRight") { ev.preventDefault(); siguiente(); }
    else if (ev.key === "ArrowLeft") { ev.preventDefault(); anterior(); }
    else if (ev.key.toLowerCase() === "v") dictar();
  });
}

/* ============================================================
   NAVEGACIÓN E INICIO
   ============================================================ */
let bloqueo = null;
async function pantallaActiva(on) {   // evita que el celular se apague mientras armas
  try {
    if (on && document.visibilityState === "visible") bloqueo = await navigator.wakeLock?.request("screen");
    else { await bloqueo?.release(); bloqueo = null; }
  } catch { /* no disponible */ }
}

function ir(v) {
  document.body.dataset.vista = v;
  $("vista-disenar").hidden = v !== "disenar"; $("vista-armar").hidden = v !== "armar";
  document.querySelectorAll(".barra [data-ir]").forEach(b => b.dataset.ir === v ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current"));
  scrollTo(0, 0);
  pantallaActiva(v === "armar" && !!plan);
  if (v === "armar") { desde = performance.now(); dibujarGuia(); } else { window.speechSynthesis?.cancel(); actualizar(); }
}

document.addEventListener("visibilitychange", () => {
  if (document.body.dataset.vista === "armar" && document.visibilityState === "visible") { desde = performance.now(); pantallaActiva(!!plan); }
});
document.querySelectorAll("[data-ir]").forEach(b => b.onclick = () => ir(b.dataset.ir));

const previos = leerLocal("ajustes");
if (previos) for (const k in DEFECTO) if (typeof previos[k] === typeof DEFECTO[k]) aj[k] = previos[k];
aj.zoom = 1;
const guardado = leerLocal("plan");
if (guardado) plan = textoAPlan({ ...guardado, ...leerLocal("avance") });

ponerControles();
iniciarDiseno();
iniciarGuia();
foto = crearRostroDemo();
actualizar();
document.fonts?.ready.then(actualizar);
