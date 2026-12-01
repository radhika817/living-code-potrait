/**
 * Living Code Portrait — High-Detail Cinematic Reel ASCII Engine
 * Converts an uploaded photograph into tens of thousands of tightly packed
 * programming characters using object-fit: cover framing, renders a crisp base
 * photographic layer, and animates flowing waves, subtle flickering code,
 * and editable Reel text overlays at 60 FPS inside 1080 x 1920.
 */

(function (global) {
  "use strict";

  // 16-level character ramp from empty black to dense highlights
  const ASCII_RAMP = "  .,:;~-=+*01%&#@";

  // Code characters used for live flickering/mutating cells
  const FLICKER_SYMBOLS = ["0", "1", "@", "#", "%", "&", "*", "+", "="];

  // Offscreen canvas for sampling the uploaded photograph
  const sampleCanvas = document.createElement("canvas");
  const sampleCtx = sampleCanvas.getContext("2d", {
    willReadFrequently: true,
  });

  // Offscreen cache canvas holding the high-detail static ASCII photo frame
  const baseCanvas = document.createElement("canvas");
  const baseCtx = baseCanvas.getContext("2d");

  /**
   * Map Character Density (10..100) to font size and tight monospace spacing.
   * Default (60%) produces ~45,000+ crisp characters across 1080 x 1920.
   */
  function densityToGridMetrics(density) {
    const clamped = Math.min(100, Math.max(10, Number(density) || 60));
    const ratio = (clamped - 10) / 90;
    const fontSize = Math.round((14 - ratio * 8) * 10) / 10; // 14px down to 6px
    const colStep = Math.max(3.6, fontSize * 0.62);
    const rowStep = Math.max(5.5, fontSize * 0.94);

    return { fontSize, colStep, rowStep };
  }

  /**
   * Deterministic value in [0, 1) from grid coordinates.
   */
  function getSeed(x, y) {
    const hash = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
    return hash - Math.floor(hash);
  }

  /**
   * Object-fit: cover calculation for 1080 x 1920 without distorting facial
   * proportions, biased slightly upward vertically so the head stays framed.
   */
  function coverImageToCanvas(imgWidth, imgHeight, canvasWidth, canvasHeight) {
    const scale = Math.max(canvasWidth / imgWidth, canvasHeight / imgHeight);
    const drawWidth = Math.max(1, Math.round(imgWidth * scale));
    const drawHeight = Math.max(1, Math.round(imgHeight * scale));
    const offsetX = Math.round((canvasWidth - drawWidth) * 0.5);
    const offsetY = Math.round((canvasHeight - drawHeight) * 0.35);

    return { drawWidth, drawHeight, offsetX, offsetY };
  }

  /**
   * High-contrast S-curve + gamma brightness adjustment that preserves facial
   * highlights and deep dark eye/hair contrast.
   */
  function adjustLuminance(rawLuminance, brightnessPercent) {
    const brightnessFactor = Math.min(2.0, Math.max(0.5, brightnessPercent / 100));
    const gamma = 1 / brightnessFactor;

    // Lift blacks slightly above pure 0 floor and apply smooth contrast curve
    const normalized = Math.min(1, Math.max(0, (rawLuminance - 18) / 225));
    const brightAdjusted = Math.pow(normalized, gamma);

    // Smoothstep S-curve for crisp photographic dark-vs-light separation
    return brightAdjusted * brightAdjusted * (3 - 2 * brightAdjusted);
  }

  /**
   * Pick monochrome white/grey color with subtle cinematic green/pink accents.
   */
  function getCharacterStyle(contrastLevel, seed) {
    if (seed > 0.91 && contrastLevel > 0.28) {
      // Subtle neon green code shimmer (~9% of lit chars)
      const gAlpha = 0.45 + 0.50 * contrastLevel;
      return {
        rgb: [72, 255, 168],
        alpha: gAlpha,
      };
    }

    if (seed < 0.06 && contrastLevel > 0.25) {
      // Subtle neon pink accent (~6% of lit chars)
      const pAlpha = 0.42 + 0.52 * contrastLevel;
      return {
        rgb: [255, 92, 178],
        alpha: pAlpha,
      };
    }

    // Core photographic shading: crisp grey to bright white
    const shade = Math.round(95 + 160 * contrastLevel);
    const alpha = 0.32 + 0.68 * contrastLevel;
    return {
      rgb: [shade, shade, Math.min(255, shade + 6)],
      alpha,
    };
  }

  /**
   * Sample the photo at full 1080 x 1920 cover resolution, render the dense
   * ASCII base layer onto baseCanvas, and extract ~2,200 cells for real-time
   * flickering/mutating code animation.
   */
  function createPortraitData(image, canvasWidth, canvasHeight, density, brightnessPercent) {
    if (!sampleCtx || !baseCtx) {
      throw new Error("Offscreen 2D canvas context is not available.");
    }

    const { fontSize, colStep, rowStep } = densityToGridMetrics(density);
    const { drawWidth, drawHeight, offsetX, offsetY } = coverImageToCanvas(
      image.naturalWidth,
      image.naturalHeight,
      canvasWidth,
      canvasHeight
    );

    // Draw cover-cropped photograph onto the 1080 x 1920 sampling canvas
    sampleCanvas.width = canvasWidth;
    sampleCanvas.height = canvasHeight;
    sampleCtx.fillStyle = "#000000";
    sampleCtx.fillRect(0, 0, canvasWidth, canvasHeight);
    sampleCtx.drawImage(image, offsetX, offsetY, drawWidth, drawHeight);

    const pixels = sampleCtx.getImageData(0, 0, canvasWidth, canvasHeight).data;

    // Prepare the cached base ASCII canvas
    baseCanvas.width = canvasWidth;
    baseCanvas.height = canvasHeight;
    baseCtx.fillStyle = "#000000";
    baseCtx.fillRect(0, 0, canvasWidth, canvasHeight);

    baseCtx.font = `600 ${fontSize}px "JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
    baseCtx.textAlign = "center";
    baseCtx.textBaseline = "middle";

    const flickerCells = [];
    let totalChars = 0;

    for (let y = rowStep * 0.5; y < canvasHeight; y += rowStep) {
      const py = Math.min(canvasHeight - 1, Math.floor(y));
      const rowOffset = py * canvasWidth;

      for (let x = colStep * 0.5; x < canvasWidth; x += colStep) {
        const px = Math.min(canvasWidth - 1, Math.floor(x));
        const idx = (rowOffset + px) * 4;

        const r = pixels[idx];
        const g = pixels[idx + 1];
        const b = pixels[idx + 2];
        const a = pixels[idx + 3] / 255;

        const rawLum = (0.299 * r + 0.587 * g + 0.114 * b) * a;
        const level = adjustLuminance(rawLum, brightnessPercent);

        const rampIndex = Math.min(
          ASCII_RAMP.length - 1,
          Math.floor(level * ASCII_RAMP.length)
        );
        const char = ASCII_RAMP[rampIndex];

        if (char === " ") {
          continue;
        }

        const seed = getSeed(x, y);
        const style = getCharacterStyle(level, seed);
        const [cr, cg, cb] = style.rgb;

        baseCtx.fillStyle = `rgba(${cr}, ${cg}, ${cb}, ${style.alpha.toFixed(3)})`;
        baseCtx.fillText(char, x, y);
        totalChars += 1;

        // Pick ~5% of visible characters across the portrait for live flickering
        if (seed > 0.34 && seed < 0.395 && level > 0.16) {
          flickerCells.push({
            x,
            y,
            clearW: colStep + 0.8,
            clearH: rowStep + 0.8,
            baseChar: char,
            rampIndex,
            level,
            rgb: style.rgb,
            baseAlpha: style.alpha,
            seed,
            phase: seed * Math.PI * 2,
            freq: 3.0 + seed * 6.5,
          });
        }
      }
    }

    return {
      totalChars,
      fontSize,
      flickerCells,
    };
  }

  /**
   * Draw editable Reel heading & subtitle cleanly near the top of the frame.
   */
  function drawReelTextOverlay(ctx, canvasWidth, overlay) {
    if (!overlay || !overlay.visible) {
      return;
    }

    const heading = (overlay.heading || "").trim();
    const subtitle = (overlay.subtitle || "").trim();
    if (!heading && !subtitle) {
      return;
    }

    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "rgba(0, 0, 0, 0.92)";
    ctx.shadowBlur = 18;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 3;

    const centerX = canvasWidth / 2;

    if (heading) {
      ctx.font = '700 58px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
      ctx.fillText(heading, centerX, 136);
    }

    if (subtitle) {
      ctx.font = '500 38px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillStyle = "rgba(226, 232, 240, 0.92)";
      ctx.fillText(subtitle, centerX, heading ? 198 : 150);
    }

    ctx.restore();
  }

  /**
   * Render one smooth 60-FPS animated Reel frame (1080 x 1920):
   * 1. Blit cached dense ASCII photo
   * 2. Apply pure-black-preserving flowing code light wave ("multiply")
   * 3. Animate live flickering/mutating symbols
   * 4. Composite Reel text overlay
   */
  function renderAnimatedFrame(canvas, portraitData, time, overlay) {
    const ctx = canvas.getContext("2d");
    if (!ctx || !portraitData) {
      return;
    }

    const width = canvas.width;
    const height = canvas.height;

    // 1. Copy the dense ASCII portrait layer
    ctx.drawImage(baseCanvas, 0, 0);

    // 2. Flowing light wave using "multiply" so #000000 shadows remain pure black
    const waveShift = (Math.sin(time * 0.9) * 0.5 + 0.5) * height;
    ctx.save();
    ctx.globalCompositeOperation = "multiply";
    const grad = ctx.createLinearGradient(0, waveShift - 500, width, waveShift + 500);
    grad.addColorStop(0.0, "rgb(220, 225, 230)");
    grad.addColorStop(0.32, "rgb(205, 255, 230)"); // subtle mint/green crest
    grad.addColorStop(0.55, "rgb(255, 255, 255)"); // crisp white highlight
    grad.addColorStop(0.78, "rgb(255, 210, 236)"); // subtle pink crest
    grad.addColorStop(1.0, "rgb(220, 225, 230)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();

    // 3. Flicker & mutate selected code characters cleanly
    const { flickerCells, fontSize } = portraitData;
    ctx.font = `600 ${fontSize}px "JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (let i = 0; i < flickerCells.length; i += 1) {
      const cell = flickerCells[i];
      const pulse = Math.sin(time * cell.freq + cell.phase);

      // Only redraw when actively pulsing/flickering
      if (pulse < 0.35 && pulse > -0.65) {
        continue;
      }

      ctx.fillStyle = "#000000";
      ctx.fillRect(
        cell.x - cell.clearW * 0.5,
        cell.y - cell.clearH * 0.5,
        cell.clearW,
        cell.clearH
      );

      let drawChar = cell.baseChar;
      if (pulse > 0.72) {
        const tick = Math.floor(time * 6 + cell.seed * 31);
        const symIdx = Math.floor(
          getSeed(tick, cell.seed * 73) * FLICKER_SYMBOLS.length
        );
        drawChar = FLICKER_SYMBOLS[symIdx];
      }

      let r = cell.rgb[0];
      let g = cell.rgb[1];
      let b = cell.rgb[2];
      let alpha = cell.baseAlpha;

      if (pulse > 0.78) {
        // Subtle crisp white/green/pink glint
        if (cell.seed > 0.375) {
          r = 0;
          g = 255;
          b = 136;
        } else if (cell.seed < 0.355) {
          r = 255;
          g = 90;
          b = 175;
        } else {
          r = 255;
          g = 255;
          b = 255;
        }
        alpha = Math.min(1, alpha + 0.25);
      } else if (pulse < -0.65) {
        alpha = Math.max(0.15, alpha * 0.45);
      }

      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
      ctx.fillText(drawChar, cell.x, cell.y);
    }

    // 4. Reel heading & subtitle overlay (exported directly in 1080 x 1920 video)
    drawReelTextOverlay(ctx, width, overlay);
  }

  global.PortraitRenderer = {
    createPortraitData,
    renderAnimatedFrame,
  };
})(window);
