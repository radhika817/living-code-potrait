/**
 * Living Code Portrait — Cinematic Reveal & Living Code Engine
 * 1. Precomputes a high-detail object-fit: cover ASCII portrait on baseCanvas
 *    (so the source image is never reprocessed during animation frames).
 * 2. Animation 1 (progress 0 -> 1): Top-to-bottom row-by-row code reveal with
 *    falling digital code and a glowing horizontal scanning line.
 * 3. Animation 2 (progress >= 1): Living ASCII portrait with flickering symbols,
 *    flowing neon light waves, subtle green/white/pink/purple tints, occasional
 *    edge rain, and staggered fade-in Reel text overlay.
 */

(function (global) {
  "use strict";

  const ASCII_RAMP = "  .,:;~-=+*01%&#@";
  const CODE_SYMBOLS = ["0", "1", "@", "#", "%", "&", "*", "+", "="];

  const ACCENT_PALETTE = [
    [0, 255, 136],   // Neon green
    [248, 250, 252], // Bright white
    [255, 46, 151],  // Neon pink
    [168, 85, 247],  // Electric purple
  ];

  // Offscreen sampling & cached base portrait canvases
  const sampleCanvas = document.createElement("canvas");
  const sampleCtx = sampleCanvas.getContext("2d", {
    willReadFrequently: true,
  });

  const baseCanvas = document.createElement("canvas");
  const baseCtx = baseCanvas.getContext("2d");

  function clamp01(v) {
    return Math.min(1, Math.max(0, v));
  }

  function smoothstep(v) {
    const t = clamp01(v);
    return t * t * (3 - 2 * t);
  }

  function densityToGridMetrics(density) {
    const clamped = Math.min(100, Math.max(10, Number(density) || 60));
    const ratio = (clamped - 10) / 90;
    const fontSize = Math.round((14 - ratio * 8) * 10) / 10; // 14px down to 6px
    const colStep = Math.max(3.6, fontSize * 0.62);
    const rowStep = Math.max(5.5, fontSize * 0.94);

    return { fontSize, colStep, rowStep };
  }

  function getSeed(x, y) {
    const hash = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
    return hash - Math.floor(hash);
  }

  function coverImageToCanvas(imgWidth, imgHeight, canvasWidth, canvasHeight) {
    const scale = Math.max(canvasWidth / imgWidth, canvasHeight / imgHeight);
    const drawWidth = Math.max(1, Math.round(imgWidth * scale));
    const drawHeight = Math.max(1, Math.round(imgHeight * scale));
    const offsetX = Math.round((canvasWidth - drawWidth) * 0.5);
    const offsetY = Math.round((canvasHeight - drawHeight) * 0.35);

    return { drawWidth, drawHeight, offsetX, offsetY };
  }

  function adjustLuminance(rawLuminance, brightnessPercent) {
    const brightnessFactor = Math.min(2.0, Math.max(0.5, brightnessPercent / 100));
    const gamma = 1 / brightnessFactor;
    const normalized = clamp01((rawLuminance - 18) / 225);
    const brightAdjusted = Math.pow(normalized, gamma);
    return brightAdjusted * brightAdjusted * (3 - 2 * brightAdjusted);
  }

  /**
   * High-contrast white/grey photographic shading with subtle green, pink, and
   * purple terminal character highlights.
   */
  function getCharacterStyle(contrastLevel, seed) {
    if (seed > 0.92 && contrastLevel > 0.28) {
      return { rgb: [72, 255, 168], alpha: 0.45 + 0.50 * contrastLevel }; // Green
    }
    if (seed < 0.05 && contrastLevel > 0.25) {
      return { rgb: [255, 92, 178], alpha: 0.42 + 0.52 * contrastLevel }; // Pink
    }
    if (seed > 0.48 && seed < 0.52 && contrastLevel > 0.22) {
      return { rgb: [184, 118, 255], alpha: 0.42 + 0.48 * contrastLevel }; // Purple
    }

    const shade = Math.round(95 + 160 * contrastLevel);
    const alpha = 0.32 + 0.68 * contrastLevel;
    return {
      rgb: [shade, shade, Math.min(255, shade + 6)],
      alpha,
    };
  }

  function createRainDrops(canvasWidth, canvasHeight) {
    const colCount = 42;
    const spacing = canvasWidth / colCount;
    const drops = [];

    for (let c = 0; c < colCount; c += 1) {
      const seed = getSeed(c + 1, colCount * 7);
      drops.push({
        x: Math.round((c + 0.5) * spacing),
        y: -seed * 420,
        speed: 220 + seed * 260,
        trailLength: 7 + Math.floor(seed * 8),
        stepY: 22,
        color: ACCENT_PALETTE[c % ACCENT_PALETTE.length],
        seed,
      });
    }

    return drops;
  }

  /**
   * Reset rain drops near the top of the screen for the beginning of the reveal.
   */
  function resetRainDrops(portraitData) {
    if (!portraitData || !portraitData.rainDrops) {
      return;
    }
    const drops = portraitData.rainDrops;
    for (let i = 0; i < drops.length; i += 1) {
      drops[i].y = -drops[i].seed * 360;
    }
  }

  /**
   * Sample the photo once and build baseCanvas + row buckets + flicker cells.
   */
  function createPortraitData(
    image,
    canvasWidth,
    canvasHeight,
    density,
    brightnessPercent,
    existingRainDrops
  ) {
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

    sampleCanvas.width = canvasWidth;
    sampleCanvas.height = canvasHeight;
    sampleCtx.fillStyle = "#000000";
    sampleCtx.fillRect(0, 0, canvasWidth, canvasHeight);
    sampleCtx.drawImage(image, offsetX, offsetY, drawWidth, drawHeight);

    const pixels = sampleCtx.getImageData(0, 0, canvasWidth, canvasHeight).data;

    baseCanvas.width = canvasWidth;
    baseCanvas.height = canvasHeight;
    baseCtx.fillStyle = "#000000";
    baseCtx.fillRect(0, 0, canvasWidth, canvasHeight);

    baseCtx.font = `600 ${fontSize}px "JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
    baseCtx.textAlign = "center";
    baseCtx.textBaseline = "middle";

    const flickerCells = [];
    const rowBuckets = [];
    let totalChars = 0;
    let rowIdx = 0;

    for (let y = rowStep * 0.5; y < canvasHeight; y += rowStep) {
      const py = Math.min(canvasHeight - 1, Math.floor(y));
      const rowOffset = py * canvasWidth;
      const bucket = [];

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

        const cellObj = {
          x,
          y,
          clearW: colStep + 0.8,
          clearH: rowStep + 0.8,
          baseChar: char,
          level,
          rgb: style.rgb,
          baseAlpha: style.alpha,
          seed,
          phase: seed * Math.PI * 2,
          freq: 3.0 + seed * 6.5,
        };

        // Keep ~18% of cells per row for crisp scanline construction sparkles
        if (seed > 0.82) {
          bucket.push(cellObj);
        }

        // Keep ~5.5% of visible cells for ongoing post-reveal flickering
        if (seed > 0.34 && seed < 0.395 && level > 0.16) {
          flickerCells.push(cellObj);
        }
      }

      rowBuckets[rowIdx] = bucket;
      rowIdx += 1;
    }

    return {
      totalChars,
      fontSize,
      colStep,
      rowStep,
      rowBuckets,
      flickerCells,
      rainDrops:
        Array.isArray(existingRainDrops) && existingRainDrops.length > 0
          ? existingRainDrops
          : createRainDrops(canvasWidth, canvasHeight),
    };
  }

  /**
   * Face-safe outer mask for subtle post-reveal digital rain around the portrait.
   */
  function getPostRevealRainMask(x, y, width, height) {
    const nx = (x - width * 0.5) / (width * 0.42);
    const ny = (y - height * 0.46) / (height * 0.44);
    const dist = Math.hypot(nx, ny);

    if (dist <= 0.82) {
      return 0;
    }
    if (dist >= 1.25) {
      return 1;
    }
    return (dist - 0.82) / 0.43;
  }

  /**
   * Draw digital falling code characters:
   * - During reveal: subtle falling code from top across the dark unrevealed region
   * - After reveal: occasional digital rain framing the outer portrait edges
   */
  function drawFallingCodeRain(
    ctx,
    width,
    height,
    rainDrops,
    scanY,
    isRevealing,
    time,
    deltaTime
  ) {
    ctx.font = '600 15px "JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (let i = 0; i < rainDrops.length; i += 1) {
      const drop = rainDrops[i];
      drop.y += drop.speed * deltaTime;

      const trailSpan = drop.trailLength * drop.stepY;
      if (drop.y - trailSpan > height) {
        drop.y = -drop.stepY;
      }

      // After reveal, keep rain occasional (~55% of columns) around outer edges
      if (!isRevealing && drop.seed > 0.58) {
        continue;
      }

      const [r, g, b] = drop.color;

      for (let t = 0; t < drop.trailLength; t += 1) {
        const charY = drop.y - t * drop.stepY;
        if (charY < -16 || charY > height + 16) {
          continue;
        }

        let visibility = 1;
        if (isRevealing) {
          // Keep pre-reveal code rain inside the dark unrevealed region (or near y=0 at start)
          if (charY < scanY - 8) {
            continue;
          }
          // Slightly dimmer further down so top-falling streams stand out cleanly
          const distBelow = charY - scanY;
          visibility = distBelow < 520 ? 0.85 : 0.45;
        } else {
          visibility = getPostRevealRainMask(drop.x, charY, width, height) * 0.55;
        }

        if (visibility <= 0.03) {
          continue;
        }

        const fade = 1 - t / drop.trailLength;
        const alpha = fade * (t === 0 ? 0.72 : 0.42) * visibility;
        if (alpha < 0.03) {
          continue;
        }

        const tick = Math.floor(time * 6 + i * 5 + t * 3);
        const symbol =
          CODE_SYMBOLS[
            Math.floor(getSeed(tick, i + t) * CODE_SYMBOLS.length)
          ];

        if (t === 0) {
          ctx.fillStyle = `rgba(248, 250, 252, ${alpha.toFixed(3)})`;
        } else {
          ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
        }

        ctx.fillText(symbol, drop.x, charY);
      }
    }
  }

  /**
   * Draw the glowing horizontal scanning line that constructs the ASCII portrait.
   */
  function drawScanningLine(ctx, width, scanY, revealProgress, time) {
    const fadeOut = revealProgress > 0.94 ? 1 - (revealProgress - 0.94) / 0.06 : 1;
    const intensity = clamp01(fadeOut);
    if (intensity <= 0.01) {
      return;
    }

    ctx.save();

    // Soft neon vertical aura around the scanline
    const glowHeight = 56;
    const aura = ctx.createLinearGradient(0, scanY - glowHeight, 0, scanY + glowHeight);
    aura.addColorStop(0.0, "rgba(168, 85, 247, 0)");
    aura.addColorStop(0.28, `rgba(255, 46, 151, ${(0.12 * intensity).toFixed(3)})`);
    aura.addColorStop(0.46, `rgba(0, 255, 136, ${(0.34 * intensity).toFixed(3)})`);
    aura.addColorStop(0.50, `rgba(248, 255, 252, ${(0.55 * intensity).toFixed(3)})`);
    aura.addColorStop(0.54, `rgba(0, 255, 136, ${(0.30 * intensity).toFixed(3)})`);
    aura.addColorStop(0.76, `rgba(168, 85, 247, ${(0.10 * intensity).toFixed(3)})`);
    aura.addColorStop(1.0, "rgba(0, 255, 136, 0)");

    ctx.fillStyle = aura;
    ctx.fillRect(0, scanY - glowHeight, width, glowHeight * 2);

    // Crisp glowing horizontal beam
    ctx.shadowColor = `rgba(0, 255, 136, ${(0.9 * intensity).toFixed(3)})`;
    ctx.shadowBlur = 18;
    ctx.fillStyle = `rgba(235, 255, 245, ${(0.92 * intensity).toFixed(3)})`;
    ctx.fillRect(0, scanY - 1.5, width, 3);

    // Subtle sparking code glyphs right along the scanning edge
    ctx.shadowBlur = 8;
    ctx.font = '700 12px "JetBrains Mono", "Fira Code", ui-monospace, monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const sparkCount = 26;
    const tick = Math.floor(time * 18);
    for (let s = 0; s < sparkCount; s += 1) {
      const seed = getSeed(tick, s + 1);
      const sx = seed * width;
      const sy = scanY + (getSeed(s, tick) - 0.5) * 14;
      const ch = CODE_SYMBOLS[Math.floor(seed * CODE_SYMBOLS.length)];
      const col = ACCENT_PALETTE[s % ACCENT_PALETTE.length];
      ctx.fillStyle = `rgba(${col[0]}, ${col[1]}, ${col[2]}, ${(0.85 * intensity).toFixed(3)})`;
      ctx.fillText(ch, sx, sy);
    }

    ctx.restore();
  }

  /**
   * Fade in heading & subtitle smoothly after the portrait reveal finishes.
   */
  function drawReelTextOverlay(ctx, canvasWidth, postRevealTime, overlay) {
    if (!overlay || !overlay.visible || postRevealTime <= 0) {
      return;
    }

    const heading = (overlay.heading || "").trim();
    const subtitle = (overlay.subtitle || "").trim();
    if (!heading && !subtitle) {
      return;
    }

    const headingAlpha = smoothstep(postRevealTime / 0.85);
    const subtitleAlpha = smoothstep((postRevealTime - 0.35) / 0.9);
    if (headingAlpha <= 0.01 && subtitleAlpha <= 0.01) {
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

    if (heading && headingAlpha > 0.01) {
      ctx.font = '700 58px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillStyle = `rgba(255, 255, 255, ${(0.96 * headingAlpha).toFixed(3)})`;
      ctx.fillText(heading, centerX, 136);
    }

    if (subtitle && subtitleAlpha > 0.01) {
      ctx.font = '500 38px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillStyle = `rgba(226, 232, 240, ${(0.92 * subtitleAlpha).toFixed(3)})`;
      ctx.fillText(subtitle, centerX, heading ? 198 : 150);
    }

    ctx.restore();
  }

  /**
   * Draw one frame of the cinematic reveal or post-reveal living code portrait.
   */
  function renderAnimatedFrame(canvas, portraitData, state, overlay) {
    const ctx = canvas.getContext("2d");
    if (!ctx || !portraitData) {
      return;
    }

    const width = canvas.width;
    const height = canvas.height;

    const revealProgress = clamp01(state.revealProgress);
    const time = state.animationTime || 0;
    const postRevealTime = state.postRevealTime || 0;
    const deltaTime = state.deltaTime || 0;

    const isRevealing = revealProgress < 1;

    // Gentle ease so reveal starts visibly at y=0 and sweeps smoothly to bottom
    const scanProgress = isRevealing
      ? 0.45 * revealProgress + 0.55 * smoothstep(revealProgress)
      : 1;
    const scanY = scanProgress * height;

    const { rowStep, rowBuckets, flickerCells, fontSize, rainDrops } = portraitData;
    const revealedRowCount = isRevealing
      ? Math.min(rowBuckets.length, Math.floor(scanY / rowStep))
      : rowBuckets.length;
    const revealedHeight = isRevealing
      ? Math.min(height, revealedRowCount * rowStep)
      : height;

    // 1. Pure black canvas base
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, width, height);

    // 2. Falling digital code (in unrevealed dark region during reveal, outer edges after)
    drawFallingCodeRain(
      ctx,
      width,
      height,
      rainDrops,
      scanY,
      isRevealing,
      time,
      deltaTime
    );

    // 3. Progressive row-by-row revealed ASCII portrait
    if (revealedHeight > 0) {
      ctx.drawImage(
        baseCanvas,
        0,
        0,
        width,
        revealedHeight,
        0,
        0,
        width,
        revealedHeight
      );

      // Gentle flowing light wave (white, green, pink, purple) preserving #000000 shadows
      const waveShift = (Math.sin(time * 0.9) * 0.5 + 0.5) * height;
      ctx.save();
      ctx.globalCompositeOperation = "multiply";
      const grad = ctx.createLinearGradient(0, waveShift - 520, width, waveShift + 520);
      grad.addColorStop(0.0, "rgb(218, 222, 232)");
      grad.addColorStop(0.28, "rgb(200, 255, 228)"); // subtle green wave
      grad.addColorStop(0.50, "rgb(255, 255, 255)"); // crisp white wave
      grad.addColorStop(0.72, "rgb(255, 208, 236)"); // subtle pink wave
      grad.addColorStop(0.88, "rgb(228, 206, 255)"); // subtle purple wave
      grad.addColorStop(1.0, "rgb(218, 222, 232)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, revealedHeight);
      ctx.restore();

      ctx.font = `600 ${fontSize}px "JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      // Active construction band just behind the scanning line
      if (isRevealing && revealedRowCount > 0) {
        const bandStart = Math.max(0, revealedRowCount - 9);
        const tick = Math.floor(time * 22);
        for (let r = bandStart; r < revealedRowCount; r += 1) {
          const bucket = rowBuckets[r];
          if (!bucket) continue;
          const rowDepth = (revealedRowCount - r) / 9; // 0 at scanline -> 1 deeper up

          for (let c = 0; c < bucket.length; c += 1) {
            const cell = bucket[c];
            ctx.fillStyle = "#000000";
            ctx.fillRect(
              cell.x - cell.clearW * 0.5,
              cell.y - cell.clearH * 0.5,
              cell.clearW,
              cell.clearH
            );

            const symSeed = getSeed(tick, cell.seed * 89);
            const char =
              rowDepth < 0.55
                ? CODE_SYMBOLS[Math.floor(symSeed * CODE_SYMBOLS.length)]
                : cell.baseChar;
            const accent =
              ACCENT_PALETTE[Math.floor(symSeed * ACCENT_PALETTE.length)];
            const alpha = Math.min(1, cell.baseAlpha + (1 - rowDepth) * 0.35);
            ctx.fillStyle = `rgba(${accent[0]}, ${accent[1]}, ${accent[2]}, ${alpha.toFixed(3)})`;
            ctx.fillText(char, cell.x, cell.y);
          }
        }
      }

      // Ongoing subtle character flickering across revealed rows
      for (let i = 0; i < flickerCells.length; i += 1) {
        const cell = flickerCells[i];
        if (cell.y >= revealedHeight - rowStep * 2) {
          continue;
        }

        const pulse = Math.sin(time * cell.freq + cell.phase);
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
            getSeed(tick, cell.seed * 73) * CODE_SYMBOLS.length
          );
          drawChar = CODE_SYMBOLS[symIdx];
        }

        let r = cell.rgb[0];
        let g = cell.rgb[1];
        let b = cell.rgb[2];
        let alpha = cell.baseAlpha;

        if (pulse > 0.78) {
          if (cell.seed > 0.382) {
            r = 0; g = 255; b = 136; // Neon green glint
          } else if (cell.seed > 0.368) {
            r = 255; g = 70; b = 170; // Neon pink glint
          } else if (cell.seed < 0.354) {
            r = 180; g = 110; b = 255; // Electric purple glint
          } else {
            r = 255; g = 255; b = 255; // Crisp white glint
          }
          alpha = Math.min(1, alpha + 0.25);
        } else if (pulse < -0.65) {
          alpha = Math.max(0.15, alpha * 0.45);
        }

        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
        ctx.fillText(drawChar, cell.x, cell.y);
      }
    }

    // 4. Glowing horizontal scanning line during the reveal phase
    if (isRevealing) {
      drawScanningLine(ctx, width, scanY, revealProgress, time);
    }

    // 5. Optional cinematic text fading in smoothly after the reveal completes
    drawReelTextOverlay(ctx, width, postRevealTime, overlay);
  }

  global.PortraitRenderer = {
    createPortraitData,
    resetRainDrops,
    renderAnimatedFrame,
  };
})(window);
