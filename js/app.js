(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const MIME = {
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp',
    mp4: 'video/mp4', mov: 'video/quicktime', '3gp': 'video/3gpp', webm: 'video/webm',
    opus: 'audio/ogg', ogg: 'audio/ogg', mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav'
  };
  const KIND = { image: 'Foto', video: 'Vídeo', audio: 'Audio', application: 'Documento' };
  const mimeOf = name => MIME[name.split('.').pop().toLowerCase()] || 'application/octet-stream';
  const kindOf = name => mimeOf(name).split('/')[0];
  const APP_TITLE = document.title;

  /* ---------- Chats guardados (IndexedDB, solo en este navegador) ---------- */
  let dbPromise;
  function db() {
    return dbPromise || (dbPromise = new Promise((ok, ko) => {
      const r = indexedDB.open('whatsapp2pdf', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('chats', { keyPath: 'name' });
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ko(r.error);
    }));
  }
  async function store(mode, fn) {
    const d = await db();
    return new Promise((ok, ko) => {
      const tx = d.transaction('chats', mode);
      const r = fn(tx.objectStore('chats'));
      tx.oncomplete = () => ok(r.result);
      tx.onerror = tx.onabort = () => ko(tx.error || r.error);
    });
  }
  const savedNames = () => store('readonly', s => s.getAllKeys()).catch(() => []);

  /* ---------- Estado ---------- */
  // current: { record: {name, fileName, file, owner}, zip, files, chat, saved, example, anon }
  let current = null;
  let shown = [];       // mensajes en pantalla: { msg, node }
  let urls = [];
  let observer = null;
  let painting = 0;     // cambia cada vez que se vuelve a pintar el chat
  let hits = [];
  let hit = -1;

  function clearChat() {
    painting++;
    urls.forEach(u => URL.revokeObjectURL(u));
    urls = [];
    if (observer) observer.disconnect();
    observer = null;
    shown = [];
    hits = [];
    hit = -1;
    $('chat').replaceChildren();
  }
  function goHome() {
    clearChat();
    current = null;
    document.title = APP_TITLE;
    show('view-home');
  }
  function show(id) {
    for (const v of ['view-home', 'view-owner', 'view-chat']) $(v).hidden = v !== id;
    document.body.classList.toggle('in-chat', id !== 'view-home');
  }
  function fail(text) {
    for (const id of ['error', 'chat-error']) { $(id).textContent = text || ''; $(id).hidden = !text; }
  }

  /* ---------- Abrir y leer ---------- */
  async function load(record) {
    if (/\.txt$/i.test(record.file.name || record.fileName)) {
      const chat = Parser.parseChat(await record.file.text());
      if (!chat.messages.length) throw new Error('No se han encontrado mensajes de WhatsApp en ese archivo.');
      return { record, zip: null, files: new Map(), chat };
    }
    const zip = await Zip.openZip(record.file);
    const rank = e => e.base === '_chat.txt' ? 0 : /whatsapp/i.test(e.base) ? 1 : 2;
    const texts = zip.entries.filter(e => /\.txt$/i.test(e.base)).sort((a, b) => rank(a) - rank(b));
    for (const entry of texts) {
      const chat = Parser.parseChat(await (await zip.read(entry)).text());
      if (chat.messages.length) {
        return { record, zip, files: new Map(zip.entries.map(e => [e.base, e])), chat };
      }
    }
    throw new Error('El ZIP no contiene ningún chat de WhatsApp.');
  }

  async function openFile(file) {
    const name = file.name.replace(/\.(zip|txt)$/i, '').trim() || 'Chat';
    enter(await load({ name, fileName: file.name, file, owner: null }));
  }

  async function openSaved(name) {
    const record = await store('readonly', s => s.get(name));
    if (!record) { await listChats(); throw new Error('Esa conversación ya no está guardada.'); }
    enter(Object.assign(await load(record), { saved: true }));
  }

  async function openExample() {
    const picture = await Example.picture();
    enter({
      record: { name: Example.name, owner: Example.owner },
      zip: { read: async () => picture },
      files: new Map([[Example.photo, {}]]),
      chat: Parser.parseChat(Example.text),
      example: true
    });
  }

  async function listChats() {
    const names = await savedNames();
    $('empty').hidden = names.length > 0;
    $('history').replaceChildren(...names.map(name => {
      const b = el('button', 'chat-item', name);
      b.onclick = () => guard(() => openSaved(name));
      return b;
    }));
  }

  async function saveChat() {
    const c = current;
    if ((await savedNames()).includes(c.record.name) &&
      !confirm('Ya hay una conversación guardada como "' + c.record.name + '". ¿Reemplazarla?')) return;
    try {
      await store('readwrite', s => s.put(c.record));
    } catch (e) {
      throw new Error('no se ha podido guardar (falta espacio o el navegador no lo permite).');
    }
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
    c.saved = true;
    saveButtons();
    await listChats();
  }

  function saveButtons() {
    $('save').hidden = !!(current.saved || current.example);
    $('delete').hidden = !current.saved;
  }

  function enter(loaded) {
    clearChat();
    current = loaded;
    current.anon = Privacy.anonymizer(loaded.chat.users);
    const dates = loaded.chat.messages.map(m => m.date);
    const first = dates.reduce((a, b) => a < b ? a : b), last = dates.reduce((a, b) => a > b ? a : b);
    for (const id of ['from', 'to']) { $(id).min = first; $(id).max = last; }
    $('from').value = first;
    $('to').value = last;
    $('search').value = '';
    $('hide-names').checked = $('hide-media').checked = false;
    saveButtons();
    if (loaded.chat.users.includes(loaded.record.owner)) renderChat();
    else askOwner();
  }

  function askOwner() {
    $('owner-chat').textContent = current.record.name;
    $('owner').replaceChildren(new Option('-- Selecciona tu usuario --', ''),
      ...current.chat.users.map(u => new Option(u, u)));
    show('view-owner');
  }

  /* ---------- Pintar mensajes ---------- */
  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }

  function dayLabel(iso) {
    const d = new Date(iso + 'T12:00:00');
    return isNaN(d) ? iso : d.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  const hideNames = () => $('hide-names').checked;
  const hideMedia = () => $('hide-media').checked;
  const publicName = () => hideNames() ? 'Conversación' : current.record.name;

  function selected() {
    const from = $('from').value, to = $('to').value;
    return current.chat.messages.filter(m =>
      (!from || m.date >= from) && (!to || m.date <= to) &&
      // Los avisos nombran a gente que quizá no ha escrito: no se pueden tapar con seguridad
      (m.user || !hideNames()));
  }

  // attach(nombre) devuelve el elemento con el que se muestra cada adjunto
  function buildMessage(msg, attach) {
    if (!msg.user) return el('div', 'aviso', msg.text);
    const box = el('div', 'mensaje ' + (msg.user === current.record.owner ? 'propio' : 'ajeno'));
    if (current.chat.users.length > 2) box.append(el('div', 'autor', hideNames() ? current.anon.name(msg.user) : msg.user));
    if (msg.text) box.append(el('div', 'texto', hideNames() ? current.anon.text(msg.text) : msg.text));
    for (const f of msg.files) box.append(hideMedia() ? label(f) : attach(f));
    box.append(el('div', 'fecha', msg.time));
    return box;
  }

  // El nombre de un archivo también puede identificar a alguien
  const fileLabel = name => hideMedia() || hideNames() ? KIND[kindOf(name)] : name;
  const label = name => el('div', 'adjunto-txt', '📎 ' + fileLabel(name) + (hideMedia() ? ' (oculto)' : ''));

  async function urlFor(name) {
    const turn = painting;
    const blob = await current.zip.read(current.files.get(name), mimeOf(name));
    if (turn !== painting) return null;
    const u = URL.createObjectURL(blob);
    urls.push(u);
    return u;
  }

  function liveAttachment(name) {
    if (!current.files.has(name)) return label(name);
    const kind = kindOf(name);
    if (kind !== 'application') {
      const media = el(kind === 'image' ? 'img' : kind);
      media.dataset.file = name;
      if (kind === 'image') media.alt = fileLabel(name);
      else { media.controls = true; media.preload = 'metadata'; }
      const wrap = el('div', 'adjunto ' + kind);
      wrap.append(media);
      if (kind !== 'image') wrap.append(el('div', 'adjunto-txt solo-impresion', '📎 ' + fileLabel(name)));
      return wrap;
    }
    const link = el('a', 'adjunto-txt', '📎 ' + fileLabel(name));
    link.href = '#';
    link.onclick = e => {
      e.preventDefault();
      guard(async () => { const u = await urlFor(name); if (u) saveAs(u, name); });
    };
    return link;
  }

  async function fill(media) {
    const name = media.dataset.file;
    if (!name) return;
    delete media.dataset.file;
    try {
      const u = await urlFor(name);
      if (!u) return;
      if (media.tagName !== 'IMG') { media.src = u; return; }
      await new Promise((ok, ko) => { media.onload = ok; media.onerror = ko; media.src = u; });
    } catch (e) {
      media.replaceWith(label(name));
    }
  }

  function renderChat() {
    clearChat();
    const name = publicName();
    $('title').textContent = hideNames() ? name : 'Conversación: ' + name;
    document.title = name;
    const messages = selected();
    const out = document.createDocumentFragment();
    let day = null;
    for (const msg of messages) {
      if (msg.date !== day) { day = msg.date; out.append(el('div', 'dia', dayLabel(day))); }
      const node = buildMessage(msg, liveAttachment);
      shown.push({ msg, node });
      out.append(node);
    }
    if (!messages.length) out.append(el('div', 'aviso', 'No hay mensajes entre esas fechas.'));
    $('chat').replaceChildren(out);
    $('count').textContent = messages.length.toLocaleString('es-ES') + ' de ' +
      current.chat.messages.length.toLocaleString('es-ES') + ' mensajes';
    $('print').disabled = $('download').disabled = !messages.length;
    $('privacy-note').hidden = !hideNames();
    // En el móvil los filtros pueden estar plegados: el botón avisa de que hay alguno puesto
    $('toggle-filters').classList.toggle('active', hideNames() || hideMedia() ||
      $('from').value !== $('from').min || $('to').value !== $('to').max);
    show('view-chat');
    $('chat').scrollTop = 0;
    observer = new IntersectionObserver(list => {
      for (const i of list) if (i.isIntersecting) { observer.unobserve(i.target); fill(i.target); }
    }, { root: $('chat'), rootMargin: '800px' });
    $('chat').querySelectorAll('[data-file]').forEach(m => observer.observe(m));
    search();
  }

  /* ---------- Buscar ---------- */
  function search() {
    for (const node of hits) {
      node.classList.remove('actual');
      const t = node.querySelector('.texto');
      t.textContent = t.textContent;   // quita los resaltados
    }
    hits = [];
    hit = -1;
    const query = $('search').value.trim();
    if (query.length >= 2) {
      for (const { node } of shown) {
        const t = node.querySelector('.texto');
        if (!t) continue;
        const text = t.textContent, found = Privacy.findAll(text, query);
        if (!found.length) continue;
        const parts = [];
        let end = 0;
        for (const [a, b] of found) { parts.push(text.slice(end, a), el('mark', '', text.slice(a, b))); end = b; }
        t.replaceChildren(...parts, text.slice(end));
        hits.push(node);
      }
    }
    if (hits.length) move(1);
    else $('hits').textContent = query.length >= 2 ? 'Sin resultados' : '';
    $('prev').disabled = $('next').disabled = hits.length < 2;
  }

  function move(step) {
    if (!hits.length) return;
    if (hit >= 0) hits[hit].classList.remove('actual');
    hit = (hit + step + hits.length) % hits.length;
    hits[hit].classList.add('actual');
    hits[hit].scrollIntoView({ block: 'center' });
    $('hits').textContent = (hit + 1) + ' de ' + hits.length;
  }

  /* ---------- Imprimir y descargar ---------- */
  async function printChat() {
    if (!shown.length) return;
    const turn = painting;
    // Al imprimir tienen que estar todas las fotos, no solo las que se han visto
    const pending = [...$('chat').querySelectorAll('img[data-file]')];
    for (let i = 0; i < pending.length; i++) {
      busy('Preparando fotos ' + (i + 1) + ' de ' + pending.length + '…');
      await fill(pending[i]);
      if (turn !== painting) return;
    }
    await Promise.all([...$('chat').querySelectorAll('img')].map(i => i.decode().catch(() => {})));
    busy();
    window.print();
  }

  const dataUrl = blob => new Promise((ok, ko) => {
    const r = new FileReader();
    r.onload = () => ok(r.result);
    r.onerror = () => ko(r.error);
    r.readAsDataURL(blob);
  });

  function saveAs(url, name) {
    const a = el('a');
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
  }

  // Página única con los mensajes elegidos, las fotos y los audios dentro
  async function downloadChat() {
    const turn = painting;
    const name = publicName();
    const messages = shown.map(s => s.msg);
    const parts = ['<!doctype html><html lang="es"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width, initial-scale=1">' + el('title', '', name).outerHTML +
      '<style>' + $('chat-css').textContent + '</style></head><body class="exportado">' + el('h1', '', name).outerHTML +
      '<div class="chat-container">'];
    let day = null, n = 0;
    for (const msg of messages) {
      if (++n % 200 === 0) {
        busy('Preparando mensaje ' + n + ' de ' + messages.length + '…');
        await new Promise(r => setTimeout(r));
      }
      const src = {};
      for (const f of hideMedia() ? [] : msg.files) {
        if (current.files.has(f) && /^(image|audio)$/.test(kindOf(f))) {
          try { src[f] = await dataUrl(await current.zip.read(current.files.get(f), mimeOf(f))); } catch (e) { /* queda el nombre */ }
        }
      }
      if (turn !== painting) return;
      if (msg.date !== day) { day = msg.date; parts.push(el('div', 'dia', dayLabel(day)).outerHTML); }
      parts.push(buildMessage(msg, f => {
        if (!src[f]) return label(f);
        const audio = kindOf(f) === 'audio';
        const m = el(audio ? 'audio' : 'img');
        m.setAttribute('src', src[f]);
        if (audio) m.setAttribute('controls', ''); else m.alt = fileLabel(f);
        return m;
      }).outerHTML);
    }
    parts.push('</div></body></html>');
    const u = URL.createObjectURL(new Blob(parts, { type: 'text/html' }));
    saveAs(u, name.replace(/[\\/:*?"<>|]/g, '_') + '.html');
    setTimeout(() => URL.revokeObjectURL(u), 60000);
  }

  /* ---------- Eventos ---------- */
  function busy(text) { $('busy').textContent = text || ''; $('busy').hidden = !text; }

  // Una tarea cada vez; mientras dura, los controles del chat quedan bloqueados
  let working = false;
  async function guard(task) {
    if (working) return;
    working = true;
    fail();
    busy('Un momento…');
    $('controls').inert = true;
    try { await task(); } catch (e) {
      console.error(e);
      fail('Error: ' + (e && e.message ? e.message : 'no se ha podido completar la operación.'));
    } finally { working = false; busy(); $('controls').inert = false; }
  }

  $('file').onchange = () => {
    const file = $('file').files[0];
    if (file) guard(() => openFile(file)).then(() => { $('file').value = ''; });
  };
  const hasFiles = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  let dragTimer;
  window.addEventListener('dragover', e => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    document.body.classList.add('dragging');
    clearTimeout(dragTimer);
    dragTimer = setTimeout(() => document.body.classList.remove('dragging'), 300);
  });
  window.addEventListener('drop', e => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    document.body.classList.remove('dragging');
    const file = e.dataTransfer.files[0];
    if (file) guard(() => openFile(file));
  });

  document.querySelectorAll('.example').forEach(b => { b.onclick = () => guard(openExample); });
  $('owner-form').onsubmit = e => {
    e.preventDefault();
    guard(async () => {
      current.record.owner = $('owner').value;
      if (current.saved) await store('readwrite', s => s.put(current.record)).catch(() => {});
      renderChat();
    });
  };
  for (const id of ['from', 'to', 'hide-names', 'hide-media']) $(id).onchange = () => renderChat();
  $('all-dates').onclick = () => { $('from').value = $('from').min; $('to').value = $('to').max; renderChat(); };
  let typing;
  $('search').oninput = () => { clearTimeout(typing); typing = setTimeout(search, 250); };
  $('search').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); move(e.shiftKey ? -1 : 1); } };
  $('prev').onclick = () => move(-1);
  $('next').onclick = () => move(1);
  $('print').onclick = () => guard(printChat);
  $('download').onclick = () => guard(downloadChat);
  $('save').onclick = () => guard(saveChat);
  $('change-owner').onclick = () => { if (!working) askOwner(); };
  $('back').onclick = () => { if (!working) { fail(); goHome(); } };
  $('delete').onclick = () => {
    if (!confirm('¿Seguro que quieres borrar esta conversación de este navegador?\nNo se puede deshacer.')) return;
    guard(async () => {
      await store('readwrite', s => s.delete(current.record.name));
      goHome();
      await listChats();
    });
  };
  window.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p' && !$('view-chat').hidden) {
      e.preventDefault();
      guard(printChat);
    }
  });

  $('toggle-filters').onclick = () => {
    const open = $('filters').classList.toggle('open');
    $('toggle-filters').setAttribute('aria-expanded', open);
  };
  show('view-home');
  listChats();
})();
