# Nexora TV 1.2.1 · Serie NXTV-0007

Aplicación de televisión chilena por internet para hogares con dificultades de recepción terrestre. No pide registro, suscripción ni tarjeta. Se necesita conexión a internet y el proveedor puede cobrar por los datos. No recibe señales por antena ni permite ver emisiones sin conexión.

## Listas por país

En **Mis listas → URL → IPTV-org por país** elige un país, por ejemplo Chile, y pulsa **Revisar canales de Chile**. También puedes pegar `https://iptv-org.github.io/iptv/countries/cl.m3u` o usar [el acceso directo local](http://localhost:3000/listas.html#iptv-cl). Si se pega la portada o la lista mundial, se propone elegir un país, con Chile como punto de partida. La solicitud al directorio solo se realiza al revisar. Las listas son comunitarias y su disponibilidad y permisos pueden cambiar.

Filtra por origen o nombre y marca las señales autorizadas que quieras incorporar. Se revisan hasta 5000 entradas válidas por archivo de 1 MB y se muestran 40 por página. La capacidad total de las listas personales sigue siendo de 200 canales. Revisa las marcas de todas las páginas antes de confirmar. Los datos se guardan en el navegador. Al actualizar una lista se conservan las marcas previas de los enlaces que sigan presentes.

El menú muestra automáticamente los países con canales. Primero van Chile y los vecinos Argentina, Bolivia y Perú. Siguen los demás países y territorios de Latinoamérica por distancia aproximada de sus capitales a Santiago, y los restantes en orden alfabético. La numeración de los canales se conserva. No se requiere la ubicación del usuario.

## Selección de canales de prueba

Hay 217 señales de 42 países y territorios, con 30 nacionales de Chile, 65 regionales y 122 internacionales. Algunas corresponden a radios con video. [Procedencia y limitaciones](docs/canales.md) · [Métricas de inicio](docs/validacion.csv) · [Pruebas de estabilidad](docs/estabilidad.md). Se incluyen dos listas M3U, [Chile](docs/Chile.m3u) y [Mundo](docs/Mundo.m3u). Ya están integradas en el catálogo.

Desde un canal pulsa **izquierda** para elegir **Todos**, **Chile**, **Regiones**, **Latinos** o la estrella de favoritos. Sube una vez para **País y región** y otra vez para el buscador. En las aplicaciones de TV, OK en el buscador abre el teclado de pantalla. También puedes buscar por nombre, lugar o código, como `CL-BI` o `PE`. La selección de lugar se recuerda localmente. La serie identifica la compilación y es la misma en todos los equipos.

**Compartir** muestra el código QR de la web pública, [nexora-tv-3.vercel.app](https://nexora-tv-3.vercel.app/). En computador y móvil ofrece WhatsApp y copiar el enlace. Quien lo recibe verá la edición publicada, que puede ser anterior. No incorpora consultas privadas ni listas. La dirección de destino está en `scripts/build.mjs`. La imagen QR se genera al compilar con qrcode-generator (MIT).

**Mis listas → Administrar catálogo** prepara una selección de señales y su orden. La conexión opcional a GitHub viene desactivada. Sigue la [guía de permisos y administración remota](docs/administracion.md) para probarla en la web o en una compilación nueva de escritorio.

En la web por HTTPS o localhost y en los lanzadores de computador, **Mis listas → Área privada +18** permite importar listas M3U o JSON propias por archivo o por URL pública, también de GitHub, con un PIN de seis dígitos. La selección editorial de [colecciones](src/colecciones.js) se muestra al desbloquear. Reúne dos catálogos, cuatro cortos y ocho sesiones de videoarte en los sitios originales. No se carga material externo hasta elegir una obra. Al salir se detiene la reproducción y se bloquea el área. Los enlaces editoriales son públicos y figuran en el código. El PIN no impide acceder a las páginas externas de manera independiente ni borra el historial. Las condiciones de registro, edición y disponibilidad dependen de cada sitio. El contenido privado queda cifrado con AES-GCM de 256 bits y una clave derivada del PIN mediante PBKDF2-SHA256 con 600.000 iteraciones. El PIN solo protege frente al acceso casual. Quien tenga el perfil puede intentar descubrirlo fuera de la aplicación. Se bloquea al salir u ocultar la pestaña. Conserva tus originales en un lugar seguro. No hay recuperación de PIN, control parental de todo el equipo ni sincronización. El importador general sigue siendo público en el equipo.

## Aplicación para Windows y macOS

Consulta la [guía de uso y compilación de los ejecutables](desktop/README.md).

## Probar en un computador

Usa Node.js 22 o 24 y npm. En la carpeta que contiene este archivo ejecuta los dos comandos siguientes.

```sh
npm ci
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000) en un navegador actualizado. Selecciona un canal o pulsa el botón central. Al inicio se muestra una ilustración fotográfica generada de Santiago. No se descarga video hasta pedirlo. El reloj corresponde a Santiago de Chile.

Si descargaste el ZIP de entrega con `dist/` ya compilado, basta con `npm start` y Node.js. No hace falta instalar las dependencias para servir los archivos de ese directorio. Para detener el servidor pulsa Ctrl+C.

## Mis listas en la web

Desde la cabecera pulsa **Mis listas**. Para probar sin archivos usa **Probar con dos canales regionales**. También puedes abrir [la página de listas local](http://localhost:3000/listas.html) y [el manual de uso](http://localhost:3000/manual.html) mientras se ejecuta el servidor.

La web admite listas M3U y JSON por archivo o URL HTTPS pública y señales individuales HLS por HTTPS. Para GitHub usa el enlace al archivo público o su versión Raw. Para repositorios privados descarga el archivo desde tu cuenta e impórtalo. No se piden credenciales. Revisa las señales antes de confirmar que son oficiales o autorizadas. Las entradas personales no cambian el catálogo del proyecto.

Exporta las listas para conservar una copia antes de borrar los datos del navegador o cambiar de servidor. Se almacenan localmente por origen y perfil, sin sincronización con los paquetes de TV. Al importar por URL se contacta directamente al servidor de la lista. Al sintonizar un canal se contacta a su proveedor de video.

## Usar el control remoto

| Acción | Control remoto | Teclado web |
| --- | --- | --- |
| Recorrer lista, filtros y reproductor | Flechas | Flechas |
| Sintonizar o activar el botón enfocado | OK | Enter o espacio |
| Ir directamente al número de canal | Cifras y OK, o esperar dos segundos | Ejemplo 005 para TVU |
| Cambiar de canal dentro del filtro | CH+ / CH− | Re Pág / Av Pág |
| Guardar o quitar el canal enfocado | Verde o amarillo, si existen, o botón de estrella | A |
| Ver los guardados | Filtro con estrella | Flechas y Enter |
| Pantalla completa | Botón de cuatro esquinas del reproductor | F |
| Cambiar canal en pantalla completa | Arriba o abajo | Arriba o abajo |
| Silenciar | Volumen del televisor | M |
| Salir de pantalla completa, detener o volver | Atrás | Esc |

Para entrar a los filtros, sube desde el primer canal. Para ir al reproductor, pulsa derecha desde la lista. La flecha izquierda permite regresar desde el primer control. Las flechas mueven el foco sin descargar otra señal. Los favoritos permanecen en el dispositivo si admite almacenamiento local. Al borrar los datos de la aplicación o del navegador se pierden.

## Instalación y pruebas

- [Samsung UN55TU8200GXZS con Tizen 5.5, Android TV y Google TV](docs/plataformas.md). Incluye firma, instalación, arquitectura y adaptación futura a LG webOS e Hisense VIDAA.
- [Pruebas de compatibilidad y registro por dispositivo](docs/pruebas.md). Incluye pruebas con el mando e interrupción de la conexión.
- [Motores HLS y reconexión](docs/reproductor.md).
- [Catálogo, procedencia y actualización](docs/canales.md).

`npm run build` genera la web estática en `dist/` y el proyecto Samsung sin firmar en `dist-tizen/`. Para generar los dos directorios se usa un único catálogo. Android incorpora `dist/` en el APK. La interfaz usa JavaScript sin framework, CSS adaptable y una fuente local. Cada adaptador administra un único reproductor. Hls.js solo se evalúa si se necesita en la web.

Para las pruebas automatizadas usa `npm test` después de instalar FFmpeg y Chromium según la guía de pruebas. Las pruebas no consumen televisión en vivo. Para comprobar las emisiones reales, con el servidor iniciado abre otra terminal y ejecuta `node scripts/check-live.mjs` o `node scripts/check-live.mjs tvn3 tvu`. Esta última prueba consume datos, no graba los programas y requiere Chromium con H.264/AAC.

## GitHub y Vercel

Mantener este repositorio independiente con el nombre `nexora-tv`. No contiene claves, cuentas de usuario, certificados de firma ni integraciones de despliegue automático. El ZIP contiene la carpeta `nexora-tv/` con el código y sin el historial Git. Para importarlo usa esa raíz, donde está `package.json`. Para Vercel el preajuste es **Other**, con raíz `./` y salida `dist`. Evita seleccionar `desktop`.

El archivo `vercel.json` indica `npm ci`, `npm run build` y salida `dist`. Solo los archivos estáticos de esa carpeta se deben servir. El proyecto de Vercel se prepara sin conexión automática con GitHub. La [documentación de Vercel sobre el primer despliegue](https://vercel.com/docs/platforms/multi-project-platforms/reference) advierte que puede ir a producción. No realizarlo ni conectar una rama de publicación hasta recibir autorización y revisar las condiciones de cada emisora.

## Créditos y privacidad

Hls.js se distribuye con su licencia Apache 2.0 y Manrope con la licencia SIL Open Font License. El build incluye los avisos junto a los archivos. Gradle Wrapper incluye su licencia en `android/gradle/wrapper/`. Las denominaciones de los canales pertenecen a sus titulares. Los distintivos tipográficos identifican señales y no implican patrocinio.

Nexora no contiene analítica propia ni registra el historial de visualización en un servidor. El alojamiento web recibe las peticiones de la página. Al reproducir, el dispositivo se comunica directamente con los servidores de las emisoras y sus proveedores de distribución, que reciben datos de conexión como la IP.
