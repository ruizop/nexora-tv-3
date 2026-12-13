# Pruebas de NEXORA TV 1.0

## Pruebas reproducibles en un computador

Usa Node.js 22 o 24, npm y FFmpeg con los codificadores `libx264` y `aac` disponibles en el PATH. Desde la raíz del repositorio ejecuta los comandos siguientes.

```sh
npm ci
npm run build
node --test tests/catalog.test.mjs tests/player.test.mjs tests/navigation.test.mjs
node --test tests/web.test.mjs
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

## Resultado de la primera versión

En Linux pasaron 22 pruebas automatizadas, 13 unitarias y 9 de integración en Chromium. Se usaron imágenes de prueba HLS sintéticas para simular fallos de red. También se verificó con Chromium la reproducción inicial de las seis señales del [catálogo](canales.md) desde el servidor local. Son comprobaciones puntuales. La cobertura, los derechos por programa y el ancho de banda pueden cambiar el resultado en otro lugar o momento.

Para repetir la prueba opcional en vivo, inicia `npm start` después de compilar y ejecuta `node scripts/check-live.mjs` en otra terminal. Acepta identificadores de canales separados por espacios y comprueba si el navegador comunica reproducción, dimensiones de imagen y datos de audio decodificados. No sustituye a mirar y escuchar el programa en el televisor.

Las pruebas de navegación y reproducción con dobles de los sistemas operativos no validan los decodificadores de los televisores. Los casos físicos de la tabla continúan pendientes.

## Actualización web de listas personales

Se ejecutaron 27 pruebas automatizadas en total. Los cinco casos adicionales verifican formato M3U y JSON, deduplicación, límites, separación del catálogo central, importación de archivo y repositorio, reproducción simulada, favoritos, exportación JSON y conservación de la lista ante un error de actualización. El repositorio remoto de la prueba se simuló en Chromium. El servidor real debe permitir la lectura directa desde el navegador. También se verificó el ejemplo regional y el ancho de las páginas a 320, 390 y 1280 píxeles.
