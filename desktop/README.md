# Nexora TV para computador

## Primer uso

1. En Windows 10 u 11 x64, haz doble clic en **Nexora-TV-Windows.exe**. En macOS 13 o posterior, abre **Nexora-TV-Mac.zip** y luego **Nexora TV.app**. La misma aplicación de Mac incluye código para Intel y Apple Silicon.
2. En la pestaña que se abre, pulsa el botón verde **Ver televisión** y elige un canal. Con el teclado también puedes pulsar Enter. Pulsa F para ampliar y Esc para volver.
3. Para importar un archivo, elige **Inicio → Mis listas → Archivo**. La aplicación guarda listas y favoritos en el perfil del navegador para la dirección local. Para llevar listas desde la demo, usa Exportar en la demo y luego impórtalas como archivo en el equipo.
4. Para terminar, pulsa **Inicio → Salir** y confirma. Esto cierra el servicio local y las sesiones de reproducción abiertas en ese perfil. Si cierras todas las pestañas manualmente, el servicio termina tras aproximadamente cinco minutos sin actividad.

Son compilaciones de prueba sin certificado de editor de Windows ni Developer ID o notarización de Apple. El sistema operativo podría impedir su apertura. Puedes usar la versión web si eso ocurre. No se requieren permisos de administrador, Node.js ni Go para usar el programa.

## Funcionamiento

El ejecutable contiene el cliente web. Solo escucha en la interfaz local 127.0.0.1, puerto 38726, y abre la página de inicio en el navegador predeterminado. Al volver a abrirlo reutiliza la sesión existente. Si el puerto está ocupado por otro servicio, avisa y termina. No recibe conexiones de otros equipos. Las emisiones y listas remotas requieren internet y se solicitan directamente a sus proveedores.

## Compilación reproducible desde las fuentes

En un equipo de desarrollo con Node.js, Go 1.27.5, Python 3 y Pillow con soporte ICNS, instala go-winres 0.3.3 en el PATH. Desde la raíz del proyecto ejecuta los siguientes comandos.

```sh
npm ci
npm run build
go install github.com/tc-hib/go-winres@v0.3.3
python3 desktop/build.py
```

El resultado está en `desktop/out/`. El constructor copia solo los archivos necesarios y crea el paquete universal sin alterar las imágenes Mach-O del compilador. El lanzador no está certificado para distribución en tiendas.

En Linux, después de compilar, ejecuta la prueba local de integración con Chromium.

```sh
cd desktop
go test ./...
CGO_ENABLED=0 go build -trimpath -o out/prueba .
cd ..
node desktop/test-browser.mjs
```

Antes de distribuir, probar en Windows y Mac reales el arranque por doble clic, el navegador predeterminado, la reproducción HLS, la persistencia de las listas al reabrir y el cierre de la sesión. Las pruebas en Linux no certifican estas operaciones nativas.
