/**
 * Living Code Portrait — Phase 2
 * Reads an image using an offscreen HTML Canvas, calculates pixel brightness,
 * maps brightness to programming characters, and renders a static black & white
 * portrait onto the 9:16 canvas while preserving true facial proportions.
 */

(function (global) {
  "use strict";

  // Ordered from darkest (empty space) to brightest (densest character)
  const ASCII_RAMP = " .1+0*%#@";

  // Neon terminal color palette (RGB triplets for smooth blending)
  const NEON_COLORS = {
    purple: [168, 85, 247], // Electric purple (#a855f7)
    pink: [255, 46, 151],   // Neon pink (#ff2e97)
    green: [0, 255, 136],   // Neon green (#00ff88)
    white: [248, 255, 252], // Bright white (#f8fffc)
  };

  // Reusable offscreen canvas for reading pixel data without affecting display
  const offscreenCanvas = document.createElement("canvas");
  const offscreenCtx = offscreenCanvas.getContext("2d", {
    willReadFrequently: true,
  });

  /**
   * Convert the density slider (10..100) into a grid cell size in pixels.
   * Higher density = smaller cells = finer facial detail.
   */
  function densityToCellSize(density) {
    const clamped = Math.min(100, Math.max(10, Number(density) || 60));
    const minCell = 7;
    const maxCell = 22;
    const ratio = (clamped - 10) / 90;
    return Math.round(maxCell - ratio * (maxCell - minCell));
  }

  /**
   * Fit the source image proportionally inside the 9:16 canvas so facial
   * features are never stretched, squished, or cropped off.
   */
  function fitImageToCanvas(imgWidth, imgHeight, canvasWidth, canvasHeight) {
    const scale = Math.min(canvasWidth / imgWidth, canvasHeight / imgHeight);
    const drawWidth = Math.max(1, Math.round(imgWidth * scale));
    const drawHeight = Math.max(1, Math.round(imgHeight * scale));
    const offsetX = Math.floor((canvasWidth - drawWidth) / 2);
    const offsetY = Math.floor((canvasHeight - drawHeight) / 2);

    return { drawWidth, drawHeight, offsetX, offsetY };
  }

  /**
   * Convert a brightness value (0..255) into a character from ASCII_RAMP.
   */
  function brightnessToChar(brightness) {
    if (brightness < 12) {
      return " ";
    }
    const normalized = brightness / 255;
    const index = Math.min(
      ASCII_RAMP.length - 1,
      Math.floor(normalized * ASCII_RAMP.length)
    );
    return ASCII_RAMP[index];
  }

  /**
   * Read pixels from the offscreen canvas and convert each grid cell into
   * a character + brightness entry.
   */
  function buildAsciiGrid(image, canvasWidth, canvasHeight, density) {
    if (!offscreenCtx) {
      throw new Error("Offscreen 2D canvas context is not available.");
    }

    const cellSize = densityToCellSize(density);
    const { drawWidth, drawHeight, offsetX, offsetY } = fitImageToCanvas(
      image.naturalWidth,
      image.naturalHeight,
      canvasWidth,
      canvasHeight
    );

    // Draw the image onto the offscreen canvas at its fitted size
    offscreenCanvas.width = drawWidth;
    offscreenCanvas.height = drawHeight;
    offscreenCtx.fillStyle = "#000000";
    offscreenCtx.fillRect(0, 0, drawWidth, drawHeight);
    offscreenCtx.drawImage(image, 0, 0, drawWidth, drawHeight);

    // Read raw RGBA pixel values
    const imageData = offscreenCtx.getImageData(0, 0, drawWidth, drawHeight);
    const pixels = imageData.data;

    const cells = [];

    for (let y = 0; y < drawHeight; y += cellSize) {
      for (let x = 0; x < drawWidth; x += cellSize) {
        let totalBrightness = 0;
        let sampleCount = 0;

        const maxRow = Math.min(drawHeight, y + cellSize);
        const maxCol = Math.min(drawWidth, x + cellSize);

        // Average all pixels inside the cell for sharper edges (eyes, glasses, hair)
        for (let py = y; py < maxRow; py += 1) {
          const rowOffset = py * drawWidth;
          for (let px = x; px < maxCol; px += 1) {
            const i = (rowOffset + px) * 4;
            const r = pixels[i];
            const g = pixels[i + 1];
            const b = pixels[i + 2];
            const a = pixels[i + 3] / 255;

            // Perceived luminance formula
            const luminance = (0.299 * r + 0.587 * g + 0.114 * b) * a;
            totalBrightness += luminance;
            sampleCount += 1;
          }
        }

        const avgBrightness =
          sampleCount > 0 ? totalBrightness / sampleCount : 0;
        const char = brightnessToChar(avgBrightness);

        if (char !== " ") {
          cells.push({
            x: offsetX + x + cellSize / 2,
            y: offsetY + y + cellSize / 2,
            char,
            brightness: avgBrightness,
          });
        }
      }
    }

    return { cells, cellSize };
  }

  /**
   * Deterministic value in [0, 1) from a cell's position so subtle color
   * variations stay organic without changing between static renders.
   */
  function getPositionJitter(x, y) {
    const hash = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
    return hash - Math.floor(hash);
  }

  /**
   * Linearly blend two RGB colors by amount t (0..1).
   */
  function mixRgb(colorA, colorB, t) {
    const clamped = Math.min(1, Math.max(0, t));
    return [
      Math.round(colorA[0] + (colorB[0] - colorA[0]) * clamped),
      Math.round(colorA[1] + (colorB[1] - colorA[1]) * clamped),
      Math.round(colorA[2] + (colorB[2] - colorA[2]) * clamped),
    ];
  }

  /**
   * Choose neon color, character opacity, and glow color based on brightness.
   * Keeps facial features sharp by scaling both alpha and color intensity.
   */
  function getNeonStyle(cell) {
    const normalized = cell.brightness / 255;
    const jitter = (getPositionJitter(cell.x, cell.y) - 0.5) * 0.08;
    const level = Math.min(1, Math.max(0, normalized + jitter));

    let rgb;
    let textAlpha;
    let glowAlpha;

    if (level < 0.30) {
      // Shadows & dark outlines -> Electric Purple
      const localT = level / 0.30;
      rgb = NEON_COLORS.purple;
      textAlpha = 0.34 + 0.20 * localT;
      glowAlpha = 0.38;
    } else if (level < 0.52) {
      // Mid-dark contours -> Electric Purple into Neon Pink
      const localT = (level - 0.30) / 0.22;
      rgb = mixRgb(NEON_COLORS.purple, NEON_COLORS.pink, localT);
      textAlpha = 0.54 + 0.20 * localT;
      glowAlpha = 0.48;
    } else if (level < 0.78) {
      // Core facial mid-tones -> Neon Pink edge into vibrant Neon Green
      const localT = (level - 0.52) / 0.26;
      const greenBlend = Math.min(1, localT * 2.5);
      rgb = mixRgb(NEON_COLORS.pink, NEON_COLORS.green, greenBlend);
      textAlpha = 0.74 + 0.20 * localT;
      glowAlpha = 0.54;
    } else {
      // Brightest facial highlights -> Neon Green into Bright White
      const localT = (level - 0.78) / 0.22;
      rgb = mixRgb(NEON_COLORS.green, NEON_COLORS.white, localT);
      textAlpha = 0.94 + 0.06 * localT;
      glowAlpha = 0.65;
    }

    const [r, g, b] = rgb;
    return {
      fillStyle: `rgba(${r}, ${g}, ${b}, ${textAlpha.toFixed(3)})`,
      shadowColor: `rgba(${r}, ${g}, ${b}, ${glowAlpha.toFixed(3)})`,
    };
  }

  /**
   * Draw the static glowing neon ASCII portrait on the visible 9:16 canvas.
   */
  function renderStaticPortrait(canvas, image, density) {
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Main 2D canvas context is not available.");
    }

    const { cells, cellSize } = buildAsciiGrid(
      image,
      canvas.width,
      canvas.height,
      density
    );

    // Completely black background
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Monospace terminal font scaled to match the grid cell size
    const fontSize = Math.max(6, Math.round(cellSize * 1.12));
    ctx.font = `600 ${fontSize}px "JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // Smooth, balanced neon glow scaled cleanly with character size
    const glowRadius = Math.max(4, Math.min(11, Math.round(cellSize * 0.65)));

    ctx.save();
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    ctx.shadowBlur = glowRadius;

    for (let i = 0; i < cells.length; i += 1) {
      const cell = cells[i];
      const style = getNeonStyle(cell);
      ctx.fillStyle = style.fillStyle;
      ctx.shadowColor = style.shadowColor;
      ctx.fillText(cell.char, cell.x, cell.y);
    }

    ctx.restore();

    return { cellCount: cells.length, cellSize };
  }

  global.PortraitRenderer = {
    renderStaticPortrait,
  };
})(window);

