# Decisiones técnicas

Este documento resume las decisiones de diseño que explican cómo funciona la versión actual de ScraperPEN. Las decisiones antiguas que quedaron sustituidas se resumen aquí para que una persona que llegue al repositorio pueda entender el modelo vigente sin recorrer todo el historial de desarrollo.

## DEC-001. Python y Playwright para la extracción

El acceso al portal se automatiza con Playwright desde Python. La lógica principal de navegación y extracción se mantiene en `src/ScraperPEN.py`.

## DEC-002. SQLite como almacenamiento principal

SQLite conserva el catálogo, las observaciones, los datos resumidos y el historial de consultas. La base de trabajo se encuentra en `data/database/inmobiliario.db`.

## DEC-003. Separar observaciones e intentos

`datos_crudos` almacena valores estadísticos. `log_descargas` registra los intentos y sus resultados. Un intento puede existir aunque no genere una observación.

## DEC-004. Identificar ubicaciones con `(municipio, cp)`

La clave territorial es compuesta porque el código postal no debe tratarse como identificador aislado. Las claves de observaciones, resúmenes y logs referencian el catálogo mediante `(municipio, cp)`.

## DEC-005. Diferenciar el ámbito provincial

La provincia se representa como `Málaga / Todos`, con `tipo_ambito = 'provincia'`. Se consulta directamente en el portal; no se calcula agregando los códigos postales.

## DEC-006. No atribuir datos provinciales a un CP

Cuando una consulta de CP muestra datos provinciales sustitutorios, se registra `sin_datos_cp`. Esos valores no se guardan como observaciones propias del código postal.

## DEC-007. Mantener las observaciones únicas

La combinación `(municipio, cp, periodo, metrica)` identifica una observación de `datos_crudos`. Las nuevas consultas actualizan el valor existente cuando corresponde mediante UPSERT.

## DEC-008. Mantener una tabla resumida

`ProcessData.py` transforma el formato largo de `datos_crudos` al formato ancho de `datos_resumen`, con una fila por `(municipio, cp, periodo)` y tres columnas de métricas. Los valores ausentes permanecen como `NULL`.

## DEC-009. Separar la exportación web

`ExportWebData.py` obtiene los datos de `datos_resumen`, incorpora `tipo_ambito` y genera `web/data/datos_resumen.json`. El dashboard consume el JSON y no accede directamente a SQLite.

## DEC-010. Asignación fija de cuentas y control de cuota

El catálogo tiene 161 ubicaciones distribuidas entre cuatro cuentas: 45, 45, 45 y 26. Cada cuenta tiene un máximo configurado de 45 consultas enviadas por mes natural. La asignación no se recalcula durante una ejecución.

Solo cuenta como consulta enviada un registro de `log_descargas` con `consulta_enviada = 1`. Este indicador se activa al pulsar «Más estadísticas».

## DEC-011. Dos modos de ejecución

- El modo individual recibe una o varias claves `clave_portal` y permite solicitar expresamente una ubicación.
- El modo general se activa con `PEN_EJECUTAR_TODOS_CP=1`; prioriza errores técnicos y ubicaciones no consultadas, y omite las que ya terminaron `completada` o `sin_datos_cp`.

Ambos modos respetan la asignación fija y la cuota disponible.

## DEC-012. Mantener el histórico

Las observaciones y los intentos se conservan. Las transformaciones reconstruyen `datos_resumen` a partir de `datos_crudos`, sin alterar la tabla de observaciones original.

## DEC-013. Mantener responsabilidades separadas

- `ScraperPEN.py`: consulta y extracción.
- `DatabaseManager.py`: acceso y persistencia SQLite.
- `CreateDatabase.py`: definición del esquema.
- `ProcessData.py`: transformación.
- `ExportWebData.py`: exportación para la web.
- `web/`: presentación y visualización.
- `web/assets/js/app.js`: carga de datos, estado de la vista, gráficos y mapa.
- `web/assets/js/location-filter.js`: selección coherente de `(municipio, cp)` y opciones de los filtros.
- `web/assets/js/theme.js`: preferencia de tema, detección del sistema y control accesible.

## DEC-014. Medir la audiencia con Cloudflare Web Analytics

La analítica del dashboard se limita a la medición agregada de visitas mediante el beacon de **Cloudflare Web Analytics**. La analítica no utiliza cookies, almacenamiento local, huellas de navegador ni identificadores personales, por lo que no se muestra un banner de consentimiento de cookies.

El único almacenamiento local propio del dashboard es la preferencia técnica de tema (`scraperpen-theme` en `localStorage`), que solo se escribe cuando la persona usuaria elige un tema, no contiene datos personales y no se envía al servidor. La página `web/privacidad.html` identifica al responsable del tratamiento y describe la finalidad, la base legal, los datos agregados, la conservación, el destinatario, las transferencias internacionales, la preferencia de tema y los derechos de las personas visitantes. El pie de `web/index.html` enlaza esa página y el beacon se carga antes del cierre de `body`.

Las pruebas de `tests/web-shell.test.mjs` verifican la presencia del beacon, el formato del token, su posición y que la política de privacidad cubre responsable, base legal, conservación, transferencias internacionales, ausencia de consentimiento y almacenamiento de la preferencia de tema. El despliegue sigue realizándose en **GitHub Pages**; Cloudflare se emplea únicamente para la analítica.

## DEC-015. Tema claro y oscuro accesible

El dashboard ofrece un tema claro y otro oscuro con un control accesible en la barra lateral. Si no existe una elección explícita, se respeta `prefers-color-scheme`; si la persona usuaria cambia el tema, la preferencia se conserva entre visitas en `localStorage` bajo la clave `scraperpen-theme`. El tema se aplica en el `<head>` antes de la hoja de estilos para evitar cambios visuales bruscos al cargar. Los colores de textos, controles, foco, gráficos, mapa y leyendas se definen con variables CSS y reglas específicas para el tema oscuro, o se recalculan al cambiar de tema, para mantener contraste y significado en ambos modos. `web/assets/js/theme.js` y `tests/theme.test.mjs` cubren la resolución, la lectura y escritura de la preferencia y el respaldo cuando el almacenamiento está bloqueado.

## DEC-016. Accesibilidad y legibilidad de la interfaz

Los selectores personalizados de periodo, municipio y código postal se comportan como listbox: las flechas e Inicio/Fin recorren las opciones, Enter o Espacio confirman, Escape cierra y devuelve el foco al control, y la opción activa se desplaza a la vista. Las cifras numéricas de KPI, ranking, ejes, tooltips y simulador usan `useGrouping: 'always'` para mostrar separador de miles también en valores de cuatro cifras, sin añadir decimales a los indicadores.

En anchos móviles la navegación envuelve sus pestañas, evita recortes y marca la vista activa con `aria-current="page"` sin generar desplazamiento horizontal en el contenido principal.

## DEC-017. Exploración táctil de los gráficos de líneas

Los gráficos de líneas de Resumen y de Códigos postales escuchan eventos pointer de tacto y lápiz sobre el SVG. Al deslizar el dedo se busca el punto con valor más cercano en horizontal, se resalta con la clase `active` y se actualiza el tooltip del periodo y la métrica, manteniéndolo dentro de los límites del contenedor. Los gestos principalmente verticales se dejan a la página para no bloquear el desplazamiento y `touch-action: pan-y` mantiene el scroll nativo. Al soltar o cancelar el gesto se oculta el tooltip y se limpia el punto activo. Los eventos de ratón se ignoran en esta capa para conservar el hover, el foco y la navegación por teclado en escritorio.

## Actualización de este documento

Cuando cambie una regla estructural, se debe actualizar la decisión correspondiente y revisar los documentos de arquitectura, base de datos, diccionario de datos y operaciones.
