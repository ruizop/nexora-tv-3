# Administración del catálogo a distancia

La edición NXTV-0007 se entrega con la sincronización desactivada. Puedes probar el editor desde **Mis listas → Administrar catálogo** o en [la página local](http://localhost:3000/administrar.html) con el servidor en marcha. Funciona en la web y en los lanzadores de Windows y Mac. Los paquetes de Samsung, Android TV y Google TV conservan el catálogo compilado.

## Qué puede hacer cada persona

| Persona | Qué puede hacer | Acceso necesario |
| --- | --- | --- |
| Espectador | Ver televisión, elegir su país y guardar favoritos en su equipo | Ninguna cuenta |
| Colaborador | Preparar un borrador con las señales visibles y su orden | Abrir el editor público |
| Responsable del catálogo | Revisar y aprobar la selección que reciben los usuarios | Permisos para actualizar la rama de catálogo en GitHub |
| Responsable de la aplicación | Incorporar señales nuevas, revisar sus orígenes y cambiar el repositorio configurado | Acceso al código y al proceso de compilación |

El editor genera un archivo local. GitHub controla quién cambia la versión compartida. El PIN +18 no otorga permisos de edición. Nadie adquiere acceso remoto a los dispositivos, al PIN, a los favoritos o a las listas personales. La guía compartida tampoco sirve de control parental. Si falla la conexión con GitHub, pueden volver a aparecer los canales del catálogo local.

## Preparar una propuesta

1. Abre **Mis listas → Administrar catálogo**. El indicador superior identifica la selección cargada. Si esperabas una selección compartida y aparece una advertencia, revisa la conexión antes de modificar nada.
2. Busca por nombre, número o país y marca los canales que quieras incluir. **Dejar solo los resultados** conserva las coincidencias de la búsqueda. **Incluir todos** recupera los canales ocultos. Mueve una señal con las flechas ↑ y ↓. La numeración del control remoto se mantiene.
3. Pulsa **Descargar nexora.json** para conservar el borrador. También puedes copiar su contenido. Los cambios sin guardar se pierden al recargar. Puedes volver a abrir el archivo en **Continuar desde un archivo anterior**.
4. Entrega únicamente ese archivo al responsable. Si tienes permisos, abre el archivo del repositorio, pulsa el lápiz y prepara los cambios en una rama de revisión. Comprueba que los identificadores coincidan antes de pedir la aprobación.

Por ejemplo, esta propuesta muestra TVU primero y TVN 3 después.

```json
{
  "version": 1,
  "ids": ["tvu", "tvn3"]
}
```

El archivo debe ser JSON UTF-8 de hasta 64 KB, con versión 1 y una lista no vacía de identificadores únicos de la edición instalada. Se rechaza el documento completo si contiene otros campos, direcciones nuevas o identificadores desconocidos. Esta selección se aplica al catálogo central. El usuario puede seguir viendo sus listas personales junto a la guía o por separado.

## Activar una prueba con GitHub

1. Usa un repositorio público independiente y dedicado a la guía, por ejemplo `nexora-catalogo`. Evita conectarlo al despliegue de la aplicación. Guarda únicamente `nexora.json` en su raíz. La dirección y el contenido serán públicos. Nunca incluyas contraseñas, datos personales, claves o material privado.
2. Para probar sin afectar la guía compartida usa una rama separada, por ejemplo `prueba`. Abre el archivo y selecciona **Raw**. La ruta debe seguir el formato del ejemplo siguiente. Se admiten nombres de rama simples, sin barras. No uses parámetros, credenciales, redirecciones ni la página de GitHub que contiene `/blob/`.
3. Desde la raíz de Nexora, con las dependencias instaladas, sustituye `TU-USUARIO` y ejecuta en macOS o Linux lo siguiente.

```sh
NEXORA_CATALOG_URL=https://raw.githubusercontent.com/TU-USUARIO/nexora-catalogo/prueba/nexora.json npm run dev
```

En PowerShell puedes ejecutar lo siguiente.

```powershell
$env:NEXORA_CATALOG_URL = "https://raw.githubusercontent.com/TU-USUARIO/nexora-catalogo/prueba/nexora.json"
npm run dev
```

4. Abre [Nexora TV local](http://localhost:3000/), selecciona **Todos** y verifica el orden. Al abrir el editor debería aparecer **Selección de GitHub cargada**. GitHub puede tardar varios minutos en servir una actualización. Prueba a cambiar la propuesta en la rama de prueba y recarga la guía. No hace falta modificar el código al cambiar los identificadores en la misma dirección.
5. Para una vista previa en Vercel, configura la variable de compilación `NEXORA_CATALOG_URL` solo en el entorno **Preview** del proyecto correspondiente y usa una compilación de prueba autorizada. La URL es pública y se incorpora a la aplicación. No otorgues acceso a Vercel a quienes solo deban proponer cambios. Los ejecutables de escritorio deben reconstruirse con la web configurada para consultar esa URL.

Cuando se configure una rama compartida, cada actualización aprobada en ella llegará a quienes usen esa compilación al volver a abrir la guía. Confirma antes de cambiar la selección de usuarios reales.

## Control de acceso y recuperación

- Mantén la aprobación final en la cuenta responsable, con autenticación de dos factores. Un colaborador puede enviar el archivo sin acceso de escritura. Si delegas, restringe la colaboración al repositorio de catálogo. Revisa en GitHub las reglas de protección de la rama antes de conceder permisos de escritura. Quien puede escribir directamente en esa rama puede cambiar la selección compartida.
- Para revocar permisos, usa **Settings → Collaborators** o el apartado de acceso de la organización y revisa también permisos heredados de equipos. Para revertir una selección, recupera el contenido anterior desde el historial del archivo, revísalo y vuelve a aprobarlo.
- Si la URL no responde en 2,5 segundos, la selección falla o el archivo es inválido, se usa la guía local. La consulta omite credenciales y la página de referencia. GitHub recibe la solicitud y la dirección IP. Con la sincronización desactivada Nexora no consulta GitHub al cargar la guía.
- Para desactivar la función elimina la variable de compilación y vuelve a compilar. Las copias antiguas mantienen la URL incorporada. Conserva el control del repositorio mientras haya clientes activos. Para retirar definitivamente una señal, elimínala del inventario y actualiza las instalaciones.
