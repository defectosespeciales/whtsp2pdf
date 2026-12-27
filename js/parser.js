/* Convierte el texto exportado por WhatsApp (iPhone o Android) en mensajes. */
(function (root) {
  'use strict';

  const DATE = '(\\d{1,4})[\\/.\\-](\\d{1,2})[\\/.\\-](\\d{1,4})';
  const TIME = '(\\d{1,2})[:.](\\d{2})(?:[:.]\\d{2})?(?:\\s*([ap])\\.?\\s*m\\.?)?';
  // iPhone:  [27/12/2026, 10:30:15] Ana: hola
  const IOS = new RegExp('^\\[' + DATE + ',?\\s+' + TIME + '\\]\\s*(.*)$', 'i');
  // Android: 27/12/26, 10:30 - Ana: hola
  const ANDROID = new RegExp('^' + DATE + ',?\\s+' + TIME + '\\s+-\\s+(.*)$', 'i');

  const ATT_IOS = /<(?:adjunto|archivo adjunto|attached|anexado|pièce jointe|allegato):\s*([^<>\n]+)>/gi;
  const ATT_ANDROID = /^(.+\.\w{2,5}) \((?:archivo adjunto|file attached|arquivo anexado|fichier joint|file allegato)\)[ ]*$/gim;

  function normalize(text) {
    return text
      .replace(/[\uFEFF\u200B\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, '')
      .replace(/[\u00A0\u202F]/g, ' ')
      .replace(/\r\n?/g, '\n');
  }

  function splitAttachments(text) {
    const files = [];
    const take = (_, name) => { files.push(name.trim().normalize('NFC')); return ''; };
    const clean = text.replace(ATT_IOS, take).replace(ATT_ANDROID, take).trim();
    return { text: clean, files };
  }

  function parseChat(raw) {
    const items = [];
    for (const line of normalize(raw).split('\n')) {
      const m = IOS.exec(line) || ANDROID.exec(line);
      if (m) items.push({ d: [m[1], m[2], m[3]], h: m[4], min: m[5], ap: m[6], body: m[7] });
      else if (items.length) items[items.length - 1].body += '\n' + line;
    }

    // ¿Día/mes o mes/día? Se decide con todo el chat; en caso de duda, día/mes.
    const monthFirst = !items.some(i => i.d[0].length < 3 && +i.d[0] > 12) &&
      items.some(i => i.d[0].length < 3 && +i.d[1] > 12);

    const users = new Set();
    const messages = items.map(i => {
      let [a, b, c] = i.d;
      let y, mo, d;
      if (a.length === 4) { y = a; mo = b; d = c; }
      else { y = c; mo = monthFirst ? a : b; d = monthFirst ? b : a; }
      y = +y < 100 ? 2000 + +y : +y;
      let h = +i.h;
      if (i.ap) h = (h % 12) + (i.ap.toLowerCase() === 'p' ? 12 : 0);

      const sender = /^([^\n]+?):(?:\s|$)/.exec(i.body);
      // Los avisos del grupo pueden citar un texto con dos puntos: «... "Tema: x"»
      const isUser = sender && !/["“«]/.test(sender[1]);
      const user = isUser ? sender[1].trim() : null;
      if (user) users.add(user);
      const content = splitAttachments(isUser ? i.body.slice(sender[0].length) : i.body);
      return {
        date: y + '-' + String(+mo).padStart(2, '0') + '-' + String(+d).padStart(2, '0'),
        time: String(h).padStart(2, '0') + ':' + i.min,
        user, text: content.text, files: content.files
      };
    });
    return { messages, users: [...users].sort((x, y) => x.localeCompare(y, 'es')) };
  }

  const api = { parseChat };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Parser = api;
})(typeof self !== 'undefined' ? self : this);
