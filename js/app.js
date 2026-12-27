(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const MIME = {
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp',
    mp4: 'video/mp4', mov: 'video/quicktime', '3gp': 'video/3gpp', webm: 'video/webm',
    opus: 'audio/ogg', ogg: 'audio/ogg', mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav'
  };
  const mimeOf = name => MIME[name.split('.').pop().toLowerCase()] || 'application/octet-stream';

  /* ---------- Historial (IndexedDB, solo en este navegador) ---------- */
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

  /* ---------- Estado ---------- */
  let current = null;   // { record, zip, files, chat }
  let urls = [];
  let observer = null;

  function reset() {
    urls.forEach(u => URL.revokeObjectURL(u));
    urls = [];
    if (observer) observer.disconnect();
    observer = null;
    current = null;
    $('chat').replaceChildren();
    document.title = 'Gestor de Chats WhatsApp';
  }
  function show(id) {
    for (const v of ['view-home', 'view-owner', 'view-chat']) $(v).hidden = v !== id;
    document.body.classList.toggle('in-chat', id !== 'view-home');
  }
  function notice(id, text) { $(id).textContent = text || ''; $(id).hidden = !text; }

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

  async function importFile(file) {
    notice('error');
    const name = file.name.replace(/\.(zip|txt)$/i, '').trim() || 'Chat';
    const record = { name, fileName: file.name, file, owner: null };
    const loaded = await load(record);
    const names = await store('readonly', s => s.getAllKeys()).catch(() => []);
    if (names.includes(name) && !confirm('Ya existe "' + name + '" en el historial. ¿Reemplazarla?')) return;
    try {
      await store('readwrite', s => s.put(record));
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
    } catch (e) {
      notice('error', 'El chat se puede ver, pero no se ha podido guardar en el historial (falta espacio o el navegador no lo permite).');
    }
    await listChats();
    enter(loaded);
  }

  async function listChats() {
    const names = await store('readonly', s => s.getAllKeys()).catch(() => []);
    $('empty').hidden = names.length > 0;
    $('history').replaceChildren(...names.map(name => {
      const b = document.createElement('button');
      b.className = 'chat-item';
      b.textContent = name;
      b.onclick = () => guard(async () => {
        const record = await store('readonly', s => s.get(name));
        enter(await load(record));
      });
      return b;
    }));
  }

  function enter(loaded) {
    reset();
    current = loaded;
    if (current.record.owner && current.chat.users.includes(current.record.owner)) renderChat();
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

  // attach(nombre) devuelve el elemento con el que se muestra cada adjunto
  function buildMessage(msg, attach) {
    if (!msg.user) return el('div', 'aviso', msg.text);
    const box = el('div', 'mensaje ' + (msg.user === current.record.owner ? 'propio' : 'ajeno'));
    if (current.chat.users.length > 2) box.append(el('div', 'autor', msg.user));
    if (msg.text) box.append(el('div', 'texto', msg.text));
    for (const f of msg.files) box.append(attach(f));
    box.append(el('div', 'fecha', msg.time));
    return box;
  }

  const label = name => el('div', 'adjunto-txt', '📎 ' + name);

  async function urlFor(name) {
    const owner = current;
    const blob = await owner.zip.read(owner.files.get(name), mimeOf(name));
    if (owner !== current) return null;
    const u = URL.createObjectURL(blob);
    urls.push(u);
    return u;
  }

  function liveAttachment(name) {
    if (!current.files.has(name)) return label(name);
    const kind = mimeOf(name).split('/')[0];
    if (kind === 'image' || kind === 'video' || kind === 'audio') {
      const media = el(kind === 'image' ? 'img' : kind);
      media.dataset.file = name;
      if (kind === 'image') media.alt = name;
      else { media.controls = true; media.preload = 'metadata'; }
      const wrap = el('div', 'adjunto ' + kind);
      wrap.append(media);
      if (kind !== 'image') wrap.append(el('div', 'adjunto-txt solo-impresion', '📎 ' + name));
      return wrap;
    }
    const link = el('a', 'adjunto-txt', '📎 ' + name);
    link.href = '#';
    link.onclick = e => {
      e.preventDefault();
      guard(async () => { const u = await urlFor(name); if (u) save(u, name); });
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
    const name = current.record.name;
    $('title').textContent = 'Conversación: ' + name;
    document.title = name;
    const out = document.createDocumentFragment();
    let day = null;
    for (const msg of current.chat.messages) {
      if (msg.date !== day) { day = msg.date; out.append(el('div', 'dia', dayLabel(day))); }
      out.append(buildMessage(msg, liveAttachment));
    }
    $('chat').replaceChildren(out);
    show('view-chat');
    $('chat').scrollTop = 0;
    observer = new IntersectionObserver(list => {
      for (const i of list) if (i.isIntersecting) { observer.unobserve(i.target); fill(i.target); }
    }, { root: $('chat'), rootMargin: '800px' });
    $('chat').querySelectorAll('[data-file]').forEach(m => observer.observe(m));
  }

  /* ---------- Imprimir y descargar ---------- */
  async function printChat() {
    const owner = current;
    // Al imprimir tienen que estar todas las fotos, no solo las que se han visto
    const pending = [...$('chat').querySelectorAll('img[data-file]')];
    for (let i = 0; i < pending.length; i++) {
      busy('Preparando fotos ' + (i + 1) + ' de ' + pending.length + '…');
      await fill(pending[i]);
      if (owner !== current) return;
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

  function save(url, name) {
    const a = el('a');
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
  }

  // Página única con el chat, las fotos y los audios dentro
  async function downloadChat() {
    const owner = current;
    const name = owner.record.name;
    const heading = el('h1', '', name).outerHTML;
    const parts = ['<!doctype html><html lang="es"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width, initial-scale=1">' + el('title', '', name).outerHTML +
      '<style>' + $('chat-css').textContent + '</style></head><body class="exportado">' + heading +
      '<div class="chat-container">'];
    let day = null, n = 0;
    for (const msg of owner.chat.messages) {
      if (++n % 200 === 0) {
        busy('Preparando mensaje ' + n + ' de ' + owner.chat.messages.length + '…');
        await new Promise(r => setTimeout(r));
      }
      const src = {};
      for (const f of msg.files) {
        if (owner.files.has(f) && /^(image|audio)\//.test(mimeOf(f))) {
          try { src[f] = await dataUrl(await owner.zip.read(owner.files.get(f), mimeOf(f))); } catch (e) { /* queda el nombre */ }
        }
      }
      if (owner !== current) return;
      if (msg.date !== day) { day = msg.date; parts.push(el('div', 'dia', dayLabel(day)).outerHTML); }
      parts.push(buildMessage(msg, f => {
        if (!src[f]) return label(f);
        const audio = mimeOf(f).startsWith('audio/');
        const m = el(audio ? 'audio' : 'img');
        m.setAttribute('src', src[f]);
        if (audio) m.setAttribute('controls', ''); else m.alt = f;
        return m;
      }).outerHTML);
    }
    parts.push('</div></body></html>');
    const u = URL.createObjectURL(new Blob(parts, { type: 'text/html' }));
    save(u, name.replace(/[\\/:*?"<>|]/g, '_') + '.html');
    setTimeout(() => URL.revokeObjectURL(u), 60000);
  }

  /* ---------- Eventos ---------- */
  function busy(text) { $('busy').textContent = text || ''; $('busy').hidden = !text; }

  let working = false;
  async function guard(task) {
    if (working) return;
    working = true;
    busy('Un momento…');
    try { await task(); } catch (e) {
      console.error(e);
      notice('error', 'Error: ' + (e && e.message ? e.message : 'no se ha podido completar la operación.'));
      if (!current) show('view-home');
    } finally { working = false; busy(); }
  }

  $('upload').onsubmit = e => {
    e.preventDefault();
    const file = $('file').files[0];
    if (file) guard(async () => { await importFile(file); $('upload').reset(); });
  };
  $('owner-form').onsubmit = e => {
    e.preventDefault();
    guard(async () => {
      current.record.owner = $('owner').value;
      await store('readwrite', s => s.put(current.record)).catch(() => {});
      renderChat();
    });
  };
  $('print').onclick = () => guard(printChat);
  $('download').onclick = () => guard(downloadChat);
  $('change-owner').onclick = () => { if (!working) askOwner(); };
  $('back').onclick = () => { if (!working) { reset(); show('view-home'); } };
  $('delete').onclick = () => {
    if (!confirm('¿Seguro que quieres borrar esta conversación del historial?\nNo se puede deshacer.')) return;
    guard(async () => {
      await store('readwrite', s => s.delete(current.record.name));
      reset();
      await listChats();
      show('view-home');
    });
  };
  window.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p' && !$('view-chat').hidden) {
      e.preventDefault();
      guard(printChat);
    }
  });

  show('view-home');
  listChats();
})();
