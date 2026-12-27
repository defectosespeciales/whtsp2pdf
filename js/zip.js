/* Lector de ZIP sin dependencias. Lee solo los trozos necesarios del archivo,
   de modo que un ZIP grande no se carga entero en memoria. */
(function (root) {
  'use strict';

  const utf8 = new TextDecoder('utf-8', { fatal: true });
  const latin1 = new TextDecoder('latin1');

  function decodeName(bytes) {
    try { return utf8.decode(bytes); } catch (e) { return latin1.decode(bytes); }
  }

  async function view(blob, start, end) {
    return new DataView(await blob.slice(start, end).arrayBuffer());
  }

  async function openZip(blob) {
    const tailStart = Math.max(0, blob.size - 65557);
    const tail = await view(blob, tailStart, blob.size);
    let p = tail.byteLength - 22;
    while (p >= 0 && tail.getUint32(p, true) !== 0x06054b50) p--;
    if (p < 0) throw new Error('El archivo no es un ZIP válido o está incompleto.');

    const count = tail.getUint16(p + 10, true);
    const size = tail.getUint32(p + 12, true);
    const offset = tail.getUint32(p + 16, true);
    if (count === 0xffff || offset === 0xffffffff) {
      throw new Error('Este ZIP usa un formato (ZIP64) que la app no admite.');
    }

    const dir = await view(blob, offset, offset + size);
    const entries = [];
    let i = 0;
    for (let n = 0; n < count; n++) {
      if (i + 46 > dir.byteLength || dir.getUint32(i, true) !== 0x02014b50) {
        throw new Error('El índice del ZIP está dañado.');
      }
      const nameLen = dir.getUint16(i + 28, true);
      const name = decodeName(new Uint8Array(dir.buffer, i + 46, nameLen)).replace(/\\/g, '/');
      if (!name.endsWith('/') && !name.startsWith('__MACOSX/')) {
        entries.push({
          name,
          base: name.split('/').pop().normalize('NFC'),
          encrypted: (dir.getUint16(i + 8, true) & 1) === 1,
          method: dir.getUint16(i + 10, true),
          packed: dir.getUint32(i + 20, true),
          size: dir.getUint32(i + 24, true),
          offset: dir.getUint32(i + 42, true)
        });
      }
      i += 46 + nameLen + dir.getUint16(i + 30, true) + dir.getUint16(i + 32, true);
    }

    async function read(entry, type) {
      if (entry.encrypted) throw new Error('El ZIP está protegido con contraseña.');
      const h = await view(blob, entry.offset, entry.offset + 30);
      if (h.byteLength < 30 || h.getUint32(0, true) !== 0x04034b50) throw new Error('El ZIP está dañado.');
      const start = entry.offset + 30 + h.getUint16(26, true) + h.getUint16(28, true);
      const data = blob.slice(start, start + entry.packed, type || '');
      if (entry.method === 0) return data;
      if (entry.method !== 8) throw new Error('Compresión no admitida en ' + entry.base);
      const out = await new Response(
        data.stream().pipeThrough(new DecompressionStream('deflate-raw'))
      ).blob();
      return out.slice(0, out.size, type || '');
    }

    return { entries, read };
  }

  const api = { openZip };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Zip = api;
})(typeof self !== 'undefined' ? self : this);
