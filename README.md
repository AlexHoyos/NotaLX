# NotasALX (Windows Offline)

Aplicación personal de notas **100% offline para Windows**, construida con **Electron**, **SQLite + FTS5** (`better-sqlite3`), **Mermaid local**, **Lienzo Vectorial SVG**, **Notificaciones nativas de Windows** y **Grafo de Relaciones** interactivo.

## Funcionalidades incluidas
- **Hojas ilimitadas y carpetas jerárquicas** (carpetas, subcarpetas, fijadas, archivadas, papelera y autoguardado continuo).
- **Buscador universal FTS5** (`Ctrl + K`) con modos **AND (Todas)** y **OR (Alguna)**, filtros por carpeta/tag/fechas y extractos (*snippets*) resaltados.
- **Diagramas Mermaid offline** con vista alternable (*Código / Diagrama / Ambos*), manejo seguro de errores y exportación a SVG/PNG.
- **Lienzo vectorial SVG** (rectángulos, elipses, líneas, flechas direccionales, texto flotante e imágenes) + pegado (`Ctrl + V`) y arrastrar/soltar imágenes.
- **Enlaces internos bidireccionales** (`[[` con autocompletado y sección de *Backlinks*) y **URLs externas**.
- **Apartado global de TODOs** y **Agenda de Recordatorios** con notificaciones nativas de Windows y repetición.
- **Grafo de Relaciones interactivo** (zoom, desplazamiento, arrastre de nodos y navegación con clic).
- **Colores 100% configurables** (fondo, menú lateral, editor, texto, acento, bordes, grafo y color individual por cada `#tag`) con temas rápidos y guardado persistente.
- **Respaldo completo offline** (base de datos SQLite + adjuntos) y exportación individual a `.md` y `.pdf`.

---

## Requisitos previos en Windows para compilar el `.exe`
1. **Node.js 20 LTS o 22 LTS** (64-bit): descárgalo desde [nodejs.org](https://nodejs.org/).
2. *(Opcional, solo si `better-sqlite3` no descarga binario precompilado para tu versión)*: **Visual Studio Build Tools** con la carga de trabajo *"Desarrollo para el escritorio con C++"* (o instalar Node.js marcando la casilla *"Automatically install the necessary tools"*).

---

## Cómo ejecutar en modo desarrollo
Abre una terminal (**PowerShell** o **CMD**) dentro de la carpeta `NotasALX`:

```powershell
npm install
npm start
```

---

## Cómo compilar para generar el ejecutable `.exe` en Windows
Desde la misma terminal dentro de la carpeta `NotasALX`:

### Opción 1: Generar Instalador + Versión Portable (recomendado)
```powershell
npm run build:win
```

### Opción 2: Generar solo el `.exe` Portable (sin instalación)
```powershell
npm run build:portable
```

### Opción 3: Generar solo el Instalador tradicional (NSIS)
```powershell
npm run build:installer
```

Al terminar, encontrarás los ejecutables en la carpeta **`dist/`**:
- `dist/NotasALX-Setup-1.0.0.exe` — Instalador clásico de Windows con acceso directo en Escritorio y Menú Inicio (con ícono de cuaderno).
- `dist/NotasALX-Portable-1.0.0.exe` — Ejecutable directo sin necesidad de instalar.

---

## ¿Dónde se guardan mis notas offline?
Todas tus notas, carpetas, tags, TODOs, recordatorios, colores y archivos adjuntos se almacenan localmente en tu PC en:
```text
%APPDATA%\notasalx\NotasALX_Data\
├── notasalx.db
└── attachments\
```
También puedes crear copias de seguridad en cualquier momento desde **🎨 Colores y Respaldo → Crear Respaldo Completo**.
