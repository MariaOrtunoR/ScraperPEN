# ScraperPEN

> Extracción, almacenamiento, procesamiento y visualización de estadísticas inmobiliarias de la provincia de Málaga a partir del Portal Estadístico del Notariado.

**[Ver demo](https://mariaortunor.github.io/ScraperPEN/)**

![Vista general del dashboard de ScraperPEN](docs/images/dashboard-preview-1920x900.png)

## Sobre el proyecto

**ScraperPEN** reúne el proceso completo de obtención y publicación de estadísticas inmobiliarias de la provincia de Málaga. El proyecto consulta el Portal Estadístico del Notariado mediante un navegador automatizado, conserva el histórico en SQLite, transforma las observaciones en una tabla resumida y publica los resultados en un dashboard estático.

El repositorio incluye tanto la automatización de extracción como la aplicación web que presenta los datos. La web no accede directamente a la base de datos: consume un JSON generado a partir de las observaciones procesadas.

La información disponible corresponde a **pisos de segunda mano** y cubre tanto el ámbito provincial como los códigos postales incluidos en el catálogo del proyecto.

## Objetivos

- Automatizar las consultas al portal y reducir el trabajo manual de recopilación.
- Conservar un histórico de observaciones e intentos que permita auditar qué se consultó y qué se obtuvo.
- Separar los datos estadísticos de los registros de ejecución y control de cuotas.
- Mantener la identidad territorial mediante la combinación `(municipio, cp)`.
- Exportar los datos a un formato estático que pueda publicarse en GitHub Pages.
- Ofrecer una consulta clara de la evolución provincial y por código postal mediante indicadores, gráficos y un mapa.
- Garantizar un diseño adaptable a escritorio, tableta y móvil.

## Solución desarrollada

### Extracción automatizada (Python)

`src/ScraperPEN.py` utiliza Playwright para iniciar sesión en el portal, seleccionar las ubicaciones del catálogo, descargar los informes disponibles y extraer las métricas estadísticas. Las credenciales se cargan desde `.env` y nunca se escriben en el código ni en los registros.

El proyecto trabaja con cuatro cuentas de asignación fija. Cada cuenta tiene un máximo configurado de 45 consultas enviadas por mes natural, y una consulta solo consume cuota cuando se pulsa «Más estadísticas».

### Procesamiento y almacenamiento (SQLite)

SQLite conserva el catálogo de ubicaciones, las observaciones de `datos_crudos`, la tabla resumida `datos_resumen` y el historial de intentos de `log_descargas`.

`src/ProcessData.py` transforma el formato largo de `datos_crudos` en una fila por `(municipio, cp, periodo)` con las métricas `precio_m2`, `compraventas` e `importe_medio`. Los valores ausentes se mantienen como `NULL`.

`src/ExportWebData.py` incorpora el tipo de ámbito y genera `web/data/datos_resumen.json`, el archivo que consume el dashboard.

### Dashboard web estático

La aplicación vive en `web/` y está desarrollada con HTML, CSS y JavaScript sin frameworks. Los datos se cargan mediante `fetch`, los gráficos se dibujan con SVG y el mapa utiliza Leaflet con geometrías GeoJSON de los códigos postales de Málaga. El diseño se adapta a escritorio, tablet y móvil, y el mapa permite arrastrar, ampliar con botones, pinza táctil o `Ctrl/⌘` + rueda y volver a la vista provincial; la rueda o el trackpad sin modificador siguen desplazando la página. La vista de códigos postales filtra primero por municipio y después por código postal, de modo que solo se ofrecen los códigos del municipio elegido. En pantallas táctiles, tocar un código postal muestra una leyenda persistente con su valor y resalta el CP seleccionado hasta tocar otro CP, una zona vacía del mapa o el botón de cierre; en escritorio se conserva el tooltip al pasar el cursor. Los gráficos de líneas usan marcas redondas en el eje Y (pasos de 1, 2 o 5 por una potencia de 10) con separador de miles y el límite superior siempre por encima del máximo de la serie. Cada tarjeta KPI de Resumen y Códigos postales muestra, en la misma línea que el valor principal y a la derecha, la etiqueta breve «% var. semestral» seguida de la variación porcentual respecto al periodo de referencia cuando hay datos suficientes: compara los seis meses terminados en el mes seleccionado con los seis meses anteriores, pondera los precios por compraventas y calcula la superficie estimada en cada ventana antes de compararla. A la izquierda de la etiqueta hay un icono de información «i» que abre una ayuda contextual accesible con el detalle del cálculo y la fórmula. La cuadrícula reduce columnas en pantallas estrechas y, si aun así no cabe, la variación envuelve a una línea inferior alineada a la derecha sin solaparse. Si falta algún mes o dato necesario, la tarjeta no muestra ni el icono, ni la etiqueta, ni la variación. Incluye además un simulador de compra que calcula cuota, entrada, gastos de compra y ahorro mínimo para un rango de precios, teniendo en cuenta los gastos fijos mensuales y el ITP; cada campo editable incorpora un icono de información con ayuda contextual accesible mediante puntero, teclado y toque. Los selectores personalizados de periodo, municipio y código postal se manejan con teclado y reflejan la opción activa; las cifras de la interfaz fuerzan el separador de miles también en valores de cuatro cifras. En móvil la navegación envuelve sus pestañas para que las tres secciones se vean completas sin provocar desplazamiento horizontal y los menús de los filtros se ajustan al ancho visible.

El dashboard incorpora tema claro y oscuro con un botón minimalista accesible en la cabecera de la barra lateral, arriba a la derecha junto al título «Secciones». El botón comparte el contorno, el fondo al pasar el cursor y el color de icono de la barra lateral, sin caja ni texto visibles, y muestra una luna o un sol en trazo fino según el tema activo. Se anuncia como interruptor «Modo oscuro», refleja su estado con `aria-checked` y su título describe la acción disponible. Sin elección explícita se respeta `prefers-color-scheme`; si se elige un tema, la preferencia se guarda en `localStorage` bajo la clave `scraperpen-theme` y se aplica antes de cargar los estilos para evitar destellos al abrir la página. `web/assets/js/theme.js` aplica el tema y avisa del cambio; `app.js` vuelve a pintar el mapa con la paleta correspondiente.

La página incluye metadatos Open Graph y Twitter Card con una vista previa social de 1200 × 800 px (3:2) basada en el favicon (`web/assets/img/social-preview-favicon-1200x800.png`) para que LinkedIn y otras redes muestren una tarjeta con imagen al compartir la URL sin franjas vacías en la miniatura.

La publicación se realiza en **GitHub Pages** mediante el flujo de trabajo de `.github/workflows/main.yml`.

### Analítica y privacidad

La medición de audiencia se realiza con el beacon de **Cloudflare Web Analytics**, que no utiliza cookies ni almacenamiento local y no identifica a las personas visitantes. No se emplea Google Analytics ni se muestra un banner de consentimiento de cookies porque no hay cookies que aceptar. El único almacenamiento local propio del dashboard es la preferencia técnica de tema (`scraperpen-theme`), que no contiene datos personales ni se envía al servidor.

La página [Política de privacidad](web/privacidad.html) identifica al responsable del tratamiento y describe la finalidad, la base legal, los datos agregados, la conservación, el destinatario y las transferencias internacionales, la preferencia de tema y los derechos de las personas visitantes. El pie del dashboard enlaza esa página.

## Funcionalidades

- **Resumen general**
  - Indicadores provinciales de importe medio, compraventas, precio por metro cuadrado y superficie media estimada.
  - Variación porcentual de cada KPI frente a los seis meses anteriores, calculada con dos ventanas agregadas de seis meses y ponderación por compraventas en los indicadores de precio, con icono de información accesible que detalla el cálculo.
  - Evolución mensual del mercado provincial con selector de métrica. En móvil, deslizar el dedo sobre el gráfico recorre los puntos y actualiza el tooltip; el gesto vertical sigue desplazando la página. El eje Y reparte marcas redondas (por ejemplo, 0, 1.000, 2.000, 3.000) con separador de miles.
  - Ranking de los cinco códigos postales principales, con acceso a la vista de Códigos postales mediante un botón con icono SVG de redirección coherente en escritorio, tablet y móvil.

- **Códigos postales**
  - Al abrir la vista se preseleccionan **Málaga** y el código postal **29010**.
  - Selector de municipio, selector de código postal y selector de periodo.
  - Los códigos postales disponibles se recalculan al cambiar de municipio; la selección mantiene siempre la pareja `(municipio, cp)` válida.
  - Los selectores funcionan con ratón, táctil y teclado: las flechas e Inicio/Fin recorren las opciones, Enter o Espacio confirman, Escape cierra devolviendo el foco al control y la opción activa se desplaza a la vista.
  - Indicadores propios de la ubicación seleccionada con separador de miles en los KPI.
  - Variación porcentual de cada KPI del código postal respecto a los seis meses anteriores, con las mismas ventanas de seis meses, ponderación y comprobaciones individuales de disponibilidad que en Resumen, también con icono de información accesible.
  - Evolución mensual del importe medio, las compraventas y el precio por metro cuadrado, explorable deslizando el dedo en móvil.
  - Mapa interactivo con los indicadores por código postal, selector de métrica, arrastre, zoom con botones, pinza táctil o `Ctrl/⌘` + rueda (sin bloquear el desplazamiento de la página), teclado (`+` / `−` y flechas con el mapa enfocado) y vuelta a la vista provincial.
  - En dispositivos sin hover, la leyenda del CP tocado permanece visible con su valor, destaca el código seleccionado y se cierra al tocar otro CP, una zona vacía o el control de cierre. En escritorio se mantiene el tooltip al pasar el cursor.

- **Simulador de compra**
  - Variables de sueldo neto, gastos fijos mensuales, ahorro actual, porcentaje máximo de cuota, plazo, interés anual y porcentaje financiado.
  - Porcentaje máximo de cuota y plazo mediante deslizadores: la cuota se mueve entre 0 y 40 % (35 % por defecto, como referencia del límite bancario habitual del 30–35 %) y el plazo entre 1 y 40 años.
  - Gastos de compra ajustables: ITP general de Andalucía y un importe fijo para notaría, registro y gestoría.
  - Rango de precios configurable con tabla de entrada, gastos de compra, hipoteca, cuota y ahorro mínimo.
  - Iconos de información pequeños junto a cada campo editable: la ayuda explica qué introducir y cómo afecta al cálculo (suma de salarios netos de quienes solicitan la hipoteca, gastos fijos como préstamos y seguros, límite de endeudamiento que fija el banco, etc.), se superpone sin desplazar el formulario, se abre con hover, foco, Enter/Espacio o toque, se cierra con Escape o al salir, y asocia el texto al control sin enfocar el campo.
  - La cuota y el ahorro se colorean en verde o rojo según sean viables.
  - Cálculo orientativo mediante amortización francesa. No incluye tasación, seguros ni tipos reducidos de ITP.

- **Tema claro y oscuro**
  - Botón minimalista accesible en la cabecera de la barra lateral, junto a «Secciones», con luna o sol SVG en el color de la barra lateral.
  - Respeto de la preferencia del sistema y persistencia de la elección en el navegador.
  - Actualización coherente de indicadores, gráficos, mapa, leyendas y simulador.

- **Histórico y control**
  - Conservación de observaciones, intentos y resultados en SQLite.
  - Registro de consultas enviadas para respetar la cuota mensual de cada cuenta.
  - Exportación reproducible desde la base de datos al JSON del dashboard.

## Tecnologías utilizadas

| Tecnología | Utilización |
|---|---|
| Python | Automatización, procesamiento y exportación |
| Playwright | Navegación automatizada y descarga de informes |
| pandas | Transformación y agregación de datos |
| openpyxl | Lectura y escritura de archivos Excel |
| python-dotenv | Carga de la configuración local y las credenciales |
| SQLite | Catálogo, observaciones, resúmenes e historial de consultas |
| HTML | Estructura de la aplicación web |
| CSS | Diseño responsive, componentes visuales y accesibilidad |
| JavaScript | Carga de datos, filtros, cálculos y gráficos SVG |
| Leaflet | Mapa interactivo de códigos postales |
| JSON | Exportación web de los datos procesados |
| GeoJSON | Geometrías de los códigos postales de Málaga |
| Node.js | Pruebas automatizadas de la estructura web |
| GitHub Actions | Publicación automática en GitHub Pages |
| Cloudflare Web Analytics | Medición de audiencia sin cookies ni datos personales |

## Datos y fuentes

Los datos proceden del **Portal Estadístico del Notariado**, desarrollado por el Consejo General del Notariado, y corresponden a operaciones sobre pisos de segunda mano.

**Fuente:** «Según datos del Consejo General del Notariado, disponibles en su [Portal Estadístico](https://penotariado.com/inmobiliario/)».

- **Ámbito geográfico:** provincia de Málaga y códigos postales incluidos en el catálogo.
- **Periodo incluido en la exportación actual:** junio de 2025 – septiembre de 2026.
- **Identidad territorial:** cada ubicación se identifica por `(municipio, cp)`; la provincia se representa como `Málaga / Todos`.
- **Datos personales:** el proyecto no publica datos personales; trabaja con estadísticas agregadas del mercado inmobiliario.

### Datos incluidos en la versión actual

La exportación incluida en `web/data/datos_resumen.json` corresponde a la última generación disponible en el repositorio. Como referencia, la copia revisada el **27 de noviembre de 2026** contiene:

| Elemento | Resultado |
|---|---:|
| Ubicaciones del catálogo SQLite | 161 |
| Códigos postales del catálogo | 160 |
| Ámbito provincial | 1 |
| Filas de `datos_crudos` | 2.742 |
| Filas de `datos_resumen` | 914 |
| Intentos registrados en `log_descargas` | 232 |
| Ubicaciones con datos en el JSON | 63 |
| Periodo estadístico incluido | Junio de 2025 – septiembre de 2026 |

El JSON contiene observaciones de **62 códigos postales** y una ubicación provincial. El catálogo incluye más códigos postales que los que tienen observaciones disponibles en la exportación. Por eso, el selector del dashboard muestra los códigos postales del municipio seleccionado que tienen datos en el JSON; los códigos sin observaciones no aparecen como opciones de consulta.

Estas cifras describen una copia concreta de la base de datos y pueden cambiar al actualizar el histórico y volver a generar la exportación.

**Limitaciones de los datos:** la cobertura depende de las consultas realizadas y de la respuesta del portal. Algunos códigos postales pueden no tener observaciones propias, y los valores ausentes se conservan como `NULL` en lugar de estimarse.

## Estructura del repositorio

```text
ScraperPEN/
├── data/                       # Datos locales de trabajo (no versionados)
│   ├── database/
│   ├── raw/
│   │   ├── excel/
│   │   └── pdf/
│   └── processed/
├── docs/                       # Documentación del proyecto
│   ├── architecture.md
│   ├── database.md
│   ├── data_dictionary.md
│   ├── decisions.md
│   ├── operations.md
│   └── images/
├── resources/                  # Recursos de referencia usados durante el desarrollo
├── src/
│   ├── ScraperPEN.py
│   ├── CreateDatabase.py
│   ├── DatabaseManager.py
│   ├── ProcessData.py
│   └── ExportWebData.py
├── tests/
│   ├── kpi-variation.test.mjs   # Pruebas de variaciones porcentuales de los KPI
│   ├── location-filter.test.mjs # Pruebas del filtrado por municipio y CP
│   ├── theme.test.mjs           # Pruebas de la preferencia de tema
│   └── web-shell.test.mjs       # Pruebas de la estructura y la analítica web
├── web/
│   ├── index.html
│   ├── privacidad.html
│   ├── assets/
│   │   ├── css/styles.css
│   │   └── js/
│   │       ├── app.js
│   │       ├── kpi-variation.js
│   │       ├── location-filter.js
│   │       └── theme.js
│   └── data/
│       ├── datos_resumen.json
│       └── malaga.geojson
├── .github/workflows/main.yml  # Publicación en GitHub Pages
├── .env.example
├── .gitignore
├── requirements.txt
├── LICENSE
└── README.md
```

## Ejecución local

### Requisitos

- Python 3.10 o superior para ejecutar el scraper, procesar los datos y servir la web.
- Node.js 22 o superior para ejecutar las pruebas.
- Las dependencias de `requirements.txt` y Chromium instalado mediante Playwright para las consultas al portal.

### Abrir la aplicación web

No es necesario ejecutar el scraper para abrir el dashboard si ya están presentes los archivos JSON y GeoJSON. Desde la raíz del proyecto:

```powershell
python -m http.server 8000 --directory web
```

Después, abrir [http://localhost:8000](http://localhost:8000).

Es necesario usar un servidor HTTP porque la aplicación carga los datos mediante `fetch`. Abrir `web/index.html` directamente como archivo puede impedir esas peticiones.

### Preparar el scraper

#### 1. Crear el entorno e instalar dependencias

En PowerShell, desde la raíz del repositorio:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m playwright install chromium
```

#### 2. Configurar las cuentas

Copia `.env.example` como `.env` y completa las variables de las cuentas que tengas configuradas para el portal. El scraper utiliza cuatro identificadores internos de cuenta (`cuenta_1` a `cuenta_4`):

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

El archivo `.env` contiene configuración local y no forma parte del repositorio.

#### 3. Ejecutar una ubicación concreta

```powershell
python -m src.ScraperPEN 29001
```

También se pueden indicar varias claves de ubicación:

```powershell
python -m src.ScraperPEN 29001 29002
```

Los argumentos se resuelven mediante el campo `clave_portal` del catálogo SQLite.

#### 4. Ejecutar el modo general

Para habilitar el modo general en la sesión actual de PowerShell:

```powershell
$env:PEN_EJECUTAR_TODOS_CP = "1"
python -m src.ScraperPEN
```

Al terminar, se puede devolver el modo de prueba:

```powershell
$env:PEN_EJECUTAR_TODOS_CP = "0"
```

El modo general prioriza ubicaciones cuyo último intento terminó con error y después ubicaciones que todavía no se han consultado. No vuelve a incluir automáticamente ubicaciones cuyo último estado sea `completada` o `sin_datos_cp`.

### Actualizar los datos del dashboard

El flujo de actualización es:

```powershell
python -m src.ProcessData
python -m src.ExportWebData
```

- `ProcessData.py` transforma `datos_crudos` en `datos_resumen`.
- `ExportWebData.py` genera `web/data/datos_resumen.json`.

El JSON contiene los datos que consume directamente la aplicación web. Para que el dashboard muestre una actualización, el JSON generado debe estar disponible en `web/data/` junto con `malaga.geojson`.

### Ejecutar las pruebas

```powershell
node --test tests/*.test.mjs
```

Las pruebas comprueban la estructura del sitio, la presencia del beacon de Cloudflare Web Analytics, el formato de su token, la posición del script, la página de privacidad enlazada desde el pie y que esa página identifica responsable, base legal, conservación, transferencias internacionales, ausencia de consentimiento y almacenamiento de la preferencia de tema. También verifican que el tema se aplica antes de los estilos, que el botón de tema es accesible, conserva su nombre y refleja el estado con `aria-checked`, que la leyenda del mapa reserva ancho para el gradiente y no se recorta, que la preferencia respeta el sistema cuando no hay elección explícita, que el TOP 5 mantiene separados sus puestos y que su acceso a códigos postales usa un icono SVG de redirección en lugar de un emoji, que el simulador de compra está presente en la navegación y que declara sus variables y su tabla de resultados, que los selectores mantienen la pareja `(municipio, cp)` y que el mapa conserva arrastre, zoom táctil y de teclado, `Ctrl/⌘` + rueda sin bloquear el scroll de la página y el control de vuelta a la vista provincial. Además comprueban el manejo de los selectores con teclado, el separador de miles, la exploración táctil de los gráficos de líneas sin bloquear el desplazamiento vertical, las marcas redondas del eje Y, la leyenda persistente del CP en el mapa táctil, los iconos de ayuda accesibles del simulador, los objetivos táctiles y el ajuste de menús al viewport, y que la navegación móvil no recorte secciones. Las pruebas de `kpi-variation.test.mjs` cubren las ventanas de seis meses, las medias ponderadas de importe medio y precio por m², la suma de compraventas, la superficie estimada de ambos periodos, los meses ausentes o desconocidos, la disponibilidad por indicador, los denominadores cero en ambas ventanas, las variaciones positivas, negativas y nulas, la presentación de variaciones pequeñas, el cambio de mes seleccionado y la integración en las tarjetas.

## Validación y calidad

- Pruebas automatizadas con Node.js sobre la estructura del dashboard y la integración de la analítica sin cookies.
- Comprobación de que el JSON de datos se puede parsear y de que el dashboard carga correctamente mediante un servidor HTTP local.
- Comprobaciones de integridad de SQLite con `PRAGMA integrity_check` y `PRAGMA foreign_key_check` cuando se modifica la base de datos.
- Respeto de la asignación fija de cuentas y del límite mensual de consultas enviadas.
- Conservación del histórico de `datos_crudos` y de los intentos de `log_descargas`.
- Página de privacidad publicada y enlazada desde el pie, sin cookies ni banner de consentimiento.
- Revisión del dashboard en tema claro y oscuro, en escritorio y móvil, incluidos estados vacíos y preferencia de tema.

## Limitaciones y posibles mejoras

- La actualización de datos es un proceso manual que depende de la disponibilidad del portal y de la cuota de las cuentas.
- El catálogo incluye más códigos postales que los que tienen observaciones propias en la exportación actual.
- La superficie media es una estimación derivada de `importe_medio / precio_m2`; no es una medición directa de la superficie de cada vivienda.
- El dashboard es estático y no ofrece consultas en tiempo real ni un backend de agregación.
- Como mejoras futuras se podrían ampliar las pruebas de datos, añadir auditorías de accesibilidad en CI y explorar nuevas visualizaciones de cobertura territorial.

## Documentación

- [Arquitectura](docs/architecture.md): cómo se conectan los componentes.
- [Base de datos](docs/database.md): tablas, claves y relaciones de SQLite.
- [Diccionario de datos](docs/data_dictionary.md): significado de campos e indicadores.
- [Decisiones técnicas](docs/decisions.md): criterios de diseño del proyecto.
- [Guía de operaciones](docs/operations.md): instalación, ejecución y actualización.

## Licencia

Este proyecto está publicado bajo la licencia MIT.

Copyright (c) 2026 MariaOrtunoR.

El texto completo está en [LICENSE](LICENSE).

> **Sobre los datos:** la licencia MIT cubre **únicamente el código** (Python, HTML, CSS y JavaScript). Las estadísticas inmobiliarias proceden del Portal Estadístico del Notariado, según datos del Consejo General del Notariado disponibles en su [Portal Estadístico](https://penotariado.com/inmobiliario/), y las geometrías de sus fuentes originales; su reutilización se rige por las condiciones de dichos organismos, no por esta licencia.

---

*Proyecto desarrollado por **MariaOrtunoR** como parte de mi portfolio de Data Analytics & Business Intelligence.*
