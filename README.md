# Whtsp2PDF

Abre un chat exportado de WhatsApp (iPhone o Android) y permite verlo en pantalla, imprimirlo, guardarlo como PDF o descargarlo como página web.

Funciona por completo en el navegador: no hay servidor y el chat no se envía a ningún sitio. Los chats no se guardan, salvo que se pulse «Guardar en este navegador». En ese caso quedan solo en ese navegador y desaparecen si se borran sus datos.

## Uso

Abre `index.html` en un navegador actual y elige el ZIP (o TXT) exportado desde WhatsApp.

También puedes arrastrar el archivo a la página o probar antes con el chat de ejemplo.

- **Buscar** texto dentro del chat, sin distinguir acentos ni mayúsculas.
- **Elegir fechas** para ver, imprimir o descargar solo una parte.
- **Ocultar nombres** de quienes escriben, teléfonos y correos, y **ocultar fotos y archivos**. Conviene revisar el resultado antes de compartirlo, porque los mensajes pueden mencionar otros datos.

La descarga incluye las fotos y los audios. De los vídeos y documentos aparece solo el nombre.

## Publicar en GitHub Pages

1. Sube el contenido de esta carpeta a un repositorio.
2. En el repositorio, ve a **Settings → Pages**.
3. En **Source**, elige **Deploy from a branch**, y después la rama `main` y la carpeta `/ (root)`.

No subas nunca chats exportados. `.gitignore` ya excluye los ZIP y TXT cuando se usa Git, pero no protege si los archivos se arrastran a la web de GitHub.

## Pruebas

    node tests/test.js

© DFX 2026. Todos los derechos reservados. Consulta [LICENSE](LICENSE).
