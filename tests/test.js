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
// Búsqueda sin distinguir acentos ni mayúsculas
const { findAll, anonymizer } = require('../js/privacy.js');
assert.deepStrictEqual(findAll('Mañana iré. MANANA 👍 mañana', 'mañana'), [[0, 6], [12, 18], [22, 28]]);

// Ocultar nombres: también dentro del texto, con teléfonos y correos
const anon = anonymizer(['Ana García', 'ÓSCAR (Cole Norte)', '+34 600 11 22 33']);
assert.strictEqual(anon.name('ÓSCAR (Cole Norte)'), 'Persona 2');
assert.strictEqual(anon.text('Hola ana, ¿y Óscar? Soy Ana García. El cole abre a las 10:30'),
  'Hola Persona 1, ¿y Persona 2? Soy Persona 1. El cole abre a las 10:30');
assert.strictEqual(anon.text('Llama al +34 600 11 22 33 o a x.y@correo.es el 27/12/2026, son 1500 euros'),
  'Llama al [teléfono] o a [correo] el 27/12/2026, son 1500 euros');
assert.strictEqual(anon.text('Mañana banana Anabel'), 'Mañana banana Anabel');
console.log('Todo correcto');
