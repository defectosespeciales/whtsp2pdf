/* Conversación inventada para probar la app sin exportar un chat propio. */
(function (root) {
  'use strict';

  const TEXT = `[12/06/2026, 18:02:10] Lucía Prado: ¡Hola, Marcos! ¿Sigue en pie lo del sábado? 🏖️
[12/06/2026, 18:05:41] Marcos Gil: ¡Claro! He mirado y da sol todo el día
[12/06/2026, 18:06:03] Lucía Prado: Genial. Yo llevo la tortilla 🍳
[12/06/2026, 18:07:30] Marcos Gil: Y yo la sombrilla y algo fresco para beber
[12/06/2026, 18:09:12] Lucía Prado: ¿Quedamos a las 10 en la estación?
[12/06/2026, 18:09:55] Marcos Gil: Perfecto, Lucía. Allí nos vemos
[13/06/2026, 09:48:20] Lucía Prado: Ya estoy en la estación. Te espero junto al reloj
[13/06/2026, 09:52:07] Marcos Gil: Llego en cinco minutos, he perdido el autobús 😅
[13/06/2026, 20:31:44] Marcos Gil: <adjunto: atardecer.png>
[13/06/2026, 20:32:10] Marcos Gil: Mira qué foto me ha salido
[13/06/2026, 20:35:26] Lucía Prado: ¡Qué bonita! Esa la imprimimos
[15/06/2026, 08:15:00] Lucía Prado: Marcos, me he quedado con tu sombrilla en el coche
[15/06/2026, 08:21:33] Marcos Gil: Jajaja, guárdala para la próxima
[15/06/2026, 08:22:05] Lucía Prado: Hecho. ¿Repetimos el mes que viene?
[15/06/2026, 08:22:48] Marcos Gil: ¡Por supuesto! 🙌`;

  function picture() {
    const c = document.createElement('canvas');
    c.width = 640; c.height = 420;
    const g = c.getContext('2d');
    const sky = g.createLinearGradient(0, 0, 0, 270);
    sky.addColorStop(0, '#4b3f72'); sky.addColorStop(.6, '#e8775a'); sky.addColorStop(1, '#ffd27a');
    g.fillStyle = sky; g.fillRect(0, 0, 640, 270);
    g.fillStyle = '#fff1c1'; g.beginPath(); g.arc(320, 235, 52, 0, 7); g.fill();
    g.fillStyle = '#2f5d7c'; g.fillRect(0, 262, 640, 90);
    g.fillStyle = '#ffd9a0';
    for (let i = 0; i < 6; i++) g.fillRect(270 + i * 7, 272 + i * 12, 100 - i * 14, 4);
    g.fillStyle = '#d9b384'; g.beginPath(); g.moveTo(0, 345); g.quadraticCurveTo(320, 315, 640, 355);
    g.lineTo(640, 420); g.lineTo(0, 420); g.fill();
    return new Promise(ok => c.toBlob(ok, 'image/png'));
  }

  root.Example = { name: 'Chat de ejemplo', owner: 'Lucía Prado', text: TEXT, photo: 'atardecer.png', picture };
})(self);
