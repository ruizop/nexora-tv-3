# Procedencia de las señales

El archivo [public/channels.json](../public/channels.json) es la fuente común para las tres compilaciones. El reproductor solicita cada lista HLS a la emisora o al proveedor de su reproductor oficial. No usa agregadores, proxies de retransmisión ni credenciales. La prueba de reproducción se realizó el 13 de diciembre de 2026 UTC desde Chromium en Cloud.

| Señal | Cobertura del catálogo | Emisora y evidencia | Imagen observada al iniciar |
| --- | --- | --- | --- |
| TVN 3 | Nacional | [TVN](https://www.tvn.cl/en-vivo), identificador de la pestaña TVN 3 en el reproductor Mediastream. Es la señal de archivo, distinta de la señal principal. | 854 × 480 |
| La Red | Nacional | [Señal online](https://www.lared.cl/senal-online), fuente HLS del reproductor de La Red. | 1024 × 576 |
| UCV TV | Nacional | [UCV TV](https://www.ucvtv.cl/), [reproductor oficial](https://rudo.video/live/ucvtv2). | 850 × 480 |
| Cámara TV | Nacional | [Cámara de Diputadas y Diputados](https://www.cdtv.cl/), fuente HLS del reproductor de la portada. | 1920 × 1080 |
| TVU | Regional, Concepción | [Televisión Universidad de Concepción](https://www.tvu.cl/), [reproductor oficial](https://rudo.video/live/tvu). | 854 × 480 |
| Canal 9 Bío Bío | Regional, Concepción | [Canal 9](https://www.canal9.cl/), [reproductor oficial](https://rudo.video/live/c9). | 854 × 480 |

La categoría describe el alcance editorial de la señal. No afirma que tenga cobertura de televisión digital terrestre en todas las comunas. La resolución la pueden ajustar automáticamente el motor y la emisora. Se excluyeron 24 Horas, NTV y Canal 13 tras observar errores 403 o 401 en Chromium. No se intenta eludir restricciones.

## Cambios en el catálogo

1. Confirma el enlace en la página o el reproductor oficial y revisa condiciones de acceso, autorización de integración, territorio y disponibilidad. El origen oficial no supone una licencia de redistribución. Antes de un lanzamiento público confirma los permisos necesarios para el uso previsto con cada titular.
2. Edita únicamente `public/channels.json`. Cada registro tiene un identificador estable `id`, nombre `name`, ciudad `city`, categoría `category` (Nacional o Regional), descripción corta `genre`, página oficial `source` y lista HTTPS `stream`. Si hay un reproductor incrustado, documenta su URL en `player`. Evita tokens, cookies y direcciones temporales. El distintivo de texto en `src/icons.js` es opcional.
3. Ejecuta `npm test`. Revisa la señal con `node scripts/check-live.mjs ID` y después en dispositivos. Comprueba que se corresponde con la emisión oficial, que la reproducción sigue al cambiar de calidad y que no requiere registro.
4. La web lee `channels.json` del mismo origen al inicio. Permite reordenar, cambiar textos o retirar entradas del inventario integrado. Usa la copia local ante un error, formato no válido o demora de 2,5 segundos. Para retirar una señal también de la copia de respaldo o autorizar un nuevo origen, recompila y actualiza todos los paquetes. Los televisores instalados necesitan una actualización firmada. No apuntan a un servidor externo de configuración.
