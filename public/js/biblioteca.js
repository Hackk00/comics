const DB = 'visorComic',
ST = 'pdfs';
const $ = s => document.querySelector(s);
const i18n = {
  es: {
    title: "Biblioteca de cómics",
    btn_select: "Elegir carpeta",
    btn_remove: "Quitar lista",
    label_search: "Buscar",
    placeholder_search: "Escribe parte del nombre… (varias palabras = todas deben aparecer)",
    status_empty: "Elige una carpeta con PDF y aquí aparecerán sus archivos.",
    status_no_results: "Ningún PDF coincide con «{q}».",
    status_loading: "Preparando {count} archivos…",
    status_no_pdfs: "No se encontraron archivos PDF en esa carpeta. Prueba con otra.",
    status_save_error: "No se pudo guardar la lista ({err}). Revisa el espacio disponible del navegador o elige una carpeta con menos archivos.",
    status_db_error: "Este navegador no permite guardar la lista. Abre la página desde un servidor (http://) y no en modo privado.",
    status_pdfs_count: "{count} PDF en la carpeta «{folder}»",
    status_filter: "filtro: «{q}»"
  },
  en: {
    title: "Comic Library",
    btn_select: "Select folder",
    btn_remove: "Clear list",
    label_search: "Search",
    placeholder_search: "Type part of the name… (multiple words = all must appear)",
    status_empty: "Choose a folder with PDFs and its files will appear here.",
    status_no_results: "No PDFs match «{q}».",
    status_loading: "Preparing {count} files…",
    status_no_pdfs: "No PDF files found in that folder. Try another.",
    status_save_error: "Could not save the list ({err}). Check browser space or choose a folder with fewer files.",
    status_db_error: "This browser does not allow saving the list. Open the page from a server (http://) and not in private mode.",
    status_pdfs_count: "{count} PDFs in folder «{folder}»",
    status_filter: "filter: «{q}»"
  }
};
// Por defecto en inglés
let lang = localStorage.getItem('lang') || 'en';

function t(key) {
  return i18n[lang][key] || i18n['es'][key] || key;
}

function aplicarIdioma() {
  document.documentElement.lang = lang;
  $('#idioma').value = lang;
  document.title = t('title');
  document.querySelectorAll('[data-i18n]').forEach(el => el.textContent = t(el.getAttribute('data-i18n')));
  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => el.placeholder = t(el.getAttribute('data-i18n-placeholder')));
  pintar();
}
const abrirDB = () => new Promise((ok, err) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(ST, {
    keyPath: 'id'
  });
  r.onsuccess = () => ok(r.result);
  r.onerror = () => err(r.error);
});
async function guardar(archivos) {
  const db = await abrirDB();
  await new Promise((ok, err) => {
    const t = db.transaction(ST, 'readwrite');
    const s = t.objectStore(ST);
    s.clear();
    archivos.forEach((f, i) => s.put({
      id: i,
      nombre: f.name,
      ruta: f.webkitRelativePath || f.name,
      tamano: f.size,
      archivo: f
    }));
    t.oncomplete = ok;
    t.onerror = t.onabort = () => err(t.error);
  });
  db.close();
}
async function leerTodo() {
  const db = await abrirDB();
  const lista = await new Promise((ok, err) => {
    const r = db.transaction(ST).objectStore(ST).getAll();
    r.onsuccess = () => ok(r.result);
    r.onerror = () => err(r.error);
  });
  db.close();
  return lista;
}
async function vaciar() {
  const db = await abrirDB();
  await new Promise(ok => {
    const t = db.transaction(ST, 'readwrite');
    t.objectStore(ST).clear();
    t.oncomplete = ok;
  });
  db.close();
}
const mb = n => (n / 1048576).toFixed(1) + ' MB';
let todos = [];
const normalizar = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function filtrados() {
  const q = normalizar($('#buscar').value).trim();
  if (!q) return todos;
  const partes = q.split(/\s+/).filter(Boolean);
  return todos.filter(r => partes.every(p => normalizar(r.nombre + ' ' + r.ruta).includes(p)));
}

function pintar() {
  const ul = $('#lista');
  const q = $('#buscar').value.trim();
  const lista = filtrados();
  ul.replaceChildren();
  $('#quitar').hidden = todos.length === 0;
  $('#buscar').disabled = todos.length === 0;
  if (!todos.length) {
    $('#estado').textContent = t('status_empty');
    return;
  }
  if (!lista.length) {
    $('#estado').textContent = t('status_no_results').replace('{q}', q);
    return;
  }
  const carpeta = todos[0].ruta.includes('/') ? todos[0].ruta.split('/')[0] : '';
  let msg = q ? lista.length + ' / ' + todos.length + ' PDF' : lista.length + ' PDF';
  if (carpeta) msg = t('status_pdfs_count').replace('{count}', lista.length).replace('{folder}', carpeta);
  if (q) msg += ' · ' + t('status_filter').replace('{q}', q);
  $('#estado').textContent = msg;
  for (const r of lista) {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.className = 'panel';
    a.href = 'visor.html?id=' + r.id;
    const b = document.createElement('b');
    b.textContent = r.nombre.replace(/\.pdf$/i, '');
    const s = document.createElement('small');
    const sub = r.ruta.split('/').slice(1, -1).join(' / ');
    s.textContent = (sub ? sub + ' · ' : '') + mb(r.tamano);
    a.append(b, s);
    li.append(a);
    ul.append(li);
  }
}
$('#elegir').onclick = () => $('#carpeta').click();
$('#buscar').addEventListener('input', pintar);
$('#buscar').addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    e.target.value = '';
    pintar();
  }
});
$('#idioma').addEventListener('change', e => {
  lang = e.target.value;
  localStorage.setItem('lang', lang);
  aplicarIdioma();
});
$('#carpeta').onchange = async e => {
  const pdfs = [...e.target.files].filter(f => /\.pdf$/i.test(f.name)).sort((a, b) => (a.webkitRelativePath || a.name).localeCompare(b.webkitRelativePath || b.name, 'es', {
    numeric: true
  }));
  e.target.value = '';
  if (!pdfs.length) {
    $('#estado').textContent = t('status_no_pdfs');
    return;
  }
  $('#estado').textContent = t('status_loading').replace('{count}', pdfs.length);
  try {
    await guardar(pdfs);
    todos = await leerTodo();
    $('#buscar').value = '';
    pintar();
  } catch (err) {
    $('#estado').textContent = t('status_save_error').replace('{err}', err && err.name || 'error');
  }
};
$('#quitar').onclick = async () => {
  await vaciar();
  todos = [];
  $('#buscar').value = '';
  pintar();
};
leerTodo().then(l => {
  todos = l;
  pintar();
}).catch(() => {
  $('#estado').textContent = t('status_db_error');
});
aplicarIdioma();