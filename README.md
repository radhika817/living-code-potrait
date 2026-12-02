# Living Code Portrait

An interactive, pure-browser desktop studio built with **HTML, CSS, JavaScript, and the HTML Canvas API** that transforms your own photograph into an animated ASCII/code-art portrait.

Instead of generating an AI face, the app reads the actual pixel brightness of your uploaded photo, maps every region to programming characters (`0`, `1`, `@`, `#`, `%`, `&`, `*`, `+`, `=`, and punctuation), and assembles your face through a cinematic **Particle-to-ASCII Transformation**.

---

## Features

- **Particle-to-ASCII Transformation:** Thousands of glowing code particles start from random positions on a pure `#000000` black canvas, travel along smooth eased arcs (`easeInOutCubic`), and assemble into your exact facial features, followed by a brief digital glitch transition.
- **High-Detail True-Face Rendering:** Uses an offscreen `<canvas>` with `object-fit: cover` framing on a `1920 × 1080` widescreen desktop canvas to preserve facial proportions while rendering tens of thousands of tightly packed characters.
- **Restrained Dark Neon Palette:** Combines dark green, neon green, soft pink, muted purple, and rare bright-white highlights without overexposing the dark background.
- **Living Code Effects:** Ongoing subtle character flickering, flowing light waves across the portrait, ambient floating code particles around the outer edges, and occasional micro-glitches.
- **Interactive Mouse Cursor Animations:**
  - **Magnetic Code Trail:** Fading neon code symbols follow cursor movement.
  - **Cursor Spotlight:** Soft cyan-green spotlight illuminates nearby ASCII characters beneath the pointer.
  - **Click Ripple:** Clicking spawns concentric digital ripple rings that push nearby particles outward before spring-damping returns every character cleanly to the portrait.
- **Live Bottom Control Toolbar:**
  - **Upload Photograph** (auto-loads `input/myphoto.jpg` on startup, or upload any JPG/PNG/WebP)
  - **Anim Speed**, **Transform Speed**, **Brightness**, and **Density** sliders with live percentage readouts
  - **Play Transformation**, **Pause**, and **Replay** buttons
- **1920 × 1080 Video Export:** Captures the animated `<canvas>` directly via `captureStream(30)` and `MediaRecorder` from the initial black screen through assembly and living effects, then downloads a `.webm` video (`.mp4` if supported by the browser).

---

## Project Structure

```text
Living-Code-Portrait/
├── index.html          # Full-screen desktop canvas and horizontal bottom toolbar
├── style.css           # Pure black futuristic desktop styling and neon controls
├── input/
│   └── myphoto.jpg     # Default photograph loaded automatically on startup
└── js/
    ├── portrait.js     # Pixel sampling, particle assembly physics, cursor effects, and rendering
    ├── exporter.js     # Canvas captureStream() + MediaRecorder video export
    └── main.js         # UI controls, pointer tracking, playback loop, and file upload handling
```

---

## Run Locally

Because browsers block reading canvas pixel data (`getImageData`) from local image files over `file://`, run a lightweight local server from the project root:

```bash
python3 -m http.server 8000
```

Then open **http://localhost:8000** in Chrome, Edge, or Firefox.

---

## Exporting Video

1. Adjust **Transform Speed**, **Anim Speed**, **Brightness**, and **Density** as desired.
2. Click **Export Video** — the transformation automatically restarts from the black screen so the full assembly is recorded.
3. Move or click your mouse over the canvas if you want cursor trails and ripples included in the recording.
4. Click **Stop** after assembly finishes to download your `1920 × 1080` video file (`living-code-portrait-1920x1080-<timestamp>.webm`).

*(To convert `.webm` to `.mp4`, you can use `ffmpeg -i input.webm -c:v libx264 -pix_fmt yuv420p output.mp4`.)*

---

## Deploy (GitHub Pages)

This project requires no build step and deploys directly as a static site:

1. Push the repository to GitHub.
2. Go to **Settings → Pages** in your GitHub repository.
3. Under **Source**, choose **Deploy from a branch**, select **`master`** and **`/ (root)`**, and click **Save**.

---

## Tech Stack

- HTML5
- CSS3
- Vanilla JavaScript (ES6)
- HTML5 Canvas 2D API
- `HTMLCanvasElement.captureStream()` & `MediaRecorder` API

