# Guía de operaciones

Esta guía explica cómo instalar ScraperPEN, configurar el entorno, ejecutar consultas, actualizar los datos y abrir el dashboard.

## 1. Requisitos

- Python instalado.
- Acceso al Portal Estadístico del Notariado.
- Las cuentas necesarias para realizar las consultas.
- Las dependencias indicadas en `requirements.txt`.
- Chromium instalado mediante Playwright.

Los ejemplos de comandos están escritos para PowerShell en Windows.

## 2. Preparar el entorno

Desde la raíz del repositorio:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m playwright install chromium
```

## 3. Configurar las cuentas

Copia `.env.example` con el nombre `.env` y completa los datos de acceso:

```dotenv
PEN_USER_1_EMAIL=
PEN_USER_1_PASSWORD=
PEN_USER_2_EMAIL=
PEN_USER_2_PASSWORD=
PEN_USER_3_EMAIL=
PEN_USER_3_PASSWORD=
PEN_USER_4_EMAIL=
PEN_USER_4_PASSWORD=
PEN_CP_PRUEBA=29710
PEN_EJECUTAR_TODOS_CP=0
```

El programa busca las variables de las cuentas según la asignación `cuenta_1` a `cuenta_4` que figura en SQLite. No introduzcas las credenciales en el código fuente.

## 4. Ejecutar consultas

### 4.1. Consultar un código postal

```powershell
python -m src.ScraperPEN 29001
```

### 4.2. Consultar varias ubicaciones

```powershell
python -m src.ScraperPEN 29001 29002
```

Los argumentos son claves `clave_portal` del catálogo. La cuenta correspondiente se obtiene de SQLite.

### 4.3. Ejecutar el modo de prueba por defecto

Si no se indican argumentos y `PEN_EJECUTAR_TODOS_CP=0`, se consulta la ubicación indicada en `PEN_CP_PRUEBA`. Si no se configura, el valor predeterminado es `29710`.

### 4.4. Ejecutar el modo general

Activa la variable para la sesión actual de PowerShell:

```powershell
$env:PEN_EJECUTAR_TODOS_CP = "1"
python -m src.ScraperPEN
```

Al terminar, vuelve al modo de prueba:

```powershell
$env:PEN_EJECUTAR_TODOS_CP = "0"
```

El modo general selecciona primero las ubicaciones cuyo último intento fue `error` y después las que nunca se han consultado. Omite las que terminaron `completada` o `sin_datos_cp`.

## 5. Cómo funciona el control de consultas

El proyecto utiliza cuatro cuentas con asignación fija. Cada cuenta tiene un máximo de 45 consultas enviadas por mes natural.

`log_descargas.consulta_enviada` indica si se pulsó «Más estadísticas»:

- `0`: el proceso falló antes de enviar la consulta.
- `1`: la consulta se envió y cuenta para el límite mensual.

Las ubicaciones no se reasignan automáticamente a otra cuenta. Si una cuenta no tiene cuota disponible, las ubicaciones que no pueda procesar quedan pendientes.

## 6. Procesar y exportar los datos

El scraper ejecuta el procesamiento y la exportación al finalizar. También se pueden ejecutar por separado:

```powershell
python -m src.ProcessData
python -m src.ExportWebData
```

El primer comando reconstruye `datos_resumen` desde `datos_crudos`. El segundo genera:

```text
web/data/datos_resumen.json
```

El archivo JSON es el conjunto de datos que carga el dashboard.

## 7. Abrir el dashboard en local

Desde la raíz del proyecto:

```powershell
python -m http.server 8000 --directory web
```

Abre `http://localhost:8000` en el navegador. No abras `index.html` directamente desde el explorador de archivos: la aplicación necesita cargar el JSON y el GeoJSON mediante peticiones HTTP.

La barra lateral incluye un control accesible para alternar entre tema claro y oscuro. Si no se ha elegido nada, se respeta la preferencia del sistema operativo; al usar el control, la elección se guarda en `localStorage` con la clave `scraperpen-theme` y se recupera en la siguiente visita. Para comprobar ambos temas, revisa el resumen, los códigos postales con el mapa y el simulador en escritorio y móvil, incluidos estados vacíos y foco de teclado. La preferencia no se envía al servidor ni contiene datos personales.

En la vista **Códigos postales**, el selector de municipio filtra el listado de códigos postales. Al abrir la vista se preseleccionan **Málaga** y el CP **29010**, con el periodo más reciente disponible. Si el 29010 no existiera en la exportación, se elige el primer CP de Málaga; si el municipio tampoco tuviera datos, se usa el primer municipio disponible. Al cambiar de municipio se conserva el código postal si pertenece al nuevo municipio; en caso contrario se selecciona el primero disponible y se recalculan el periodo, los indicadores, el gráfico y el mapa. La vista de resumen provincial no se ve afectada por este filtro.

En el mapa se puede arrastrar para desplazar la vista y ampliar con los botones `+` / `−`, con la pinza táctil o con `Ctrl/⌘` + rueda. La rueda o el trackpad sin modificador desplazan la página aunque el puntero esté sobre el mapa. Con el mapa enfocado, las teclas `+` / `−` y las flechas controlan el zoom y el desplazamiento. El botón de restablecer vista devuelve la extensión provincial sin cambiar el municipio ni el código postal seleccionados.

En los gráficos de líneas de **Resumen** y **Códigos postales**, en pantalla táctil se puede deslizar el dedo horizontalmente para recorrer los puntos y ver el tooltip con el periodo y el valor; el tooltip se mantiene dentro del gráfico y se oculta al soltar. El gesto vertical sigue desplazando la página con normalidad. En escritorio se mantienen el hover, el foco y la navegación por teclado sobre los puntos.

Al revisar el dashboard en local, comprueba también:

- En los selectores de periodo, municipio y código postal, que las flechas e Inicio/Fin recorren las opciones, Enter o Espacio confirman, Escape cierra devolviendo el foco al botón y la opción activa permanece visible.
- Que los KPI, el ranking, los ejes, los tooltips y el simulador muestran separador de miles en valores de cuatro cifras (por ejemplo, `3.317` y `12.345`), sin decimales añadidos a los KPI.
- En una ventana de 390 px de ancho, que las tres secciones de la navegación se ven completas, la vista activa permanece visible y la página no adquiere desplazamiento horizontal.
- En móvil o con emulación táctil, que deslizar horizontalmente sobre los gráficos de Resumen y Códigos postales actualiza el tooltip sin salirse del gráfico, que al soltar se oculta y que el gesto vertical continúa desplazando la página.

## 8. Actualizar los archivos publicados

Cuando se incorporen nuevas observaciones:

1. Ejecuta el scraper para las ubicaciones que quieras actualizar.
2. Comprueba los resultados en SQLite.
3. Ejecuta `python -m src.ProcessData`.
4. Ejecuta `python -m src.ExportWebData`.
5. Comprueba que se ha actualizado `web/data/datos_resumen.json`.
6. Abre el dashboard en local y revisa los indicadores, gráficos y mapa.
7. Si has modificado `web/assets/css/styles.css`, `web/assets/js/app.js`, `web/assets/js/location-filter.js` o `web/assets/js/theme.js`, actualiza el parámetro `?v=` correspondiente en `web/index.html` y `web/privacidad.html` antes de publicar. Así se evita que el navegador reutilice una versión antigua del código.
8. Incorpora al repositorio los cambios de los archivos web que correspondan.

El archivo `web/data/malaga.geojson` debe permanecer en la ruta esperada por la aplicación.

## 9. Comprobaciones de SQLite

Para comprobar la integridad de la base:

```sql
PRAGMA integrity_check;
PRAGMA foreign_key_check;
```

El primer comando debe devolver `ok`. El segundo no debe devolver filas.

Antes de realizar cambios estructurales, crea una copia de seguridad y comprueba el esquema. `CreateDatabase.py` incluye funciones de preparación y migración del modelo; no ejecutes una inicialización sobre una base con histórico sin revisar antes qué operación se va a realizar.

## 10. Interpretar los resultados

- `completada`: consulta correcta con datos propios del ámbito.
- `sin_datos_cp`: el portal no ha proporcionado datos propios del código postal y ha mostrado datos provinciales sustitutorios.
- `error`: se produjo un problema técnico; revisa `observaciones` y `consulta_enviada`.

El scraper espera a que el informe quede asociado al CP seleccionado, detecta los avisos de sustitución provincial y rechaza series de compraventas anómalas que puedan corresponder a datos nacionales o provinciales. Si la descarga del PDF falla pero las tablas están disponibles, la consulta se guarda como `completada` y la observación indica `PDF no disponible`.

La fila provincial `Málaga / Todos` es independiente de las filas de códigos postales.

## 11. Analítica y privacidad

El dashboard se publica en GitHub Pages en `https://mariaortunor.github.io/ScraperPEN/` con el beacon de **Cloudflare Web Analytics**. La medición es agregada, no utiliza cookies ni almacenamiento local y no requiere banner de consentimiento. El único almacenamiento local propio del dashboard es la preferencia de tema (`scraperpen-theme`), que solo se crea al usar el control de tema y no contiene datos personales.

### 11.1. Comprobación local

```powershell
node --test tests/*.test.mjs
```

Las pruebas verifican que `web/index.html` carga el beacon, que el token tiene el formato esperado, que el script se coloca antes de `</body>`, que `web/privacidad.html` existe, describe la herramienta, identifica responsable, base legal, conservación, destinatario, transferencias, ausencia de consentimiento y almacenamiento de la preferencia de tema, y ofrece una vuelta al dashboard, que la analítica no usa cookies y que solo `theme.js` guarda la preferencia de tema, que el tema se aplica antes de los estilos y que el control es accesible, que la navegación incluye el simulador de compra con sus controles y su tabla de resultados y que el selector de municipio mantiene la identidad `(municipio, cp)` y recalcula los códigos disponibles, y que el mapa conserva el arrastre, la pinza táctil, el teclado, el zoom con `Ctrl/⌘` + rueda sin capturar el scroll de la página y el restablecimiento de la vista provincial. También comprueban el manejo de los selectores con teclado, el separador de miles, la exploración táctil de los gráficos de líneas sin bloquear el desplazamiento vertical y que la navegación móvil no recorte secciones. El flujo de GitHub Actions ejecuta estas pruebas antes de publicar cuando cambian `web/`, `tests/` o el propio workflow; un cambio solo de documentación no lo relanza.

### 11.2. Comprobación en producción

1. Abre `https://mariaortunor.github.io/ScraperPEN/` en una ventana privada.
2. En las herramientas de desarrollo, abre **Network** y filtra por `cloudflareinsights`.
3. Comprueba que se cargan estos dos recursos:
   - `https://static.cloudflareinsights.com/beacon.min.js`, que devuelve `200` en la comprobación realizada.
   - `https://cloudflareinsights.com/cdn-cgi/rum`, que se completa sin errores; en la comprobación realizada devolvió `204`.
4. En **Application**, revisa **Cookies**, **Local Storage** y **Session Storage**. No debe haber cookies ni entradas de analítica. En **Local Storage** solo puede aparecer `scraperpen-theme` si has usado el control de tema.
5. Comprueba que el pie enlaza `privacidad.html`, que la página legal carga correctamente y que respeta el tema elegido.
6. En el panel de Cloudflare Web Analytics, confirma que el sitio recibe visitas una vez superado el periodo de agregación. La ausencia de datos inmediatos no implica un fallo.

Última comprobación de red: **1 de diciembre de 2026**, sobre el commit `c1d1049` ([run 46715710431](https://github.com/MariaOrtunoR/ScraperPEN/actions/runs/46715710431)): beacon `200`, petición RUM `204`, sin cookies ni almacenamiento local de analítica, y enlace de privacidad operativo. La preferencia de tema se incorporó después y se documentó en la política de privacidad. La confirmación de visitas en el panel de Cloudflare sigue pendiente y requiere acceso humano a la cuenta.

Si falla la carga del beacon, revisa el token de `web/index.html`, la URL publicada y el bloqueo de analítica del navegador. Si se cambia de proveedor de analítica, deben actualizarse el beacon, la política de privacidad, este documento y las pruebas.
