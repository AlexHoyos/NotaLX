# Especificación Funcional y Técnica: App Personal de Notas (Windows + Móvil)

## 1. Visión General y Plataforma
Aplicación personal de notas de alto rendimiento diseñada para ofrecer creación ilimitada, organización flexible, captura visual (diagramas manuales y en código), seguimiento de tareas/alertas y conexión de conocimiento mediante grafos.

* **Plataforma principal (Fase 1):** Escritorio para **Windows**.
* **Extensión futura (Fase 2):** Versión **móvil** (iOS/Android) que comparta el mismo esquema de datos y sincronización.
* **Arquitectura recomendada:** Enfoque *local-first* (datos almacenados localmente para velocidad y disponibilidad sin conexión, con capa lista para sincronización en la nube). Una opción sólida es **Tauri** o **Electron** con frontend en **Angular/TypeScript** (o React) y base de datos local embebida **SQLite** con índice de texto completo (**FTS5**).

---

## 2. Requerimientos Funcionales

### 2.1. Hojas de Notas Ilimitadas y Carpetas
* **Hojas ilimitadas:** Creación de un número indefinido de notas sin restricciones ni topes artificiales.
* **Creación instantánea:** Botón o atajo de teclado rápido para abrir una **hoja completamente en blanco** (sin bloque de texto, diagrama ni lienzo por defecto). El usuario agrega por bloques lo que necesite (texto, Mermaid, lienzo vectorial, imágenes) desde la barra de inserción.
* **Organización en carpetas:** Estructura jerárquica con carpetas y subcarpetas. Cada nota puede moverse libremente entre carpetas o permanecer en la raíz (*Sin carpeta*).
* **Explorador de notas estilo Visual Studio Code:** Las notas se muestran en un árbol con carpetas expandibles/colapsables (chevron ▸/▾, estado recordado entre sesiones), subcarpetas anidadas y las notas como elementos hoja (carpetas primero, luego notas; fijadas arriba). Las notas sin carpeta aparecen en la raíz. Se puede arrastrar una nota sobre una carpeta para moverla (o al área vacía para sacarla de la carpeta). Cada carpeta ofrece, al pasar el cursor, acciones de nueva nota, subcarpeta, renombrar y eliminar; el encabezado incluye *Nueva carpeta* y *Colapsar todo*. Al filtrar por estado o tag solo se muestran las carpetas con coincidencias.
* **Menú lateral colapsable e iconos monocromáticos:** El menú lateral completo puede colapsarse en una barra compacta que muestra únicamente los **iconos en grande** (con tooltips al pasar el cursor), además de poder plegar/desplegar sus secciones (*Vistas*, *Estados*, *Etiquetas*), recordando el estado entre sesiones. Todos los iconos de la aplicación son SVG monocromáticos que heredan el mismo color que el texto (`currentColor`).
* **Metadatos por nota:**
  * `id` único (UUID).
  * `title` (con valor por defecto como *"Sin título"* o fecha/hora si se deja vacío).
  * `content_json` (estructura de bloques de texto, elementos visuales y Mermaid).
  * `plain_text` (texto plano derivado para indexación de búsqueda).
  * `folder_id` (referencia a carpeta padre o nulo).
  * `created_at` y `updated_at` (marcas de tiempo).
  * `status` (`activa`, `fijada`, `archivada` o `papelera`).
* **Autoguardado continuo:** Guardado automático al escribir o modificar elementos visuales, con un indicador discreto de estado (*Guardando... / Guardado*).

### 2.2. Clasificación y Seguimiento dentro de las Notas
* **Tags (Etiquetas):** Etiquetas libres (`#tag`) para clasificación transversal (una nota puede tener múltiples tags independientemente de su carpeta).
* **TODOs (Tareas):** Se insertan como **bloques flotantes** en la hoja (movibles y redimensionables como el resto). **Un bloque = una tarea.** El bloque inicia con un **check** (realizada / pendiente) seguido del texto, y opcionalmente fecha límite y prioridad. Cada bloque está respaldado por un registro en `todos` (vínculo a la nota de origen), por lo que el apartado global de TODOs sigue funcionando. Contiene:
  * Check de estado (pendiente / completada).
  * Texto descriptivo.
  * Fecha límite opcional y prioridad opcional.
  * Vínculo directo a la nota de origen.
* **Recordatorios:** Bloque flotante, **un bloque = un recordatorio**, que inicia con un **icono de alerta** (🔔) seguido de la descripción, fecha/hora y repetición. Respaldado por un registro en `reminders`. En Windows dispara **notificaciones nativas del sistema** (y notificaciones push en la futura versión móvil).
* **Enlaces:** Bloque flotante, **un bloque = un enlace**, que muestra un **icono** (🌐 URL externa, 📄 nota interna) y un **título descriptivo** clicable. Se edita con ✎ (título y destino: URL o título de nota). Los enlaces internos alimentan los *backlinks* y el grafo.
* Al eliminar un bloque TODO o Recordatorio se elimina también su registro.

### 2.2.1. Indicadores (seguimiento de resultados)
Un **indicador** mide y da seguimiento a los resultados de una tarea o actividad.
* **Definición (configurable):** el usuario crea tipos de indicador con un nombre y una lista de **campos** tipados (`Texto`, `Número`, `Fecha`) y **un campo delimitador obligatorio**. Ejemplos:
  * *Tiempo - Actividad*: campos `Actividad` (texto), `Tiempo` (número), `Fecha` (fecha); delimitador = `Fecha`. Registro: `("Desarrollar una app", 1.5, 16/12/2026)`.
  * *Procedimientos SP - Cambios*: campos `Procedimiento`, `Cambio`, `Folio` (texto); delimitador = `Folio`. Registro: `("SP_Login", "Agregué un parámetro", "ALX16122026")`.
  Al editar una definición se recalculan los delimitadores de los registros existentes; al eliminarla se eliminan sus registros.
* **Bloque en la nota:** bloque flotante **Indicador**. Al insertarlo se elige el tipo; **un bloque = un registro**, con una entrada por campo (el delimitador se marca con ◆ y se resalta en rojo si está vacío). Cada registro se guarda en `indicator_entries` vinculado a la nota y se indexa en la búsqueda.
* **Apartado Indicadores:** vista global con dos pestañas:
  * *Consultar:* se elige el indicador y se filtra por su delimitador: si es **Número o Fecha**, por **rango** (mín/máx, desde/hasta); si es **Texto**, por **búsqueda** (todas las palabras). Muestra una tabla de registros con enlace a la nota de origen, conteo y sumatoria de los campos numéricos.
  * *Configurar indicadores:* crear, editar y eliminar definiciones.
* *Nombre alternativo sugerido:* **Métrica** (o **Bitácora medible**); se mantiene "Indicador" por ahora.

### 2.3. Elementos Visuales, Lienzo y Diagramas Mermaid
Cada nota permite combinar texto con contenido gráfico editable:
* **Lienzo libre (estilo hoja de Word):** La hoja de la nota es un lienzo libre. Las imágenes (insertadas mediante copiar/pegar, arrastrar y soltar o selector de archivos) son elementos flotantes que se **mueven libremente** (arrastre y teclas de flecha) y se **redimensionan libremente** mediante 8 manijas (esquinas conservan proporción, `Shift` la libera; bordes estiran). Se posicionan en coordenadas absolutas (`x`, `y`, `w`, `h` en px) sobre la hoja, que crece según el contenido. Se eliminan con `Supr` o botón ✕, y admiten pie de imagen (doble clic) indexable. Las posiciones y tamaños se guardan en `content_json` y se autoguardan.
* **Flechas y figuras geométricas:** Herramientas vectoriales básicas (rectángulos, círculos/elipses, líneas, flechas direccionales y cuadros de texto flotantes) para diagramar ideas o señalar partes de una imagen. Se almacenan como capas vectoriales (JSON/SVG) editables.
* **Hoja blanca estilo OneNote:** El fondo de la nota es siempre una hoja blanca vacía; **todos los elementos** (cuadros de texto, imágenes, diagramas Mermaid y lienzos vectoriales) son contenedores flotantes que se mueven y redimensionan libremente sobre ella. Los cuadros de texto y lienzos se mueven desde una barra de agarre superior (visible al pasar el cursor) para no interferir con la edición de su contenido; las nuevas inserciones se colocan debajo de lo existente.
* **Tablas:** Bloque flotante (movible y redimensionable) con una tabla editable de celdas (inicia en 3×3 con fila de encabezado). Permite agregar/eliminar filas y columnas respecto a la celda activa, alternar el encabezado, navegar con `Tab`/`Enter` (`Tab` en la última celda crea una fila). Su contenido se guarda en `content_json` (`rows`) y se indexa en la búsqueda.
* **Diálogos propios:** Todo ingreso de texto o confirmación (nombre de carpeta, texto de lienzo, pie de imagen, eliminar) usa diálogos internos de la aplicación, no los nativos (`prompt`/`confirm`), para garantizar que el teclado siempre funcione.
* **Diagramas con lenguaje Mermaid:**
  * **Elemento flotante:** Se agrega como bloque y en la hoja muestra **únicamente el diagrama renderizado**. Se mueve y redimensiona libremente igual que las imágenes (mismas manijas, `Supr` para eliminar).
  * **Edición por clic:** Al hacer clic (sin arrastrar) sobre el diagrama se abre un panel con el código Mermaid; el diagrama se actualiza en vivo. Se cierra con *Listo* o al hacer clic fuera.
  * **Renderizado local en vivo:** Generación automática de diagramas de flujo, secuencias, clases, ER, *gantt*, *mindmap*, etc., sin depender de servicios externos.
  * **Manejo seguro de errores:** Si hay un error de sintaxis mientras se escribe, no debe romperse la nota ni el autoguardado; se muestra un aviso discreto manteniendo visible el código fuente o el último renderizado válido.
  * **Exportación y copia:** Copiar el diagrama como imagen (PNG/SVG) o copiar el código fuente Mermaid.

### 2.4. Enlaces Externos e Internos (Bidireccionales)
* **Enlaces a URLs externas:** Detección y renderizado de hipervínculos web (que abran en el navegador predeterminado).
* **Enlaces internos a notas:** Autocompletado rápido (ej. escribiendo `[[`) para enlazar cualquier nota existente dentro de la aplicación.
* **Referencias inversas (*Backlinks*):** Cada nota muestra una lista de qué otras notas la están referenciando.

### 2.5. Buscador Universal Avanzado
Accesible desde cualquier vista mediante barra superior o atajo de teclado (`Ctrl + K` / `Ctrl + F` global).
* **Modos de coincidencia configurables:**
  * **Todas las palabras (`AND`):** Coincidencia estricta. Si se busca `token banco`, solo devuelve notas que contengan **ambas** palabras en el título o contenido (ej. *"Mi token que suelo utilizar para el banco está en..."*).
  * **Al menos una palabra (`OR`):** Coincidencia amplia. Si se busca `token banco`, devuelve notas que contengan `token`, `banco` o ambas (ej. también incluiría *"Me siento en un banco..."*).
* **Visualización de resultados:** Cada coincidencia muestra:
  1. **Título de la nota** (más carpeta y tags asociados).
  2. **Extracto (*snippet*) del contenido encontrado**, resaltando visualmente las palabras clave coincidentes.
* **Filtros combinables:** Posibilidad de acotar la búsqueda por carpeta, tag o rango de fechas.

### 2.6. Vistas y Módulos Globales
Además del explorador de carpetas y el editor, la aplicación incluye tres apartados dedicados:
1. **Apartado de TODOs:** Vista consolidada de todas las tareas repartidas en todas las notas. Permite filtrar por estado (pendientes/completadas), carpeta o tag, marcar tareas como hechas y saltar con un clic a la nota de origen.
2. **Apartado de Recordatorios:** Vista cronológica (agenda/lista) de alertas próximas, vencidas y pasadas, con acciones rápidas para posponer, editar o abrir la nota vinculada.
3. **Grafo de Relaciones:** Visualización interactiva en red (nodos y aristas):
   * Cada **nodo** representa una nota (y opcionalmente tags si se activa el filtro).
   * Las **aristas (líneas)** representan conexiones por **enlaces internos directos** entre notas o por **tags compartidos**.
   * Permite zoom, desplazamiento, arrastre de nodos, filtrado por carpeta/tag y clic en un nodo para abrir la nota correspondiente.

---

## 3. Modelo de Datos Sugerido (SQLite)

Diseñado para soportar búsquedas rápidas, grafos y futura sincronización móvil mediante UUIDs y `updated_at`:

* **`folders`**: `id`, `name`, `parent_id`, `created_at`, `updated_at`
* **`notes`**: `id`, `folder_id`, `title`, `content_json`, `plain_text`, `status`, `created_at`, `updated_at`
* **`tags`**: `id`, `name`, `color`
* **`note_tags`**: `note_id`, `tag_id`
* **`note_links`**: `source_note_id`, `target_note_id` (base para *backlinks* y grafo)
* **`todos`**: `id`, `note_id`, `text`, `is_completed`, `due_date`, `priority`, `created_at`, `updated_at`
* **`reminders`**: `id`, `note_id`, `title`, `remind_at`, `is_triggered`, `recurrence`, `updated_at`
* **`indicator_defs`**: `id`, `name`, `fields_json` (campos `{key,label,type}`), `delimiter_key`, `created_at`, `updated_at`
* **`indicator_entries`**: `id`, `indicator_id`, `note_id`, `values_json`, `delimiter_value`, `delimiter_num` (número o fecha en ms para rangos), `created_at`, `updated_at`
* **`attachments`**: `id`, `note_id`, `file_path`, `mime_type`, `created_at`
* **Índice virtual FTS5 (`notes_fts`)**: Indexa `title` y `plain_text` (incluyendo opcionalmente texto/etiquetas de bloques Mermaid) para consultas `AND` / `OR` y extracción de *snippets* con resaltado.

---

## 4. Requerimientos No Funcionales
* **Rendimiento y escalabilidad:** Operación fluida con miles de notas, adjuntos y nodos en el grafo gracias al almacenamiento local y FTS5.
* **Portabilidad y respaldos:** Exportación/respaldo sencillo de toda la base de datos y archivos adjuntos (ej. carpeta local o `.zip`), y exportación individual de notas (Markdown/PDF).
* **Preparación para móvil:** Identificadores UUID y marcas de tiempo `updated_at` en todas las entidades para facilitar sincronización incremental entre Windows y la app móvil.

---

## 5. Hoja de Ruta Sugerida
* **Fase 1 (MVP Escritorio Windows):** Carpetas, hojas ilimitadas, editor con autoguardado, tags, bloques **Mermaid**, enlaces internos/URLs y **buscador universal `AND`/`OR` con extractos**.
* **Fase 2 (Productividad y Conexiones):** Apartado consolidado de **TODOs**, **Recordatorios** con notificaciones nativas de Windows y **Grafo de relaciones** interactivo.
* **Fase 3 (Lienzo Visual Avanzado):** Herramientas vectoriales integradas (flechas, figuras geométricas, texto flotante) e imágenes posicionables (la movilidad/redimensionado libre de imágenes ya forma parte del lienzo libre base).
* **Fase 4 (Sincronización y Móvil):** Sincronización en la nube y cliente móvil enfocado en consulta, captura rápida, TODOs y recepción de recordatorios.