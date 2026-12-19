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
- `web/assets/js/kpi-variation.js`: cálculo compartido de las variaciones porcentuales de los KPI con ventanas consecutivas de seis meses.
- `web/assets/js/location-filter.js`: selección coherente de `(municipio, cp)` y opciones de los filtros.
- `web/assets/js/theme.js`: preferencia de tema, detección del sistema y control accesible.

## DEC-014. Medir la audiencia con Cloudflare Web Analytics

La analítica del dashboard se limita a la medición agregada de visitas mediante el beacon de **Cloudflare Web Analytics**. La analítica no utiliza cookies, almacenamiento local, huellas de navegador ni identificadores personales, por lo que no se muestra un banner de consentimiento de cookies.

El único almacenamiento local propio del dashboard es la preferencia técnica de tema (`scraperpen-theme` en `localStorage`), que solo se escribe cuando la persona usuaria elige un tema, no contiene datos personales y no se envía al servidor. La página `web/privacidad.html` identifica al responsable del tratamiento y describe la finalidad, la base legal, los datos agregados, la conservación, el destinatario, las transferencias internacionales, la preferencia de tema y los derechos de las personas visitantes. El pie de `web/index.html` enlaza esa página y el beacon se carga antes del cierre de `body`.

Las pruebas de `tests/web-shell.test.mjs` verifican la presencia del beacon, el formato del token, su posición y que la política de privacidad cubre responsable, base legal, conservación, transferencias internacionales, ausencia de consentimiento y almacenamiento de la preferencia de tema. El despliegue sigue realizándose en **GitHub Pages**; Cloudflare se emplea únicamente para la analítica.

## DEC-015. Tema claro y oscuro accesible

El dashboard ofrece un tema claro y otro oscuro con un botón minimalista accesible en la cabecera de la barra lateral, arriba a la derecha junto al título «Secciones». El botón reutiliza el contorno, el fondo al pasar el cursor y el color de icono de la barra lateral, sin caja ni texto visibles, y muestra una luna o un sol SVG en trazo fino; se expone como interruptor «Modo oscuro» con `aria-checked` y un título que describe la acción. Si no existe una elección explícita, se respeta `prefers-color-scheme`; si la persona usuaria cambia el tema, la preferencia se conserva entre visitas en `localStorage` bajo la clave `scraperpen-theme`. El tema se aplica en el `<head>` antes de la hoja de estilos para evitar cambios visuales bruscos al cargar. Los colores de textos, controles, foco, gráficos, mapa y leyendas se definen con variables CSS y reglas específicas para el tema oscuro, o se recalculan al cambiar de tema, para mantener contraste y significado en ambos modos. `web/assets/js/theme.js` y `tests/theme.test.mjs` cubren la resolución, la lectura y escritura de la preferencia y el respaldo cuando el almacenamiento está bloqueado.

## DEC-016. Accesibilidad y legibilidad de la interfaz

Los selectores personalizados de periodo, municipio y código postal se comportan como listbox: las flechas e Inicio/Fin recorren las opciones, Enter o Espacio confirman, Escape cierra y devuelve el foco al control, y la opción activa se desplaza a la vista. Las cifras numéricas de KPI, ranking, ejes, tooltips y simulador usan `useGrouping: 'always'` para mostrar separador de miles también en valores de cuatro cifras, sin añadir decimales a los indicadores.

En anchos móviles la navegación envuelve sus pestañas, evita recortes y marca la vista activa con `aria-current="page"` sin generar desplazamiento horizontal en el contenido principal.

## DEC-017. Exploración táctil de los gráficos de líneas

Los gráficos de líneas de Resumen y de Códigos postales escuchan eventos pointer de tacto y lápiz sobre el SVG. Al deslizar el dedo se busca el punto con valor más cercano en horizontal, se resalta con la clase `active` y se actualiza el tooltip del periodo y la métrica, manteniéndolo dentro de los límites del contenedor. Los gestos principalmente verticales se dejan a la página para no bloquear el desplazamiento y `touch-action: pan-y` mantiene el scroll nativo. Al soltar o cancelar el gesto se oculta el tooltip y se limpia el punto activo. Los eventos de ratón se ignoran en esta capa para conservar el hover, el foco y la navegación por teclado en escritorio.

## DEC-018. Marcas redondas y legibles en el eje Y de los gráficos

Los gráficos de líneas de Resumen y Códigos postales calculan el eje Y con un paso redondo de 1, 2 o 5 por una potencia de 10, eligiendo el que produzca entre 4 y 6 marcas y redondeando el límite superior al siguiente múltiplo del paso para que el valor máximo de la serie quede por debajo de la última marca. Las marcas empiezan en cero y reutilizan el formato numérico con separador de miles; el margen izquierdo se adapta en pantallas estrechas al ancho de la etiqueta más larga. El cálculo se reaplica al cambiar de métrica, de ancho o de vista.

## DEC-019. Leyenda persistente del CP en el mapa táctil

En dispositivos sin hover, tocar un CP en el mapa muestra una leyenda persistente con el CP y su valor, que se mantiene visible hasta tocar otro CP, una zona vacía del mapa o el botón de cierre. El CP activo se resalta en el mapa y la leyenda se refresca después de volver a dibujar la capa GeoJSON que provoca el cambio de selección. Las capas desactivan la propagación de clics al mapa para que el toque en un CP no cierre la leyenda, y el panel se coloca en la esquina superior izquierda del mapa, separado de los controles de zoom y de la escala de color. En escritorio se conservan el hover y el tooltip de Leaflet.

## DEC-020. Ayuda contextual accesible en el simulador

Cada campo editable del simulador tiene un icono de información pequeño del tamaño del texto de su etiqueta, separado del elemento `label` para no activar ni enfocar el input; un pseudo-elemento amplía el área pulsable sin agrandar el icono. La explicación se asocia al control con `aria-describedby`, el botón declara nombre accesible, estado `aria-expanded` y relación `aria-controls`. La ayuda responde a hover, foco, Enter/Espacio, Escape, clic o toque, sin alterar el valor del campo. Se posiciona con `position: fixed` superpuesta al resto del contenido, pegada al lado del icono de información (o debajo/encima del campo o tarjeta si no cabe a los lados), sin recortarse ni desplazar el formulario. El mismo componente de ayuda se reutiliza en las tarjetas KPI para explicar la variación de cada indicador. El porcentaje máximo de cuota y el plazo son deslizadores limitados a 40 % y 40 años respectivamente; el texto de ayuda aclara que el límite de endeudamiento lo decide el banco y que suele situarse entre el 30 % y el 35 %.

## DEC-021. Auditoría responsive y ajustes táctiles

Se revisaron las vistas de Resumen, Códigos postales y Simulador en anchos de 320 a 1440 px, en vertical y horizontal, comprobando ausencia de desplazamiento horizontal, menús dentro del viewport, mapa con altura utilizable y redibujado de gráficos al cambiar el tamaño. Se corrigió el desbordamiento por la izquierda de los menús de filtros en móvil ajustándolos dinámicamente al viewport, se hizo que la ayuda del simulador se superponga sin desplazar el formulario y se ampliaron los objetivos táctiles de selectores, botones de métricas, controles del mapa, navegación y enlaces del pie. Los detalles de comprobación se recogen en `docs/operations.md`.

## DEC-022. Variaciones porcentuales con ventanas de seis meses

Las tarjetas KPI de Resumen y Códigos postales incorporan una variación porcentual en la misma línea que el valor principal, alineada a la derecha, con tamaño secundario, flecha ascendente verde para subidas, flecha descendente roja para bajadas y tratamiento neutro para el cero. Cada variación va precedida de la etiqueta breve «% var. semestral» y, a su izquierda, de un icono de información «i» que abre una ayuda contextual accesible con la explicación del cálculo y la fórmula. La etiqueta evita sugerir una comparación con un único dato de hace seis meses; la ayuda precisa que se comparan los seis meses terminados en el mes elegido con los seis inmediatamente anteriores, con ponderación por compraventas en los indicadores de precio. Si no puede calcularse, se ocultan el icono, la etiqueta y la cifra sin guiones ni ceros artificiales, y se cierra la ayuda si estaba abierta. La tarjeta se compacta para evitar espacio vertical vacío; la cuadrícula pasa a dos columnas por debajo de 1601 px y a una columna en 900 px o menos, y si aun así el valor y la variación no caben en la misma línea, la variación envuelve a una línea inferior alineada a la derecha en lugar de solaparse.

El cálculo se centraliza en `web/assets/js/kpi-variation.js`, compartido por `app.js` y las pruebas. Para el mes seleccionado se comparan dos ventanas consecutivas de seis meses: el periodo actual termina en el mes elegido y el de referencia son los seis meses previos. El importe medio y el precio por m² son medias ponderadas por compraventas mensuales; las compraventas son la suma de cada ventana; la superficie estimada se calcula independientemente en cada ventana como importe medio ponderado dividido entre precio por m² ponderado. La variación es `(actual - referencia) / referencia × 100` y no se redondea en el cálculo; solo se formatea en la interfaz, con un decimal y precisión adicional cuando una variación pequeña no nula se redondearía a cero para no perder su dirección.

La disponibilidad se exige por indicador: hacen falta los doce meses con valores numéricos finitos; las compraventas deben ser no negativas y el importe medio y el precio por m² deben ser positivos. Un precio o importe nulo o igual a cero se considera no válido y no entra en las medias ponderadas. Los meses ausentes, desconocidos o nulos no se tratan como cero ni se interpolan; los denominadores cero anulan la variación afectada. La falta de un dato de precio no impide calcular la variación de compraventas, y la superficie solo se compara si ambas ventanas permiten estimarla. No se añade ningún umbral mínimo de compraventas distinto de que la suma de la ventana sea mayor que cero. Las variaciones se recalculan al cambiar el mes seleccionado, el municipio o el código postal y nunca alteran los valores principales de las tarjetas. Las pruebas unitarias de `tests/kpi-variation.test.mjs` cubren ventanas, ponderación, suma, superficie, histórico insuficiente, meses ausentes o desconocidos, disponibilidad por indicador, denominadores cero en ambas ventanas, signos y presentación de variaciones pequeñas, cambio de mes, ayuda contextual accesible en las ocho tarjetas e integración en las tarjetas.

## DEC-023. Icono SVG en el acceso del TOP 5 a códigos postales

El botón «Ver códigos postales» del panel TOP 5 deja de usar el carácter Unicode `↗` como icono, porque en móvil y tablet el sistema lo renderiza con apariencia de emoji. En su lugar incluye un SVG de flecha diagonal ascendente en trazo, decorativo (`aria-hidden="true"` y `focusable="false"`), con `stroke: currentColor` para heredar el color del botón y `display: inline-flex` con `gap` para alinearlo con el texto. El nombre accesible del botón sigue siendo «Ver códigos postales» y el aspecto es coherente en escritorio, tablet y móvil. `tests/web-shell.test.mjs` comprueba la ausencia del carácter en el botón y la presencia del SVG con sus estilos.

## Actualización de este documento

Cuando cambie una regla estructural, se debe actualizar la decisión correspondiente y revisar los documentos de arquitectura, base de datos, diccionario de datos y operaciones.
