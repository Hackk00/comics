const DB = 'visorComic',
ST = 'pdfs';
const $ = s => document.querySelector(s);
/* ---------- IndexedDB (aquí se guardan los PDFs para pasarlos al visor) ---------- */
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
/* ---------- Interfaz ---------- */
const mb = n => (n / 1048576).toFixed(1) + ' MB';
let todos = []; // lista completa, sin filtrar
/* Sin acentos, sin mayúsculas: así «corazon» encuentra «Corazón» */
const normalizar = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/* Devuelve los PDFs que coinciden con lo escrito.
   Cada palabra debe aparecer en el nombre o en la ruta. */
function filtrados() {
  const q = normalizar($('#buscar').value).trim();
  if (!q) return todos;
  const partes = q.split(/\s+/).filter(Boolean);
  return todos.filter(r => {
    const texto = normalizar(r.nombre + ' ' + r.ruta);
    return partes.every(p => texto.includes(p));
  });
}

function pintar() {
  const ul = $('#lista');
  const q = $('#buscar').value.trim();
  const lista = filtrados();
  ul.replaceChildren();
  $('#quitar').hidden = todos.length === 0;
  $('#buscar').disabled = todos.length === 0;
  if (!todos.length) {
    $('#estado').textContent = 'Elige una carpeta con PDF y aquí aparecerán sus archivos.';
    return;
  }
  if (!lista.length) {
    $('#estado').textContent = 'Ningún PDF coincide con «' + q + '».';
    return;
  }
  const carpeta = todos[0].ruta.includes('/') ? todos[0].ruta.split('/')[0] : '';
  let msg = q ? lista.length + ' de ' + todos.length + ' PDF' : lista.length + ' PDF';
  if (carpeta) msg += ' en la carpeta «' + carpeta + '»';
  if (q) msg += ' · filtro: «' + q + '»';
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
$('#carpeta').onchange = async e => {
  const pdfs = [...e.target.files].filter(f => /\.pdf$/i.test(f.name)).sort((a, b) => (a.webkitRelativePath || a.name).localeCompare(b.webkitRelativePath || b.name, 'es', {
    numeric: true
  }));
  e.target.value = '';
  if (!pdfs.length) {
    $('#estado').textContent = 'No se encontraron archivos PDF en esa carpeta. Prueba con otra.';
    return;
  }
  $('#estado').textContent = 'Preparando ' + pdfs.length + ' archivos…';
  try {
    await guardar(pdfs);
    todos = await leerTodo();
    $('#buscar').value = '';
    pintar();
  } catch (err) {
    $('#estado').textContent = 'No se pudo guardar la lista (' + (err && err.name || 'error') + '). Revisa el espacio disponible del navegador o elige una carpeta con menos archivos.';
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
  $('#estado').textContent = 'Este navegador no permite guardar la lista. Abre la página desde un servidor (http://) y no en modo privado.';
});