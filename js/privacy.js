/* Búsqueda sin acentos y ocultación de nombres. */
(function (root) {
  'use strict';

  // Minúsculas y sin acentos, conservando la longitud para poder resaltar
  function fold(text) {
    let out = '';
    for (let i = 0; i < text.length; i++) {
      out += (text[i].normalize('NFD')[0] || text[i]).toLowerCase()[0];
    }
    return out;
  }

  // Posiciones [inicio, fin] de cada aparición
  function findAll(text, query) {
    const t = fold(text), q = fold(query), found = [];
    if (!q) return found;
    for (let i = t.indexOf(q); i >= 0; i = t.indexOf(q, i + q.length)) found.push([i, i + q.length]);
    return found;
  }

  const COMMON = new Set(['del', 'las', 'los', 'the', 'and', 'von', 'van']);

  // Devuelve { name, text }: cambia cada participante por «Persona N», también dentro
  // de los mensajes, y tapa teléfonos y correos. Prefiere tapar de más que de menos.
  function anonymizer(users) {
    const labels = new Map(), words = new Map();
    users.forEach((user, i) => {
      const label = 'Persona ' + (i + 1);
      labels.set(user, label);
      (user.match(/[\p{L}\p{M}]+/gu) || []).forEach((word, n) => {
        const key = fold(word);
        if (word.length < 3 || COMMON.has(key)) return;
        const old = words.get(key);
        if (!old) words.set(key, { label, first: n === 0 });
        else if (n === 0) old.first = true;
      });
    });
    return {
      name: user => labels.get(user) || 'Persona',
      text: text => text
        .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[correo]')
        .replace(/@?\+?\(?\d[\d ().-]{7,}\d/g, m => m.replace(/\D/g, '').length >= 9 ? '[teléfono]' : m)
        .replace(/[\p{L}\p{M}]+/gu, w => {
          const hit = words.get(fold(w));
          // El nombre de pila siempre; apellidos y apodos, solo con mayúscula inicial
          return hit && (hit.first || w[0] !== w[0].toLowerCase()) ? hit.label : w;
        })
        .replace(/(Persona \d+)(?:\s+\1(?!\d))+/g, '$1')
    };
  }

  const api = { fold, findAll, anonymizer };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Privacy = api;
})(typeof self !== 'undefined' ? self : this);
