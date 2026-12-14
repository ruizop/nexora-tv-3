# Instalación en televisores

Si descargaste **Nexora-TV-Tizen-5.5.zip**, extráelo en una carpeta vacía. Contiene `dist-tizen/` listo para firmar. Puedes pasar directamente a la sección Samsung y ejecutar los comandos desde la carpeta que contiene `dist-tizen/`. El ZIP no se instala directamente en el televisor.

Para **Nexora-TV-1.1-debug.apk** solo necesitas Platform Tools y un destino Android TV o Google TV de pruebas. Una vez emparejado, ejecuta `adb devices` y `adb install -r Nexora-TV-1.1-debug.apk` desde la carpeta de descarga. La firma es de depuración. Una compilación local con otro certificado requerirá desinstalar la anterior, lo que borra los favoritos de esa instalación.

## Compilar desde el código

Samsung Edition usa una interfaz exclusiva (public/samsung.html, public/samsung.css y src/samsung.js), con AVPlay compartido. Android conserva la interfaz general. La vista previa web de Samsung se encuentra en /samsung.html; utiliza HLS web, no AVPlay. Para preparar los archivos, ejecuta estos comandos en la raíz del repositorio con Node.js 22 o 24 y npm.

```sh
npm ci
npm run build
```

El resultado web está en `dist/`. La variante con el manifiesto y las API de Samsung está en `dist-tizen/`. El televisor necesita internet para reproducir canales. Las pruebas de instalación son locales y no publican la aplicación en ninguna tienda.

## Samsung UN55TU8200GXZS de 2020, Tizen 5.5

1. Instala [Tizen Studio y TV Extension](https://developer.samsung.com/smarttv/develop/getting-started/setting-up-sdk/installing-tv-sdk.html) junto con Samsung Certificate Extension. Incluye en el PATH los directorios de `sdb` y `tizen` de la instalación.
2. Conecta el televisor y el computador a la misma red de confianza. En **Apps** del televisor introduce **12345** con el teclado numérico del mando. En **Developer Mode** activa el modo de desarrollador e ingresa la IP local del **computador**. Reinicia el televisor. [Guía de conexión de Samsung](https://developer.samsung.com/smarttv/develop/getting-started/using-sdk/tv-device.html).
3. En **Device Manager** agrega la IP del **televisor**, puerto 26101, y conecta. Verifica con `sdb devices` y guarda el nombre del destino. Si figura como desconectado, revisa la dirección del computador, el reinicio del TV y el cortafuegos de la red local.
4. En **Certificate Manager** crea un [perfil Samsung TV](https://developer.samsung.com/smarttv/develop/getting-started/setting-up-sdk/creating-certificates.html) con el nombre `NexoraTV`. Registra el DUID del televisor en el certificado de distribuidor. En **Device Manager** pulsa con el botón derecho sobre el TV y elige **Permit to install applications**. El proceso de firma puede pedir una cuenta Samsung del desarrollador. Quien ve la televisión no necesita una cuenta de Nexora.
5. Firma los archivos de `dist-tizen/` con tu perfil. Ejecuta los comandos desde la raíz del proyecto. Sustituye `DESTINO` por el nombre que aparece en `sdb devices` y `ARCHIVO.wgt` por el nombre exacto que devuelve el empaquetado.

```sh
tizen package -t wgt -s NexoraTV -- dist-tizen
tizen install -t DESTINO --name ARCHIVO.wgt -- dist-tizen
tizen run -t DESTINO -p NexoraTv01.Nexora
```

Consulta la [referencia de la CLI de Samsung](https://developer.samsung.com/smarttv/develop/getting-started/using-sdk/command-line-interface.html) para ver ejemplos. Si el paquete se generó en otro directorio, usa ese directorio después de `--` al instalar. Alternativamente, importa `dist-tizen/` en Tizen Studio como aplicación web de TV, selecciona el perfil de firma y el dispositivo y ejecuta **Run As → Tizen Web Application**. Conserva el certificado de autor para las actualizaciones y mantenlo fuera del repositorio. Desactiva Developer Mode al finalizar las pruebas.

El manifiesto permite el acceso a internet y el registro de teclas de TV. El permiso de red contempla las distintas CDN que usan los manifiestos HLS. AVPlay dibuja en coordenadas de 1920 × 1080. Usa el mando para el volumen y el silencio. Si aparece audio sin imagen, comprueba la transparencia de la interfaz y el rectángulo de AVPlay en los dos modos de pantalla. Si falla una fuente comprueba también el firmware, el reloj y los certificados TLS del televisor.

## Android TV y Google TV

El proyecto usa Android 6.0 o posterior (API 23), un WebView del sistema actualizado y Media3 ExoPlayer. En el equipo de compilación instala JDK 17, Android SDK Platform 35, Build Tools 35.0.0 y Platform Tools. Configura `ANDROID_HOME` o `android/local.properties` con la ruta del SDK. Se incluyen los lanzadores de Gradle 8.12.1. La primera compilación descarga dependencias de Gradle, Google y Maven Central.

1. Ejecuta `npm run build` en la raíz antes de cada versión.
2. Abre `android/` en Android Studio y selecciona el módulo **app** o utiliza los comandos siguientes. En Windows usa `gradlew.bat`.
3. Activa la depuración en un TV de desarrollo de confianza o inicia un emulador Android TV. Acepta el emparejamiento en el dispositivo. Conecta un solo destino ADB o indica su identificador mediante `adb -s SERIAL`. Desconecta la depuración al terminar.

```sh
cd android
./gradlew :app:assembleDebug
adb devices
adb install -r app/build/outputs/apk/debug/app-debug.apk
adb shell am start -n cl.nexora.tv/.MainActivity
```

El APK de depuración es para pruebas internas. Comprueba que aparece **Nexora TV** en el iniciador y ejecuta las [pruebas con mando y red](pruebas.md). Si el dispositivo solo muestra una pantalla en negro al abrir la aplicación, verifica la versión del WebView y la presencia de `index.html` y `channels.json` en los assets del APK.

### Reproducción prolongada en Android 1.1

Android lee el catálogo de forma secuencial y conserva en el puente solo las direcciones de las emisoras y las señales. Si una señal ofrece varias pistas de audio identificadas por idioma, Media3 da preferencia al español. En televisores que Android clasifica como de poca memoria, Media3 prioriza las variantes de hasta 1280 × 720 para reducir la carga del decodificador. La calidad disponible sigue dependiendo de la señal y de la red.

Para comprobar el consumo, inicia una señal con el mando, espera cinco minutos y ejecuta `adb shell dumpsys meminfo cl.nexora.tv`. Registra el valor de **TOTAL PSS**. Cambia varias veces entre canales nacionales e internacionales y vuelve al primero. Compara el consumo tras otros cinco minutos y después de una hora. Repite la secuencia si hay un aumento continuo, cortes o audio duplicado. Al ir a Inicio, comprueba que se detiene la emisión y que al volver solo se escucha un canal.

## Arquitectura y actualizaciones

- **Catálogo.** Edita `public/channels.json`, comprueba la procedencia y los permisos de la emisora, ejecuta las pruebas y recompila. Los dos paquetes para TV incluyen una copia local. Para aplicar cambios en los televisores, instala una actualización firmada por el mismo autor. Conserva los identificadores de los canales para mantener los favoritos.
- **Controles.** `src/navigation.js` traduce las teclas a acciones. Android convierte los códigos físicos en eventos del DOM. Atrás consulta `window.nexoraBack()` antes de cerrar la actividad. En Samsung el registro usa `tizen.tvinputdevice`.
- **Vídeo.** `src/player.js` mantiene una sesión activa, descarta eventos antiguos y gestiona la reconexión. Samsung usa AVPlay y los navegadores HLS nativo o Hls.js. El adaptador Android envía `play(url, id)`, `stop()`, `setMuted(valor)` y `resize(x, y, ancho, alto, anchoViewport, altoViewport)` a `window.NexoraAndroid`. El reproductor responde con `window.nexoraAndroidState(id, estado)`. Los estados son `loading`, `playing` y `error`.
- **Aislamiento en Android.** WebViewAssetLoader sirve archivos locales. El puente solo acepta las URL HTTPS de reproducción del catálogo incluido en el APK. Las páginas oficiales se abren fuera de WebView si hay un navegador disponible. Media3 usa una sola textura, conserva las proporciones del vídeo, fija un objetivo de 16 MiB para el búfer comprimido y libera el reproductor en segundo plano.
- **Verificaciones de la versión 1.0.** Se verificó la sintaxis XML de los manifiestos. Se compilaron las dos clases Java con ECJ 3.40, clases Android de Robolectric API 34, Media3 1.6.1 y AndroidX WebKit 1.12.1. AAPT2 compiló y enlazó los recursos de Android de forma aislada. La compilación completa del APK de depuración con JDK 17, SDK 35 y Gradle 8.12.1 finalizó correctamente. Se verificaron las firmas v1 y v2 con apksigner, la actividad Leanback y la igualdad de los recursos empaquetados con la compilación web. Quedan pendientes la firma del WGT y las pruebas en dispositivos físicos.

### Extensión a otros fabricantes

| Plataforma | Siguiente integración | Verificación previa a distribuir |
| --- | --- | --- |
| LG webOS | Empaquetar los archivos web con `appinfo.json`, conectar el ciclo de vida de webOS y probar HLS nativo antes de seleccionar Hls.js. | Revisar Atrás, foco con Magic Remote, CORS, códecs y suspensión por versión del televisor. |
| Hisense VIDAA | Confirmar con el fabricante el SDK y el canal de distribución. Añadir el adaptador de reproducción y el mapa de teclas según las capacidades del modelo. | Validar permisos, TLS, reproducción sostenida y navegación con un equipo físico. |

Los dos destinos son futuros. Cada adaptador nuevo debe reutilizar el catálogo, los identificadores de favoritos y el control de sesión, y superar la matriz de pruebas con su mando real.

## Estado de la versión 1.1

El APK de depuración usa el código de versión 2 y tiene firmas v1 y v2 verificadas con apksigner. El ZIP para Tizen contiene los recursos compilados y config.xml para Tizen Studio. Requiere vincular el televisor y firmar el WGT. Las listas personales y el área privada se ofrecen en web y computador. El mando permite filtrar por grupo y por tema en los paquetes de TV. No se comprobó en un televisor físico.
