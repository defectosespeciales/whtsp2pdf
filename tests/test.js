// Ejecutar con: node tests/test.js   (todos los datos son inventados)
const assert = require('assert');
const { parseChat } = require('../js/parser.js');
const brief = c => c.messages.map(m => [m.date, m.time, m.user, m.text, m.files]);

// iPhone, con caracteres invisibles, varias líneas y foto
assert.deepStrictEqual(brief(parseChat(
  '\uFEFF[01/02/2026, 10:00:01] Ana: hola\r\nsegunda línea\r\n\u200E[13/02/2026, 9:05:00] Luis: \u200E<adjunto: 0001-PHOTO.jpg>\r\n')), [
  ['2026-02-01', '10:00', 'Ana', 'hola\nsegunda línea', []],
  ['2026-02-13', '09:05', 'Luis', '', ['0001-PHOTO.jpg']]]);

// Android, con aviso del sistema, foto con pie y documento con espacios
assert.deepStrictEqual(brief(parseChat(
  '1/2/26, 10:00 - Los mensajes están cifrados.\n1/2/26, 10:01 - Ana: IMG-20260201-WA0001.jpg (archivo adjunto)\nmira esto\n' +
  '1/2/26, 10:02 - Luis: Mi informe final.pdf (archivo adjunto)\n1/2/26, 10:03 - Ana: <Multimedia omitido>')), [
  ['2026-02-01', '10:00', null, 'Los mensajes están cifrados.', []],
  ['2026-02-01', '10:01', 'Ana', 'mira esto', ['IMG-20260201-WA0001.jpg']],
  ['2026-02-01', '10:02', 'Luis', '', ['Mi informe final.pdf']],
  ['2026-02-01', '10:03', 'Ana', '<Multimedia omitido>', []]]);

// 12 horas ("p. m." con espacios especiales) y fechas mes/día
assert.deepStrictEqual(brief(parseChat('1/2/26, 1:05\u202Fp.\u00A0m. - Ana: a\n1/2/26, 12:10 a. m. - Ana: b')).map(m => m[1]), ['13:05', '00:10']);
assert.deepStrictEqual(brief(parseChat('[1/2/26, 1:05:00 PM] Ana: a\n[1/25/26, 1:05:00 PM] Ana: b')).map(m => m[0]), ['2026-01-02', '2026-01-25']);

// Un aviso que cita dos puntos no crea un usuario falso; un texto cualquiera no es un chat
assert.deepStrictEqual(parseChat('1/2/26, 10:00 - Ana cambió el asunto a "Viaje: Roma"\n1/2/26, 10:01 - Ana: ok').users, ['Ana']);
assert.strictEqual(parseChat('lista: pan\notra: leche').messages.length, 0);
console.log('Todo correcto');
