/**
 * Living Code Portrait — Phase 4
 * Converts an uploaded photo into a precomputed ASCII grid and animates it
 * at 60 FPS with flowing neon light waves, subtle character flickering,
 * symbol mutations, a face-safe digital terminal rain frame, and fast bloom glow.
 */

(function (global) {
  "use strict";

  // Ordered from darkest (empty space) to brightest (densest character)
  const ASCII_RAMP = " .1+0*%#@";

  // Programming symbols used for subtle character mutations & digital rain
  const CODE_SYMBOLS = ["0", "1", "@", "#", "*", "+", "%"];

  // Neon terminal color palette (RGB triplets for smooth blending)
  const NEON_COLORS = {
    purple: [168, 85, 247], // Electric purple (#a855f7)
    pink: [255, 46, 151],   // Neon pink (#ff2e97)
    green: [0, 255, 136],   // Neon green (#00ff88)
    white: [248, 255, 252], // Bright white (#f8fffc)
  };

  const RAIN_COLORS = [
    NEON_COLORS.green,
    NEON_COLORS.pink,
    NEON_COLORS.purple,
  ];

  // Offscreen canvas for reading source photo pixels
  const offscreenCanvas = document.createElement("canvas");
  const offscreenCtx = offscreenCanvas.getContext("2d", {
    willReadFrequently: true,
  });

  // Quarter-resolution offscreen buffer for smooth, 60-FPS additive neon glow
  const bloomCanvas = document.createElement("canvas");
  const bloomCtx = bloomCanvas.getContext("2d");

  /**
   * Convert the density slider (10..100) into a grid cell size in pixels.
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
   * Convert a brightness value (0..255) into an ASCII_RAMP index.
   */
  function brightnessToRampIndex(brightness) {
    if (brightness < 12) {
      return 0;
    }
    const normalized = brightness / 255;
    return Math.min(
      ASCII_RAMP.length - 1,
      Math.floor(normalized * ASCII_RAMP.length)
    );
  }

  /**
   * Deterministic value in [0, 1) from coordinates.
   */
  function getPositionSeed(x, y) {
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
   * Build the falling digital terminal rain columns that frame the portrait
   * without obscuring the face.
   */
  function createRainDrops(canvasWidth, canvasHeight) {
    const colCount = 38;
    const colSpacing = canvasWidth / colCount;
    const drops = [];

    for (let c = 0; c < colCount; c += 1) {
      const seed = getPositionSeed(c + 1, colCount * 3);
      drops.push({
        x: Math.round((c + 0.5) * colSpacing),
        y: seed * canvasHeight,
        speed: 130 + seed * 190,
        trailLength: 8 + Math.floor(seed * 8),
        stepY: 26,
        color: RAIN_COLORS[c % RAIN_COLORS.length],
        seed,
      });
    }

    return drops;
  }

  /**
   * Read pixels once and build a reusable portrait dataset for smooth animation.
   */
    function createPortraitData(
      image,
      canvasWidth,
      canvasHeight,
      density,
      existingRainDrops
    ) {
      if (!offscreenCtx) {
        throw new Error("Offscreen 2D canvas context is not available.");
      }

      const cellSize = densityToCellSize(density);
      const bounds = fitImageToCanvas(
        image.naturalWidth,
        image.naturalHeight,
        canvasWidth,
        canvasHeight
      );
      const { drawWidth, drawHeight, offsetX, offsetY } = bounds;

      offscreenCanvas.width = drawWidth;
      offscreenCanvas.height = drawHeight;
      offscreenCtx.fillStyle = "#000000";
      offscreenCtx.fillRect(0, 0, drawWidth, drawHeight);
      offscreenCtx.drawImage(image, 0, 0, drawWidth, drawHeight);

      const pixels = offscreenCtx.getImageData(0, 0, drawWidth, drawHeight).data;
      const cells = [];

      for (let y = 0; y < drawHeight; y += cellSize) {
        for (let x = 0; x < drawWidth; x += cellSize) {
          let totalBrightness = 0;
          let sampleCount = 0;

          const maxRow = Math.min(drawHeight, y + cellSize);
          const maxCol = Math.min(drawWidth, x + cellSize);

          for (let py = y; py < maxRow; py += 1) {
            const rowOffset = py * drawWidth;
            for (let px = x; px < maxCol; px += 1) {
              const i = (rowOffset + px) * 4;
              const r = pixels[i];
              const g = pixels[i + 1];
              const b = pixels[i + 2];
              const a = pixels[i + 3] / 255;

              totalBrightness += (0.299 * r + 0.587 * g + 0.114 * b) * a;
              sampleCount += 1;
            }
          }

          const avgBrightness =
            sampleCount > 0 ? totalBrightness / sampleCount : 0;
          const rampIndex = brightnessToRampIndex(avgBrightness);

          if (rampIndex > 0) {
            const cx = offsetX + x + cellSize / 2;
            const cy = offsetY + y + cellSize / 2;
            const seed = getPositionSeed(cx, cy);

            cells.push({
              x: cx,
              y: cy,
              baseChar: ASCII_RAMP[rampIndex],
              rampIndex,
              brightness: avgBrightness,
              normX: x / drawWidth,
              normY: y / drawHeight,
              seed,
              phase: seed * Math.PI * 2,
              flickerSpeed: 2.6 + seed * 5.2,
              canMutate: seed > 0.62,
            });
          }
        }
      }

      return {
        cells,
        cellSize,
        bounds,
        rainDrops:
          Array.isArray(existingRainDrops) && existingRainDrops.length > 0
            ? existingRainDrops
            : createRainDrops(canvasWidth, canvasHeight),
      };
    }

    /**
     * Pick the displayed character for a cell at the current animation time.
     * Selected cells swap subtly between nearby-density programming characters
     * so the face stays sharp and recognizable.
     */
    function getAnimatedChar(cell, time) {
      if (!cell.canMutate || time === 0) {
        return cell.baseChar;
      }

      const tick = Math.floor(time * 3.6 + cell.seed * 23);
      const flip = getPositionSeed(tick, cell.seed * 100);

      // Mutate only ~26% of ticks so the portrait remains clean and legible
      if (flip < 0.74) {
        return cell.baseChar;
      }

      if (flip > 0.92) {
        // Brief flash to a classic binary/code symbol near the cell's brightness
        const poolIndex = Math.floor(
          getPositionSeed(cell.seed * 57, tick) * CODE_SYMBOLS.length
        );
        const offsetIndex = Math.min(
          ASCII_RAMP.length - 1,
          Math.max(1, cell.rampIndex + (poolIndex % 3) - 1)
        );
        return offsetIndex === cell.rampIndex
          ? CODE_SYMBOLS[poolIndex]
          : ASCII_RAMP[offsetIndex];
      }

      const neighborOffset = flip > 0.83 ? 1 : -1;
      const nextIndex = Math.min(
        ASCII_RAMP.length - 1,
        Math.max(1, cell.rampIndex + neighborOffset)
      );
      return ASCII_RAMP[nextIndex];
    }

    /**
     * Compute animated neon color and opacity using flowing waves, subtle
     * color movement, individual character flicker, and the Brightness control.
     */
      function getAnimatedCellColor(cell, time, brightnessFactor) {
        // Flowing diagonal & horizontal light waves across the portrait
        const waveA = Math.sin(cell.normY * 7.2 - time * 2.1 + cell.normX * 2.1);
        const waveB = Math.cos(cell.normX * 4.6 + cell.normY * 2.8 - time * 1.4);
        const flowWave = 0.65 * waveA + 0.35 * waveB;

        // Gentle color drift across neon green, pink, purple, and white
        const hueDrift =
          0.5 + 0.5 * Math.sin(time * 0.95 + cell.normY * 3.4 - cell.normX * 1.8);

        // Individual subtle character flicker
        const flickerSignal = Math.sin(time * cell.flickerSpeed + cell.phase);
        let flickerDelta = 0;
        if (flickerSignal > 0.92) {
          flickerDelta = 0.14;
        } else if (flickerSignal < -0.94) {
          flickerDelta = -0.10;
        }

        // Smooth gamma brightness curve preserves facial shading at high/low settings
        const rawNorm = cell.brightness / 255;
        const gamma = 1 / brightnessFactor;
        const curvedBrightness = Math.pow(rawNorm, gamma);

        const baseLevel = curvedBrightness + (cell.seed - 0.5) * 0.08;
        const level = Math.min(1, Math.max(0, baseLevel + flowWave * 0.085));

        let rgb;
        let alpha;

        if (level < 0.30) {
          const localT = level / 0.30;
          rgb = mixRgb(NEON_COLORS.purple, NEON_COLORS.pink, hueDrift * 0.28);
          alpha = 0.34 + 0.20 * localT;
        } else if (level < 0.52) {
          const localT = (level - 0.30) / 0.22;
          rgb = mixRgb(
            NEON_COLORS.purple,
            NEON_COLORS.pink,
            Math.min(1, localT + hueDrift * 0.22)
          );
          alpha = 0.54 + 0.20 * localT;
        } else if (level < 0.78) {
          const localT = (level - 0.52) / 0.26;
          const greenBlend = Math.min(1, localT * 2.4);
          const baseGreen = mixRgb(NEON_COLORS.pink, NEON_COLORS.green, greenBlend);
          // Subtle cyan-white / pink shimmer along wave crests
          rgb =
            flowWave > 0.45
              ? mixRgb(baseGreen, NEON_COLORS.white, (flowWave - 0.45) * 0.35)
              : mixRgb(baseGreen, NEON_COLORS.pink, hueDrift * 0.12);
          alpha = 0.74 + 0.20 * localT;
        } else {
          const localT = (level - 0.78) / 0.22;
          rgb = mixRgb(NEON_COLORS.green, NEON_COLORS.white, localT);
          alpha = 0.93 + 0.07 * localT;
        }

        const alphaScale = 0.55 + 0.45 * brightnessFactor;
        const finalAlpha = Math.min(
          1,
      Math.max(0.10, (alpha + flowWave * 0.09 + flickerDelta) * alphaScale)
        );

        return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${finalAlpha.toFixed(3)})`;
      }

      /**
       * Calculate how visible digital rain should be at (x, y) so it frames the
       * portrait in the 9:16 space without hiding or cluttering the face.
       */
      function getRainMask(x, y, bounds) {
        const centerX = bounds.offsetX + bounds.drawWidth / 2;
        const centerY = bounds.offsetY + bounds.drawHeight * 0.46;
        const rx = (x - centerX) / (bounds.drawWidth * 0.42);
        const ry = (y - centerY) / (bounds.drawHeight * 0.46);
        const dist = Math.hypot(rx, ry);

        if (dist <= 0.88) {
          return 0;
        }
        if (dist >= 1.38) {
          return 1;
        }
        return (dist - 0.88) / 0.5;
      }

      /**
       * Update and draw the background digital terminal rain streams.
       */
        function drawDigitalRain(
          ctx,
          canvasWidth,
          canvasHeight,
          portraitData,
          time,
          deltaTime,
          brightnessFactor
        ) {
          const { rainDrops, bounds } = portraitData;
          const rainAlphaScale = 0.55 + 0.45 * brightnessFactor;

          ctx.font = '600 18px "JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";

          for (let i = 0; i < rainDrops.length; i += 1) {
            const drop = rainDrops[i];
            drop.y += drop.speed * deltaTime;

            const totalTrailHeight = drop.trailLength * drop.stepY;
            if (drop.y - totalTrailHeight > canvasHeight) {
              drop.y = -drop.stepY;
            }

            const [r, g, b] = drop.color;

            for (let t = 0; t < drop.trailLength; t += 1) {
              const charY = drop.y - t * drop.stepY;
              if (charY < -20 || charY > canvasHeight + 20) {
                continue;
              }

              const mask = getRainMask(drop.x, charY, bounds);
              if (mask <= 0.02) {
                continue;
              }

              const trailFade = 1 - t / drop.trailLength;
              const alpha = Math.min(1, trailFade * 0.52 * mask * rainAlphaScale);
              if (alpha < 0.03) {
                continue;
              }

              const symSeed = Math.floor(time * 5 + i * 7 + t * 3);
              const symbol =
                CODE_SYMBOLS[
                Math.floor(getPositionSeed(symSeed, i + t) * CODE_SYMBOLS.length)
                ];

              if (t === 0) {
                const headAlpha = Math.min(1, 0.75 * mask * rainAlphaScale);
                ctx.fillStyle = `rgba(248, 255, 252, ${headAlpha.toFixed(3)})`;
              } else {
                ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
              }

              ctx.fillText(symbol, drop.x, charY);
            }
          }
        }

        /**
         * Draw one complete animated frame (rain + glowing living code portrait).
         */
          function renderAnimatedFrame(canvas, portraitData, time, deltaTime, options) {
            const ctx = canvas.getContext("2d");
            if (!ctx || !portraitData) {
              return;
            }

            const brightnessPercent =
              options && typeof options.brightness === "number" ? options.brightness : 100;
            const brightnessFactor = Math.min(2.0, Math.max(0.5, brightnessPercent / 100));

            const { cells, cellSize } = portraitData;

            // 1. Completely black background
            ctx.fillStyle = "#000000";
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            // 2. Digital terminal rain framing the portrait (outside face zone)
            drawDigitalRain(
              ctx,
              canvas.width,
              canvas.height,
              portraitData,
              time,
      deltaTime,
              brightnessFactor
            );

            // 3. Draw crisp portrait characters anchored at their exact face positions
            const fontSize = Math.max(6, Math.round(cellSize * 1.12));
            ctx.font = `600 ${fontSize}px "JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";

            for (let i = 0; i < cells.length; i += 1) {
              const cell = cells[i];
              const char = getAnimatedChar(cell, time);
              ctx.fillStyle = getAnimatedCellColor(cell, time, brightnessFactor);
              ctx.fillText(char, cell.x, cell.y);
            }

            // 4. Fast quarter-res additive neon bloom pass for smooth 60 FPS glow
            if (bloomCtx) {
              const bloomW = Math.max(1, Math.floor(canvas.width / 4));
              const bloomH = Math.max(1, Math.floor(canvas.height / 4));

              if (bloomCanvas.width !== bloomW || bloomCanvas.height !== bloomH) {
                bloomCanvas.width = bloomW;
                bloomCanvas.height = bloomH;
              }

              bloomCtx.save();
              bloomCtx.clearRect(0, 0, bloomW, bloomH);
              if ("filter" in bloomCtx) {
                bloomCtx.filter = "blur(3px)";
              }
              bloomCtx.drawImage(canvas, 0, 0, bloomW, bloomH);
              bloomCtx.restore();

              const bloomAlpha = Math.min(0.82, Math.max(0.24, 0.28 + 0.24 * brightnessFactor));

              ctx.save();
              ctx.globalCompositeOperation = "lighter";
              ctx.globalAlpha = bloomAlpha;
              ctx.drawImage(bloomCanvas, 0, 0, canvas.width, canvas.height);
              ctx.restore();
            }
          }

          global.PortraitRenderer = {
            createPortraitData,
            renderAnimatedFrame,
          };
        }) (window);
