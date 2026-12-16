# Pruebas de NEXORA TV 1.2.1 · NXTV-0007

## Pruebas reproducibles en un computador

Usa Node.js 22 o 24, npm y FFmpeg con los codificadores `libx264` y `aac` disponibles en el PATH. Desde la raíz del repositorio ejecuta los comandos siguientes.

```sh
npm ci
npm test
```

Si no hay Chromium en `/usr/bin/chromium`, instala el navegador de Playwright con `npx playwright install chromium` o configura `CHROMIUM_PATH` con la ruta del ejecutable local compatible con H.264 y AAC. Para guardar capturas, ejecuta `NEXORA_SCREENSHOTS=/tmp/nexora-capturas node --test tests/web.test.mjs`.

La prueba web levanta un servidor temporal en la interfaz local y abre una sesión limpia por caso. Comprueba la visibilidad a 1280×720, 1920×1080 y 390×844, el foco con flechas y la persistencia de favoritos. Verifica también que una actualización del catálogo pueda cambiar el orden de los canales y que la aplicación vuelva al inventario incluido si recibe una URL sin revisar.

FFmpeg genera un patrón de vídeo con tono de audio. Playwright intercepta las solicitudes externas y devuelve esta señal de prueba. El primer segmento falla una vez con HTTP 503. La prueba exige que se vuelva a solicitar, que Chromium decodifique audio y vídeo y que el reloj de reproducción avance. Después comprueba silencio y pantalla completa.

Dos casos adicionales simulan en Chromium las interfaces de Samsung AVPlay y Android Media3. Comprueban que la aplicación comunica las dimensiones de vídeo al cambiar de modo y entiende las acciones de retroceso de cada sistema. En Samsung, la pantalla de prueba de 1280×720 debe convertirse al espacio de coordenadas de 1920×1080 de AVPlay.

Estas pruebas no certifican la recepción en Chile, la autorización de cada emisora, los códecs de un televisor ni la compatibilidad de sus botones físicos.

## Validación prioritaria en Samsung UN55TU8200GXZS

Usa el equipo de 2020 con Tizen 5.5. Anota la versión exacta de firmware en el menú de soporte. Instala la compilación de desarrollo como se indica en [Plataformas](plataformas.md). Prueba con el mando original desde la distancia habitual del sofá, sin teclado ni ratón. Usa una conexión en Chile y deja el reloj del televisor en automático.

| Caso | Procedimiento | Criterio de aceptación |
| --- | --- | --- |
| Inicio en frío | Cerrar la aplicación y abrirla tres veces. | El catálogo aparece, hay un foco visible y se puede elegir un canal sin registro. |
| Mando y lectura | Recorrer filtros, primer y último canal y controles con las flechas. Usar OK y Atrás. | Se distinguen foco y selección. Ningún botón imprescindible queda oculto o inaccesible. |
| Señal oficial | Probar una señal nacional y una regional durante cinco minutos cada una. Comparar con el sitio oficial a la misma hora. | Hay audio e imagen sincronizados y un solo canal audible. Registrar cualquier bloqueo territorial o de programación. |
| Pantalla completa | Alternar cinco veces entre reproductor y pantalla completa. Pulsar Atrás en pantalla completa. | El vídeo ocupa el rectángulo correcto, conserva la proporción y vuelve al catálogo sin cerrar la aplicación. |
| Favoritos | Añadir dos canales, cerrar, reabrir, filtrar favoritos y quitar ambos. | Se guardan los dos canales. Se puede salir del filtro vacío con el mando. |
| Interrupción | Cortar el acceso a internet del equipo hasta observar la interrupción y reconectar durante el reintento. Repetir dejando la red caída hasta agotar los intentos. | La señal vuelve automáticamente en el primer caso. En el segundo hay un error legible y se puede reintentar o cambiar de canal. |
| Recursos | Cambiar de canal 20 veces. Mantener la reproducción 30 minutos. Ir a Inicio y regresar. | El foco responde, no hay audio duplicado ni cierres inesperados. Confirmar que el reproductor libera la señal anterior. |

Si el sitio de la emisora también falla, registra la incidencia de origen y repite después. Si solo falla NEXORA TV, anota si el error afecta a TLS, permisos de red, formato, decodificación o reproducción. En la web revisa además CORS en el manifiesto, las variantes y los segmentos. Mantén las restricciones de acceso del proveedor.

## Otras plataformas

- **Android TV y Google TV.** Repetir la tabla en un dispositivo de cada familia. Usar el mando direccional, comprobar el botón Atrás del sistema, suspender y reanudar. Verificar que el vídeo de Media3 se detiene al salir.
- **Navegadores.** Verificar Chromium y Firefox con Media Source Extensions y Safari con HLS nativo en versiones compatibles. Usar teclado y puntero. En móvil comprobar orientación, desplazamiento de la lista y regreso desde pantalla completa.
- **Accesibilidad.** Probar el flujo de buscar, reproducir y guardar un canal con una persona mayor. Registrar textos difíciles de leer, dudas sobre el foco, pasos innecesarios y controles que requieren ayuda. Verificar los nombres de controles y cambios de estado con lector de pantalla cuando esté disponible.
- **LG webOS e Hisense VIDAA.** Son destinos futuros. Repetir la matriz con sus mandos, control del ciclo de vida, permisos de red y reproductor seleccionado antes de declarar compatibilidad.

## Registro para cada sesión física

| Fecha y hora local | Modelo y firmware | Versión o commit | Red | Canal e ID | Caso | Resultado y tiempo hasta primer cuadro | Observaciones |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Pendiente | Samsung UN55TU8200GXZS · Tizen 5.5 | | | | | Sin ejecutar | |
| Pendiente | Android TV | | | | | Sin ejecutar | |
| Pendiente | Google TV | | | | | Sin ejecutar | |

No incluyas credenciales, identificadores de dispositivo ni URL firmadas en el registro.

## Guía y acceso en la serie NXTV-0006

Prueba **Latinos → Argentina**, cierra y vuelve a abrir. Comprueba **Todos → Regiones → Biobío**. En el buscador escribe PE y luego CL-NB. En los paquetes de TV pulsa OK sobre el buscador y usa las flechas para escribir. Comprueba que Atrás cancela. Marca 005 en el mando fuera del campo de texto y confirma TVU con OK. En **Compartir**, escanea el QR y verifica el dominio público. Evita enviar mensajes durante esta prueba.

En web comprueba que las listas privadas importadas por URL necesitan confirmación y quedan cifradas. Oculta la pestaña mientras carga una lista y confirma que permanece bloqueada. Verifica que un JSON con identificadores ajenos al inventario no se aplica en el editor. El servidor de GitHub y los proveedores de contenido se simulan en la batería automática.

## Resultado histórico de la versión 1.1

En Linux pasaron 36 pruebas automatizadas, 22 unitarias y 14 de integración en Chromium. Se usaron imágenes de prueba HLS sintéticas para simular fallos de red. También se verificó con Chromium la reproducción inicial de las 127 señales del [catálogo](canales.md) desde el servidor local. Son comprobaciones puntuales. La cobertura, los derechos por programa y el ancho de banda pueden cambiar el resultado en otro lugar o momento.

Para repetir la prueba opcional en vivo, inicia `npm start` después de compilar y ejecuta `node scripts/check-live.mjs` en otra terminal. Acepta identificadores de canales separados por espacios y comprueba si el navegador comunica reproducción, dimensiones de imagen y datos de audio decodificados. No sustituye a mirar y escuchar el programa en el televisor.

Las pruebas de navegación y reproducción con dobles de los sistemas operativos no validan los decodificadores de los televisores. Los casos físicos de la tabla continúan pendientes.

## Antecedente de la versión 1.0 con listas personales

Se ejecutaron 27 pruebas automatizadas en total. Los cinco casos adicionales verifican formato M3U y JSON, deduplicación, límites, separación del catálogo central, importación de archivo y repositorio, reproducción simulada, favoritos, exportación JSON y conservación de la lista ante un error de actualización. El repositorio remoto de la prueba se simuló en Chromium. El servidor real debe permitir la lectura directa desde el navegador. También se verificó el ejemplo regional y el ancho de las páginas a 320, 390 y 1280 píxeles.

## Selección independiente en la web y en el computador

En la versión 1.1 se comprobó que las tres listas aparecen después de entrar con el PIN, se retiran al bloquear y no inician peticiones externas al desplegarlas. La prueba de salida intercepta el destino con una página local simulada y comprueba que al volver se exige el PIN. Las 12 fichas públicas de los creadores respondieron por HTTPS el 13 de diciembre de 2026. La disponibilidad de reproducción, la edición y los requisitos del proveedor no se verificaron.

## Verificación del paquete NXTV-0006

El 13 de diciembre de 2026 pasaron 51 pruebas automáticas en Linux. Se comprobaron el teclado en pantalla, las teclas numéricas, los filtros, el PIN, el bloqueo durante la carga de una lista, la selección remota con respuestas simuladas y el enlace público de WhatsApp sin datos personales. No se envió ningún mensaje. Las pruebas de Go y del lanzador en Chromium con Linux también pasaron. Se generó el APK Android 1.2.0, código 6, y se verificaron sus firmas de depuración v1 y v2. El ZIP de Tizen requiere firma. Continúan pendientes las comprobaciones en equipos físicos.

## Edición NXTV-0007

Se aprobaron 57 pruebas automáticas. Los nuevos casos cubren la detección de enlaces de IPTV-org y texto copiado, la revisión por páginas de listas extensas, el límite de almacenamiento, los permisos, el orden de los países, los grupos por ubicación y la selección con el mando. Las pruebas de importación con guardado utilizan señales simuladas.

El 13 de diciembre de 2026, en un perfil temporal de Chromium, la lectura de las listas comunitarias de Chile, Argentina, Bolivia, Perú y Brasil devolvió 187, 159, 63, 157 y 282 entradas compatibles, respectivamente. De las 187 entradas del archivo chileno, 180 se clasificaron como chilenas. Esta comprobación se limitó a descargar los archivos y revisar el formato. No se guardaron canales ni se verificó la reproducción o la autorización de esas señales. Los resultados varían con cada actualización del proveedor.
