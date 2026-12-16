# Procedencia de las señales

El archivo [public/channels.json](../public/channels.json) es la fuente común para las tres compilaciones. La aplicación enlaza a la emisora o al proveedor de video identificado en el inventario. No retransmite la señal ni usa credenciales. La prueba de reproducción se realizó el 13 de diciembre de 2026 UTC desde Chromium en Cloud.

## Edición 1.2.1 · NXTV-0007

Se conserva la selección 001 a 217 y su numeración. Los filtros por país se generan a partir de las señales presentes en la guía. Se reconocen nombres de país y regiones de Chile en `group-title` cuando no hay códigos más específicos. Para las entradas sin metadatos se aplica la ubicación elegida. La revisión de IPTV-org es voluntaria y se realiza desde el navegador del usuario. No se añaden nuevas emisoras al inventario común ni se actualiza en segundo plano.

## Edición 1.2.0 · NXTV-0006

La guía de prueba conserva los números 001 a 127 y añade 90 señales, 11 chilenas y 79 internacionales. De las 149 candidatas adicionales de [IPTV-org](https://github.com/iptv-org/iptv), 90 superaron el ensayo de inicio en Chromium, ejecutado en grupos de hasta cinco. Se aplicó el mismo umbral de reproducción descrito abajo. El CSV incluye ambas rondas. El resultado puntual no acredita permiso de distribución, disponibilidad en Chile ni estabilidad a largo plazo. Revisa con cada titular las condiciones antes de publicar una señal.

[places.json](../src/places.json) utiliza los códigos de [países](https://iptv-org.github.io/api/countries.json), [zonas](https://iptv-org.github.io/api/regions.json) y [subdivisiones](https://iptv-org.github.io/api/subdivisions.json) de IPTV-org. Se incluyen 250 países y territorios para clasificar listas. Hay señales en 42, incluidos los 20 países soberanos de Latinoamérica y Puerto Rico. Se reconocen las 16 regiones de Chile. Arica y Parinacota no tenía una señal que superase el ensayo. Algunas emisoras aparecen en más de una región por cobertura y otras solo en la lista general si no se pudo precisar su región. La presencia en el catálogo no indica recepción terrestre.

En el inventario usa **country** para el código de dos letras, **region** para la región de Chile y **coverage** para regiones adicionales. En M3U se admiten `tvg-country`, `tvg-region` y el sufijo de país en `tvg-id`. El código GB se reconoce como UK. Las banderas y los monogramas son ilustraciones locales simplificadas. [Administración remota y permisos](administracion.md).

## Selección de la versión 1.1

Se partió de las seis emisiones de la versión inicial, más 178 candidatas de dos proyectos públicos con contribuciones y reportes de usuarios.

- [IPTV-org](https://github.com/iptv-org/iptv) aportó 97 señales de [Chile](https://iptv-org.github.io/iptv/countries/cl.m3u), [idioma español](https://iptv-org.github.io/iptv/languages/spa.m3u) y [noticias](https://iptv-org.github.io/iptv/categories/news.m3u). [Datos de emisoras](https://iptv-org.github.io/api/channels.json) y [comentario de usuario](https://github.com/iptv-org/iptv/issues/1558).
- [Free-TV](https://github.com/Free-TV/IPTV) aportó otras 24 de su [lista pública](https://raw.githubusercontent.com/Free-TV/IPTV/master/playlist.m3u8). [Comentario de usuario](https://github.com/Free-TV/IPTV/issues/995).

Los comentarios son sobre los proyectos. No certifican cada canal, su estabilidad ni sus permisos. La selección tomó señales abiertas identificadas con una emisora y un proveedor de video, descartando enlaces con credenciales, intermediarios dudosos y repeticiones. Para UChile TV, Holvoet, CampusTV y Contivisión se consultó además el reproductor Rudo. Las referencias a cada emisora están en el campo `source`. No hay verificación independiente de titularidad o autorización de integración de cada enlace comunitario. Antes de distribuir públicamente el catálogo, verifica los permisos de cada titular. No se sincroniza automáticamente una lista externa ni se importan los catálogos completos.

**Comprobación del 13 de diciembre de 2026 UTC.** En Chromium, cuatro sesiones paralelas con Hls.js, nivel de inicio 0, esperaron hasta 16 segundos por señal. Se exigió tamaño de video válido, audio decodificado y un avance del reloj de al menos 1,5 segundos. De las 178 candidatas, 128 superaron ese control y se descartaron siete por duplicidad o dudas sobre la correspondencia, el origen o las condiciones de acceso. Las seis señales iniciales también pasaron. En [validacion.csv](validacion.csv) se indica la fuente, resolución y tiempo hasta esa muestra, que incluye el avance mínimo. En total son 127 enlaces, entre ellos radios con imagen. El resultado no acredita la identidad del programa, el acceso desde cada país ni la continuidad durante horas.

Para repetir una prueba con el reproductor de la aplicación, inicia `npm start` tras compilar y ejecuta en otra terminal `node scripts/check-live.mjs` o indica los identificadores que quieras. Para pruebas más largas sigue [esta guía](estabilidad.md). Los archivos [Chile](Chile.m3u) y [Mundo](Mundo.m3u) son copias estáticas para pruebas.

## Seis señales de la versión inicial

| Señal | Cobertura del catálogo | Emisora y evidencia | Imagen observada al iniciar |
| --- | --- | --- | --- |
| TVN 3 | Nacional | [TVN](https://www.tvn.cl/en-vivo), identificador de la pestaña TVN 3 en el reproductor Mediastream. Es la señal de archivo, distinta de la señal principal. | 854 × 480 |
| La Red | Nacional | [Señal online](https://www.lared.cl/senal-online), fuente HLS del reproductor de La Red. | 1024 × 576 |
| UCV TV | Nacional | [UCV TV](https://www.ucvtv.cl/), [reproductor oficial](https://rudo.video/live/ucvtv2). | 850 × 480 |
| Cámara TV | Nacional | [Cámara de Diputadas y Diputados](https://www.cdtv.cl/), fuente HLS del reproductor de la portada. | 1920 × 1080 |
| TVU | Regional, Concepción | [Televisión Universidad de Concepción](https://www.tvu.cl/), [reproductor oficial](https://rudo.video/live/tvu). | 854 × 480 |
| Canal 9 Bío Bío | Regional, Concepción | [Canal 9](https://www.canal9.cl/), [reproductor oficial](https://rudo.video/live/c9). | 854 × 480 |

La categoría describe el alcance editorial de la señal. No afirma que tenga cobertura de televisión digital terrestre en todas las comunas. La resolución la pueden ajustar automáticamente el motor y la emisora. En la versión 1.0 se excluyeron 24 Horas, NTV y Canal 13 por errores de acceso. La versión 1.1 incluye el enlace de 24 Horas de Free-TV que sí reprodujo en la prueba. T13 En Vivo es un canal de noticias. No se intenta eludir restricciones.

## Cambios en el catálogo

1. Confirma el enlace en la página o el reproductor oficial y revisa condiciones de acceso, autorización de integración, territorio y disponibilidad. El origen oficial no supone una licencia de redistribución. Antes de un lanzamiento público confirma los permisos necesarios para el uso previsto con cada titular.
2. Edita únicamente `public/channels.json`. Cada registro tiene un identificador estable `id`, nombre `name`, ciudad `city`, categoría `category` (Nacional, Regional o Internacional), descripción corta `genre`, página oficial `source` y lista HTTPS `stream`. Si hay un reproductor incrustado, documenta su URL en `player`. Evita tokens, cookies y direcciones temporales. El distintivo de texto en `src/icons.js` es opcional.
3. Ejecuta `npm test`. Revisa la señal con `node scripts/check-live.mjs ID` y después en dispositivos. Comprueba que se corresponde con la emisión oficial, que la reproducción sigue al cambiar de calidad y que no requiere registro.
4. La web lee `channels.json` del mismo origen al inicio. Permite reordenar, cambiar textos o retirar entradas del inventario integrado. Usa la copia local ante un error, formato no válido o demora de 2,5 segundos. Para retirar una señal también de la copia de respaldo o autorizar un nuevo origen, recompila y actualiza todos los paquetes. Los televisores instalados necesitan una actualización firmada. No apuntan a un servidor externo de configuración.
