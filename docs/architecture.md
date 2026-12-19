# Arquitectura de ScraperPEN

Este documento explica cómo se organiza ScraperPEN y cómo circula la información desde el portal de origen hasta el dashboard.

## 1. Visión general

ScraperPEN se compone de dos partes principales:

1. **Proceso de extracción y preparación de datos**, desarrollado en Python y respaldado por SQLite.
2. **Dashboard web**, una aplicación estática que carga un JSON y un archivo GeoJSON.

El flujo completo es:

```text
Catálogo de ubicaciones en SQLite
              |
              v
       ScraperPEN.py
              |
              v
 Portal Estadístico del Notariado
       (navegación Playwright)
              |
       +------+------+
       |             |
       v             v
 Datos propios   Sin datos propios / error
       |             |
       v             v
 datos_crudos    log_descargas
       |
       v
 ProcessData.py
       |
       v
 datos_resumen
       |
       v
 ExportWebData.py
       |
       v
 web/data/datos_resumen.json
       |
       v
 Dashboard (HTML, CSS y JavaScript)
       |
       +---- web/data/malaga.geojson
```

Los datos proceden del Portal Estadístico del Notariado. **Fuente:** «Según datos del Consejo General del Notariado, disponibles en su [Portal Estadístico](https://penotariado.com/inmobiliario/)».

La información provincial se consulta directamente en el portal. No se calcula sumando los códigos postales. Si una consulta de código postal muestra datos provinciales en sustitución de datos propios, el scraper registra `sin_datos_cp` y no atribuye esos valores al código postal.

## 2. Componentes Python

| Archivo | Responsabilidad |
|---|---|
| `src/ScraperPEN.py` | Coordina el navegador, selecciona ubicaciones, consulta el portal, descarga archivos, extrae métricas y registra resultados. |
| `src/CreateDatabase.py` | Define y prepara el esquema de las cuatro tablas SQLite. Incluye operaciones de migración del modelo territorial. |
| `src/DatabaseManager.py` | Centraliza conexiones, validación del esquema, catálogo, cuotas, inserciones, actualizaciones y logs. |
| `src/ProcessData.py` | Transforma las observaciones del formato largo al formato resumido. |
| `src/ExportWebData.py` | Exporta `datos_resumen` a `web/data/datos_resumen.json`. |

## 3. Componentes web

| Archivo | Responsabilidad |
|---|---|
| `web/index.html` | Estructura y contenido de la aplicación. |
| `web/privacidad.html` | Política de privacidad y descripción de la analítica sin cookies. |
| `web/assets/css/styles.css` | Diseño, distribución y estilos adaptables. |
| `web/assets/js/app.js` | Carga los datos, gestiona filtros, calcula indicadores, dibuja gráficos y mapa y resuelve el simulador de compra. |
| `web/assets/js/kpi-variation.js` | Calcula las variaciones porcentuales de los cuatro KPI comparando dos ventanas consecutivas de seis meses con las comprobaciones de disponibilidad por indicador. |
| `web/assets/js/location-filter.js` | Mantiene la identidad `(municipio, cp)`, calcula los municipios y códigos disponibles y corrige selecciones inválidas. |
| `web/assets/js/theme.js` | Resuelve el tema claro u oscuro, respeta `prefers-color-scheme` cuando no hay elección explícita y guarda la preferencia en `localStorage` antes de cargar los estilos. |
| `web/data/datos_resumen.json` | Datos estadísticos que consume el dashboard. |
| `web/data/malaga.geojson` | Geometrías de los códigos postales representados en el mapa. |
| `web/assets/img/social-preview-favicon-1200x800.png` | Imagen de vista previa 3:2 de 1200 × 800 px basada en el favicon para las tarjetas sociales al compartir la URL. |

El dashboard es estático: no se conecta directamente a SQLite ni ejecuta Python en el navegador. Lee los archivos JSON y GeoJSON mediante `fetch`.

El dashboard incluye un botón minimalista accesible de tema claro y oscuro en la cabecera de la barra lateral, arriba a la derecha junto al título «Secciones». El botón usa el contorno, el fondo al pasar el cursor y el color de icono de la barra lateral, y muestra una luna o un sol SVG en trazo fino según el tema activo. El control se expone como interruptor «Modo oscuro»: `aria-checked` refleja el tema activo, el título describe la acción disponible y solo el icono correspondiente permanece visible. `theme.js` se carga de forma síncrona en el `<head>` antes de la hoja de estilos para fijar `data-theme` sin destellos, aplica la elección guardada en `localStorage` (`scraperpen-theme`) o el tema del sistema, y emite un evento que `app.js` usa para volver a pintar el mapa con la paleta correspondiente.

Los selectores personalizados de periodo, municipio y código postal usan roles de listbox y opción, mantienen el foco visible y desplazan la opción activa a la vista al recorrerla con teclado. Las cifras de la interfaz fuerzan el separador de miles con `useGrouping: 'always'`, incluidos los valores de cuatro cifras. En móvil la navegación envuelve sus pestañas en lugar de recortarlas y marca la vista activa con `aria-current="page"`. El acceso «Ver códigos postales» del TOP 5 usa un icono SVG de redirección con `aria-hidden="true"` en lugar de un carácter Unicode que los sistemas móviles renderizan como emoji; su trazo hereda el color del botón y se alinea con el texto en todos los anchos.

Los gráficos de líneas admiten exploración táctil mediante eventos pointer: al deslizar el dedo se resalta el punto válido más cercano en horizontal y se actualiza el tooltip dentro de los límites del gráfico. `touch-action: pan-y` deja libre el desplazamiento vertical de la página y, al soltar o cancelar el gesto, se oculta el tooltip y se limpia el punto activo. En escritorio se mantienen el hover, el foco y el teclado de los puntos. El eje Y se calcula con un paso redondo (1, 2 o 5 por una potencia de 10) para obtener entre 4 y 6 marcas legibles, con el límite superior en el siguiente múltiplo del paso y formato con separador de miles.

Las tarjetas KPI de Resumen y de Códigos postales muestran una variación porcentual en la misma línea que el valor principal, alineada a la derecha y precedida de la etiqueta breve «% var. semestral», cuando el histórico permite calcularla. A la izquierda de la etiqueta hay un icono de información «i» que abre una ayuda contextual accesible con el detalle del cálculo y la fórmula. `kpi-variation.js` centraliza el cálculo: para el mes seleccionado toma los seis meses terminados en ese mes como periodo actual y los seis inmediatamente anteriores como referencia. Las compraventas se suman; el importe medio y el precio por m² se ponderan por compraventas mensuales; la superficie estimada se calcula en cada ventana como importe medio ponderado dividido entre precio por m² ponderado y después se compara. La disponibilidad se comprueba por indicador y se exigen los doce meses con valores numéricos válidos (compraventas no negativas e importe o precio positivos); los meses ausentes o desconocidos, los precios o importes nulos o cero y los denominadores cero anulan solo la variación afectada. En la interfaz, las subidas se indican en verde con flecha ascendente, las bajadas en rojo con flecha descendente y el cero con tratamiento neutro; las variaciones pequeñas no nulas conservan su dirección aumentando la precisión si un decimal las redondearía a cero. Si no hay variación calculable se ocultan el icono, la etiqueta y la cifra, y se cierra su ayuda si estuviera abierta. La cuadrícula reduce columnas según el ancho y la línea permite que la variación envuelva a una línea inferior alineada a la derecha antes que solaparse. `app.js` actualiza estas variaciones al cambiar de periodo, municipio o código postal.

En el mapa, los dispositivos sin hover (`hover: none` o puntero grueso) muestran al tocar un CP una leyenda persistente dentro del propio mapa con el CP y su valor. La leyenda se actualiza tras redibujar la capa GeoJSON, resalta el CP activo y solo se cierra al tocar otro CP, una zona vacía del mapa o el botón de cierre. En escritorio se mantiene el tooltip asociado a cada capa y el hover.

El simulador y las tarjetas KPI incorporan iconos de información pequeños con ayuda contextual accesible. El marcado separa la etiqueta del botón para que interactuar con la ayuda no enfoque ni modifique el input; la explicación se asocia al control mediante `aria-describedby`. La ayuda se abre con hover, foco, Enter/Espacio o toque, se cierra con Escape, al salir o al tocar fuera, y se posiciona con `position: fixed` superpuesta al resto del contenido, pegada al lado del icono de información (o debajo/encima del campo o tarjeta si no cabe a los lados), sin recortarse ni desplazar el formulario. En las tarjetas KPI cada icono explica el cálculo concreto de su indicador y la fórmula de variación; si la variación deja de ser calculable, la ayuda se cierra y se oculta con la etiqueta y la cifra.

La medición de audiencia se realiza con Cloudflare Web Analytics desde el beacon de `web/index.html`. No utiliza cookies ni almacenamiento local; el único almacenamiento local propio del dashboard es la preferencia técnica de tema, que no contiene datos personales. La página de privacidad enlazada desde el pie explica ambos aspectos.

El `<head>` de `web/index.html` declara la URL canónica y metadatos Open Graph y Twitter Card con URL absolutas bajo `https://mariaortunor.github.io/ScraperPEN/`. La imagen social `web/assets/img/social-preview-favicon-1200x800.png` reproduce el favicon a gran escala sobre su fondo verde menta en proporción 3:2 (1200 × 800), la misma que usa la miniatura compacta del enlace de LinkedIn; así llena el recuadro sin franjas vacías. Se publica junto al resto de archivos de `web/` y permite que LinkedIn muestre una tarjeta con imagen al compartir el enlace.

## 4. Identidad de las ubicaciones

Cada ubicación se identifica mediante la combinación `(municipio, cp)`.

- Un código postal utiliza `tipo_ambito = 'cp'`.
- La provincia se representa como `municipio = 'Málaga'`, `cp = 'Todos'` y `tipo_ambito = 'provincia'`.

La fila provincial es independiente de los códigos postales. Esta separación evita mezclar el dato oficial provincial con los valores particulares de cada CP.

El dashboard respeta esta identidad en la vista de códigos postales: el selector de municipio reduce los códigos disponibles y las consultas se filtran siempre por la pareja `(municipio, cp)`, no solo por el código postal.

## 5. Cuentas y control de consultas

El catálogo contiene 161 ubicaciones: 160 códigos postales y una ubicación provincial. La asignación actual se distribuye entre cuatro cuentas internas:

| Cuenta | Ubicaciones asignadas |
|---|---:|
| `cuenta_1` | 45 |
| `cuenta_2` | 45 |
| `cuenta_3` | 45 |
| `cuenta_4` | 26 |
| **Total** | **161** |

Cada cuenta tiene un máximo configurado de 45 consultas enviadas por mes natural. El consumo se registra en `log_descargas.consulta_enviada`: se marca cuando el scraper pulsa «Más estadísticas». Los fallos anteriores a ese paso no consumen consulta; los posteriores sí.

Las ubicaciones mantienen una asignación fija. El programa procesa las cuentas secuencialmente y no inicia sesión en una cuenta si no tiene ubicaciones candidatas o cuota disponible.

## 6. Modos de ejecución

- **Modo individual:** se indican una o varias claves `clave_portal`. El scraper las resuelve en SQLite y respeta su asignación de cuenta.
- **Modo de prueba por defecto:** si no se indican argumentos y `PEN_EJECUTAR_TODOS_CP=0`, se utiliza `PEN_CP_PRUEBA` (por defecto, `29710`).
- **Modo general:** si no se indican argumentos y `PEN_EJECUTAR_TODOS_CP=1`, se seleccionan ubicaciones pendientes. Se priorizan errores técnicos y después ubicaciones nunca consultadas. Se omiten las que terminaron `completada` o `sin_datos_cp`.

## 7. Tratamiento y exportación

`ProcessData.py` agrupa por `(municipio, cp, periodo)` y pivota las tres métricas para crear una fila con `precio_m2`, `compraventas` e `importe_medio`. Los valores no disponibles se conservan como `NULL`.

`ExportWebData.py` consulta `datos_resumen`, incorpora `tipo_ambito` desde el catálogo y escribe un JSON con esta estructura general:

```json
{
  "fecha_exportacion": "fecha y hora de exportación",
  "total_registros": 0,
  "datos": []
}
```

Cada elemento de `datos` contiene municipio, CP, tipo de ámbito, periodo y las tres métricas.

## 8. Ejecución del dashboard

Para probar la web desde el equipo local:

```powershell
python -m http.server 8000 --directory web
```

Después se abre `http://localhost:8000`. Se necesita servir la carpeta por HTTP porque el navegador carga los ficheros JSON y GeoJSON con `fetch`.

## 9. Simulador de compra

El simulador es independiente de `datos_resumen.json`: funciona con las variables que introduce la persona usuaria y genera una tabla de escenarios para un rango de precios.

- **Entrada:** precio menos la parte financiada.
- **Hipoteca:** precio multiplicado por el porcentaje financiado.
- **Gastos de compra:** ITP sobre el precio más un importe fijo de notaría, registro y gestoría. Por defecto se usa el 7 % general de Andalucía y 1.500 €, ambos ajustables.
- **Sueldo neto mensual:** suma de los salarios netos de todas las personas que solicitan la hipoteca.
- **Cuota máxima:** suma de salarios netos de quienes solicitan la hipoteca menos los gastos fijos mensuales (préstamos, seguros, etc.), multiplicado por el porcentaje máximo de cuota. El porcentaje se elige con un deslizador entre 0 y 40 % (35 % por defecto), como referencia del límite de endeudamiento que suele fijar el banco en el 30–35 %.
- **Cuota mensual:** sistema de amortización francés a partir del plazo (deslizador de 1 a 40 años) y del interés anual.
- **Viabilidad por cuota:** la cuota mensual no supera la cuota máxima.
- **Viabilidad por ahorro:** la entrada más los gastos de compra no supera el ahorro actual.
- **Ahorro mínimo:** suma de la entrada y los gastos de compra.

Las dos últimas columnas de la tabla, cuota y ahorro, se colorean en verde o rojo según cada criterio.

Cada campo editable del simulador incluye una ayuda contextual accesible que explica su significado y su efecto en el cálculo, coherente con las fórmulas anteriores: el sueldo neto es la suma de salarios de quienes solicitan la hipoteca, los gastos fijos incluyen préstamos y seguros, la cuota se limita hasta el 40 % como referencia del límite que decide el banco, el ITP por defecto aplica el 7 % general de Andalucía y el salto es la diferencia entre escenarios consecutivos de precio.

El rango se limita a 60 escenarios para mantener la tabla legible y el cálculo inmediato en el navegador. El cálculo no incluye tasación, seguros ni tipos reducidos de ITP.
