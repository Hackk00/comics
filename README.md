# 📚 Lector de Cómics Local (PDF)

Una aplicación web 100% frontend diseñada para leer cómics en formato PDF directamente en el navegador. No requiere servidores, bases de datos externas ni subir archivos a la nube. Todo el procesamiento y almacenamiento ocurre localmente en el dispositivo del usuario, garantizando la privacidad total.

## ✨ Características principales

### 📂 Biblioteca (`index.html`)
- **Carga local:** Selecciona una carpeta entera de tu dispositivo y la app buscará automáticamente todos los archivos `.pdf`.
- **Almacenamiento persistente:** Utiliza `IndexedDB` para guardar los PDFs en el navegador. Puedes recargar la página o cerrar el navegador y tus cómics seguirán ahí (hasta que uses el botón "Quitar lista" o borres los datos del navegador).
- **Buscador inteligente:** Filtra por nombre o ruta. Ignora acentos y mayúsculas (ej. buscar "corazon" encontrará "Corazón.pdf").
- **Diseño temático:** Interfaz con estética de cómic (fuentes, bordes duros y sombras).

### 📖 Visor (`visor.html`)
- **Efecto de página real:** Utiliza la librería `page-flip` para simular el paso de hojas en 3D.
- **Vista adaptativa (Responsive):** 
  - En escritorio/tablet: Muestra dos páginas a la vez.
  - En móviles: Muestra una sola página para facilitar la lectura.
  - La portada siempre se muestra de forma individual y centrada.
- **Pantalla completa inmersiva:** Oculta la barra de navegación del navegador y transforma la barra de herramientas en una isla flotante semi-transparente (con efecto *blur*) en la parte inferior, conservando la estética original.
- **Controles de lectura:**
  - Zoom (hasta 400%) con botones, teclado o pellizco en pantalla táctil.
  - Paneo (arrastrar con el ratón o el dedo) cuando hay zoom activo.
  - Atajos de teclado (Flechas, Espacio, `+`, `-`, `0` para resetear, `F` para pantalla completa).
- **Carga optimizada:** Procesa las páginas del PDF en lotes paralelos y a una resolución equilibrada (1600px) para que el cómic se abra en segundos.

## 🛠️ Tecnologías utilizadas

- **HTML5, CSS3 y JavaScript (Vanilla):** Sin frameworks pesados, lo que hace que la app sea extremadamente ligera.
- **PDF.js (v3.11.174):** Motor de Mozilla para leer y renderizar los PDFs.
- **PageFlip (v2.0.7):** Librería para el efecto de volteo de páginas.
- **IndexedDB:** API nativa del navegador para almacenar archivos binarios grandes.
- **Google Fonts:** Tipografías "Bangers" y "Comic Neue".

## 📁 Estructura del proyecto

```text
comics/
├── public/
│   ├── css/
│   │   ├── biblioteca.css    # Estilos de la lista de cómics
│   │   └── visor.css         # Estilos del lector y pantalla completa
│   └── js/
│       ├── biblioteca.js     # Lógica de IndexedDB y filtrado
│       └── visor.js          # Renderizado de PDF y control de PageFlip
├── index.html                # Pantalla de inicio (Biblioteca)
├── visor.html                # Pantalla de lectura (Visor)
└── README.md