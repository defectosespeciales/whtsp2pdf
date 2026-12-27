# whtsp2pdf

Abre un chat exportado de WhatsApp (iPhone o Android) y permite verlo en pantalla, imprimirlo, guardarlo como PDF o descargarlo como página web.

Funciona por completo en el navegador: no hay servidor y el chat no se envía a ningún sitio. El historial se guarda solo en el navegador de cada persona y desaparece si se borran sus datos.

## Uso

Abre `index.html` en un navegador actual y elige el ZIP (o TXT) exportado desde WhatsApp.

La descarga incluye las fotos y los audios. De los vídeos y documentos aparece solo el nombre.

## Publicar en GitHub Pages

1. Sube el contenido de esta carpeta a un repositorio.
2. En el repositorio, ve a **Settings → Pages**.
3. En **Source**, elige **Deploy from a branch**, y después la rama `main` y la carpeta `/ (root)`.

No subas nunca chats exportados. `.gitignore` ya excluye los ZIP y TXT cuando se usa Git, pero no protege si los archivos se arrastran a la web de GitHub.

## Pruebas

    node tests/test.js

© DFX 2026. Todos los derechos reservados. Consulta [LICENSE](LICENSE).
