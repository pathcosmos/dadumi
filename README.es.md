<p align="center"><img src="docs/images/logo.png" width="128" alt="Icono de Dadumi"></p>

# Dadumi (다듬이)

[English](README.en.md) · [한국어](README.md) · [日本語](README.ja.md) · [简体中文](README.zh-Hans.md) · [繁體中文](README.zh-Hant.md) · **Español** · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português (Brasil)](README.pt-BR.md) · [Italiano](README.it.md) · [Русский](README.ru.md) · [Polski](README.pl.md) · [Nederlands](README.nl.md) · [Tiếng Việt](README.vi.md) · [ไทย](README.th.md) · [Bahasa Indonesia](README.id.md)

> **Cut. Refine. Create.** — un editor de vídeo ligero para macOS para cortar, pulir y terminar · by pathcosmos

**Une varios vídeos, corta lo que no necesitas, pon música en lugar del sonido original, iguala los colores automáticamente y codifica, todo en una sola pantalla, con un editor de vídeo ligero para macOS.**

<p align="center">
  <a href="https://github.com/pathcosmos/dadumi/releases/latest"><img src="https://img.shields.io/github/v/release/pathcosmos/dadumi?label=descargar&style=for-the-badge" alt="Descargar la última versión"></a>
</p>

<p align="center"><b><a href="https://github.com/pathcosmos/dadumi/releases/latest">⬇ Descargar la última versión (.dmg)</a></b><br>Mac con Apple Silicon · macOS 13 o posterior · firmada con Developer ID y notarizada por Apple · gratuita (MIT)</p>

En la página de la versión, descarga `Dadumi_<version>_aarch64.dmg` en **Assets**. ffmpeg viene incluido en la app, así que no hay que instalar nada más. Para la instalación y los permisos que se piden en el primer inicio, consulta [Instalación y primer inicio](#instalación-y-primer-inicio).

Dadumi está hecho para la tarea repetitiva de convertir «muchos archivos grabados → un vídeo listo para subir», como grabaciones de viajes o de conducción. Los pasos que repetirías cada vez en un editor pesado (crear un clip compuesto, cortar, borrar la pista de voz, unir música y ajustarla a la duración del vídeo, la corrección de color automática, añadir a la cola de renderizado) se reducen a unos pocos clics.

![Ventana principal de Dadumi](docs/images/main.jpg)

> Izquierda: modo de salida, lista de clips (compuestos incluidos) y lista de música · Centro: previsualización con corrección de color y una única línea de tiempo (pistas de vídeo y de música) · Derecha: ajustes de salida y cola de codificación
>
> Las capturas muestran la interfaz en coreano. La app se puede mostrar en 16 idiomas: consulta [Idioma](#idioma).
>
> Este README está traducido de las versiones coreana e inglesa y aún no lo ha revisado un hablante nativo.

---

## De un vistazo

| Lo que hacías antes (en un editor típico) | En Dadumi |
|---|---|
| Poner los archivos en la línea de tiempo y agruparlos en un clip compuesto | Suelta los archivos y se unen en orden; «Todo en un compuesto» los convierte en un solo clip |
| Cortar con la cuchilla, eliminar y luego cerrar el hueco | Corta con `B` y pulsa `Delete`: el fragmento siguiente se desplaza automáticamente |
| Volver a agrupar en un compuesto | Vuelve a usar «Crear compuesto» y los fragmentos divididos se unen |
| Borrar la pista de voz original | Por omisión se quita el sonido original y solo se usa música. También puedes conservar el sonido original y mezclarlo con la música (con control de volumen) |
| Unir canciones y recortarlas a la duración del vídeo | La música llena el vídeo en el orden de la lista o en aleatorio (repitiéndose si hace falta) y se corta al final del vídeo; elige una canción inicial; fundido de entrada y de salida |
| Pulsar el botón de corrección de color «Auto» | Una corrección fija por clip (archivo o compuesto), 6 estilos |
| Exportar cada archivo por separado | Salida «Uno por clip»: un vídeo por clip con la misma música y los mismos ajustes |
| Añadir a la cola de renderizado y codificar | Añadir a la cola → codificación por hardware, con la calidad ajustada automáticamente para cada vídeo |

---

## Funciones

### 1. Edición: una única línea de tiempo

- Los archivos de vídeo que añades se unen en orden en una sola línea de tiempo. Cambia el orden de los clips con ↑ ↓ en la lista.
- **Cuchilla (`B`)**: divide el fragmento en el cursor de reproducción.
- **Eliminación con desplazamiento (`Delete`)**: al eliminar el fragmento seleccionado, los siguientes se adelantan para reproducirse justo después.
- **Cortar un intervalo (`I` / `O`)**: marca un inicio y un fin y elimina solo ese intervalo de una vez.
- **Recortar fragmentos**: arrastra cualquiera de los extremos de un fragmento para cambiar su duración.
- **Tira de miniaturas**: cada fragmento de la pista de vídeo muestra pequeñas imágenes de sus escenas (la franja fina de arriba conserva el color del archivo). Pasa el puntero sobre la línea de tiempo para ver justo encima la escena y el tiempo de ese punto; también aparece mientras arrastras, así que ves dónde estás antes de que el original en 4K se ponga al día. Las imágenes se crean en segundo plano en dos pasos al añadir un archivo. Primero, las **partes que usa la línea de tiempo** (más 5 segundos alrededor de cada fragmento) reciben unas 40 imágenes por archivo saltando directamente a esos tiempos (15–25 segundos por archivo incluso con un original 4K de 30 minutos en una tarjeta SD). Cuando todos los archivos han hecho esto, se lee el archivo entero en orden para crear una imagen cada 2 segundos (solo se leen los fotogramas clave: alrededor de 1 segundo por minuto de 4K en el SSD interno, más de 20 minutos para un original de 30 minutos en una tarjeta SD). Las imágenes aparecen en cuanto se crean, y los puntos que aún no tienen una mantienen la barra lisa del color del clip. Si alargas un fragmento hasta una parte sin imágenes, esa parte vuelve a crearse primero. Las imágenes terminadas se guardan en la carpeta de caché de la app (`~/Library/Caches/com.pathcosmos.dadumi/thumbs`) para que aparezcan al instante la próxima vez. Las que llevan 60 días sin usarse, y todo lo que pase de 1 GB, se eliminan al iniciar la app.
- **Clip compuesto**: agrupa los fragmentos elegidos (aunque sean de varios archivos) o toda la línea de tiempo en un solo clip. Aparece como una fila en la lista de la izquierda y se mueve, se quita y se corrige de color como una unidad. Dentro se puede seguir dividiendo y eliminando, y al volver a usar «Crear compuesto» se unen los fragmentos divididos. Es una fusión definitiva para la codificación, así que **no se puede desagrupar** (solo se puede deshacer un compuesto recién creado); Dadumi explica antes qué va a cambiar y te pide confirmación.
- **Modo de salida**: con dos o más clips, elige encima de la lista de la izquierda entre **Unir en uno** (toda la línea de tiempo como un solo vídeo) y **Uno por clip** (un vídeo por clip con la misma música y los mismos ajustes). Se guarda en el archivo del proyecto, y «Añadir a la cola» crea las tareas de esta forma. Cada tarea de la cola muestra de qué proyecto viene y cómo (con Uno por clip, qué clip es).
- Haz clic en un fragmento para seleccionarlo, `Shift`/`⌘`-clic para seleccionar varios y clic derecho para abrir un menú.
- Deshacer / Rehacer (`⌘Z` / `⇧⌘Z`).

![Tira de miniaturas de la línea de tiempo y vista previa de la posición](docs/images/timeline-preview.jpg)

> Cada fragmento de la pista de vídeo muestra una tira con las escenas de ese punto (franja con el color del archivo arriba y el compuesto seleccionado con borde blanco), con la pista de música y su forma de onda debajo. La escena y el tiempo (0:55.21) bajo el puntero aparecen justo encima de la línea de tiempo

### 2. Música: sustituye o mezcla el sonido original, ajustada a la duración

![Panel de música y línea de tiempo](docs/images/music.jpg)

> Aleatorio con canción inicial (canción 1), el orden real de reproducción (1 → 2), la igualación de sonoridad por canción (LUFS), el aviso de que la canción 2 se corta en 4:09 y la canción 3 no se usa, y la pista de música con formas de onda en la línea de tiempo

- Por omisión se quita el sonido original del vídeo y solo se añade música. Activa **Conservar sonido original** para mantener el sonido original y mezclarlo con la música; ajusta el volumen de cada uno entre 0 y 200% (doble clic en un control deslizante para volver al 100%). También puedes conservar solo el sonido original, sin música. Las partes de archivos originales sin sonido se rellenan con silencio.
- Las canciones se unen en el orden de la lista y, si la música dura menos que el vídeo, **se repite desde la primera canción para llenarlo** (se puede desactivar).
- **Aleatorio**: con dos o más canciones, elige «Orden de la lista / Aleatorio». El modo aleatorio mezcla todas las canciones una vez por ronda, así que todas las demás canciones suenan una vez antes de que una vuelva, y la misma canción nunca suena dos veces seguidas (con una sola canción, esa canción se repite). El orden aleatorio se guarda en el proyecto, de modo que la línea de tiempo, la información y el resultado codificado coinciden, y el panel de música muestra el orden real de reproducción. «Volver a mezclar» crea un orden nuevo. Con la salida «Uno por clip», cada vídeo recibe un orden distinto. El corte a la duración del vídeo funciona igual que con el orden de la lista.
- **Canción inicial**: el botón «Inicio» de cada canción elige la que suena justo al principio. Tanto en el orden de la lista como en aleatorio, el vídeo empieza con esa canción y el resto de la primera ronda se completa con las demás canciones (la canción inicial no vuelve enseguida). A partir de la ronda siguiente, la canción inicial se repite como cualquier otra.
- La música se corta donde termina el vídeo. El principio lleva un **fundido de entrada** y el final un **fundido de salida**, cada uno con su propia duración en segundos (por omisión, fundido de entrada 0 s · fundido de salida 3 s). Los intervalos de fundido se muestran más oscuros en la pista de música de la línea de tiempo.
- Activa **Igualar la sonoridad de cada canción** para medir la sonoridad de cada canción y llevarlas todas a -16 LUFS. La lista muestra cuánto sube o baja cada canción, y los picos fuertes de las canciones que suben se limitan para que no saturen (hasta +15 dB).
- Si la música dura más que el vídeo, el panel de música te indica **qué canción se corta y en qué momento** y qué canciones no se usan (cada canción se marca con «Se corta en …» o «Sin usar»). Si dura menos, te indica cuántas rondas se repite o, con la repetición desactivada, cuántos segundos de silencio quedan al final.
- La pista de música bajo la línea de tiempo muestra hasta dónde llega cada canción y su **forma de onda (sonoridad)**. Una canción que se corta tiene una línea naranja en su extremo derecho. Las formas de onda tardan unos segundos en crearse la primera vez y después se guardan.
- Cuando añades música, **la previsualización también la reproduce**: las canciones colocadas en la pista de música de la línea de tiempo suenan en su sitio, con los mismos fundidos, volumen de la música e igualación de sonoridad por canción que la codificación. Si el sonido original se quita, solo oyes la música; si se conserva, oyes ambos mezclados. Sin música oyes el sonido original. (En la previsualización, los ajustes por encima del 100% se reducen juntos para mantener el mismo equilibrio; la limitación de picos solo está en el resultado codificado.)
- **Escuchar canciones desde la lista de música**: el botón ▶ de cada canción reproduce solo esa canción desde el principio. Solo suena una canción a la vez (al hacer clic en otra se detiene la primera), y un nuevo clic (■) la detiene. El botón está desactivado en las canciones cuyo archivo falta.
  - **Barra de progreso**: bajo la canción que suena ves toda su forma de onda, la parte ya reproducida y el tiempo (`0:14 / 2:30`). Haz clic en la barra para saltar a ese punto.
  - **Escuchar el corte**: la canción que se corta cuando termina el vídeo tiene un botón «Escuchar el corte en 0:30». Reproduce desde 10 segundos antes del corte (o desde el inicio del fundido de salida si es más largo), con el mismo fundido que la codificación, y se detiene en el corte. La barra marca el corte con una línea naranja y oscurece lo que viene después. Así puedes comprobar enseguida que la última canción no termina de forma brusca.
  - **Sonoridad igualada**: con «Igualar la sonoridad de cada canción» activado, cada canción suena a su nivel igualado. Un reproductor no puede pasar del 100%, así que si alguna canción necesita subir, todas las canciones bajan en la misma proporción y las diferencias entre ellas se mantienen como en la codificación.
  - **Independiente de la previsualización**: escuchar en la lista pausa la previsualización principal, y reproducir la previsualización detiene la lista, así que nunca se solapan.

![Escuchar una canción en la lista de música](docs/images/music-listen.jpg)

> Escuchando dónde se corta la canción 2: el botón Detener y la barra de progreso con la forma de onda (línea blanca = posición 4:02, línea naranja = 4:09, donde la corta el final del vídeo, atenuado a partir de ahí)

### 3. Color: corrección automática analizada por clip

![Comparación de estilos de color](docs/images/color-compare.jpg)

> Una escena de conducción con cielo azul comparada entre el original y los 6 estilos, renderizada con exactamente los mismos filtros que la codificación. «Sugerido» eligió Día despejado para este archivo. Como la salida es «Uno por clip», puedes elegir a qué se aplica (solo este archivo / todo)

- Al añadir un archivo, Dadumi mide el rango de brillo, el brillo medio y la saturación en varios puntos y crea una **corrección fija** (contraste, brillo, saturación) para ese archivo. No parpadea de una escena a otra y tiene límites para evitar la sobrecorrección. **Un clip compuesto usa una única corrección que pondera las mediciones de sus archivos según cuánto se usa cada uno.**
- **6 estilos**: Sugerido (automático) · Natural · Estándar · Intenso · Día despejado · Noche. «Sugerido» elige Noche para los clips oscuros (no sube el brillo, lo que reduce el ruido), Día despejado cuando se ve claramente cielo azul en la parte superior de la imagen y Estándar para el resto.
- **Día despejado**: sube la saturación de los azules y los celestes y oscurece ligeramente, lo que hace el cielo profundo e intenso y los demás colores un poco más vivos. Solo procesa los planos de crominancia, así que es casi tan rápido como Estándar.
- **Ventana Comparar estilos de color**: renderiza el fotograma actual en cada estilo con los mismos filtros que el codificador y los muestra uno al lado de otro. Con «Uno por clip» eliges a qué se aplica: solo este archivo (compuesto) / los clips de los fragmentos seleccionados / todo. Con «Unir en uno» se aplica a todo (el ajuste del proyecto).
- **Estilos por clip**: cuando la salida es «Uno por clip», puedes asignar un estilo a cada clip (archivo o compuesto) en la lista de la izquierda o usar la sugerencia. Con «Unir en uno» se usa un solo estilo para que el aspecto del resultado no se mezcle, y por clip solo puedes elegir «Sin corrección» (los estilos asignados antes por clip se muestran en la lista y se pueden borrar).
- También se admiten la intensidad (0–100%), «Previsualizar corrección» en el reproductor y LUT 3D externas (`.cube`).

### 4. Codificación: aceleración por hardware y calidad automática

![Cola de codificación](docs/images/queue.jpg)

> Tres tareas añadidas con «Uno por clip»: cada tarea muestra su origen (proyecto · Uno por clip n/3 · clip), el progreso, el tiempo restante, el tamaño estimado, si se divide para codificar en paralelo y el resultado de la calidad automática (VMAF 93.9, objetivo alcanzado)

- **Por omisión, la salida tiene la misma resolución y frecuencia de fotogramas que el original** (las frecuencias fraccionarias como 60000/1001 se mantienen tal cual). Si hace falta, puedes cambiar a 4K, 1080p, 720p u otra frecuencia de fotogramas.
- **Calidad automática (por omisión)**: usa el codificador HEVC (10 bits) por hardware de Apple Silicon. Cuando empieza una tarea, Dadumi codifica de prueba algunas partes del vídeo y busca los ajustes que alcanzan la calidad objetivo con la **puntuación de calidad VMAF**. Niveles de calidad: Equilibrada (VMAF 93, límite medio de 60 Mbps) / Alta calidad (VMAF 96, límite de 90 Mbps).
- Otros modos: **Velocidad de bits fija** (H.265/H.264, hardware/software) y **Software en 2 pasadas (x265)**.
- **Cola de codificación**: acumula varias tareas y se procesan por turnos **en cuanto pulsas «Iniciar codificación»** (añadir una tarea no la inicia, y la cola se vuelve a detener cuando todo ha terminado). Cuando hay tareas esperando a empezar, la pestaña muestra «N en espera». Progreso, tiempo restante, tamaño estimado del archivo, pausa, cancelación, una notificación al terminar, Mostrar en el Finder. La cola se restaura al volver a abrir la app.
- **Aceleración por hardware**: la decodificación del original también se hace por hardware (VideoToolbox), y el codificador por hardware funciona en su modo de prioridad a la velocidad (medido en un M4 Max con 4K60: 1.85× → 2.33×, VMAF -0.2).
- **Omitir el escalado innecesario**: al añadir un archivo se leen su rango de color (limited/full), la relación de aspecto de píxel y la rotación. Si un clip ya tiene el tamaño de salida y se confirma que es de rango limitado, con píxeles cuadrados y sin rotación, se codifica sin scale/pad. Si algún valor es desconocido (archivos de proyecto antiguos incluidos), se ejecuta la cadena completa como antes. La imagen es la misma (los 300 fotogramas coincidieron en una salida de 10 bits con rango limitado); los originales de cámara son de rango completo, así que no se aplica a ellos.
- **Sigue codificando mientras no estás**: el Mac no entra en reposo mientras codifica (la pantalla puede apagarse), y la cola pasa a la siguiente tarea incluso con la pantalla apagada.
- **Elección automática de velocidad**: durante la comprobación del sistema, Dadumi mide el rendimiento del decodificador y del codificador por hardware de este Mac (unos 20 s) y lo guarda como perfil del dispositivo. Al añadir una tarea, el perfil y un breve examen del original (unos 2 s) deciden en cuántas partes (1–3) se divide la línea de tiempo para codificar en paralelo, y la velocidad real de las tareas terminadas se recuerda para la próxima vez. En las tareas de 5 minutos o más, Dadumi mide la velocidad de la codificación dividida con el original real en lugar de estimarla (unos 8 s). Los métodos con la misma calidad se usan automáticamente cuando son al menos un 15% más rápidos; los métodos que cambian el resultado (calidad automática → velocidad de bits fija) se ofrecen en un cuadro de diálogo cuando son notablemente más rápidos.
- **Regla de nombres de archivo**: `{name}`, `{project}`, `{file}`, `{date}` (fecha de grabación a partir de un nombre de archivo como `VID_20261004_…`), `{today}`. Si el nombre ya existe, se añade `_2`, `_3`…
- Dadumi examina el chip, los núcleos, la memoria y los codificadores disponibles de este Mac y aplica automáticamente los **ajustes recomendados**.

![Cuadro de diálogo de elección de velocidad](docs/images/speed-plan.jpg)

> Al añadir a la cola, se muestra el tiempo estimado de cada método a partir de mediciones en este Mac. El método más rápido con la misma calidad es el predeterminado, y los métodos que cambian el resultado aparecen marcados

### 5. Proyectos y protecciones

- **Archivos de proyecto (`.dadumi`)**: guarda el estado de la edición, la música y los ajustes de salida, y vuelve a abrirlos. Lista de proyectos recientes. Los archivos `.minicut` del nombre anterior (MiniCut) se siguen abriendo.
- **Guardado automático**: aunque no guardes, se conserva el último estado de la edición, así que puedes continuar al volver a abrir la app.
- **Originales que faltan**: si un archivo original ya no está porque se desconectó una unidad externa o se movió el archivo, se marca y «Volver a enlazar…» te permite indicar su nueva ubicación. Un archivo que macOS ha bloqueado no se muestra como ausente; al abrirlo se te indica dónde permitir el acceso.
- **Comprobación de archivos de proyecto**: al abrir un archivo de proyecto se comprueban las rutas de los originales (solo rutas absolutas), las frecuencias de fotogramas y los ajustes de salida, de modo que un archivo de proyecto que te haya pasado otra persona no pueda colar otros comandos en el procesamiento de vídeo (ffmpeg).
- **Preajustes**: guarda los ajustes de salida y la lista de música con un nombre.
- **Protección del archivo de salida**: mientras codifica, Dadumi escribe en un archivo temporal (`.part`) y solo le pone el nombre definitivo si todo sale bien. Aunque se fuerce la salida de la app, se limpian los procesos de ffmpeg y los archivos temporales que queden. Salir mientras se codifica pide confirmación.

### 6. Comprobación del sistema

![Comprobación del sistema](docs/images/self-check.jpg)

> La compilación publicada (v0.1.1, ffmpeg 9.0.2 LGPL). Los codificadores por software (x265 · x264) no están incluidos, así que solo se oculta ese método, y las notificaciones de finalización aparecen como «según los ajustes de macOS»

En el primer inicio (y en cualquier momento desde Ayuda > Comprobación del sistema…), la app prueba de verdad los componentes que usa: la ejecución de ffmpeg y ffprobe, codificaciones de prueba H.265/H.264 por hardware, el análisis de calidad (VMAF), la escritura en la carpeta de salida y el espacio libre, y el rendimiento de codificación (rendimiento del decodificador y del codificador por hardware). Los métodos de codificación que no se pueden usar en este Mac se bloquean en las opciones, y los ajustes recomendados se adaptan en consecuencia.

- **Carpeta de salida**: si la carpeta de salida está en una unidad externa o un NAS, o en la carpeta Documentos, Escritorio o Descargas, la comprobación automática al abrir la app no la toca, para que no aparezca ningún aviso de permisos nada más abrirla. Esas carpetas se comprueban al volver a ejecutar la comprobación o al añadir a la cola. Si la unidad no está conectada, se indica «La unidad no está conectada».
- **Notificaciones de finalización**: se activan y desactivan en Ajustes del Sistema > Notificaciones > Dadumi de macOS. La app no puede saber si están activadas, así que te indica dónde está.

### 7. Permisos de macOS

- **El único permiso necesario es el acceso a archivos y carpetas**: las carpetas Escritorio, Documentos y Descargas, las tarjetas SD y las unidades externas (volúmenes extraíbles) y los NAS (volúmenes de red). Dadumi no usa los permisos de Acceso total al disco, Fotos, cámara, micrófono, grabación de pantalla ni red local.
- **Avisos que explican el motivo**: cuando macOS pide acceso, muestra para qué lo necesita Dadumi (para abrir los vídeos y la música que añades y para guardar los resultados en la carpeta de salida que elijas), en 16 idiomas.
- **Soluciónalo al momento**: cuando algo falla porque se bloqueó el acceso, el banner de error, la cola de codificación y la comprobación del sistema indican dónde permitirlo, con un botón **«Abrir Ajustes»** que abre Ajustes del Sistema > Privacidad y seguridad > Archivos y carpetas.
- **Se conservan con las actualizaciones**: todas las versiones se firman con el mismo Developer ID, así que al instalar una versión nueva sobre la anterior se mantienen los permisos que concediste.

---

## Idioma

La interfaz está disponible en 16 idiomas: 한국어 (predeterminado) · English · 日本語 · 简体中文 · 繁體中文 · Español · Français · Deutsch · Português (Brasil) · Italiano · Русский · Polski · Nederlands · Tiếng Việt · ไทย · Bahasa Indonesia.

- Al principio, Dadumi sigue el **idioma de macOS** (el primer idioma en Ajustes del Sistema > General > Idioma y región). Si ese idioma no está disponible, usa el inglés.
- Para cambiarlo, elige un idioma en el **menú de idioma de la barra superior** o en **Visualización > Idioma (Language)** en la barra de menús. Cambia al instante (también los menús de la app) y se recuerda para la próxima vez. Elige **Automático (idioma del sistema)** para volver a seguir el idioma de macOS.
- Las partes que dibuja el propio macOS, como los botones de los paneles Abrir y Guardar, siguen el idioma de macOS. Los motivos que se muestran en los avisos de acceso a carpetas y unidades de macOS también están incluidos en los 16 idiomas, así que aparecen en el idioma de macOS.
- Las notas y los mensajes de error de las tareas que ya estaban en la cola se quedan en el idioma en que se crearon.
- Las traducciones están en `app/src/locales/<language>/*.json`; el coreano (`ko`) es el original. Las traducciones distintas del coreano aún no las han revisado hablantes nativos. Si cambias algún texto, todos los idiomas deben tener las mismas claves; la prueba del catálogo en `npx vitest run` detecta las claves y los marcadores de posición que falten.

---

## Atajos de teclado

| Tecla | Acción |
|---|---|
| `Space` | Reproducir / Pausa (también los botones ⏮ ▶ ⏭ bajo la previsualización) |
| Pulsar y arrastrar a izquierda/derecha en la línea de tiempo | Mover el cursor de reproducción (en cualquier punto de la regla de tiempo o de las pistas de vídeo o música). Se ajusta a los límites, al inicio, al final y a las marcas I/O |
| Arrastrar con `⌥` / con `⌘` | Movimiento preciso a 1/10 de velocidad / sin ajuste |
| Deslizar dos dedos a izquierda/derecha en el trackpad | Mover poco a poco el cursor de reproducción (con `⌥`: más preciso) |
| Pasar el puntero sobre la línea de tiempo | Ver la escena (miniatura) y el tiempo de ese punto |
| `←` / `→` | Avanzar o retroceder un fotograma (según los fps del original; con `Shift`: 5 segundos) |
| `Home` / `End` | Ir al inicio / al final |
| `B` | Dividir en el cursor de reproducción |
| `Delete` | Eliminar los fragmentos seleccionados (lo siguiente se desplaza) |
| `I` / `O` | Inicio / fin del intervalo |
| `Esc` | Anular selección |
| `⌘Z` / `⇧⌘Z` | Deshacer / Rehacer |
| `⌘N` / `⌘O` / `⌘S` / `⇧⌘S` | Proyecto nuevo / Abrir / Guardar / Guardar como |
| `⇧⌘I` / `⇧⌘M` | Añadir vídeo / Añadir música |
| `⌘E` | Añadir a la cola (según la salida elegida) |
| `⌘/` | Atajos y modo de uso |

Los atajos funcionan también con otra fuente de entrada activa (por ejemplo, una distribución de teclado distinta), porque siguen las teclas físicas.

---

## Flujo de trabajo

1. Pulsa **Añadir archivos** o arrastra archivos de vídeo a la ventana → se unen en orden en la línea de tiempo
2. Corta las partes que sobran con `B` y pulsa `Delete` (o marca un intervalo con `I`/`O` y córtalo)
3. Con varios clips, elige la **salida**: Unir en uno (un vídeo) / Uno por clip (un vídeo por clip)
4. **Añadir música** → llena automáticamente la duración del vídeo y se corta al final (aleatorio o con canción inicial, si quieres)
5. Revisa el estilo de color: elige uno en **Comparar estilos de color…** y aplícalo a todo (con Uno por clip, también puedes asignarlo por clip)
6. **Añadir a la cola** (`⌘E`) → pulsa **Iniciar codificación** en la cola de codificación, sigue el progreso y recibe una notificación al terminar

Formatos admitidos: vídeo `mp4 mov m4v mkv avi mts m2ts`, música `mp3 wav m4a aac flac ogg aif aiff`.

---

## Requisitos

- **Mac con Apple Silicon** (arm64)
- **macOS 13 (Ventura) o posterior**: para las compilaciones que incluyen el ffmpeg LGPL para distribución ([docs/runtime-deps.md](docs/runtime-deps.md)). Una compilación de desarrollo local (que copia el ffmpeg de Homebrew) solo funciona en la versión de macOS del Mac en el que se compiló o posterior.
- No hay que instalar nada más. ffmpeg y ffprobe vienen incluidos en la app.

## Instalación y primer inicio

1. Descarga `Dadumi_<version>_aarch64.dmg` desde [Releases](https://github.com/pathcosmos/dadumi/releases), ábrelo y arrastra Dadumi a `Applications` (Aplicaciones). La app está firmada con Developer ID y notarizada por Apple, así que el primer inicio solo pide una vez confirmar que se trata de una app descargada de internet.
2. En el primer inicio se abre la comprobación del sistema, que mide la velocidad de codificación por hardware durante unos 20 segundos (solo escribe en la carpeta temporal).
3. **Permite el acceso a archivos y carpetas**: macOS pregunta la primera vez que Dadumi abre la carpeta Escritorio, Documentos o Descargas, una tarjeta SD o una unidad externa (volumen extraíble), o un NAS (volumen de red). Pulsa Permitir. Las actualizaciones conservan estos permisos.
   - Si pulsaste No permitir, actívalo en **Ajustes del Sistema > Privacidad y seguridad > Archivos y carpetas > Dadumi**. Cuando algo falla porque se bloqueó el acceso, aparece un botón «Abrir Ajustes» junto al error.
   - Dadumi no usa Acceso total al disco, Fotos, cámara, micrófono ni grabación de pantalla.
   - Inicia la primera tarea desde una tarjeta SD o un NAS con la pantalla desbloqueada; con la pantalla bloqueada nadie puede responder al aviso de permisos.
4. Las **notificaciones de finalización** se activan y desactivan en Ajustes del Sistema > Notificaciones > Dadumi de macOS.
5. **Actualizaciones**: cuando sale una versión nueva, Dadumi muestra un aviso arriba, en el centro de la ventana, al abrirse. Las actualizaciones se instalan desde el menú: en **Actualización > Buscar actualizaciones…** (o **Actualización > Instalar Dadumi 0.x…** cuando ya se encontró una versión nueva), pulsa **Actualizar ahora** y la descarga, se reemplaza y se reinicia (lo que estás editando y la cola se conservan). Nunca descarga ni instala nada por su cuenta, y si estás codificando podrás actualizar cuando termine. Las versiones 0.1.2 y anteriores no tienen esta función, así que reemplázalas una vez con el dmg.

## Compilación

Herramientas de desarrollo: Node.js + pnpm, Rust, Python 3. Una compilación de desarrollo local también necesita el `ffmpeg` de Homebrew.

```bash
cd app
pnpm install
```

```bash
pnpm build:app
```

`build:app` copia el ffmpeg de Homebrew y las bibliotecas que necesita en `src-tauri/resources` con `scripts/bundle-ffmpeg.py` y después compila la app (desarrollo local, GPL). Resultado: `app/src-tauri/target/release/bundle/macos/Dadumi.app`.

**Firma fija (recomendada)**: una compilación sin certificado recibe una firma ad hoc, así que macOS puede tratar cada compilación como una app distinta.
Si tu llavero tiene un certificado de firma de código, pasa su SHA-1 (o su nombre) en `APPLE_SIGNING_IDENTITY` al compilar.
La app (`tauri build`) y el ffmpeg y las bibliotecas incluidos (`bundle-ffmpeg.py`) se firman con el mismo certificado, y el requisito designado de la app
pasa a ser «ID del paquete + nombre del certificado», de modo que una app recompilada se reconoce como la misma app.

1. Crea un certificado (una sola vez): en Xcode > Settings > Accounts, inicia sesión con tu Apple ID → elige el equipo → Manage Certificates… → + → Apple Development. Sirve un Apple ID gratuito.
2. Busca el SHA-1: el valor de 40 caracteres de la línea `Apple Development: <name> (<ID>)` en la salida del comando de abajo. Si dos certificados comparten nombre, usa el SHA-1 en lugar del nombre.

```bash
security find-identity -v -p codesigning
```

```bash
APPLE_SIGNING_IDENTITY=<SHA-1> pnpm build:app
```

Las compilaciones de distribución funcionan igual (`APPLE_SIGNING_IDENTITY=<SHA-1> pnpm build:release`).
Un certificado Apple Development sirve para desarrollar en tu propio Mac. Para distribuir a otras personas necesitas un certificado Developer ID y la notarización ([docs/distribution.md](docs/distribution.md)).
Comprobación: `codesign -dvv app/src-tauri/target/release/bundle/macos/Dadumi.app` debería mostrar `Authority=Apple Development: …` y un `TeamIdentifier`.

**Compilación de distribución (macOS 13 o posterior, ffmpeg LGPL)**: compila la app y el dmg para una versión de GitHub con un solo comando.

```bash
pnpm build:release
```

Qué hace `scripts/build-release.py`:
- Descarga el ffmpeg LGPL de la versión [ffmpeg-9.0.2-1](https://github.com/pathcosmos/dadumi/releases/tag/ffmpeg-9.0.2-1), lo verifica con su `.sha256` y lo añade. El archivo procede del flujo de trabajo «Build ffmpeg» de GitHub Actions (o de `scripts/build-ffmpeg.sh`). Para usar un archivo que ya tengas, pasa `--prebuilt <tar.gz>`.
- Compila la app y el dmg en `app/src-tauri/target/dist/release/bundle/`, separados de las compilaciones de desarrollo. No sobrescribe una compilación de desarrollo en ejecución y, al terminar, vuelve a dejar en su sitio el ffmpeg de desarrollo (`src-tauri/resources`).
- Comprueba que la firma del paquete está intacta, que ffmpeg es LGPL y solo usa bibliotecas del sistema, que la versión mínima de macOS es la 13 y que se incluyen las licencias. Si alguna comprobación falla, enumera los problemas y termina con un error.

Sin certificado, todo el paquete recibe una firma ad hoc (`signingIdentity: "-"` en `tauri.conf.json`). Como no está notarizado, quienes lo descarguen deben pulsar una vez **Ajustes del Sistema > Privacidad y seguridad > Abrir igualmente**.

**Firma con Developer ID y notarización (tras unirse al Apple Developer Program, recomendado)**: crea un dmg que se abre sin advertencias.

1. Certificado (una sola vez): Xcode > Settings > Accounts > selecciona el equipo > Manage Certificates… > + > **Developer ID Application**. Solo el Account Holder puede crearlo.
2. Cuenta de notarización (una sola vez): crea una contraseña específica de app en appleid.apple.com > Sign-In and Security > App-Specific Passwords y guárdala en el llavero (te pide la contraseña). Tu Team ID está en developer.apple.com > Account > Membership.

```bash
xcrun notarytool store-credentials dadumi --apple-id <Apple ID> --team-id <Team ID>
```

3. Compila pasando el SHA-1 del certificado `Developer ID Application: …`:

```bash
APPLE_SIGNING_IDENTITY=<SHA-1> pnpm build:release
```

La app y el ffmpeg incluido se firman con el entorno de ejecución reforzado (hardened runtime) y una marca de tiempo segura (ambos necesarios para la notarización), y el perfil de notarización se comprueba antes de empezar a compilar. Si las comprobaciones se superan, el dmg se firma, se envía a notarizar (normalmente unos minutos), se grapa (staple) y se comprueba con Gatekeeper como «Notarized Developer ID». Si Apple lo rechaza, el script muestra el registro de Apple y termina. Usa `--notary-profile` para otro nombre de perfil o `--no-notarize` para probar solo la firma.
No distribuyas una app compilada con `pnpm build:app` (desarrollo local, GPL).

**Archivos de actualización automática**: al notarizar, el script también crea `Dadumi_<versión>_aarch64.app.tar.gz`, `.sig` y `latest.json` en `release/bundle/updater/` (la app se notariza y se grapa por separado, y luego se empaqueta y se firma). Las copias instaladas leen `latest.json` de la última versión publicada en GitHub, así que sube estos tres archivos a la versión junto con el dmg. La clave de firma de actualizaciones es independiente de los certificados de Apple: créala una vez (abajo) y pon el contenido del archivo `.pub` en `plugins.updater.pubkey` de `tauri.conf.json`. **Si pierdes la clave, ya no podrás enviar actualizaciones a las copias instaladas**, así que haz una copia de seguridad. Ruta de la clave: `--updater-key`; contraseña: `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` o el elemento de llavero `dadumi-updater`; para no crear estos archivos: `--no-updater` ([docs/distribution.md](docs/distribution.md), sección 10, en coreano).

```bash
pnpm tauri signer generate -w ~/.tauri/dadumi-updater.key
```

La compilación LGPL no tiene x264 ni x265, así que el modo «Software en 2 pasadas» se oculta. El modo predeterminado (calidad automática HEVC por hardware) no se ve afectado.

Ejecutar en modo de desarrollo:

```bash
pnpm tauri dev
```

## Pruebas

```bash
cd app && npx vitest run
```

```bash
cd app/src-tauri && cargo test
```

Las pruebas que codifican vídeo real (`src/core/e2e*.test.ts`) solo se ejecutan si indicas la ruta de un vídeo de muestra en una variable de entorno.

## Estructura

```
app/
  src/core/         lógica principal: edición, distribución de la música, corrección de color, creación de comandos, cola, ajuste de calidad (con pruebas)
  src/components/   componentes de la interfaz (editor de línea de tiempo, ajustes de salida, cola, comparación de color, comprobación del sistema)
  src/i18n/         configuración de i18next, selección de idioma y la prueba del catálogo
  src/locales/      textos de la interfaz por idioma (ko = original; native.json lo usa la parte de Rust)
  src-tauri/        backend en Rust (ejecución de ffmpeg y progreso, archivos, menús, gestión de la salida)
  scripts/          scripts para incluir ffmpeg
docs/               planes de diseño y de mejora, comprobaciones de distribución y publicación, dependencias en tiempo de ejecución (en coreano)
```

Hecho con [Tauri 2](https://tauri.app) (Rust) + React + TypeScript + Vite e [i18next](https://www.i18next.com); procesamiento de vídeo con [FFmpeg](https://ffmpeg.org).

## Documentos (en coreano)

- [docs/agents.en.md](docs/agents.en.md) (en inglés) — usar Dadumi desde agentes de IA (Claude, Codex, …): conectar el servidor MCP, pasar archivos con `open`, el formato del archivo de proyecto (.dadumi) y su [esquema JSON](docs/dadumi-project.schema.json)
- [docs/dev-setup.md](docs/dev-setup.md) — seguir desarrollando en otro Mac: herramientas, compilación, pruebas, modos de medición y de prueba
- [docs/encode-optimization-plan.md](docs/encode-optimization-plan.md) — mediciones y resultados del rendimiento de codificación, texto de objetivos para el siguiente trabajo (sección 15)
- [docs/improvement-plan.md](docs/improvement-plan.md) — plan de mejora y resultados
- [docs/distribution.md](docs/distribution.md) — versiones en GitHub y distribución en la App Store
- [docs/runtime-deps.md](docs/runtime-deps.md) — componentes necesarios en tiempo de ejecución y cómo se proporciona ffmpeg
- [docs/publish-check.md](docs/publish-check.md) — comprobaciones antes de hacerlo público, investigación del nombre y de marcas registradas

## Cambios

Funciones visibles para el usuario por fecha (lo más reciente primero). El historial completo está en el [README en coreano](README.md#변경-이력).

### 2026-11-30
- **Guía de permisos en la primera instalación**: cuando macOS pide acceso a una carpeta o unidad, ahora muestra el motivo en 16 idiomas (Info.plist e `InfoPlist.strings`). Cuando se bloquea el acceso, los errores, la cola y la comprobación del sistema indican dónde permitirlo, con un botón «Abrir Ajustes». La comprobación automática al abrir la app ya no toca una carpeta de salida en una unidad externa, un NAS o la carpeta Documentos, así que no aparece ningún aviso nada más abrirla. Los originales bloqueados por macOS ya no se muestran como «falta el original», una carpeta de salida en una unidad desconectada ahora indica «La unidad no está conectada» en lugar de «permiso denegado», y la fila de notificaciones de la comprobación del sistema, que siempre decía «Permitidas», ahora remite a Ajustes del Sistema.
- **Compilaciones de distribución**: `pnpm build:release` compila con el ffmpeg LGPL, comprueba la firma, las licencias y la versión mínima de macOS, y notariza si se le da un certificado Developer ID. Primera versión: [v0.1.0](https://github.com/pathcosmos/dadumi/releases/tag/v0.1.0).
- **Comprobación de archivos de proyecto**: se comprueban la expresión de la frecuencia de fotogramas, los ajustes y las rutas de los originales en los archivos de proyecto, para que un archivo manipulado no pueda añadir filtros de ffmpeg.
- **Escuchar canciones desde la lista de música** ([#8](https://github.com/pathcosmos/dadumi/pull/8)): un botón ▶/■ en cada canción reproduce solo esa canción, una cada vez.
  - Bajo la canción que suena, una barra de progreso con la forma de onda y el tiempo; haz clic en la barra para saltar.
  - La canción que se corta al final del vídeo recibe «Escuchar el corte», que reproduce los 10 segundos anteriores al corte con el mismo fundido de salida que la codificación y se detiene en el corte, marcado con una línea naranja en la barra.
  - Suena a la sonoridad igualada cuando «Igualar la sonoridad de cada canción» está activado (todas las canciones bajan en la misma proporción si alguna pasaría del 100%), y la lista y la previsualización principal se detienen mutuamente para que nunca suenen a la vez.
  - Textos nuevos en los 16 idiomas.
- **Tira de miniaturas** ([#5](https://github.com/pathcosmos/dadumi/pull/5), [#7](https://github.com/pathcosmos/dadumi/pull/7)): los fragmentos de la pista de vídeo muestran imágenes de las escenas, y al pasar el puntero o arrastrar sobre la línea de tiempo se ven la escena y el tiempo de ese punto.
  - Una sola pasada de ffmpeg lee solo los fotogramas clave (decodificación por hardware, prioridad baja) y escribe una imagen cada 2 segundos, en caché por archivo (ruta, tamaño, fecha de modificación). Los conjuntos sin usar durante 60 días y todo lo que pase de 1 GB se eliminan al iniciar.
  - Mientras se crean las imágenes, las que ya están hechas aparecen cada 1.5 segundos. Un original de 30 minutos en una tarjeta SD tarda más de 20 minutos en terminar, y antes no se veía nada hasta que acababa.
  - **Primero las partes usadas**: las imágenes se seguían creando desde el principio del archivo, así que si la línea de tiempo usaba una parte tardía (por ejemplo, el minuto 24), sus imágenes llegaban después de más de 20 minutos y el fragmento era un hueco oscuro hasta entonces. Ahora las partes usadas (5 segundos alrededor de cada fragmento) reciben primero unas 40 imágenes por archivo saltando directamente a esos tiempos (unos 0.6 s cada una), y el relleno en orden se ejecuta cuando todos los archivos han terminado este paso. Con tres originales 4K de 30 minutos en una tarjeta SD, las partes usadas se completaron en 15–25 segundos por archivo, los tres en menos de un minuto (antes: más de 25 minutos por archivo). Que los dos pasos lean a la vez el mismo original ralentiza ambos en una tarjeta SD, así que se ejecutan uno detrás de otro.
  - Los puntos que aún no tienen imagen mantienen la barra del color del clip en lugar de un hueco oscuro.
  - Al salir de la app también se detiene el ffmpeg que crea las imágenes.
- **Omitir el escalado innecesario** ([#6](https://github.com/pathcosmos/dadumi/pull/6)): un clip que ya coincide con la salida (tamaño, rango limitado, píxeles cuadrados, sin rotación) se codifica sin scale/pad. Cualquier valor desconocido mantiene la cadena completa; los valores se guardan en los archivos de proyecto (y se vuelven a leer al volver a enlazar un archivo). Las codificaciones de prueba de la comprobación de calidad usan el mismo filtro.
- **Idioma en el primer inicio** ([#7](https://github.com/pathcosmos/dadumi/pull/7)): la primera pantalla y la comprobación del sistema ya no aparecen un instante en coreano; sin una elección guardada, la app se inicia en el idioma de macOS (en inglés si no está disponible).
- **Firma fija en las compilaciones de desarrollo**: con `APPLE_SIGNING_IDENTITY` definida, el ffmpeg, el ffprobe y las bibliotecas incluidos se firman con el mismo certificado que la app, así que macOS considera una recompilación como la misma app (consulta [Compilación](#compilación)).
- **Sin restos en las carpetas de salida de un NAS**: la comprobación de escritura de la carpeta de salida ya no deja archivos `._.dadumi-check-…` en los volúmenes SMB.

### 2026-11-29
- **Arrastrar el cursor de reproducción**: en los movimientos grandes se muestra primero el fotograma clave más cercano para que incluso los originales 4K respondan al instante, y al detenerse o soltar se coloca en el fotograma exacto. Se ajusta a los límites, al inicio, al final y a las marcas I/O (`⌘`: sin ajuste), `⌥` da un movimiento preciso a 1/10 de velocidad y un deslizamiento en el trackpad lo mueve poco a poco. Cada pulsación de una tecla de flecha avanza un fotograma según los fps del original.
- **Música en la previsualización**: con música añadida, la reproducción usa la música configurada en lugar del sonido original (o mezclada con él si se conserva), en los mismos puntos, con los mismos niveles y fundidos que la codificación.
- **Idiomas**: la interfaz está disponible en 16 idiomas, sigue por omisión el idioma de macOS y se puede cambiar en la barra superior o en Visualización > Idioma (Language).
- **Modo de salida**: cada proyecto elige «Unir en uno / Uno por clip», y «Añadir a la cola» lo respeta.
- **Estilos de color**: los estilos por clip solo se eligen con «Uno por clip». Unir en uno usa un solo estilo, y por clip solo permite «Sin corrección».
- **Origen de las tareas de la cola**: cada tarea muestra de qué proyecto y modo procede y, con Uno por clip, qué clip es.
- **Música en aleatorio**: las canciones se mezclan para que la misma canción nunca suene dos veces seguidas; «Volver a mezclar» crea un orden nuevo. Con Uno por clip, cada vídeo recibe un orden distinto.
- **Canción inicial**: elige la canción que suena justo al principio, en el orden de la lista o en aleatorio.
- **Elección de velocidad en tareas largas**: las tareas de 5 minutos o más miden la velocidad de la codificación dividida con el original real (estimación con un margen de ±5% para una tarea de 30 minutos en un Mac mini M6).
- **Progreso de Añadir a la cola**: tras «Añadir a la cola» (⌘E), la app muestra cada paso hasta que la tarea entra en la cola (pruebas de velocidad, comprobaciones de decodificación/lectura/escritura, espera de la prueba de rendimiento del dispositivo) con el tiempo transcurrido, el progreso y el tiempo restante, y después confirma con «✓ Añadido a la cola». El botón se bloquea mientras se añade, y «Cancelar» detiene una medición al instante.
- **Barra inferior de la pestaña Cola de codificación**: muestra «▶ Iniciar codificación / ⏸ Pausar» y «Borrar terminadas» en lugar de «Añadir a la cola». La cancelación y la eliminación de cada tarea siguen en la lista.

## Licencia y avisos

- El código de Dadumi está bajo la [licencia MIT](LICENSE).
- El FFmpeg incluido con la app se ejecuta como un programa independiente. Las compilaciones de distribución usan ffmpeg **LGPL** e incluyen el texto de la licencia y la información de compilación (`Contents/Resources/licenses/`). El ffmpeg de Homebrew de las compilaciones de desarrollo local es **GPLv3** con x264 y x265, así que no se usa para distribuir.
- Dadumi no está afiliado a Blackmagic Design ni a DaVinci Resolve.

## Nombre

«Dadumi» (다듬이) es una herramienta tradicional coreana para golpear la tela y dejarla lisa, y la palabra viene de «다듬다» (recortar, pulir). La app se llama así por lo que hace: cortar y unir vídeos grabados y pulirlos hasta convertirlos en uno. Su nombre de desarrollo inicial era MiniCut (se cambió porque ya existen apps y proyectos con ese nombre; consulta la sección 6 de [docs/publish-check.md](docs/publish-check.md)).
