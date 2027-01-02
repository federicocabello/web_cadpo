# Web CADPO

Plataforma web para la administración y publicación de campeonatos de sim racing de CADPO. El repositorio contiene el sitio público, una API REST, un panel administrativo y una aplicación de escritorio para importar pilotos y resultados en forma masiva.

[English version](#english)

## Español

### Funcionalidades

- Campeonatos, categorías, calendarios y próximas fechas.
- Próximas fechas del Inicio automáticas: la siguiente fecha de cada campeonato (si todavía no empezó, desde que está su formulario), que pasa a la otra una hora después de empezar. En Administración > Fechas solo se enciende o apaga cada categoría; configuración explícita de transmisión en vivo por formulario de campeonato.
- Calendario mensual en el Inicio con el logo de la categoría, número de fecha, circuito, trazado y lugar de cada carrera; las fechas disputadas quedan marcadas como corridas, también en el calendario de cada campeonato.
- Galería "Mirá nuestros reels" en el Inicio, debajo de la última transmisión: un carrusel con los reels de @cadpotorneos que arranca con el del medio al frente y pasa solo hacia los costados, con botones para seguir a CADPO en Instagram y TikTok. El backend lee cada media hora la página pública de inserción del perfil (`/api/tiktok/reels`), guarda cada reel nuevo con su portada en `tiktok_reels` para que la galería no se limite a los últimos que muestra TikTok, y cada reel se reproduce en el reproductor oficial de TikTok sin salir de la web. TikTok también figura junto a Instagram y Facebook en el encabezado.
- Estado del servidor en el sitio: el acceso a **Tiempos en vivo** del menú aparece solo si alguna categoría con fecha tiene su servidor prendido; adentro se elige por el logo, y solo figuran las que están corriendo (`/api/live-timing/servidores` le pregunta al servidor del enlace de cada campeonato; si varios comparten servidor, manda la categoría que figura en el nombre de la carrera), y en el Inicio el botón **Ingresar al servidor** queda bloqueado como "Servidor en mantenimiento" mientras está apagado. **Repeticiones** muestra la marca NUEVO durante 24 horas cuando se sube una repetición.
- Trazado interactivo en la próxima fecha del Inicio (en Tiempos en vivo solo se ven los sectores y los autos en vivo): un auto recorre el circuito, con sectores reales de cronometraje, curvas, vista desde el auto y, si el campeonato tiene telemetría, la velocidad y la marcha de su mejor vuelta con un auto de esa categoría (según el nombre `cadpo_<categoría>_t<temporada>_<auto>`). Los recorridos se guardan en la base (`circuito_recorridos`) y se cargan desde Administración > Circuitos > Recorrido sin compilar la web: se eligen dos archivos de la variante, `ai/fast_lane.ai` (dibujo) y `data/sections.ini` (curvas y, en el comentario `; SECTORES=`, los cortes de sector). Sin `sections.ini`, las curvas se calculan y los sectores se ajustan a mano. Los archivos se procesan en el navegador y no se suben. Al reemplazar el trazado de un circuito se quita su recorrido anterior. La primera vez, el backend carga los de `backend/src/data/recorridosIniciales.json`. Los circuitos sin recorrido siguen mostrando su imagen.
- Autos en vivo sobre el trazado (Inicio y Tiempos en vivo): el backend escucha la transmisión del Server Manager (`/api/race-control`, requiere Node 22 o superior) con una sola conexión por servidor, solo mientras alguien mira, y la entrega en `/api/live-timing/autos`. Los autos se dibujan sobre el recorrido interactivo o, si no hay, sobre la imagen del trazado comparándola con el mapa del servidor. Solo aparecen si el servidor está en esa misma pista. En Tiempos en vivo, al tocar a un piloto conectado en la tabla se resalta su auto y los demás quedan transparentes. En el Inicio, una columna lista a todos los conectados al servidor (los que están en boxes llevan la marca BOX), con su posición y mejor vuelta de la tabla de Tiempos en vivo; al pasar el mouse o tocar uno se resalta su auto, y quien sube de puesto por mejorar su tiempo se marca con una flecha verde. En la columna, los inscriptos en el campeonato llevan el logo de la marca de su auto.
- Inscripciones, pilotos, autos, marcas y circuitos.
- Resultados, posiciones de campeonato y estadísticas.
- Consulta de tiempos en vivo desde un servidor externo, con una sola fila por piloto (Steam ID), vueltas acumuladas entre distintos modelos de auto y su mejor tiempo. Los registros conectados y guardados del mismo auto no duplican vueltas; el acumulado se utiliza también para la habilitación y la planilla PDF.
- Telemetría en Tiempos en vivo sin instalar nada en la PC del piloto: el agente `telemetry_agent/` corre junto a los servidores de AC, recibe el plugin UDP y sube cada vuelta (posición, velocidad, marcha, RPM, cortes y contactos). El comparador superpone dos vueltas (A: mejor tiempo de la tanda; B: el piloto elegido) con diferencia de tiempo, velocidad, marcha, RPM y aceleración, tiempos por sector, tramos con más diferencia y un mapa del circuito coloreado según quién es más rápido. Distingue las tandas: prácticas juntas, y cada clasificación y carrera por separado (Clasificación Sprint, Sprint, Clasificación Final, Final). Solo se puede ver en PC; en celulares se muestra un aviso.
- Historial de telemetría en Resultados: el botón «Telemetría de la fecha» abre el comparador con las tandas guardadas de esa fecha. Las clasificaciones y carreras quedan tal cual se corrieron, con las vueltas con corte marcadas; las sanciones no las modifican.
- Vueltas estimadas en Tiempos en vivo, calculadas con el mejor tiempo: las obligatorias para habilitarse (unos 40 minutos de pista, destacadas en otro color), el Sprint (unos 8 minutos) y la Final (unos 17). En Administración > Fechas se pueden fijar por fecha, y pasan a figurar como confirmadas (vacío: automático; 0 en Sprint o Final: esa carrera no se muestra).
- Habilitación deportiva configurable por campeonato en Tiempos en vivo: porcentaje que libera el mínimo de vueltas, porcentaje máximo excluyente y cantidad mínima de vueltas para el tramo intermedio.
- CADPO CLUB (se muestra u oculta con un interruptor en Administración > Club, sin borrar los servidores) con hasta tres servidores gratuitos, enlace directo de ingreso por Content Manager y enlace independiente para consultar tanda y pilotos conectados en tiempo real.
- Panel administrativo para gestionar el contenido.
- Carga de imágenes, logos y reglamentos PDF.
- Sección pública **Pinturas** que muestra solo los campeonatos habilitados en Administración > Pinturas (con selector únicamente si hay más de uno), descarga permanente del ZIP de plantillas y entrega múltiple de archivos DDS, PNG, JPG, BMP, ZIP o RAR por piloto inscripto que todavía no esté marcado como listo, con un máximo de 15 archivos y 100 MB por archivo en cada carga. La recepción se abre al configurar una fecha futura y se cierra automáticamente al vencer, con fecha, hora y cuenta regresiva. Mientras está abierta, la próxima fecha de ese campeonato en Inicio muestra el tiempo límite con su cuenta regresiva y lleva a Pinturas. En las últimas 24 horas, el botón PINTURAS del menú muestra el aviso ÚLTIMO DÍA. Las selecciones sucesivas se acumulan sin reemplazarse, la carga bloquea la pantalla mientras procesa, evita nombres duplicados y muestra vistas previas de DDS, PNG, JPG y BMP; en Administración las entregas se descargan agrupadas en un ZIP identificado por número, piloto, marca y modelo. Cada entrega envía un correo a la organización con piloto, campeonato, número, auto y archivos.
- Notas de pista ordenables por circuito, con título e imágenes editables, reutilización selectiva entre variantes y visor emergente en el inicio.
- Importador de escritorio para cargas masivas en MySQL.
- Pantalla automática de mantenimiento cuando la API o la base de datos no están disponibles.
- Proyectos (`/proyectos`) de categorías y circuitos, con **actualizaciones**: desde Administración → Proyectos se le suman a cada uno con mes, año, texto y fotos. El proyecto pasa a ser el más reciente y el menú avisa **NUEVO** durante 10 días. Las de un mes anterior al actual quedan en el historial y no avisan. Se guardan en `proyecto_actualizaciones` (se crea sola) y sus fotos en `proyecto_fotos`.
- Chat público con Ayrton, asistente IA conectado a Cloudflare Workers AI y alimentado mediante consultas de solo lectura sobre campeonatos actuales, anteriores y futuros, días y horarios de sus calendarios, tablas completas, resultados publicados, pilotos, CADPO CLUB, repeticiones, pinturas y proyectos, con acceso bajo demanda a las APIs en vivo.
- Ayrton prioriza siempre los campeonatos en curso y las inscripciones abiertas, distingue resultados en proceso, provisorios o definitivos junto con sus plazos y apelaciones visibles, y consulta los premios cargados por campeonato. Para detalles no estructurados deriva a la sección Campeonatos y a su reglamento oficial, además de ofrecer el contacto directo del administrador para acceder a mods y circuitos.
- Las consultas de Ayrton están limitadas a 300 caracteres; los mensajes redactados principalmente en inglés, las solicitudes peligrosas, los temas ajenos a CADPO/automovilismo y los intentos de alterar sus instrucciones se bloquean localmente, incluso dentro del historial, antes de consumir recursos de Cloudflare AI.
- Ayrton funciona exclusivamente en modo informativo y de solo lectura: no ejecuta ni confirma altas, modificaciones, eliminaciones, publicaciones o cambios solicitados por usuarios, y no incorpora como oficiales datos aportados en el chat.
- Al alcanzar el límite diario, o cuando Cloudflare informa que agotó su asignación real de 10.000 neuronas, el consumo se sincroniza al 100% y el acceso público de Ayrton permanece visible, sin interacciones, con el estado **En entrenamiento · No disponible** hasta el reinicio.
- Los fondos de cada formulario admiten fotos y videos MP4/WebM (hasta 1 GB, subidos por bloques; los MP4 fragmentados se convierten solos antes de subirse). Las fotos rotan cada 4 segundos y un botón de play reproduce como fondo un video al azar desde un punto al azar; si se publican con sonido, en PC solo se escuchan mientras el mouse está encima.
- Aumentos por lugares completados (`registrationPricing.js`): cada formulario puede tener una lista opcional de "al completar X lugares, pasa a costar $ Y" sobre el precio base. Cuentan los pagos confirmados más los inscriptos manuales. Sin aumentos, el precio base vale para todos. El formulario y el Inicio muestran cuántos lugares quedan al precio actual y a cuánto pasa; a cada piloto le queda el precio del momento en que se anotó (`inscriptos.precio_base`), que Administración puede cambiar a mano en Inscriptos, donde se ve separado del adicional por diseño.
- El límite de autos por modelo de cada formulario es opcional: vacío o 0 significa sin tope, hasta completar el límite total de inscriptos. El límite total también admite 0 (sin límite): las inscripciones cierran solo por fecha y la página muestra la cantidad de inscriptos sin el total.
- Cada formulario define el número de auto más alto que puede elegir un piloto (`numero_maximo`, hasta 999). No limita los números de ranking, los de pinturas oficiales ni los que asigna Administración.
- Autos ocupados por formulario: en Autos habilitados, el botón **Ocupar** de cada modelo y **Ocupar marca** de cada marca dejan esos autos visibles en el formulario público como "Ocupado", sin que el piloto los pueda elegir. Desde Inscriptos se pueden seguir asignando a mano. Se guarda dentro de `autos_habilitados` (`bloqueado: true`), sin cambios en la base.
- Archivos privados por campeonato: en Administración > Campeonatos, el botón de la carpeta abre los archivos de cada campeonato (fotos, videos, documentos, de cualquier tipo y tamaño). Se suben en bloques de 8 MB, se guardan en `PRIVATE_UPLOADS_DIR/campeonatos/<id>` (fuera de la carpeta pública) y se registran en la tabla `campeonato_archivos`. Solo el administrador puede verlos, descargarlos (con un enlace temporal de 30 minutos) o eliminarlos.
- Botones del menú configurables: en Administración > Pinturas se muestra u oculta el botón PINTURAS, y en Administración > Wrapped el botón WRAPPED (resaltado y animado). Los ajustes se guardan en `sitio_ajustes` y se leen en `/api/site/settings`. En Administración > Wrapped también se maneja las placas animadas del Inicio que anuncian el Wrapped del año y el histórico (`WrappedBanner.jsx`), cada una con su estilo: se prenden o se apagan, y se editan el texto principal, el secundario y las fechas opcionales de desde y hasta. Si están las dos, se ven una debajo de la otra. Solo se ven si Wrapped está habilitado. En la página, el último Wrapped subido va primero, más grande y con el cartel "Nuevo".
- Wrapped (`/wrapped`): primero se elige el año y ahí arrancan la canción (MP3) y el carrusel de imágenes (1920 x 1080, formato 16:9). Todo se carga en Administración > Wrapped, donde también se le puede poner una fecha de estreno a cada año: hasta ese momento el año se ve bloqueado con una cuenta regresiva (la fecha va en `wrapped_estrenos`) y la web no manda sus imágenes ni su canción. Además está el **Wrapped histórico** (todas las temporadas juntas): se carga aparte en la misma sección (se guarda como año 0, en `media/wrapped/historico`), tiene su propia fecha estimada de estreno y aparece destacado arriba de los años con estilo de archivo. En el teléfono el visor va de borde a borde y tiene pantalla completa, que gira la imagen para verla acostada. Las imágenes y canciones se guardan en `media/wrapped/<año>` y en las tablas `wrapped_imagenes` y `wrapped_canciones`; la página solo muestra contenido mientras la sección está habilitada.
- Opciones del mod por formulario: si el mod lo permite, Administración arma grupos (por ejemplo Trompa o Llantas) con opciones de título, imagen y descripción, que se cargan junto con el grupo, para todos los autos o solo para algunos modelos. Cada piloto elige obligatoriamente una opción de cada grupo que aplique a su auto, y lo elegido se ve con foto en Inscriptos, donde Administración puede cambiarlo.
- Imágenes PNG de la tabla del campeonato con diseños intercambiables: cada categoría elige el suyo en Administración → Categorías, con vista previa (Clásico CADPO en negro y rojo, Ruta en azul y celeste para TC). La columna `diseno_tabla` de `categorias` se crea sola la primera vez.
- Conocimiento técnico interno para que Ayrton responda directamente consultas de puesta a punto en Assetto Corsa sin inventar artículos o manuales publicados. En campeonatos CADPO prioriza la configuración real y parte de que la mayoría de los mods oficiales tienen setup fijo, normalmente limitado a presión de freno, reparto de frenada, relación del diferencial y relaciones de caja. En los formularios estas dos se liberan por separado: la del diferencial es la relación final y la otra, marcha por marcha.
- Las consultas de puesta a punto se responden con los mismos textos de la guía del Taller y terminan con el enlace al tema (`ayrtonSetupGuide.js`). Si se cambia un texto de `frontend/src/data/setupGuide.jsx`, correr `npm run guia:ayrton` en `frontend` para actualizar `backend/src/data/setupGuide.json`.
- Las consultas sobre pilotos y rankings usan el mismo cálculo de la página de Estadísticas (`ayrtonDrivers.js`): victorias, última carrera ganada, poles, podios, títulos y campeonatos. Reconoce nombres sin tilde o con una letra distinta y, si hay varios parecidos, pregunta cuál.
- El menú tiene el botón **Taller** (`/puesta-a-punto`). **Categorías** ya no tiene botón propio: es una pestaña dentro de Campeonatos (`ChampionshipTabs.jsx`) y conserva su dirección `/categorias`.
- En los formularios sin **Diseño oficial**, cada auto puede llevar una imagen general (Formularios → Autos habilitados). Se guarda en `autos.foto` y se reutiliza en los próximos campeonatos de la categoría.
- Taller de puesta a punto (`/puesta-a-punto`): guía propia, fija en el código, con un taller 3D (`frontend/src/workshop3d`, three.js) donde se elige un punto del auto y se lo mueve (solo en PC; en celulares y tabletas sale un aviso). Arriba se elige el campeonato y el auto, y solo se pueden tocar los ajustes que ese campeonato libera; debajo está la guía con texto y dibujos. Los temas están en `frontend/src/data/setupGuide.jsx` y los dibujos en `SetupFigures.jsx`; las fotos de la guía son capturas del taller 3D (`frontend/public/taller3d/guia`). En el 3D, cada ajuste tiene su cámara en `scene.js`, sus piezas didácticas en `extras.js`, sus cuentas en `model.js` y su panel en `panels.jsx`. Los temas que solo se leen, como **Temperatura de gomas**, van en `articulos` de `setupSections.js`: salen en la guía, pero no en el 3D ni en Administración. Al sumar un tema, actualizar también `ayrtonSetupGuide.js`, correr `npm run guia:ayrton` y revisar `seoPages.json`. El inicio lo presenta después de los reels, con un render del taller sin auto como fondo (`frontend/public/taller3d/inicio.webp` e `inicio-celular.webp`).
  - Las piezas de la mecánica se reconocen por cómo empieza su nombre en el modelo: `disco`, `caliper`, `escape` y `motor`. Lo que sigue es libre (`motor-1`, `motor-2`, `disco_lf`). Los discos giran con la rueda y se ponen rojos al frenar, y los calipers quedan quietos, aunque no estén adentro de `WHEEL_*` o `SUSP_*`. Las palabras están en `frontend/src/workshop3d/piezas.js`.
  - Lo que el campeonato permite modificar se mueve en el taller con los valores reales del auto: arranca como viene el mod y usa sus pasos, mínimos y máximos. Lo bloqueado queda con valores de ejemplo. El resultado también es el de ese auto: `auto.js` calcula frenada (con el ABS como lo trae el mod), curva, resortes, amortiguadores, gomas, diferencial, caja y aire con su peso, suspensión, gomas, motor y alerones, y `textos.js` lo explica. Los datos salen del `data` al subir el modelo (`leerSetup.js` los resume adentro del modelo cifrado; `juego.js` hace las cuentas). Los modelos subidos sin esos datos hay que volver a subirlos desde la carpeta del mod.
  - El taller 3D usa archivos ya preparados en `backend/taller3d` (**no están en GitHub**: hay que copiarlos con el backend al publicar): el box (`taller.glb`), las llantas de alinear con sus bases, hilos y medidor (`alineacion.glb`), los reflejos y las texturas de luz. Salen de la escena de Blender del render (`escena_taller.py`, fuera del repositorio), con la luz calculada en Cycles; `baked.js` la aplica. No trae ningún auto: todos se suben desde Administración. Los ajustes se agrupan en secciones desde `setupSections`, en `frontend/src/data/setupSections.js`; la lista tiene que coincidir con `backend/src/utils/setupAdjustments.js`.
  - Se maneja desde **Administración → Taller** (**Taller de la web**, `WorkshopAdmin.jsx`, `/api/workshop`): mostrar u ocultar el Taller (arranca oculto; cerrado, la página muestra una persiana de metal, `WorkshopShutter.jsx`), qué campeonatos por correr aparecen, qué autos de cada uno, el modelo 3D de cada auto y sus texturas de carrocería, vidrios y llantas. Sin texturas, el auto se ve blanco, con llantas negras y vidrios transparentes. Los ajustes liberados se marcan en **Formularios → Ajustes liberados en el mod** (reemplazan al Setup escrito a mano), se guardan en `inscripciones_config.ajustes_liberados` y también se muestran en el Inicio y en la inscripción. `setup_detalle` se completa solo con el mismo dato, para Ayrton.
  - Cada campeonato puede tener un **MP3 del motor** (Administración → Taller). La sección **Motor** está siempre, con un banco de rodillo: el auto se empuja encima, entra la pantalla y dibuja la potencia y el torque de un motor de ejemplo (`rodillo.js`). Si el campeonato tiene MP3, además suena el arranque, igual para todos (`backend/taller3d/arranque.mp3`; si no está, uno generado en `sonido.js`), y después el MP3 en bucle; sale vapor (`vapor.js`) por la punta del escape, que se lee de `flames.ini`. Se apaga al salir de la sección o cambiar de auto. `seamless` mezcla el final del MP3 con el principio para que el bucle no se corte.
  - Por el portón se ve la hora real de Argentina: `exterior.js` calcula la altura del sol en Buenos Aires y pinta día, atardecer, noche con las luces de la pista prendidas o amanecer. La pantalla del fondo muestra un banco de pruebas inventado (`banco.js`).
  - El modelo se carga desde la carpeta del mod, un `.kn5` o un `.fbx` con sus texturas. `importar.js` lo lee en el navegador, reconoce las piezas por los nombres de Assetto Corsa (`WHEEL_LF`, `WHEEL_RF`, `WHEEL_LR` y `WHEEL_RR` son obligatorias), saca la altura de los archivos de `data`, calcula la luz y arma el `.glb`. Antes, `inspeccion.js` revisa el modelo y dice qué está bien, qué conviene revisar y qué falta; con algo en falta no se puede preparar. Se elige si adelante lleva **capot** (se levanta) o **trompa** (se saca entera y queda en el piso, al costado), si atrás se levanta el baúl o la tapa del motor, dónde está el motor y la tracción; viene marcado según los nombres (`CAPOT`, `TROMPA`, `BAUL`, `TAPA`, `MOTOR`) y el `data`, y se guarda dentro del modelo. Con el modelo ya subido, un tilde por auto (`taller_autos.abre_adelante`) decide si en el taller se abre lo de adelante o queda puesto. La cámara del motor se ubica sola para mostrar el motor y la salida del escape. Al servidor sube solo ese archivo, a la carpeta privada (`PRIVATE_UPLOADS_DIR` o `backend/storage`), en `taller/autos/<id>/`. Si el mod trae varios juegos de llantas (`LLANTAS_<nombre>_LF`…), se elige cuál se ve; suben todos, y después se cambian desde cada auto (**Llantas que se ven**) sin volver a cargar el modelo. El público recibe solo el juego elegido: `modelRims.js` arma ese archivo (`taller_autos.modelo_visible`). Los modelos subidos antes de que existiera esta opción traen un solo juego y hay que reemplazarlos una vez. Los acrílicos y todo lo que el mod trae transparente quedan transparentes. El capot y el baúl abiertos llevan una varilla que los sostiene (`createProp` en `car.js`). **Reemplazar el modelo** cambia el auto entero: al guardar borra el modelo anterior y sus texturas. **Modelos subidos** lista todo lo que ocupa lugar en el servidor (también de campeonatos terminados y archivos sueltos) y permite eliminarlo. De la carpeta se leen solo el modelo y los `.ini` del data (`archivos.js`); a la web sube un único archivo, comprimido con gzip.
  - Al cargar un modelo se pregunta pieza por pieza (capot o trompa, baúl o tapa del motor, llantas, gomas, carrocería y vidrios) si lo reconocido por el nombre es correcto, y se corrige tocando el auto en 3D (`WorkshopPieces.jsx`, `selector.js`). Sin confirmar todas no se puede preparar. Los nombres clave están en `inspeccion.js` e `importar.js`.
  - Los modelos y las texturas nunca salen por una dirección pública: `workshopVault.js` acuerda una clave por visita y los manda cifrados (solo a la web, con topes por conexión) y `boveda.js` los abre en memoria. No hay que volver a ponerlos en `frontend/public` ni pedirlos por URL. Frena las descargas, pero ningún sitio puede impedir del todo que alguien muy técnico capture lo que su placa de video dibuja.
- Editor de físicas (**Administración → Taller → Físicas de un auto**, `frontend/src/fisicas`): abre la carpeta de un auto de Assetto Corsa, su `data.acd` o un ZIP, deja cambiar motor, caja, suspensión, gomas, frenos, aerodinámica, peso, electrónica, setup y cualquier otro valor, compara el antes y el después (en Caja, las relaciones y el final se sacan arrastrando el gráfico, de a un punto o toda la fila junta, contra la caja original u otra fijada para comparar), y descarga el `data.acd` o un ZIP con la carpeta `data`. En Setup se elige qué ajustes ve el piloto en el juego y cuáles quedan fijos, con su valor y su rango (`ajustes.js`); ordenados en las pestañas del setup del juego, con la unidad de cada uno y una vista de lo que lee el piloto; también si se muestran medidas reales o clics, y se adaptan los setups ya guardados. Todo pasa en el navegador, no se sube nada. Si el auto tiene listas `.rto` o juegos de relaciones, agrega ahí las relaciones nuevas (si no están en la lista, el juego usa la primera). En la caja se agregan o sacan marchas y se arma la lista de finales para elegir en el setup; en el motor se ve y se ajusta cuándo se daña y cuánto aguanta (vida de 1000 puntos, `rotura.js`). Reemplaza a las calculadoras anteriores.
- Prueba de manejo (`/prueba-de-manejo`), en desarrollo: solo existe con el servidor local (`import.meta.env.DEV`), no entra en la web compilada. Permite manejar en La Plata (o en un circuito de prueba inventado) con las físicas leídas de la carpeta de un mod (`data` o `data.acd`), con teclado, joystick o volante. En `frontend/src/manejo`: `acData.js` lee los archivos, `fisica.js` hace las cuentas (una versión reducida, no el motor de Assetto Corsa), `medidas.js` arma la ficha comparativa, `controles.js` los mandos y `escena.js` la cámara, el auto y los choques; `pista.js` arma el trazado y `circuito.js` lo dibuja. Los autos de ejemplo (`ejemplos/*.json`) y las medidas de los circuitos (`pistas/*.json`: eje, anchos, pianos, defensas, edificios y árboles) salen de los mods y no se suben al repositorio.
- Referencia 2026 de categorías argentinas para Ayrton, con siglas, modelos, mecánica, tracción y comportamiento, diferenciando el parque real de los mods históricos o balanceados por CADPO.
- Catálogo contextual de autódromos y circuitos zonales argentinos para Ayrton, incluidos trazados chicos de asfalto y tierra, variantes, estado histórico/actual, usos pasados y futuros confirmados en calendarios de CADPO, más el calendario oficial vigente de Fórmula 1 2026.
- Historial de consultas y respuestas de Ayrton en Cloudflare D1, con aviso por correo mediante el SMTP del sitio.
- Panel mensual de consumo de Ayrton en Administración, con el porcentaje utilizado cada día, solicitudes, tokens de entrada/salida y neuronas calculadas para el modelo activo; al alcanzar el tope local, el chat se oculta por completo y vuelve a habilitarse automáticamente con el reinicio de Cloudflare a las 00:00 UTC.
- El historial de conversaciones de Ayrton se conserva solo como registro y nunca se incorpora a las respuestas.
- SEO por sección pública con títulos, descripciones, palabras relacionadas, URL canónica, Open Graph y datos estructurados; `sitemap.xml` se mantiene con las rutas canónicas y `robots.txt` evita el rastreo de API y videos de apelaciones. Los textos están en `frontend/src/seoPages.json`: `SeoManager` los usa al navegar y el build los copia como `dist/seo-pages.json`, de donde el backend (`backend/src/utils/seoHtml.js`) los pone en el HTML inicial de cada página, para que Google y las vistas previas de WhatsApp vean el título, la descripción y la URL canónica de esa página.

### Gestión deportiva y resultados

El panel de resultados permite importar tandas de Assetto Corsa, trabajar sobre una planilla editable y publicar cada fecha cuando la revisión deportiva está terminada. Entre las funciones principales se incluyen:

- clasificación Sprint, Sprint, clasificación Final y Final administradas por separado;
- sanciones múltiples por piloto, recargos de tiempo o posiciones, DQ, apercibimientos y lastre;
- recálculo de posiciones al aplicar sanciones deportivas, conservando por fila los puntos y lastres que ya fueron ajustados manualmente;
- escalas configurables por campeonato para aplicar automáticamente los puntos y lastres de Sprint y Final durante la carga inicial;
- tabla de lastres con lastre debut y, por fecha, columnas separadas para las sanciones de entrenamientos, de cada clasificación y de cada carrera, más el lastre por resultado de Sprint y Final. La descarga por resultado es automática y nunca deja al piloto en negativo: entre Sprint y Final descarga como mucho los kilos con los que llegó a la fecha, y las sanciones de esa fecha se suman aparte. Las tablas de cada tanda y la de lastres muestran solo lo que se descargó de verdad: sin kilos para bajar, no aparece nada. El cálculo está en `frontend/src/utils/ballast.js` (Resultados y Administración) y copiado en `server_sync/web.js` para el lastre del servidor;
- resultados provisorios automáticos: a las 23:30 del día de la fecha (`backend/src/services/provisionalResults.js`) se buscan en el Server Manager las cuatro tandas de esa noche (clasificación, Sprint, clasificación y Final), descartando archivos casi vacíos, tandas cortadas y reinicios, y se publican con puntos, presentismo y los kilos de lastre por posición de la escala del campeonato (solo con puesto numérico, igual que la carga manual), sin sanciones. El servidor recibe esos kilos recién cuando se confirman los resultados. La web los marca como provisorios hasta que se confirman, y una fecha oculta no suma en las tablas. Si falta una tanda o un piloto no coincide con los inscriptos, no se carga nada, se reintenta durante un día y quedan el botón `Traer del servidor` y la importación manual. En el panel, los recargos en segundos usan los tiempos reales del servidor. Usa `puerto` y `n_server` del campeonato; El que largó y se quedó antes de completar la primera vuelta figura como `(0 V)` si el archivo de la carrera registra un toque suyo; sin ese dato queda `NO LARGÓ` y se corrige a mano.
- resultados visibles u ocultos por fecha, confirmación definitiva, plazo configurable para apelaciones y una nota opcional por tanda que se muestra debajo de su encabezado;
  - apelaciones por tanda y piloto, con motivo, video opcional, gestión de estado pendiente/aprobada/denegada y publicación diferenciada dentro del resultado de la fecha;
- formulario anónimo de denuncias con tandas habilitadas por campeonato desde Administración: clasificación Sprint, Sprint, clasificación Final y Final, anunciado con una barra en el encabezado mientras está abierto;
- exclusión de pilotos por campeonato sin alterar sus resultados históricos, con puntaje general anulado y omisión en las tablas de lastre;
- sanciones en entrenamientos: apartado propio en Resultados de Administración para cargar, editar o borrar, por fecha, la sanción de un piloto en los entrenamientos (tabla `sanciones_entrenamiento`, rutas `/api/results/sanciones-entrenamiento`). Cada sanción puede llevar AP y KG: los AP suman a la escala de apercibimientos del campeonato y los KG al lastre por sanción de esa fecha (tablas de lastres de la web y del panel, y el lastre que `server_sync` pasa al servidor). En Resultados aparece la sección "Sanciones en entrenamientos" solo si esa fecha tiene alguna, con los niveles de apercibimientos que alcanza;
- sanciones de clasificación pendientes por piloto y campeonato, sin asignaciones duplicadas y con una nota opcional por piloto visible en Tiempos en vivo;
- tabla general del campeonato, estadísticas e imágenes exportables de posiciones.

Las correcciones manuales permanecen editables antes del guardado definitivo. Los cambios pendientes se identifican visualmente en la planilla. Al guardar resultados o sanciones aparece un aviso en el centro de la pantalla (`SaveNotice.jsx`): éxito, o el error tal cual lo devolvió el servidor.

### Tecnologías

| Componente | Tecnologías |
| --- | --- |
| Frontend | React 19, React Router, Vite 8, Tailwind CSS, Axios |
| Backend | Node.js, Express 5, MySQL2, Multer, express-validator |
| Importador | Python 3, Tkinter, tksheet, MySQL Connector/Python |
| Base de datos | MySQL y Cloudflare D1 para el historial de Ayrton |

### Estructura del repositorio

```text
web_cadpo/
├── backend/             # API REST, acceso a MySQL y archivos multimedia
│   ├── scripts/         # Migraciones manuales de datos/esquema
│   └── src/
│       ├── config/      # Configuración de base de datos
│       ├── controllers/ # Lógica de los endpoints
│       ├── middleware/  # Errores y carga de archivos
│       ├── routes/      # Rutas de la API
│       └── utils/
├── frontend/            # Aplicación web React
│   ├── public/          # Recursos públicos y multimedia
│   └── src/
│       ├── components/
│       ├── pages/
│       ├── services/    # Cliente HTTP de la API
│       └── utils/
├── importador_cadpo/   # Importador masivo de escritorio
└── telemetry_agent/    # Agente UDP de telemetría para la máquina de los servidores de AC
```

### Requisitos

- Node.js compatible con Vite 8 (se recomienda una versión LTS vigente).
- npm.
- MySQL con el esquema de CADPO ya creado.
- Python 3.10 o posterior, solamente para usar el importador.

> El repositorio no incluye actualmente un volcado completo del esquema MySQL. Para ejecutar todo desde cero se necesita una base compatible con las tablas utilizadas por la API.

### Instalación local

Cloná el repositorio:

```bash
git clone https://github.com/federicocabello/web_cadpo.git
cd web_cadpo
```

Instalá las dependencias del backend y del frontend:

```bash
cd backend
npm install

cd ../frontend
npm install
```

### Configuración del backend

Copiá `backend/.env.example` como `backend/.env` y completá los valores:

```env
PORT=3000
NODE_ENV=development

DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=tu_contraseña
DB_NAME=web_cadpo

FRONTEND_URL=http://localhost:5173
```

Variables adicionales admitidas:

| Variable | Uso | Valor predeterminado |
| --- | --- | --- |
| `PUBLIC_DIR` | Directorio persistente donde se leen y guardan los archivos públicos subidos; en hosting debe quedar fuera de `hbuilds` y `public_html` | `frontend/public` en local |
| `PRIVATE_UPLOADS_DIR` | Directorio privado y persistente para las pinturas entregadas por pilotos | `backend/storage` |
| `LIVE_TIMING_HOST` | Servidor externo de tiempos en vivo | `rh.servegame.com` |
| `VITE_API_TARGET` | Destino del proxy de Vite durante el desarrollo | `http://localhost:3000` |
| `CLOUDFLARE_ACCOUNT_ID` | Identificador de la cuenta que ejecuta Workers AI | Requerido para Ayrton |
| `CLOUDFLARE_AI_API_TOKEN` | Token de API con permiso para ejecutar Workers AI | Requerido para Ayrton |
| `CLOUDFLARE_AI_GATEWAY_ID` | Gateway opcional para observabilidad y controles de Cloudflare | Vacío |
| `CLOUDFLARE_AI_MODEL` | Modelo utilizado por Ayrton | `@cf/meta/llama-3.3-70b-instruct-fp8-fast` |
| `AYRTON_REQUESTS_PER_MINUTE` | Límite de consultas por IP y por minuto | `12` |
| `CLOUDFLARE_D1_DATABASE_ID` | Identificador de la base D1 que conserva las conversaciones | Vacío; el chat sigue funcionando sin historial |
| `CLOUDFLARE_D1_API_TOKEN` | Token con permiso `D1 Edit`; puede omitirse si el token de IA también tiene ese permiso | `CLOUDFLARE_AI_API_TOKEN` |
| `AYRTON_IP_SECRET` | Secreto utilizado para guardar un hash irreversible de la IP | `POLL_IP_SECRET` |
| `AYRTON_EMAIL_NOTIFICATIONS` | Envía un correo por cada respuesta de Ayrton | `true` |
| `AYRTON_ERROR_EMAIL_NOTIFICATIONS` | Envía un correo con la consulta y el error cuando Ayrton no puede responder | `true` |
| `AYRTON_DAILY_NEURON_LIMIT` | Tope diario local de Ayrton, reiniciado a las 00:00 UTC | `10000` |
| `AYRTON_NOTIFY_EMAIL` | Destinatario de las notificaciones de Ayrton | `LIVE_MONITOR_EMAIL` |
| `PAINTINGS_EMAIL_NOTIFICATIONS` | Envía un correo cuando un piloto entrega su pintura | `true` |
| `PAINTINGS_NOTIFY_EMAIL` | Destinatario de los avisos de pinturas | `LIVE_MONITOR_EMAIL` |
| `TELEMETRY_INGEST_TOKEN` | Clave compartida con `telemetry_agent/config.json` para recibir vueltas | Vacío; la ingesta queda deshabilitada |
| `TELEMETRY_RETENTION_DAYS` | Días que se conservan las vueltas de práctica; las 10 mejores de cada piloto, auto y circuito no se borran, y las de clasificación y carrera se guardan siempre | `30` |
| `TIKTOK_ACCOUNT` | Usuario de TikTok cuyos reels se muestran en el Inicio | `cadpotorneos` |
| `META_APP_SECRET` | Clave secreta de la app de Meta "CADPO Mensajes"; valida la firma de cada aviso del webhook | Vacío; el webhook rechaza todo |
| `META_WEBHOOK_VERIFY_TOKEN` | Texto que se escribe también en Meta al configurar el webhook (`/api/meta/webhook`) | Vacío; la verificación falla |
| `META_AUDIOS_KEY` | Clave compartida con la PC de CADPO para leer los audios guardados (`/api/meta/audios`) | Vacío; la lectura queda deshabilitada |
| `META_AUDIOS_RETENTION_DAYS` | Días que se guardan los archivos de audio recibidos | `7` |

**Audios de mensajes directos (Meta).** Meta no deja leer los audios de Instagram desde el historial de conversaciones, solo los manda por webhook. `/api/meta/webhook` recibe los mensajes de Instagram @cadpotorneos y de la página de Facebook, valida la firma con `META_APP_SECRET` y guarda cada audio en `PRIVATE_UPLOADS_DIR/meta_audios` (tabla `meta_audios`, se crea sola). La PC de CADPO los baja con `META_AUDIOS_KEY` desde `/api/meta/audios`, los transcribe en local y los marca como procesados.

**Política de privacidad.** `/privacidad` (`frontend/src/pages/Privacy.jsx`) es la URL que pide Meta para la app "CADPO Mensajes". No tiene enlaces en la web ni entrada en `SeoManager`, así que queda fuera de buscadores; solo se entra escribiendo la dirección. Si la web empieza a juntar datos nuevos, hay que sumarlo ahí.

No subas archivos `.env` ni credenciales al repositorio.

Para preparar D1, creá una base desde **Cloudflare > Storage & Databases > D1**, abrí su consola y ejecutá `backend/scripts/createAyrtonD1.sql`. Después copiá el identificador de la base en `CLOUDFLARE_D1_DATABASE_ID`. El registro en D1 y el correo son tolerantes a fallos: una interrupción de cualquiera de esos servicios no impide que Ayrton responda.

### Ejecución en desarrollo

Abrí dos terminales.

Backend:

```bash
cd backend
npm run dev
```

Frontend:

```bash
cd frontend
npm run dev
```

Servicios locales:

- Web: `http://localhost:5173`
- API: `http://localhost:3000/api`
- Estado de la API: `http://localhost:3000/api/health`

Vite redirige las solicitudes `/api` al backend durante el desarrollo.

### Comandos disponibles

Backend:

```bash
npm start       # Inicia la API
npm run dev     # Inicia la API con recarga mediante nodemon
npm test        # Marcador actual; todavía no hay pruebas automatizadas
```

Frontend:

```bash
npm run dev      # Servidor de desarrollo
npm run dev:produccion  # Código local con datos e imágenes de la web publicada (lo que se guarde ahí es real)
npm run build    # Build de producción en frontend/dist
npm run lint     # Análisis estático con Oxlint
npm run preview  # Previsualiza el build de producción
```

### Importador de escritorio

El importador se encuentra en `importador_cadpo/` y se conecta directamente a MySQL.

```powershell
cd importador_cadpo
py -m pip install -r requirements.txt
py main.py
```

En Windows también se puede iniciar con `iniciar.bat`. La conexión admite estas variables de entorno:

- `CADPO_DB_HOST`
- `CADPO_DB_PORT`
- `CADPO_DB_USER`
- `CADPO_DB_PASSWORD`
- `CADPO_DB_NAME`

### Agente de telemetría

`telemetry_agent/` se instala en la máquina de los servidores de Assetto Corsa (no en Hostinger). Requiere Node.js 18+, el reenvío del plugin UDP activado en el Server Manager y `TELEMETRY_INGEST_TOKEN` en el backend. Si el servidor usa Real Penalty, el agente se encadena desde su sección `[Plugins_Relay]`. También guarda una captura cruda de todo lo que manda el servidor (`capturas/`, 14 días por defecto) que se analiza con `node tools/capture.js`. La guía completa está en `telemetry_agent/README.md`.

`server_sync/` también corre en esa máquina: compara un campeonato de la web con su carrera del Server Manager (lastre, pilotos, autos, skins y circuito), muestra las diferencias y las aplica con confirmación y respaldo. La guía está en `server_sync/README.md`.

### API

La API expone recursos bajo `/api`:

- `/health`
- `/auth`
- `/events`
- `/championships`
- `/registrations`
- `/drivers`
- `/cars`
- `/car-brands`
- `/categories`
- `/circuits`
- `/results`
- `/media`
- `/live-timing`
- `/ayrton`
- `/telemetry`

Las operaciones de administración deben realizarse con precaución: varios endpoints crean, modifican y eliminan registros y archivos.

### Build y despliegue

Generá el frontend de producción:

```bash
cd frontend
npm run build
```

El backend busca recursos estáticos en este orden:

1. `public_html`, si existe (entorno de hosting).
2. `frontend/dist`, para una instalación local o convencional.

Las rutas que no pertenecen a `/api` utilizan `index.html` como fallback de la SPA. En producción configurá `NODE_ENV=production`, las credenciales MySQL, el origen permitido mediante `FRONTEND_URL` y, si corresponde, `PUBLIC_DIR` y `LIVE_TIMING_HOST`.

### Migraciones

`backend/scripts/` contiene migraciones puntuales. Revisalas y hacé una copia de seguridad antes de ejecutarlas:

- `migrateAutoBrands.sql`: normaliza las marcas de autos en una tabla relacionada.
- `migrateCountryCodes.js`: transforma nombres conocidos de países en códigos de dos letras.

Ejemplo para la migración de países, con `backend/.env` configurado:

```bash
cd backend
node scripts/migrateCountryCodes.js
```

### Flujo de trabajo con Git

Antes de comenzar:

```bash
git pull --ff-only origin main
```

Después de verificar los cambios:

```bash
git status
git add <archivos>
git commit -m "descripción del cambio"
git push origin main
```

### Mantenimiento de este README

Actualizá este archivo cuando cambien:

- requisitos o dependencias principales;
- variables de entorno;
- comandos de instalación, pruebas o despliegue;
- estructura del repositorio;
- rutas o funcionalidades principales;
- migraciones necesarias.

Mantené sincronizadas las secciones en español e inglés.

Como criterio del proyecto, documentá solamente cambios funcionales, estructurales o de operación relevantes. Las correcciones visuales menores y ajustes internos no necesitan una entrada individual.

---

## English

Web platform for managing and publishing CADPO sim racing championships. The repository includes the public website, a REST API, an administration panel, and a desktop application for bulk driver and result imports.

### Features

- Championships, categories, calendars, and upcoming events.
- Scheduled upcoming events shared by the Home and Live Timing views so both prioritize the same championship, circuit, and start time.
- Monthly race calendar on the Home page with each race's category logo, round number, circuit, track map and location; finished rounds are marked as raced, also in each championship calendar.
- "Watch our reels" gallery on the Home page, below the latest broadcast: a carousel of the @cadpotorneos reels that starts with the middle one in front and moves to the sides on its own, with buttons to follow CADPO on Instagram and TikTok. Every half hour the backend reads the profile public embed page (`/api/tiktok/reels`) and stores each new reel with its cover in `tiktok_reels`, so the gallery is not limited to the latest ones TikTok shows; reels play in the official TikTok player without leaving the site. TikTok is also listed next to Instagram and Facebook in the header.
- Interactive track on the next-round hero: a car laps the circuit, with real timing sectors, corners, an onboard view and, when the championship has telemetry, the speed and gear of its best lap in a car of that category (from the `cadpo_<category>_t<season>_<car>` folder name). Layouts are stored in the database (`circuito_recorridos`) and loaded from Admin > Circuits > Recorrido with no rebuild: pick two files from the track layout, `ai/fast_lane.ai` (shape) and `data/sections.ini` (corners and, in the `; SECTORES=` comment, the sector splits). Without `sections.ini`, corners are computed and sectors are adjusted by hand. Files are processed in the browser and never uploaded. Replacing a circuit's track image removes its previous layout. On first run the backend seeds them from `backend/src/data/recorridosIniciales.json`. Circuits without data keep their static image.
- Live cars on the track map (home and Live Timing): the backend listens to the Server Manager feed (`/api/race-control`, requires Node 22 or later) with a single connection per server, only while someone is watching, and exposes it at `/api/live-timing/autos`. Cars are drawn over the interactive layout or, without one, over the circuit image by matching it with the server map. They are only shown when the server is running that same track. On the home page, a column lists every driver connected to the server (those in the pits are tagged BOX), with their position and best lap from the Live Timing table; hovering or tapping one highlights their car. Drivers registered in the championship carry their car brand's logo.
- Registrations, drivers, cars, manufacturers, and circuits.
- Results, championship standings, and statistics.
- Live timing retrieved from an external server.
- Live Timing telemetry with nothing installed on drivers' PCs: the `telemetry_agent/` service runs next to the AC servers, receives the UDP plugin feed, and uploads every lap (position, speed, gear, RPM, cuts, and contacts). The comparison view overlays two laps (A: session best; B: the chosen driver) with time delta, speed, gear, RPM and acceleration, sector times, biggest-gap segments and a track map colored by who is faster. Sessions are kept apart: practices merged, and each qualifying and race separately (Sprint Qualifying, Sprint, Final Qualifying, Final). It is desktop-only; phones show a notice instead.
- Telemetry history in Results: the "Telemetría de la fecha" button opens the comparison with the stored sessions of that round. Qualifying and race laps are kept exactly as driven, with cut laps flagged; penalties do not change them.
- CADPO CLUB with up to three free servers, current session status, and live connected-driver counts.
- Administration panel for content management.
- Image, logo, and PDF regulation uploads.
- Public **Paints** section with the newest championship selected by default, permanent template ZIP downloads, and private DDS, PNG or JPG submissions by enrolled drivers. Submissions are enabled per championship, close automatically with a visible countdown (the menu button shows ÚLTIMO DÍA during the last 24 hours), and are managed from Administration.
- Sortable per-circuit track notes with editable titles and images, selective reuse across variants, and a modal viewer on the home page.
- Desktop importer for bulk MySQL operations.
- Automatic maintenance screen when the API or database is unavailable.
- Public Ayrton AI chat connected to Cloudflare Workers AI, with read-only access to current, previous and future championships, calendar weekdays and times, full standings, published results, drivers, CADPO CLUB, replays, paints and projects, plus on-demand access to live APIs.
- automatic provisional results: at 23:30 on race day the backend finds the four sessions of the night in the Server Manager (skipping near-empty files, cut sessions and restarts) and publishes them with points and attendance, without penalties or ballast changes. The site labels them as provisional until confirmed, and hidden rounds do not count in the standings. If a session is missing or a driver does not match the entry list nothing is loaded; it retries for a day and manual import remains available;
- Ayrton always prioritizes championships in progress and open registrations, distinguishing results in progress, provisional or final together with visible appeal windows and appeals.
- Championship form backgrounds accept photos and MP4/WebM videos (up to 1 GB, uploaded in chunks; fragmented MP4 files are converted automatically before uploading). Photos rotate every 4 seconds and a play button plays a random video as the background from a random point; when published with sound, on desktop they are only audible while the mouse is over them.
- Per-model car limits in each form are optional: empty or 0 means unlimited, up to the total entry limit.
- Each form sets the highest car number a driver can pick (`numero_maximo`, up to 999). It does not limit ranking numbers, official livery numbers or those assigned in Administration.
- Internal technical knowledge enabling Ayrton to answer Assetto Corsa setup questions directly without inventing published articles or manuals. For CADPO championships it prioritizes the actual configuration and assumes most official mods use a fixed setup, normally limited to brake pressure, brake bias, and gearbox ratios.
- Public PDF library for race-car setup documents, including upload, replacement, visibility, ordering, and deletion controls in Administration.
- A 2026 Argentine racing-category reference for Ayrton covering acronyms, models, mechanics, drivetrain, and handling while keeping real-world grids separate from CADPO's historical or balanced mods.
- Contextual Argentine circuit knowledge for Ayrton, including smaller asphalt and dirt venues, layouts, historical/current status, confirmed past and future CADPO usage, and the current official 2026 Formula 1 calendar.
- Ayrton question and answer history in Cloudflare D1, with email notifications through the website SMTP service.
- Monthly Ayrton usage panel in Administration, showing daily percentage, requests, Cloudflare-reported input/output tokens, and calculated neurons for the active model; upon reaching the local cap, the chat is fully hidden and automatically returns with Cloudflare's 00:00 UTC reset.
- Ayrton conversation history remains audit-only and is never incorporated into answers.
- Per-section SEO for public pages, including titles, descriptions, related terms, canonical URLs, Open Graph metadata, and structured data; `sitemap.xml` tracks canonical routes while `robots.txt` excludes the API and appeal videos from crawling. Page texts live in `frontend/src/seoPages.json`; the backend injects them into the initial HTML of each route (`backend/src/utils/seoHtml.js`) so crawlers and link previews see per-page data.

### Sporting management and results

The results administration panel can import Assetto Corsa sessions, edit them in a spreadsheet-like workspace, and publish each event after the sporting review is complete. Its main capabilities include:

- separate Sprint qualifying, Sprint, Final qualifying, and Final sessions;
- multiple sanctions per driver, time or position penalties, disqualifications, warnings, and ballast;
- automatic position and point recalculation when sporting penalties are applied;
- championship-specific scoring and Sprint/Final ballast scales;
- debut ballast, event ballast, sanction ballast, and a projected total before saving;
- per-event result visibility, definitive confirmation, and configurable appeal deadlines;
- session- and driver-specific appeals with a reason, optional video, and public display alongside event results;
- anonymous complaints with championship-specific session options managed from Administration;
- championship standings, statistics, and exportable standings images.

Manual corrections remain editable until the final save. Pending changes are visually identified in the worksheet.

### Technology stack

| Component | Technologies |
| --- | --- |
| Frontend | React 19, React Router, Vite 8, Tailwind CSS, Axios |
| Backend | Node.js, Express 5, MySQL2, Multer, express-validator |
| Importer | Python 3, Tkinter, tksheet, MySQL Connector/Python |
| Database | MySQL and Cloudflare D1 for Ayrton conversation history |

### Repository structure

```text
web_cadpo/
├── backend/             # REST API, MySQL access, and media handling
│   ├── scripts/         # Manual data/schema migrations
│   └── src/
│       ├── config/      # Database configuration
│       ├── controllers/ # Endpoint logic
│       ├── middleware/  # Error and upload middleware
│       ├── routes/      # API routes
│       └── utils/
├── frontend/            # React web application
│   ├── public/          # Public assets and media
│   └── src/
│       ├── components/
│       ├── pages/
│       ├── services/    # API HTTP client
│       └── utils/
├── importador_cadpo/   # Desktop bulk importer
└── telemetry_agent/    # UDP telemetry agent for the AC server machine
```

### Requirements

- A Node.js version compatible with Vite 8 (a current LTS release is recommended).
- npm.
- MySQL with the CADPO schema already created.
- Python 3.10 or newer, only if the desktop importer is required.

> The repository does not currently contain a complete MySQL schema dump. A compatible database containing the tables used by the API is required for a clean installation.

### Local installation

Clone the repository:

```bash
git clone https://github.com/federicocabello/web_cadpo.git
cd web_cadpo
```

Install backend and frontend dependencies:

```bash
cd backend
npm install

cd ../frontend
npm install
```

### Backend configuration

Copy `backend/.env.example` to `backend/.env` and fill in the values:

```env
PORT=3000
NODE_ENV=development

DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_password
DB_NAME=web_cadpo

FRONTEND_URL=http://localhost:5173
```

Additional supported variables:

| Variable | Purpose | Default |
| --- | --- | --- |
| `PUBLIC_DIR` | Persistent directory used for uploaded public files; on hosting it must remain outside `hbuilds` and `public_html` | `frontend/public` locally |
| `PRIVATE_UPLOADS_DIR` | Private persistent directory for driver paint submissions | `backend/storage` |
| `LIVE_TIMING_HOST` | External live timing server | `rh.servegame.com` |
| `VITE_API_TARGET` | Vite proxy target during development | `http://localhost:3000` |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare account identifier used for Workers AI | Required for Ayrton |
| `CLOUDFLARE_AI_API_TOKEN` | API token allowed to run Workers AI | Required for Ayrton |
| `CLOUDFLARE_AI_GATEWAY_ID` | Optional AI Gateway for Cloudflare observability and controls | Empty |
| `CLOUDFLARE_AI_MODEL` | Model used by Ayrton | `@cf/meta/llama-3.3-70b-instruct-fp8-fast` |
| `AYRTON_REQUESTS_PER_MINUTE` | Requests allowed per IP per minute | `12` |
| `CLOUDFLARE_D1_DATABASE_ID` | D1 database identifier used for conversation history | Empty; chat remains available without history |
| `CLOUDFLARE_D1_API_TOKEN` | Token with `D1 Edit`; optional when the AI token already has this permission | `CLOUDFLARE_AI_API_TOKEN` |
| `AYRTON_IP_SECRET` | Secret used to create an irreversible IP hash | `POLL_IP_SECRET` |
| `AYRTON_EMAIL_NOTIFICATIONS` | Sends an email for each Ayrton response | `true` |
| `AYRTON_ERROR_EMAIL_NOTIFICATIONS` | Emails the question and error when Ayrton cannot respond | `true` |
| `AYRTON_DAILY_NEURON_LIMIT` | Ayrton local daily cap, reset at 00:00 UTC | `10000` |
| `AYRTON_NOTIFY_EMAIL` | Ayrton notification recipient | `LIVE_MONITOR_EMAIL` |
| `PAINTINGS_EMAIL_NOTIFICATIONS` | Sends an email when a driver submits a livery | `true` |
| `PAINTINGS_NOTIFY_EMAIL` | Livery notification recipient | `LIVE_MONITOR_EMAIL` |
| `TELEMETRY_INGEST_TOKEN` | Shared secret with `telemetry_agent/config.json` used to accept laps | Empty; ingestion disabled |
| `TELEMETRY_RETENTION_DAYS` | Days practice laps are kept; each driver/car/track top 10 are never deleted, and qualifying and race laps are kept forever | `30` |
| `TIKTOK_ACCOUNT` | TikTok account whose reels are shown on the Home page | `cadpotorneos` |

Never commit `.env` files or credentials.

To prepare D1, create a database under **Cloudflare > Storage & Databases > D1**, open its console, and execute `backend/scripts/createAyrtonD1.sql`. Then set `CLOUDFLARE_D1_DATABASE_ID` to the database identifier. D1 logging and email notifications fail independently, so neither service can prevent Ayrton from answering.

### Development

Open two terminals.

Backend:

```bash
cd backend
npm run dev
```

Frontend:

```bash
cd frontend
npm run dev
```

Local services:

- Web application: `http://localhost:5173`
- API: `http://localhost:3000/api`
- API health check: `http://localhost:3000/api/health`

Vite proxies `/api` requests to the backend during development.

### Available commands

Backend:

```bash
npm start       # Start the API
npm run dev     # Start the API with nodemon reloads
npm test        # Current placeholder; automated tests are not configured yet
```

Frontend:

```bash
npm run dev      # Start the development server
npm run dev:produccion  # Local code against the live site data and images (anything saved there is real)
npm run build    # Create a production build in frontend/dist
npm run lint     # Run Oxlint
npm run preview  # Preview the production build
```

### Desktop importer

The importer is located in `importador_cadpo/` and connects directly to MySQL.

```powershell
cd importador_cadpo
py -m pip install -r requirements.txt
py main.py
```

On Windows it can also be launched with `iniciar.bat`. Its connection supports the following environment variables:

- `CADPO_DB_HOST`
- `CADPO_DB_PORT`
- `CADPO_DB_USER`
- `CADPO_DB_PASSWORD`
- `CADPO_DB_NAME`

### Telemetry agent

`telemetry_agent/` runs on the Assetto Corsa server machine (not on Hostinger). It requires Node.js 18+, UDP plugin forwarding enabled in Server Manager, and `TELEMETRY_INGEST_TOKEN` on the backend. If the server uses Real Penalty, the agent is chained through its `[Plugins_Relay]` section. It also keeps a raw capture of everything the server sends (`capturas/`, 14 days by default), readable with `node tools/capture.js`. See `telemetry_agent/README.md` for the full guide.

`server_sync/` also runs on that machine: it compares a championship on the website with its race in Server Manager (ballast, drivers, cars, skins, and track), shows the differences, and applies them after confirmation, with backups. See `server_sync/README.md`.

### API

The API exposes these resources under `/api`:

- `/health`
- `/auth`
- `/events`
- `/championships`
- `/registrations`
- `/drivers`
- `/cars`
- `/car-brands`
- `/categories`
- `/circuits`
- `/results`
- `/media`
- `/live-timing`
- `/ayrton`
- `/telemetry`

Administrative operations should be used carefully: several endpoints create, modify, and delete database records and files.

### Production build and deployment

Build the frontend:

```bash
cd frontend
npm run build
```

The backend searches for static files in this order:

1. `public_html`, when present (hosting environment).
2. `frontend/dist`, for a local or conventional deployment.

Non-`/api` routes fall back to `index.html` for client-side routing. In production, configure `NODE_ENV=production`, the MySQL credentials, the allowed origin through `FRONTEND_URL`, and `PUBLIC_DIR` or `LIVE_TIMING_HOST` when applicable.

### Migrations

`backend/scripts/` contains one-off migrations. Review them and back up the database before running them:

- `migrateAutoBrands.sql`: normalizes car manufacturers into a related table.
- `migrateCountryCodes.js`: converts known country names into two-letter codes.

Example for the country migration, after configuring `backend/.env`:

```bash
cd backend
node scripts/migrateCountryCodes.js
```

### Git workflow

Before starting work:

```bash
git pull --ff-only origin main
```

After reviewing the changes:

```bash
git status
git add <files>
git commit -m "describe the change"
git push origin main
```

### Maintaining this README

Update this document whenever any of the following changes:

- requirements or major dependencies;
- environment variables;
- installation, testing, or deployment commands;
- repository structure;
- main routes or features;
- required migrations.

Keep the Spanish and English sections synchronized.

As a project convention, document relevant functional, structural, and operational changes. Minor visual corrections and internal adjustments do not require individual changelog-style entries.

## License

No repository-wide license has been declared. All rights remain with the project owner unless a license file is added.
