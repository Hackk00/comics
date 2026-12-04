pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
const $ = s => document.querySelector(s);
const escena = $('#escena');
const espaciador = $('#espaciador');
let libro = $('#libro'); // Ahora es 'let' porque lo recrearemos
let pdf = null;
let flip = null;
let total = 0;
let actual = 0;
let zoom = 1;
let baseW = 0,
baseH = 0;
let libroW = 0,
libroH = 0;
let modoDoble = false;
let imagenes = [];
const i18n = {
  es: {
    doc_title: "Visor de cómics",
    btn_back: "Volver",
    btn_prev: "Anterior",
    btn_next: "Siguiente",
    btn_fit: "Ajustar",
    btn_fullscreen: "Pantalla completa",
    btn_exit_fullscreen: "Salir",
    btn_mode_single: "1 Página",
    btn_mode_double: "2 Páginas",
    status_reading: "Leyendo el archivo…",
    status_analyzing: "Analizando dimensiones…",
    status_preparing: "Preparando páginas {start} a {end} de {total}…",
    err_no_file: "Falta elegir un archivo.",
    err_not_found: "No se encontró ese archivo. Vuelve a la lista y elige la carpeta otra vez.",
    err_pdf_open: "No se pudo abrir el PDF: {err}",
    title_error: "No se pudo abrir",
    link_back: "Volver a la lista",
    page_label: "Pág. {current} / {total}",
    page_label_double: "Pág. {start}–{end} / {total}",
    page_label_double_first: "Pág. 1 / {total}"
  },
  en: {
    doc_title: "Comic Viewer",
    btn_back: "Back",
    btn_prev: "Previous",
    btn_next: "Next",
    btn_fit: "Fit",
    btn_fullscreen: "Fullscreen",
    btn_exit_fullscreen: "Exit",
    btn_mode_single: "1 Page",
    btn_mode_double: "2 Pages",
    status_reading: "Reading file…",
    status_analyzing: "Analyzing dimensions…",
    status_preparing: "Preparing pages {start} to {end} of {total}…",
    err_no_file: "No file selected.",
    err_not_found: "File not found. Go back to the list and select the folder again.",
    err_pdf_open: "Could not open PDF: {err}",
    title_error: "Could not open",
    link_back: "Back to list",
    page_label: "Page {current} / {total}",
    page_label_double: "Page {start}–{end} / {total}",
    page_label_double_first: "Page 1 / {total}"
  }
};
let lang = localStorage.getItem('lang') || 'en';
let nombreComic = '';
let modoVista = localStorage.getItem('modoVista') || 'auto';

function t(key) {
  return i18n[lang][key] || i18n['es'][key] || key;
}

function aplicarIdioma() {
  document.documentElement.lang = lang;
  $('#idioma').value = lang;
  if (nombreComic) document.title = nombreComic + ' · ' + t('doc_title');
  document.querySelectorAll('[data-i18n]').forEach(el => el.textContent = t(el.getAttribute('data-i18n')));
  document.querySelectorAll('[data-i18n-aria]').forEach(el => el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria'))));
  sincronizarBotonPantalla();
  actualizarBotonModo();
  actualizarControles();
}
$('#idioma').addEventListener('change', e => {
  lang = e.target.value;
  localStorage.setItem('lang', lang);
  aplicarIdioma();
});
/* ---------- Determinar Orientación ANTES del Render ---------- */
function determinarModoDoble() {
  if (modoVista === 'single') return false;
  if (modoVista === 'double') return true;
  const esEscritorio = window.innerWidth >= 900;
  const esHorizontal = window.innerWidth > window.innerHeight;
    // Solo usar doble página en escritorio y orientación horizontal.
    // En orientación vertical, siempre mostrar una sola página.
  return esEscritorio && esHorizontal;
}

function actualizarBotonModo() {
  const icon = $('#icono-modo');
  const txt = $('#txt-modo');
  if (modoDoble) {
    if (icon) icon.textContent = '📖';
    if (txt) txt.textContent = ' ' + t('btn_mode_double');
    $('#modo-vista').setAttribute('title', t('btn_mode_double'));
  } else {
    if (icon) icon.textContent = '📄';
    if (txt) txt.textContent = ' ' + t('btn_mode_single');
    $('#modo-vista').setAttribute('title', t('btn_mode_single'));
  }
}
$('#modo-vista').onclick = () => {
  modoVista = modoDoble ? 'single' : 'double';
  localStorage.setItem('modoVista', modoVista);
  alCambiarModo();
};

function mostrarAviso(texto) {
  const m = $('#msg');
  if (m) m.textContent = texto;
  $('#aviso').hidden = false;
}

function ocultarAviso() {
  $('#aviso').hidden = true;
}

function fallo(texto) {
  const av = $('#aviso');
  av.hidden = false;
  av.replaceChildren();
  const p = document.createElement('p');
  p.textContent = texto;
  const a = document.createElement('a');
  a.href = 'index.html';
  a.textContent = t('link_back');
  av.append(p, a);
  $('#titulo').textContent = t('title_error');
}

function leerRegistro(id) {
  return new Promise((ok, err) => {
    const r = indexedDB.open('visorComic', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('pdfs', {
      keyPath: 'id'
    });
    r.onerror = () => err(r.error);
    r.onsuccess = () => {
      const g = r.result.transaction('pdfs').objectStore('pdfs').get(id);
      g.onsuccess = () => {
        r.result.close();
        ok(g.result);
      };
      g.onerror = () => err(g.error);
    };
  });
}
async function medirPaginas() {
  const dims = [];
  const muestra = Math.min(total, 15);
  for (let n = 1; n <= muestra; n++) {
    const p = await pdf.getPage(n);
    const vp = p.getViewport({
      scale: 1
    });
    dims.push({
      w: vp.width,
      h: vp.height
    });
    p.cleanup();
  }
  return dims;
}
async function renderPage(n) {
  const page = await pdf.getPage(n);
  const b = page.getViewport({
    scale: 1
  });
  const scale = Math.min(baseW / b.width, baseH / b.height);
  const vp = page.getViewport({
    scale
  });
  const out = document.createElement('canvas');
  out.width = baseW;
  out.height = baseH;
  const ctx = out.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, baseW, baseH);
  const tmp = document.createElement('canvas');
  tmp.width = Math.max(1, Math.floor(vp.width));
  tmp.height = Math.max(1, Math.floor(vp.height));
  await page.render({
    canvasContext: tmp.getContext('2d'),
    viewport: vp
  }).promise;
  page.cleanup();
  ctx.drawImage(tmp, Math.floor((baseW - tmp.width) / 2), Math.floor((baseH - tmp.height) / 2));
    // Usamos DataURL para evitar que el navegador borre las imágenes al recrear el libro
  return out.toDataURL('image/jpeg', 0.92);
}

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
  espaciador.style.width = Math.round(libroW * scale) + 'px';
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

function actualizarControles() {
  if (!total) {
    $('#pag').textContent = '';
    return;
  }
  if (flip) {
    try {
      actual = flip.getCurrentPageIndex();
    } catch (e) {}
  }
  if (modoDoble) {
    if (actual <= 0) {
      $('#pag').textContent = t('page_label_double_first').replace('{total}', total);
    } else {
      const izq = actual + 1;
      const der = actual + 2;
      if (der <= total) {
        $('#pag').textContent = t('page_label_double').replace('{start}', izq).replace('{end}', der).replace('{total}', total);
      } else {
        $('#pag').textContent = t('page_label').replace('{current}', izq).replace('{total}', total);
      }
    }
  } else {
    $('#pag').textContent = t('page_label').replace('{current}', actual + 1).replace('{total}', total);
  }
  $('#ant').disabled = actual <= 0;
  $('#sig').disabled = actual >= total - 1;
}
$('#ant').onclick = () => {
  if (!flip) return;
  const pag = flip.getCurrentPageIndex();
  if (pag <= 0) return;
    // En modo doble retrocedemos al inicio de la página anterior.
  let destino = modoDoble ? (pag % 2 === 0 ? pag - 1 : pag - 2) : pag - 1;
  destino = Math.max(0, destino);
  try {
        // flip() realiza el cambio con animación, a diferencia de turnToPage().
    flip.flip(destino, 'top');
  } catch (e) {
    console.error('No se pudo regresar de página:', e);
  }
};
$('#sig').onclick = () => {
  if (!flip) return;
  const pag = flip.getCurrentPageIndex();
  if (pag >= total - 1) return;
    // En modo doble avanzamos al siguiente pliego.
  let destino = modoDoble ? (pag === 0 ? 1 : pag + 2) : pag + 1;
  destino = Math.min(total - 1, destino);
  try {
        // flip() mantiene la animación tanto al avanzar como al retroceder.
    flip.flip(destino, 'top');
  } catch (e) {
    console.error('No se pudo avanzar de página:', e);
  }
};
$('#mas').onclick = () => setZoom(zoom * 1.25);
$('#menos').onclick = () => setZoom(zoom / 1.25);
$('#ajustar').onclick = resetZoom;
/* ---------- Crear Libro de forma segura ---------- */
function crearFlip(indice = 0) {
  if (flip) {
    try {
      flip.destroy();
        } catch (e) { /* ignorar */ }
      flip = null;
    }
    // CLAVE: Destruimos el nodo HTML y creamos uno nuevo para evitar bugs de la librería
    espaciador.innerHTML = '<div id="libro"></div>';
    libro = $('#libro');
    modoDoble = determinarModoDoble();
    libroW = modoDoble ? baseW * 2 : baseW;
    libroH = baseH;
    zoom = 1;
    flip = new St.PageFlip(libro, {
      width: baseW,
      height: baseH,
      size: 'fixed',
      usePortrait: !modoDoble,
      mobileScrollSupport: false,
      disableFlipByClick: false,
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
    actual = objetivo;
    actualizarBotonModo();
    actualizarControles();
    escena.scrollTo(0, 0);
    // Ajustamos el zoom y luego saltamos a la página guardada
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        aplicarZoom();
        if (objetivo > 0) {
          setTimeout(() => {
            try {
              flip.turnToPage(objetivo);
            } catch (e) {}
          }, 100);
        }
      });
    });
  }

  function alCambiarModo() {
    if (!flip || !imagenes.length) return;
    let pag = 0;
    try {
      pag = flip.getCurrentPageIndex();
    } catch (e) {
      pag = actual;
    }
    crearFlip(pag);
  }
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
        if (el.requestFullscreen) await el.requestFullscreen({
          navigationUI: 'hide'
        });
        else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
      } else {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
      }
    } catch (e) { /* ignorar */ }
    }

    function sincronizarBotonPantalla() {
      const activo = estaEnPantallaCompleta();
      btnPantalla.setAttribute('aria-pressed', activo ? 'true' : 'false');
      const key = activo ? 'btn_exit_fullscreen' : 'btn_fullscreen';
      btnPantalla.setAttribute('aria-label', t(key));
      const txt = btnPantalla.querySelector('.txt');
      if (txt) txt.textContent = ' ' + t(key);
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
    addEventListener('keydown', e => {
      if (e.altKey || e.metaKey) return;
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') return;
      switch (e.key) {
      case 'ArrowRight':
      case 'PageDown':
      case ' ':
        if (flip && actual < total - 1) $('#sig').click();
        e.preventDefault();
        break;
      case 'ArrowLeft':
      case 'PageUp':
        if (flip && actual > 0) $('#ant').click();
        e.preventDefault();
        break;
      case '+':
      case '=':
        setZoom(zoom * 1.25);
        e.preventDefault();
        break;
      case '-':
      case '_':
        setZoom(zoom / 1.25);
        e.preventDefault();
        break;
      case '0':
        resetZoom();
        e.preventDefault();
        break;
      case 'f':
      case 'F':
        alternarPantallaCompleta();
        e.preventDefault();
        break;
      }
    });
    escena.addEventListener('wheel', e => {
      e.preventDefault();
      setZoom(zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15));
    }, {
      passive: false
    });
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
    }, {
      passive: false,
      capture: true
    });
    escena.addEventListener('touchmove', e => {
      if (pinch && e.touches.length === 2) {
        e.preventDefault();
        e.stopPropagation();
        const [a, b] = e.touches;
        const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
        setZoom(pinch.z0 * (d / pinch.d0));
      }
    }, {
      passive: false,
      capture: true
    });
    const finPinch = e => {
      if (e.touches.length < 2) {
        pinch = null;
        setTimeout(() => {
          bloqueandoSwipe = false;
        }, 250);
      }
    };
    escena.addEventListener('touchend', finPinch);
    escena.addEventListener('touchcancel', finPinch);
    let arrastre = null;
    escena.addEventListener('pointerdown', e => {
      if (zoom <= 1.001 || e.pointerType !== 'mouse' || e.button !== 0) return;
      arrastre = {
        x: e.clientX,
        y: e.clientY,
        l: escena.scrollLeft,
        t: escena.scrollTop
      };
      escena.setPointerCapture(e.pointerId);
      escena.style.cursor = 'grabbing';
    });
    escena.addEventListener('pointermove', e => {
      if (!arrastre) return;
      escena.scrollLeft = arrastre.l - (e.clientX - arrastre.x);
      escena.scrollTop = arrastre.t - (e.clientY - arrastre.y);
    });
    const finArrastre = () => {
      arrastre = null;
      escena.style.cursor = '';
    };
    escena.addEventListener('pointerup', finArrastre);
    escena.addEventListener('pointercancel', finArrastre);
    let resizeTimer = 0;
    addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (flip && modoVista === 'auto' && determinarModoDoble() !== modoDoble) {
          alCambiarModo();
        } else {
          requestAnimationFrame(aplicarZoom);
        }
      }, 150);
    });
    addEventListener('orientationchange', () => {
      setTimeout(() => {
        if (flip && modoVista === 'auto' && determinarModoDoble() !== modoDoble) {
          alCambiarModo();
        } else {
          requestAnimationFrame(aplicarZoom);
        }
      }, 300);
    });
/* ---------- Arranque ---------- */
    (async () => {
      try {
        const param = new URLSearchParams(location.search).get('id');
        if (param === null) return fallo(t('err_no_file'));
        const reg = await leerRegistro(Number(param));
        if (!reg) return fallo(t('err_not_found'));
        nombreComic = reg.nombre.replace(/\.pdf$/i, '');
        $('#titulo').textContent = nombreComic;
        $('#titulo').title = nombreComic;
        document.title = nombreComic + ' · ' + t('doc_title');
        mostrarAviso(t('status_reading'));
        pdf = await pdfjsLib.getDocument({
          data: await reg.archivo.arrayBuffer()
        }).promise;
        total = pdf.numPages;
        mostrarAviso(t('status_analyzing'));
        const dims = await medirPaginas();
        const landscape = dims.filter(d => d.w > d.h);
        const portrait = dims.filter(d => d.w <= d.h);
        const mayoria = landscape.length > portrait.length ? landscape : portrait;
        const mw = Math.max(...mayoria.map(d => d.w));
        const mh = Math.max(...mayoria.map(d => d.h));
        const factor = Math.min(3.0, 2400 / Math.max(mw, mh));
        baseW = Math.max(1, Math.floor(mw * factor));
        baseH = Math.max(1, Math.floor(mh * factor));
        // EVALUAMOS LA ORIENTACIÓN ANTES DEL RENDER
        modoDoble = determinarModoDoble();
        const prog = $('#prog');
        prog.max = total;
        prog.value = 0;
        imagenes = [];
        const BATCH_SIZE = 6;
        for (let i = 1; i <= total; i += BATCH_SIZE) {
          const batch = [];
          const end = Math.min(i + BATCH_SIZE - 1, total);
          mostrarAviso(t('status_preparing').replace('{start}', i).replace('{end}', end).replace('{total}', total));
          for (let n = i; n <= end; n++) batch.push(renderPage(n));
            const urls = await Promise.all(batch);
          imagenes.push(...urls);
          prog.value = end;
        }
        ocultarAviso();
        crearFlip(0);
      } catch (e) {
        console.error(e);
        fallo(t('err_pdf_open').replace('{err}', (e && e.message) || e));
      }
    })();
    aplicarIdioma();