# Reproducción en directo

Nexora abre una sola emisión a la vez. El dispositivo descarga el vídeo directamente del emisor. El catálogo determina las señales permitidas. El reproductor exige una URL HTTPS sin credenciales, pero esa validación técnica por sí sola no demuestra que una señal sea oficial. Antes de cambiar el catálogo hay que verificar su procedencia y sus condiciones de uso.

## Motores de vídeo

| Entorno | Reproducción | Consideraciones |
| --- | --- | --- |
| Samsung, aplicación Tizen 5.5 | [AVPlay](https://developer.samsung.com/smarttv/develop/api-references/samsung-product-api-references/avplay-api.html) con preparación asíncrona | Convierte el rectángulo CSS a coordenadas de 1920 × 1080 y conserva la proporción. Usar el control de volumen físico. |
| Android TV y Google TV, aplicación instalada | Media3 ExoPlayer mediante el puente local `NexoraAndroid` | La vista de vídeo está debajo de la WebView. La aplicación nativa comprueba la URL en su catálogo. |
| Navegadores con Media Source Extensions compatibles | [Hls.js](https://github.com/video-dev/hls.js) | Solo carga `hls.min.js` local al solicitar una señal. Respeta la resolución del reproductor y limita el búfer para reducir consumo. La emisora debe permitir CORS para manifiestos y segmentos. |
| Navegadores con HLS incorporado sin MSE compatible | Elemento HTML `video` | La compatibilidad depende de los códecs y las reglas de reproducción del dispositivo. |

En Samsung, el adaptador usa [AppCommon](https://developer.samsung.com/smarttv/develop/api-references/samsung-product-api-references/appcommon-api.html) si está disponible para inhibir el protector de pantalla durante la reproducción. Lo restablece al detenerse o volver a cargar la señal. El silencio independiente de AVPlay requiere Tizen 6.5 o posterior. Nexora evita modificar el volumen global del televisor.

## Interrupciones y recuperación

1. El motor gestiona los fallos transitorios de segmentos. Si comunica un fallo definitivo o el directo termina, Nexora vuelve a abrir la misma señal después de 1, 2 y 4 segundos, hasta tres intentos. Treinta segundos de reproducción estable restablecen el contador.
2. Si la carga se prolonga durante 25 segundos, se activa la misma recuperación. En web y Tizen también se vigila el avance del tiempo de reproducción. Android informa cuando Media3 vuelve a almacenar datos en búfer.
3. Si el sistema informa que está sin conexión al fallar, Nexora espera el evento de regreso de internet. Cambiar de canal o detener cancela la espera. Al ocultar la aplicación se libera el decodificador y al volver se retoma el directo.
4. Si se agotan los intentos se puede seleccionar reproducir nuevamente o cambiar de canal. Si Hls.js comunica HTTP 401, 403 o 451 se informa la restricción sin iniciar una reconexión. Otros motores pueden mostrar un error genérico.

No se altera la ubicación del usuario ni se intermedian emisiones. El acceso puede depender del horario, los derechos territoriales, el navegador o el proveedor de internet. Un canal que funciona en la aplicación instalada puede no estar disponible en la web.

## Integración y verificación

`createPlayer({video, container, onState})` en [src/player.js](../src/player.js) ofrece `play(channel)`, `stop()`, `resize()`, `toggleMute()`, `canMute` y `destroy()`. Los estados son `loading`, `playing`, `retrying`, `error` y `stopped`. Tras cambiar el tamaño o entrar en pantalla completa se debe llamar a `resize()`. Para los motores nativos los elementos que cubren el vídeo deben tener fondo transparente. El atributo `data-player` en `html` identifica el motor activo.

Para verificar la lógica sin red ni televisor, ejecutar `node --test --test-isolation=none tests/player.test.mjs` desde la raíz con Node 24. La prueba simula el tiempo, el DOM y los adaptadores. En equipos físicos comprobar además la imagen, el sonido, el cambio de canal durante la carga, la interrupción de red y la vuelta desde el menú del televisor. Las simulaciones no certifican un modelo ni un firmware.
