pdfjsLib.GlobalWorkerOptions.workerSrc =
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

const $ = s => document.querySelector(s);
const escena = $('#escena');
const espaciador = $('#espaciador');
const libro = $('#libro');

let pdf = null;
let flip = null;
let total = 0;
let actual = 0;
let zoom = 1;
let baseW = 0, baseH = 0;
let libroW = 0, libroH = 0;
let modoDoble = false;
let imagenes = [];

const mqUnaPagina = matchMedia('(max-width: 700px)');

/* ---------- Avisos ---------- */
function mostrarAviso(texto) {
  const m = $('#msg');
  if (m) m.textContent = texto;
  $('#aviso').hidden = false;
}
function ocultarAviso() { $('#aviso').hidden = true; }
function fallo(texto) {
  const av = $('#aviso');
  av.hidden = false;
  av.replaceChildren();
  const p = document.createElement('p');
  p.textContent = texto;
  const a = document.createElement('a');
  a.href = 'index.html';
  a.textContent = 'Volver a la lista';
  av.append(p, a);
  $('#titulo').textContent = 'No se pudo abrir';
}

/* ---------- IndexedDB ---------- */
function leerRegistro(id) {
  return new Promise((ok, err) => {
    const r = indexedDB.open('visorComic', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('pdfs', { keyPath: 'id' });
    r.onerror = () => err(r.error);
    r.onsuccess = () => {
      const g = r.result.transaction('pdfs').objectStore('pdfs').get(id);
      g.onsuccess = () => { r.result.close(); ok(g.result); };
      g.onerror = () => err(g.error);
    };
  });
}

/* ---------- Medir páginas (optimizado) ---------- */
async function medirPaginas() {
  const dims = [];
  const muestra = Math.min(total, 15); 
  for (let n = 1; n <= muestra; n++) {
    const p = await pdf.getPage(n);
    const vp = p.getViewport({ scale: 1 });
    dims.push({ w: vp.width, h: vp.height });
    p.cleanup();
  }
  return dims;
}

/* ---------- Render de una página (Mayor resolución y calidad) ---------- */
async function renderPage(n) {
  const page = await pdf.getPage(n);
  const b = page.getViewport({ scale: 1 });
  const scale = Math.min(baseW / b.width, baseH / b.height);
  const vp = page.getViewport({ scale });

  const out = document.createElement('canvas');
  out.width = baseW;
  out.height = baseH;
  const ctx = out.getContext('2d');
  
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, baseW, baseH);

  const tmp = document.createElement('canvas');
  tmp.width = Math.max(1, Math.floor(vp.width));
  tmp.height = Math.max(1, Math.floor(vp.height));
  await page.render({ canvasContext: tmp.getContext('2d'), viewport: vp }).promise;
  page.cleanup();

  ctx.drawImage(tmp, Math.floor((baseW - tmp.width) / 2), Math.floor((baseH - tmp.height) / 2));

  return new Promise(resolve => {
    out.toBlob(blob => resolve(URL.createObjectURL(blob)), 'image/jpeg', 0.92);
  });
}

/* ---------- Zoom + pan ---------- */
function aplicarZoom() {
  if (!libroW || !libroH) {
    $('#nivel').textContent = Math.round(zoom * 100) + ' %';
    return;
  }
  const availW = Math.max(60, escena.clientWidth - 16);
  const availH = Math.max(60, escena.clientHeight - 16);
  const fit = Math.min(availW / libroW, availH / libroH);
  const scale = fit * zoom;

  libro.style.transform = 'scale(' + scale + ')';
  libro.style.pointerEvents = zoom > 1.001 ? 'none' : '';

  espaciador.style.width  = Math.round(libroW * scale) + 'px';
  espaciador.style.height = Math.round(libroH * scale) + 'px';

  $('#nivel').textContent = Math.round(zoom * 100) + ' %';
}

function setZoom(n) {
  const nuevo = Math.min(4, Math.max(1, n));
  if (Math.abs(nuevo - zoom) < 0.001) return;
  zoom = nuevo;
  aplicarZoom();
}

function resetZoom() {
  zoom = 1;
  aplicarZoom();
  escena.scrollTo(0, 0);
}

/* ---------- Navegación ---------- */
function actualizarControles() {
  if (!total) { $('#pag').textContent = ''; return; }

  if (flip) {
    try { actual = flip.getCurrentPageIndex(); } catch(e) {}
  }

  if (modoDoble) {
    if (actual <= 0) {
      $('#pag').textContent = 'Pág. 1 / ' + total;
    } else {
      const izq = actual + 1;
      const der = actual + 2;
      $('#pag').textContent = 'Pág. ' + izq + (der <= total ? '–' + der : '') + ' / ' + total;
    }
  } else {
    $('#pag').textContent = 'Pág. ' + (actual + 1) + ' / ' + total;
  }

  $('#ant').disabled = actual <= 0;
  $('#sig').disabled = actual >= total - 1;
}

/* Navegación arreglada para móvil (mantiene animación) */
$('#ant').onclick = () => {
  if (!flip) return;
  const pag = actual;
  if (pag > 0) {
    // Calculamos la página exacta a la que debemos volver
    let destino = modoDoble ? (pag % 2 === 0 ? pag - 1 : pag - 2) : pag - 1;
    destino = Math.max(0, destino);
    try { flip.turnToPage(destino); } catch(e) {}
  }
};

$('#sig').onclick = () => {
  if (!flip) return;
  const pag = actual;
  if (pag < total - 1) {
    // Calculamos la página exacta a la que debemos avanzar
    let destino = modoDoble ? (pag === 0 ? 1 : pag + 2) : pag + 1;
    destino = Math.min(total - 1, destino);
    try { flip.turnToPage(destino); } catch(e) {}
  }
};

$('#mas').onclick = () => setZoom(zoom * 1.25);
$('#menos').onclick = () => setZoom(zoom / 1.25);
$('#ajustar').onclick = resetZoom;

function crearFlip(indice = 0) {
  if (flip) {
    try { flip.destroy(); } catch (e) { /* ignorar */ }
    flip = null;
  }
  libro.replaceChildren();

  modoDoble = !mqUnaPagina.matches;
  libroW = modoDoble ? baseW * 2 : baseW;
  libroH = baseH;
  zoom = 1;

  flip = new St.PageFlip(libro, {
    width: baseW,
    height: baseH,
    size: 'fixed',
    usePortrait: !modoDoble,
    mobileScrollSupport: false,
    disableFlipByClick: true, 
    showCover: true,
    maxShadowOpacity: 0.5,
    flippingTime: 800,
    swipeDistance: 30
  });

  flip.loadFromImages(imagenes);
  
  flip.on('flip', e => {
    actual = e.data;
    actualizarControles();
  });

  const objetivo = Math.min(Math.max(0, indice), Math.max(0, total - 1));
  if (objetivo > 0) {
    try { flip.turnToPage(objetivo); } catch (e) { /* ignorar */ }
  }
  actual = objetivo;
  actualizarControles();

  escena.scrollTo(0, 0);
  requestAnimationFrame(() => requestAnimationFrame(aplicarZoom));
}

function alCambiarModo() {
  if (!flip || !imagenes.length) return;
  let pag = 0;
  try { pag = flip.getCurrentPageIndex(); } catch (e) { pag = actual; }
  crearFlip(pag);
}
if (mqUnaPagina.addEventListener) mqUnaPagina.addEventListener('change', alCambiarModo);
else if (mqUnaPagina.addListener) mqUnaPagina.addListener(alCambiarModo);

/* ---------- Pantalla completa ---------- */
const btnPantalla = $('#pantalla');

function estaEnPantallaCompleta() {
  return !!(document.fullscreenElement || document.webkitFullscreenElement);
}
function soportaPantallaCompleta() {
  const el = document.documentElement;
  return !!(el.requestFullscreen || el.webkitRequestFullscreen);
}
async function alternarPantallaCompleta() {
  try {
    if (!estaEnPantallaCompleta()) {
      const el = document.documentElement;
      if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' });
      else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
    } else {
      if (document.exitFullscreen) await document.exitFullscreen();
      else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
    }
  } catch (e) { /* no soportado o cancelado */ }
}
function sincronizarBotonPantalla() {
  const activo = estaEnPantallaCompleta();
  btnPantalla.setAttribute('aria-pressed', activo ? 'true' : 'false');
  btnPantalla.setAttribute('aria-label', activo ? 'Salir de pantalla completa' : 'Pantalla completa');
  const txt = btnPantalla.querySelector('.txt');
  if (txt) txt.textContent = activo ? ' Salir' : ' Pantalla completa';

  document.body.classList.toggle('pantalla-completa', activo);

  escena.scrollTo(0, 0);
  requestAnimationFrame(() => requestAnimationFrame(aplicarZoom));
}
if (!soportaPantallaCompleta()) {
  btnPantalla.hidden = true;
} else {
  btnPantalla.addEventListener('click', alternarPantallaCompleta);
  document.addEventListener('fullscreenchange', sincronizarBotonPantalla);
  document.addEventListener('webkitfullscreenchange', sincronizarBotonPantalla);
}

/* ---------- Teclado ---------- */
addEventListener('keydown', e => {
  if (e.altKey || e.metaKey) return;
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  switch (e.key) {
    case 'ArrowRight': case 'PageDown': case ' ':
      if (flip && actual < total - 1) $('#sig').click(); 
      e.preventDefault(); 
      break;
    case 'ArrowLeft': case 'PageUp':
      if (flip && actual > 0) $('#ant').click(); 
      e.preventDefault(); 
      break;
    case '+': case '=': setZoom(zoom * 1.25); e.preventDefault(); break;
    case '-': case '_': setZoom(zoom / 1.25); e.preventDefault(); break;
    case '0': resetZoom(); e.preventDefault(); break;
    case 'f': case 'F': alternarPantallaCompleta(); e.preventDefault(); break;
  }
});

/* ---------- Zoom con la rueda del ratón ---------- */
escena.addEventListener('wheel', e => {
  e.preventDefault(); 
  setZoom(zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15));
}, { passive: false });

/* ---------- Cambiar de página haciendo clic en los bordes ---------- */
escena.addEventListener('click', e => {
  if (!flip || zoom > 1.001) return;
  if (e.target.closest('button') || e.target.closest('a')) return;

  const anchoPantalla = escena.clientWidth;
  const x = e.clientX;

  if (x < anchoPantalla * 0.2) {
    if (actual > 0) $('#ant').click();
  } else if (x > anchoPantalla * 0.8) {
    if (actual < total - 1) $('#sig').click();
  }
});

/* ---------- Pinch-to-zoom en táctil (Protegido contra cambios de página) ---------- */
let pinch = null;
let bloqueandoSwipe = false;

escena.addEventListener('touchstart', e => {
  if (e.touches.length === 2) {
    const [a, b] = e.touches;
    pinch = {
      d0: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
      z0: zoom
    };
    bloqueandoSwipe = true;
    e.preventDefault();
    e.stopPropagation(); 
  }
}, { passive: false, capture: true });

escena.addEventListener('touchmove', e => {
  if (pinch && e.touches.length === 2) {
    e.preventDefault();
    e.stopPropagation(); 
    const [a, b] = e.touches;
    const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    setZoom(pinch.z0 * (d / pinch.d0));
  }
}, { passive: false, capture: true });

const finPinch = e => { 
  if (e.touches.length < 2) {
    pinch = null; 
    setTimeout(() => { bloqueandoSwipe = false; }, 250);
  }
};
escena.addEventListener('touchend', finPinch);
escena.addEventListener('touchcancel', finPinch);

/* ---------- Arrastrar con ratón cuando hay zoom ---------- */
let arrastre = null;
escena.addEventListener('pointerdown', e => {
  if (zoom <= 1.001 || e.pointerType !== 'mouse' || e.button !== 0) return;
  arrastre = { x: e.clientX, y: e.clientY, l: escena.scrollLeft, t: escena.scrollTop };
  escena.setPointerCapture(e.pointerId);
  escena.style.cursor = 'grabbing';
});
escena.addEventListener('pointermove', e => {
  if (!arrastre) return;
  escena.scrollLeft = arrastre.l - (e.clientX - arrastre.x);
  escena.scrollTop = arrastre.t - (e.clientY - arrastre.y);
});
const finArrastre = () => { arrastre = null; escena.style.cursor = ''; };
escena.addEventListener('pointerup', finArrastre);
escena.addEventListener('pointercancel', finArrastre);

/* ---------- Reajustar al cambiar tamaño/orientación ---------- */
let resizeTimer = 0;
addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => requestAnimationFrame(aplicarZoom), 150);
});
addEventListener('orientationchange', () => {
  setTimeout(() => requestAnimationFrame(aplicarZoom), 300);
});

/* ---------- Arranque (Alta resolución y procesamiento en paralelo) ---------- */
(async () => {
  try {
    const param = new URLSearchParams(location.search).get('id');
    if (param === null) return fallo('Falta elegir un archivo.');

    const reg = await leerRegistro(Number(param));
    if (!reg) return fallo('No se encontró ese archivo. Vuelve a la lista y elige la carpeta otra vez.');

    const nombre = reg.nombre.replace(/\.pdf$/i, '');
    $('#titulo').textContent = nombre;
    $('#titulo').title = nombre;
    document.title = nombre + ' · Visor de cómics';

    mostrarAviso('Leyendo el archivo…');
    pdf = await pdfjsLib.getDocument({ data: await reg.archivo.arrayBuffer() }).promise;
    total = pdf.numPages;

    mostrarAviso('Analizando dimensiones…');
    const dims = await medirPaginas();

    const landscape = dims.filter(d => d.w > d.h);
    const portrait  = dims.filter(d => d.w <= d.h);
    const mayoria   = landscape.length > portrait.length ? landscape : portrait;

    const mw = Math.max(...mayoria.map(d => d.w));
    const mh = Math.max(...mayoria.map(d => d.h));
    
    const factor = Math.min(3.0, 2400 / Math.max(mw, mh));
    baseW = Math.max(1, Math.floor(mw * factor));
    baseH = Math.max(1, Math.floor(mh * factor));

    const prog = $('#prog');
    prog.max = total;
    prog.value = 0;
    imagenes = [];
    
    const BATCH_SIZE = 6;
    for (let i = 1; i <= total; i += BATCH_SIZE) {
      const batch = [];
      const end = Math.min(i + BATCH_SIZE - 1, total);
      
      mostrarAviso('Preparando páginas ' + i + ' a ' + end + ' de ' + total + '…');
      
      for (let n = i; n <= end; n++) {
        batch.push(renderPage(n));
      }
      
      const urls = await Promise.all(batch);
      imagenes.push(...urls);
      
      prog.value = end;
    }
    
    ocultarAviso();
    crearFlip(0);
  } catch (e) {
    console.error(e);
    fallo('No se pudo abrir el PDF: ' + ((e && e.message) || e));
  }
})();