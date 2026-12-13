# Estabilidad de la señal en vivo

Esta prueba opcional reproduce los canales elegidos en Chromium durante un intervalo concreto. Consume datos de internet, puede estar sujeta a restricciones de la emisora y no guarda el programa. El informe JSON contiene solo métricas y nombres del catálogo.

## Cómo repetirla

Desde la raíz del proyecto instala las dependencias con `npm ci`. Usa Chromium con H.264 y AAC, como se indica en [Pruebas de compatibilidad](pruebas.md). Con `npm run dev` puedes compilar y levantar el servidor web. Si ya tienes la versión que quieres probar en `dist/`, basta con `npm start`.

Abre otra terminal en la misma carpeta. El primer argumento indica los segundos **por canal** y los siguientes son identificadores de [channels.json](../public/channels.json). Esta orden comprueba TVN 3 y TVU durante cinco minutos cada una.

```sh
node scripts/estabilidad.mjs 300 tvn3 tvu > estabilidad.json
```

El servidor predeterminado es `http://127.0.0.1:3000`. Si usas otro puerto, establece `PORT` en ambas terminales. Usa `CHROMIUM_PATH` para indicar la ruta del ejecutable. Si existe `HTTPS_PROXY`, el navegador usa esa configuración para el tráfico externo.

La prueba abre un contexto limpio de 1280×720 por canal, en orden. Por cada canal permite hasta 30 segundos para detectar vídeo y audio. Después empieza el intervalo solicitado, con un mínimo de cinco segundos. Muestra avances por la salida de error y al final escribe el JSON por la salida estándar. El proceso devuelve 0 si todas las mediciones son estables, 1 si alguna falla y 2 si los argumentos son inválidos.

## Cómo leer el resultado

| Campo | Interpretación |
| --- | --- |
| `startupSec`, `resolution` | Segundos desde seleccionar el canal hasta detectar reproducción audiovisual y dimensiones iniciales del vídeo en píxeles. |
| `observedSec`, `activeSec`, `activePercent` | Tiempo observado y parte en que se detectaron simultáneamente avance del reloj, nuevos cuadros presentados y nuevos bytes de audio decodificado en estado de reproducción. |
| `mediaAdvanceSec` | Suma de avances positivos del reloj multimedia. Los saltos hasta el directo pueden distorsionar esta cifra. |
| `frames`, `dropped`, `audioDecodedBytes` | Cuadros presentados, cuadros descartados y bytes de audio decodificados durante la medición. |
| `stalls`, `longestStallSec` | Inicio y duración de periodos de inactividad de al menos tres segundos y duración del periodo más largo, aunque sea menor. |
| `retries`, `waitingEvents` | Reconexiones de la aplicación y eventos de espera del elemento de vídeo, incluidos los del arranque. Los reintentos internos de Hls.js pueden no cambiar el estado de la aplicación. |
| `httpErrors`, `failedRequests`, `jsErrors` | Respuestas HTTP de error por código, peticiones fallidas sin contar cancelaciones y excepciones JavaScript no controladas. |
| `heapMiB` | Memoria usada por el montículo JavaScript del contexto principal de Chromium al empezar y terminar y máximo observado en MiB. Excluye la memoria del decodificador, GPU y otros procesos. |

El indicador `stable` exige completar el tiempo solicitado, finalizar en reproducción, registrar al menos 98 % de tiempo activo y no observar estancamientos de tres segundos, reconexiones de la aplicación ni excepciones JavaScript. Este umbral se usa para comparar pruebas. Conviene revisar también los errores HTTP y los cuadros descartados aunque el indicador sea positivo.

El muestreo se realiza aproximadamente cada segundo. Puede omitir interrupciones breves o registrar una muestra inactiva después de un cambio de fuente. El recuento de audio acredita decodificación, sin evaluar lo que oye la persona. Para confirmar sincronización audiovisual, recursos y estabilidad en televisores hay que repetir las [pruebas físicas](pruebas.md).

## Primera medición de referencia en la versión 1.0

El 13 de diciembre de 2026 a las 03:14 UTC se inició la prueba `node scripts/estabilidad.mjs 300 tvn3` con Chromium 156.0.8078.79 en Linux. TVN 3 comenzó a reproducirse en 5,65 segundos a 854×480 píxeles. En 300 segundos de observación se detectó avance de imagen y audio en todas las muestras. El reloj multimedia avanzó 298,96 segundos. Se presentaron 8.941 cuadros y se descartaron 27 (0,30 %). Hubo un evento de espera contando el arranque, sin estancamientos detectados ni reconexiones de la aplicación. No se observaron errores HTTP ni excepciones JavaScript.

La memoria JavaScript medida comenzó en 3,85 MiB, alcanzó un máximo de 4,53 MiB y terminó en 3,71 MiB. Esta observación breve se limita a una emisión y un navegador. Para comparar versiones, repite la prueba en condiciones de red y equipo semejantes y conserva los informes por separado.

## Medición en la versión 1.1

El 13 de diciembre de 2026 UTC se ejecutó `node scripts/estabilidad.mjs 120 24-horas france-24-espanol` en Chromium 156 de Linux con el nuevo reproductor. Ambas señales estuvieron activas en todas las muestras durante dos minutos cada una. No se registraron estancamientos, reconexiones ni errores HTTP o JavaScript. Hubo un evento de espera en cada señal contando el inicio. Ver [informe completo](estabilidad-1.1.json).

| Canal | Inicio | Resolución inicial | Cuadros presentados | Descartados | Máximo del montículo JS |
| --- | --- | --- | --- | --- | --- |
| 24 Horas | 3,58 s | 1280 × 720 | 3523 | 62 | 4,94 MiB |
| France 24 Español | 4,37 s | 1920 × 1080 | 2988 | 0 | 3,96 MiB |

Las emisiones y los periodos fueron distintos de la medición base. Estos datos no demuestran una mejora de memoria frente a la versión anterior. Para uso persistente se recomienda repetir el ensayo con 3600 segundos por canal y revisar los resultados en el televisor de destino.
