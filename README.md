# 📚 Local Comic Book Reader (PDF)

A **100% frontend web application** designed to read comic books in PDF format directly in your browser. It does not require servers, external databases, or cloud uploads. All processing and storage take place locally on the user's device, ensuring complete privacy.

## ✨ Main Features

### 📂 Library (`index.html`)
- **Local Import:** Select an entire folder from your device, and the app will automatically search for all `.pdf` files.
- **Persistent Storage:** Uses `IndexedDB` to store PDFs in the browser. You can reload the page or close the browser, and your comics will still be there (until you use the "Clear Library" button or delete your browser data).
- **Smart Search:** Filters comics by name or file path. Ignores accents and capitalization (e.g., searching for "corazon" will also find "Corazón.pdf").
- **Themed Design:** Comic book-inspired interface with custom fonts, bold borders, and hard shadows.

### 📖 Viewer (`visor.html`)
- **Realistic Page-Turning Effect:** Uses the `page-flip` library to simulate 3D page turning.
- **Responsive Layout:**
  - Desktop/Tablet: Displays two pages at a time.
  - Mobile: Displays a single page for a more comfortable reading experience.
  - The cover is always displayed individually and centered.
- **Immersive Fullscreen Mode:** Hides the browser navigation bar and transforms the toolbar into a semi-transparent floating island at the bottom of the screen, featuring a *blur* effect while preserving the original aesthetic.
- **Reading Controls:**
  - Zoom (up to 400%) using buttons, keyboard shortcuts, or touchscreen pinch gestures.
  - Panning (dragging with the mouse or finger) when zoom is active.
  - Keyboard shortcuts (Arrow Keys, Space, `+`, `-`, `0` to reset, `F` for fullscreen).
- **Optimized Loading:** Processes PDF pages in parallel batches at a balanced resolution (1600px), allowing comics to load within seconds.

## 🛠️ Technologies Used

- **HTML5, CSS3, and JavaScript (Vanilla):** No heavy frameworks, keeping the application extremely lightweight.
- **PDF.js (v3.11.174):** Mozilla's PDF rendering engine.
- **PageFlip (v2.0.7):** Library for realistic page-flipping effects.
- **IndexedDB:** Native browser API for storing large binary files.
- **Google Fonts:** "Bangers" and "Comic Neue" typefaces.

## 📁 Project Structure

```text
comics/
├── public/
│   ├── css/
│   │   ├── biblioteca.css    # Library interface styles
│   │   └── visor.css         # Reader and fullscreen styles
│   └── js/
│       ├── biblioteca.js     # IndexedDB and search logic
│       └── visor.js          # PDF rendering and PageFlip controls
├── index.html                # Main page (Library)
├── visor.html                # Reading page (Viewer)
└── README.md
```