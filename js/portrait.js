/**
 * Living Code Portrait — Interactive Particle-to-ASCII Engine (1920 x 1080)
 *
 * - Clears cleanly to pure #000000 black on every frame (zero accumulated brightness).
 * - Physically eases thousands of ASCII code characters from random positions to their
 *   exact pixel coordinates in the uploaded photograph, followed by a subtle glitch
 *   transition and living-code portrait effects.
 * - Supports interactive mouse cursor spotlight, magnetic code trail, click ripples,
 *   and spring-damped particle reactions that always return cleanly to the face.
 */

(function (global) {
  "use strict";

  const ASCII_RAMP = "  .,:;~-=+*01%&#@";
  const CODE_SYMBOLS = ["0", "1", "@", "#", "%", "*", "+", "=", "&", ";", "/"];
  const TRAIL_SYMBOLS = ["0", "1", "@", "#", "*", "+", "%"];

  // Restrained, moody digital-code palette
  const PALETTE = {
    darkGreen: [20, 132, 74],
    neonGreen: [0, 215, 118],
    cyanGlow: [36, 232, 182],
    softPink: [216, 72, 148],
    mutedPurple: [130, 78, 198],
    highlightWhite: [232, 238, 245],
  };

  const TRAIL_COLORS = [
    PALETTE.neonGreen,
    PALETTE.softPink,
    PALETTE.mutedPurple,
  ];

  const SPOTLIGHT_RADIUS = 185;
  const MAGNET_RADIUS = 170;
  const MAX_DISPLACEMENT = 22;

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

  function easeInOutCubic(t) {
    const x = clamp01(t);
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  }

  function densityToGridMetrics(density) {
    const clamped = Math.min(100, Math.max(10, Number(density) || 60));
    const ratio = (clamped - 10) / 90;
    const fontSize = Math.round((14 - ratio * 8) * 10) / 10; // 14px down to 6px
    const colStep = Math.max(3.6, fontSize * 0.62);
    const rowStep = Math.max(5.5, fontSize * 0.94);

    return { fontSize, colStep, rowStep, densityRatio: ratio };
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
    const offsetY = Math.round((canvasHeight - drawHeight) * 0.42);

    return { drawWidth, drawHeight, offsetX, offsetY };
  }

  function adjustLuminance(rawLuminance, brightnessPercent) {
    const brightnessFactor = Math.min(2.0, Math.max(0.5, brightnessPercent / 100));
    const gamma = 1 / brightnessFactor;
    const normalized = clamp01((rawLuminance - 20) / 225);
    const brightAdjusted = Math.pow(normalized, gamma);
    return brightAdjusted * brightAdjusted * (3 - 2 * brightAdjusted);
  }

  function getCharacterStyle(contrastLevel, seed) {
    if (seed > 0.90 && contrastLevel > 0.24) {
      const rgb = contrastLevel > 0.55 ? PALETTE.neonGreen : PALETTE.darkGreen;
      return { rgb, alpha: 0.34 + 0.46 * contrastLevel };
    }
    if (seed < 0.05 && contrastLevel > 0.26) {
      return { rgb: PALETTE.softPink, alpha: 0.32 + 0.45 * contrastLevel };
    }
    if (seed > 0.48 && seed < 0.52 && contrastLevel > 0.22) {
      return { rgb: PALETTE.mutedPurple, alpha: 0.34 + 0.44 * contrastLevel };
    }

    const shade = Math.round(80 + 158 * contrastLevel);
    const alpha = 0.28 + 0.62 * contrastLevel;
    return {
      rgb: [shade, shade, Math.min(242, shade + 4)],
      alpha,
    };
  }

  function getFlightStyle(level, seed) {
    if (level > 0.84 && seed > 0.72) {
      return { rgb: PALETTE.highlightWhite, alpha: 0.68, hasGlow: true };
    }
    if (seed < 0.42) {
      return { rgb: PALETTE.darkGreen, alpha: 0.46, hasGlow: false };
    }
    if (seed < 0.70) {
      return { rgb: PALETTE.neonGreen, alpha: 0.54, hasGlow: seed > 0.64 };
    }
    if (seed < 0.85) {
      return { rgb: PALETTE.softPink, alpha: 0.48, hasGlow: seed > 0.82 };
    }
    return { rgb: PALETTE.mutedPurple, alpha: 0.46, hasGlow: false };
  }

  function randomizeParticleStarts(portraitData, canvasWidth, canvasHeight) {
    if (!portraitData || !portraitData.particles) {
      return;
    }

    const particles = portraitData.particles;
    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      p.startX = Math.random() * canvasWidth;
      p.startY = Math.random() * canvasHeight;
      p.driftAmpX = (Math.random() - 0.5) * 70;
      p.driftAmpY = (Math.random() - 0.5) * 70;
      p.driftFreq = 1.1 + Math.random() * 1.9;
      p.arcX = (Math.random() - 0.5) * 210;
      p.arcY = (Math.random() - 0.5) * 160;
      p.delay = Math.random() * 0.20;
      p.dispX = 0;
      p.dispY = 0;
      p.dispVx = 0;
      p.dispVy = 0;
    }

    const ambient = portraitData.ambientParticles || [];
    for (let j = 0; j < ambient.length; j += 1) {
      ambient[j].x = Math.random() * canvasWidth;
      ambient[j].y = Math.random() * canvasHeight;
    }
  }

  function createAmbientParticles(canvasWidth, canvasHeight) {
    const count = 80;
    const ambientColors = [
      PALETTE.darkGreen,
      PALETTE.neonGreen,
      PALETTE.softPink,
      PALETTE.mutedPurple,
    ];
    const list = [];

    for (let i = 0; i < count; i += 1) {
      const seed = getSeed(i + 3, count);
      list.push({
        x: Math.random() * canvasWidth,
        y: Math.random() * canvasHeight,
        vx: (seed - 0.5) * 24,
        vy: -14 - seed * 24,
        symbol: CODE_SYMBOLS[i % CODE_SYMBOLS.length],
        rgb: ambientColors[i % ambientColors.length],
        size: 10 + Math.floor(seed * 5),
        phase: seed * Math.PI * 2,
        seed,
      });
    }
    return list;
  }

  function createPortraitData(
    image,
    canvasWidth,
    canvasHeight,
    density,
    brightnessPercent,
    existingAmbient
  ) {
    if (!sampleCtx || !baseCtx) {
      throw new Error("Offscreen 2D canvas context is not available.");
    }

    const { fontSize, colStep, rowStep, densityRatio } =
      densityToGridMetrics(density);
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

    const allLitCells = [];
    const flickerCells = [];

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

        const cellData = {
          targetX: x,
          targetY: y,
          clearW: colStep + 0.8,
          clearH: rowStep + 0.8,
          char,
          level,
          rgb: style.rgb,
          baseAlpha: style.alpha,
          seed,
          phase: seed * Math.PI * 2,
          freq: 2.8 + seed * 5.8,
        };

        allLitCells.push(cellData);

        if (seed > 0.34 && seed < 0.39 && level > 0.18) {
          flickerCells.push(cellData);
        }
      }
    }

    const targetBudget = Math.round(2800 + densityRatio * 1000);
    const stride = Math.max(1, Math.floor(allLitCells.length / targetBudget));
    const particles = [];

    for (let i = 0; i < allLitCells.length; i += stride) {
      const cell = allLitCells[i];
      const flight = getFlightStyle(cell.level, cell.seed);

      particles.push({
        targetX: cell.targetX,
        targetY: cell.targetY,
        clearW: cell.clearW,
        clearH: cell.clearH,
        char: cell.char,
        rgb: cell.rgb,
        baseAlpha: cell.baseAlpha,
        flyRgb: flight.rgb,
        flyAlpha: flight.alpha,
        hasGlow: flight.hasGlow,
        level: cell.level,
        seed: cell.seed,
        phase: cell.phase,
        startX: 0,
        startY: 0,
        driftAmpX: 0,
        driftAmpY: 0,
        driftFreq: 1.4,
        arcX: 0,
        arcY: 0,
        delay: 0,
        dispX: 0,
        dispY: 0,
        dispVx: 0,
        dispVy: 0,
      });
    }

    const portraitData = {
      totalChars: allLitCells.length,
      fontSize,
      particleFontSize: Math.max(8, Math.round(fontSize * 1.15)),
      particles,
      flickerCells,
      ambientParticles:
        Array.isArray(existingAmbient) && existingAmbient.length > 0
          ? existingAmbient
          : createAmbientParticles(canvasWidth, canvasHeight),
    };

    randomizeParticleStarts(portraitData, canvasWidth, canvasHeight);
    return portraitData;
  }

  function computeParticlePosition(p, localT, time) {
    const eased = easeInOutCubic(localT);
    const floatStrength = 1 - eased;
    const floatX = Math.sin(time * p.driftFreq + p.phase) * p.driftAmpX * floatStrength;
    const floatY = Math.cos(time * p.driftFreq + p.phase) * p.driftAmpY * floatStrength;
    const arcFactor = Math.sin(localT * Math.PI);

    return {
      x:
        p.startX +
        floatX +
        (p.targetX - (p.startX + floatX)) * eased +
        p.arcX * arcFactor,
      y:
        p.startY +
        floatY +
        (p.targetY - (p.startY + floatY)) * eased +
        p.arcY * arcFactor,
      eased,
    };
  }

  /**
   * Update particle spring displacement from cursor movement and click ripples,
   * and advance cursor trail & expanding ripple lifetimes.
   */
  function updateInteractivePhysics(portraitData, interaction, dt) {
    if (!interaction || dt <= 0) {
      return;
    }

    const { cursor, trailParticles, ripples } = interaction;
    const particles = portraitData.particles;
    const ambient = portraitData.ambientParticles;

    // 1. Update cursor trail particles
    for (let i = trailParticles.length - 1; i >= 0; i -= 1) {
      const tp = trailParticles[i];
      tp.life -= dt;
      if (tp.life <= 0) {
        trailParticles.splice(i, 1);
        continue;
      }
      tp.x += tp.vx * dt;
      tp.y += tp.vy * dt;
      tp.vx *= Math.exp(-3.0 * dt);
      tp.vy *= Math.exp(-3.0 * dt);
    }

    // 2. Update expanding click ripples
    for (let i = ripples.length - 1; i >= 0; i -= 1) {
      const rp = ripples[i];
      rp.radius += rp.speed * dt;
      if (rp.radius >= rp.maxRadius) {
        ripples.splice(i, 1);
      }
    }

    // 3. Apply gentle cursor attraction/swirl & ripple push to portrait particles
    const hasCursor = Boolean(cursor && cursor.active);
    const hasRipples = ripples.length > 0;
    const springDamp = Math.exp(-6.5 * dt);

    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];

      if (hasCursor) {
        const approxDx = cursor.x - p.targetX;
        const approxDy = cursor.y - p.targetY;
        if (
          Math.abs(approxDx) < MAGNET_RADIUS &&
          Math.abs(approxDy) < MAGNET_RADIUS
        ) {
          const dx = cursor.x - (p.targetX + p.dispX);
          const dy = cursor.y - (p.targetY + p.dispY);
          const dist = Math.hypot(dx, dy);
          if (dist > 1 && dist < MAGNET_RADIUS) {
            const falloff = 1 - dist / MAGNET_RADIUS;
            const pull = falloff * falloff * 185 * dt;
            p.dispVx += (dx / dist) * pull + cursor.vx * falloff * 0.12 * dt;
            p.dispVy += (dy / dist) * pull + cursor.vy * falloff * 0.12 * dt;
          }
        }
      }

      if (hasRipples) {
        for (let rIdx = 0; rIdx < ripples.length; rIdx += 1) {
          const rp = ripples[rIdx];
          const reach = rp.radius + 60;
          const approxDx = p.targetX - rp.x;
          const approxDy = p.targetY - rp.y;
          if (Math.abs(approxDx) > reach || Math.abs(approxDy) > reach) {
            continue;
          }

          const dx = p.targetX + p.dispX - rp.x;
          const dy = p.targetY + p.dispY - rp.y;
          const dist = Math.hypot(dx, dy);
          const bandDist = Math.abs(dist - rp.radius);
          if (dist > 1 && bandDist < 54) {
            const strength =
              (1 - bandDist / 54) * (1 - rp.radius / rp.maxRadius);
            const push = strength * 360 * dt;
            p.dispVx += (dx / dist) * push;
            p.dispVy += (dy / dist) * push;
          }
        }
      }

      // Spring-return smoothly back to original face position (0, 0)
      if (
        p.dispX !== 0 ||
        p.dispY !== 0 ||
        p.dispVx !== 0 ||
        p.dispVy !== 0
      ) {
        p.dispVx = (p.dispVx - p.dispX * 20 * dt) * springDamp;
        p.dispVy = (p.dispVy - p.dispY * 20 * dt) * springDamp;
        p.dispX += p.dispVx * dt;
        p.dispY += p.dispVy * dt;

        const dispMag = Math.hypot(p.dispX, p.dispY);
        if (dispMag > MAX_DISPLACEMENT) {
          const clampScale = MAX_DISPLACEMENT / dispMag;
          p.dispX *= clampScale;
          p.dispY *= clampScale;
        } else if (
          dispMag < 0.08 &&
          Math.hypot(p.dispVx, p.dispVy) < 0.4
        ) {
          p.dispX = 0;
          p.dispY = 0;
          p.dispVx = 0;
          p.dispVy = 0;
        }
      }
    }

    // 4. Gently nudge ambient particles away from click ripples
    if (hasRipples) {
      for (let j = 0; j < ambient.length; j += 1) {
        const ap = ambient[j];
        for (let rIdx = 0; rIdx < ripples.length; rIdx += 1) {
          const rp = ripples[rIdx];
          const dx = ap.x - rp.x;
          const dy = ap.y - rp.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 1 && Math.abs(dist - rp.radius) < 60) {
            const push = (1 - rp.radius / rp.maxRadius) * 140 * dt;
            ap.x += (dx / dist) * push;
            ap.y += (dy / dist) * push;
          }
        }
      }
    }

    // Decay instantaneous cursor velocity smoothly
    if (cursor) {
      cursor.vx *= Math.exp(-10 * dt);
      cursor.vy *= Math.exp(-10 * dt);
    }
  }

  /**
   * Subtle circular spotlight beneath the mouse cursor (cyan-green tint,
   * never overexposing the dark background).
   */
  function drawCursorSpotlight(ctx, cursor) {
    if (!cursor || !cursor.active) {
      return;
    }

    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    ctx.shadowBlur = 0;

    const grad = ctx.createRadialGradient(
      cursor.x,
      cursor.y,
      4,
      cursor.x,
      cursor.y,
      SPOTLIGHT_RADIUS
    );
    grad.addColorStop(0.0, "rgba(0, 225, 175, 0.065)");
    grad.addColorStop(0.45, "rgba(0, 200, 145, 0.028)");
    grad.addColorStop(1.0, "rgba(0, 0, 0, 0)");

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cursor.x, cursor.y, SPOTLIGHT_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /**
   * Draw fading magnetic code trail characters behind the cursor.
   */
  function drawMagneticTrail(ctx, trailParticles) {
    if (!trailParticles || trailParticles.length === 0) {
      return;
    }

    ctx.save();
    ctx.shadowBlur = 0;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (let i = 0; i < trailParticles.length; i += 1) {
      const tp = trailParticles[i];
      const ratio = clamp01(tp.life / tp.maxLife);
      const alpha = ratio * ratio * 0.65;
      if (alpha < 0.02) continue;

      const [r, g, b] = tp.rgb;
      ctx.font = `600 ${tp.size}px "JetBrains Mono", "Fira Code", ui-monospace, monospace`;
      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
      ctx.fillText(tp.char, tp.x, tp.y);
    }

    ctx.restore();
  }

  /**
   * Draw expanding digital ripple rings on mouse click.
   */
  function drawClickRipples(ctx, ripples) {
    if (!ripples || ripples.length === 0) {
      return;
    }

    ctx.save();
    ctx.shadowBlur = 0;

    for (let i = 0; i < ripples.length; i += 1) {
      const rp = ripples[i];
      const progress = clamp01(rp.radius / rp.maxRadius);
      const alpha = (1 - progress) * (1 - progress) * 0.58;
      if (alpha < 0.02) continue;

      const [r, g, b] = rp.rgb;
      ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.radius, 0, Math.PI * 2);
      ctx.stroke();

      if (rp.radius > 24) {
        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${(alpha * 0.42).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.radius * 0.72, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  function drawDigitalGlitch(ctx, width, height, intensity, time) {
    if (intensity <= 0.01) return;

    const sliceCount = Math.max(2, Math.round(5 * intensity));
    const tick = Math.floor(time * 28);
    const glitchColors = [PALETTE.neonGreen, PALETTE.softPink, PALETTE.mutedPurple];

    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    ctx.shadowBlur = 0;

    for (let s = 0; s < sliceCount; s += 1) {
      const sy = Math.floor(getSeed(tick, s + 11) * (height - 70));
      const sh = Math.floor(12 + getSeed(s + 3, tick) * 44);
      const shiftX = Math.round((getSeed(tick + s, s * 5) - 0.5) * 26 * intensity);

      ctx.drawImage(ctx.canvas, 0, sy, width, sh, shiftX, sy, width, sh);

      if (getSeed(s, tick + 7) > 0.62) {
        const col = glitchColors[s % glitchColors.length];
        ctx.fillStyle = `rgba(${col[0]}, ${col[1]}, ${col[2]}, ${(0.07 * intensity).toFixed(3)})`;
        ctx.fillRect(0, sy, width, 2);
      }
    }
    ctx.restore();
  }

  function drawAmbientParticles(ctx, width, height, ambient, time, deltaTime) {
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (let i = 0; i < ambient.length; i += 1) {
      const p = ambient[i];
      p.x += p.vx * deltaTime;
      p.y += p.vy * deltaTime;

      if (p.y < -20) p.y = height + 20;
      if (p.x < -20) p.x = width + 20;
      if (p.x > width + 20) p.x = -20;

      const nx = (p.x - width * 0.5) / (width * 0.28);
      const ny = (p.y - height * 0.5) / (height * 0.44);
      const dist = Math.hypot(nx, ny);
      if (dist < 0.88) {
        continue;
      }

      const edgeMask = clamp01((dist - 0.88) / 0.42);
      const pulse = 0.4 + 0.6 * Math.sin(time * 2.0 + p.phase);
      const alpha = edgeMask * pulse * 0.42;
      if (alpha < 0.03) continue;

      const [r, g, b] = p.rgb;
      ctx.font = `600 ${p.size}px "JetBrains Mono", "Fira Code", ui-monospace, monospace`;
      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
      ctx.fillText(p.symbol, p.x, p.y);
    }

    ctx.restore();
  }

  /**
   * Render one crisp, un-accumulated frame with cursor spotlight, magnetic
   * code trail, click ripples, and particle interactions.
   */
    function renderAnimatedFrame(canvas, portraitData, state, interaction) {
      const ctx = canvas.getContext("2d");
      if (!ctx || !portraitData) {
        return;
      }

      const width = canvas.width;
      const height = canvas.height;
      const progress = clamp01(state.transformProgress);
      const time = state.animationTime || 0;
      const deltaTime = state.deltaTime || 0;
      const rawDelta = state.rawDelta || 0;
      const glitchTimer = state.glitchTimer || 0;

      updateInteractivePhysics(portraitData, interaction, rawDelta);

      const { particles, particleFontSize, fontSize, flickerCells, ambientParticles } =
        portraitData;

      const cursor = interaction ? interaction.cursor : null;
      const trailParticles = interaction ? interaction.trailParticles : null;
      const ripples = interaction ? interaction.ripples : null;

      // Reset all state and clear cleanly to pure black
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, width, height);

      // -----------------------------------------------------------------------
      // STAGE 1: PARTICLE ASSEMBLY (0 <= progress < 1)
      // -----------------------------------------------------------------------
      if (progress < 1) {
        drawCursorSpotlight(ctx, cursor);

        const assemblyWindow = clamp01((progress - 0.14) / 0.86);

        if (progress > 0.84) {
          const settleAlpha = smoothstep((progress - 0.84) / 0.16) * 0.78;
          ctx.save();
          ctx.globalAlpha = settleAlpha;
          ctx.drawImage(baseCanvas, 0, 0);
          ctx.restore();
        }

        const currentSize =
          particleFontSize + (fontSize - particleFontSize) * easeInOutCubic(assemblyWindow);
        ctx.font = `600 ${currentSize.toFixed(1)}px "JetBrains Mono", "Fira Code", ui-monospace, monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";

        const birthFade = smoothstep(progress / 0.08);
        const tick = Math.floor(time * 9);

        for (let i = 0; i < particles.length; i += 1) {
          const p = particles[i];
          const localT = clamp01((assemblyWindow - p.delay) / (1 - p.delay));
          const pos = computeParticlePosition(p, localT, time);
          const px = pos.x + p.dispX;
          const py = pos.y + p.dispY;

          const colorMix = smoothstep((localT - 0.55) / 0.45);
          let r = Math.round(p.flyRgb[0] + (p.rgb[0] - p.flyRgb[0]) * colorMix);
          let g = Math.round(p.flyRgb[1] + (p.rgb[1] - p.flyRgb[1]) * colorMix);
          let b = Math.round(p.flyRgb[2] + (p.rgb[2] - p.flyRgb[2]) * colorMix);

          const settleDamp = localT > 0.7 ? 1 - 0.25 * smoothstep((localT - 0.7) / 0.3) : 1;
          const flightAlpha = p.flyAlpha * birthFade;
            let finalAlpha = clamp01(
              (flightAlpha + (p.baseAlpha - flightAlpha) * colorMix) * settleDamp
            );

          // Subtle spotlight illumination beneath cursor
          if (cursor && cursor.active) {
            const dx = px - cursor.x;
            const dy = py - cursor.y;
            if (Math.abs(dx) < SPOTLIGHT_RADIUS && Math.abs(dy) < SPOTLIGHT_RADIUS) {
              const dist = Math.hypot(dx, dy);
              if (dist < SPOTLIGHT_RADIUS) {
                const spot = Math.pow(1 - dist / SPOTLIGHT_RADIUS, 1.5);
                r = Math.round(r + (PALETTE.cyanGlow[0] - r) * spot * 0.6);
                g = Math.round(g + (PALETTE.cyanGlow[1] - g) * spot * 0.6);
                b = Math.round(b + (PALETTE.cyanGlow[2] - b) * spot * 0.6);
                finalAlpha = Math.min(0.88, finalAlpha + spot * 0.24);
              }
            }
          }

          let drawChar = p.char;
          if (localT < 0.88 && (p.seed > 0.50 || localT < 0.35)) {
            const symIdx = Math.floor(getSeed(tick + i, p.seed * 53) * CODE_SYMBOLS.length);
            drawChar = CODE_SYMBOLS[symIdx];
          }

          if (localT > 0.04 && localT < 0.88) {
            const trailT = Math.max(0, localT - 0.035);
            const trailPos = computeParticlePosition(p, trailT, time);
            ctx.shadowBlur = 0;
            ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${(finalAlpha * 0.24).toFixed(3)})`;
            ctx.fillText(drawChar, trailPos.x + p.dispX * 0.6, trailPos.y + p.dispY * 0.6);
          }

          if (p.hasGlow && localT < 0.92) {
            ctx.shadowColor = `rgba(${r}, ${g}, ${b}, 0.42)`;
            ctx.shadowBlur = 5;
          } else {
            ctx.shadowBlur = 0;
          }

          ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${finalAlpha.toFixed(3)})`;
          ctx.fillText(drawChar, px, py);
        }

        ctx.shadowBlur = 0;
        drawClickRipples(ctx, ripples);
        drawMagneticTrail(ctx, trailParticles);
        return;
      }

      // -----------------------------------------------------------------------
      // STAGE 2 & 3: SETTLED CRISP PORTRAIT + CURSOR INTERACTION
      // -----------------------------------------------------------------------
      ctx.drawImage(baseCanvas, 0, 0);

      // Subtle flowing cinematic light wave preserving #000000 black shadows
      const waveShift = (Math.sin(time * 0.8) * 0.5 + 0.5) * height;
      ctx.save();
      ctx.globalCompositeOperation = "multiply";
      const grad = ctx.createLinearGradient(0, waveShift - 540, width, waveShift + 540);
      grad.addColorStop(0.0, "rgb(205, 212, 222)");
      grad.addColorStop(0.30, "rgb(185, 240, 212)");
      grad.addColorStop(0.52, "rgb(245, 248, 252)");
      grad.addColorStop(0.74, "rgb(235, 195, 220)");
      grad.addColorStop(0.90, "rgb(210, 190, 240)");
      grad.addColorStop(1.0, "rgb(205, 212, 222)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();

      // Subtle random character flickering
      ctx.font = `600 ${fontSize}px "JetBrains Mono", "Fira Code", ui-monospace, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      for (let i = 0; i < flickerCells.length; i += 1) {
        const cell = flickerCells[i];
        const pulse = Math.sin(time * cell.freq + cell.phase);
        if (pulse < 0.42 && pulse > -0.70) {
          continue;
        }

        ctx.fillStyle = "#000000";
        ctx.fillRect(
          cell.targetX - cell.clearW * 0.5,
          cell.targetY - cell.clearH * 0.5,
          cell.clearW,
          cell.clearH
        );

        let drawChar = cell.char;
        if (pulse > 0.76) {
          const tick = Math.floor(time * 6 + cell.seed * 31);
          const symIdx = Math.floor(getSeed(tick, cell.seed * 73) * CODE_SYMBOLS.length);
          drawChar = CODE_SYMBOLS[symIdx];
        }

        let r = cell.rgb[0];
        let g = cell.rgb[1];
        let b = cell.rgb[2];
        let alpha = cell.baseAlpha;

        if (pulse > 0.82) {
          if (cell.seed > 0.376) {
            r = PALETTE.neonGreen[0]; g = PALETTE.neonGreen[1]; b = PALETTE.neonGreen[2];
          } else if (cell.seed > 0.362) {
            r = PALETTE.softPink[0]; g = PALETTE.softPink[1]; b = PALETTE.softPink[2];
          } else if (cell.seed < 0.350) {
            r = PALETTE.mutedPurple[0]; g = PALETTE.mutedPurple[1]; b = PALETTE.mutedPurple[2];
          } else {
            r = PALETTE.highlightWhite[0]; g = PALETTE.highlightWhite[1]; b = PALETTE.highlightWhite[2];
          }
          alpha = Math.min(0.92, alpha + 0.18);
        } else if (pulse < -0.70) {
          alpha = Math.max(0.14, alpha * 0.45);
        }

        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
        ctx.fillText(drawChar, cell.targetX, cell.targetY);
      }

      // Soft spotlight aura & interactive cyan-green illumination on nearby ASCII chars
      drawCursorSpotlight(ctx, cursor);

      const hasCursor = Boolean(cursor && cursor.active);
      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];
        const isDisplaced = Math.abs(p.dispX) > 0.25 || Math.abs(p.dispY) > 0.25;

        let spot = 0;
        if (hasCursor) {
          const dx = p.targetX - cursor.x;
          const dy = p.targetY - cursor.y;
          if (Math.abs(dx) < SPOTLIGHT_RADIUS && Math.abs(dy) < SPOTLIGHT_RADIUS) {
            const dist = Math.hypot(dx, dy);
            if (dist < SPOTLIGHT_RADIUS) {
              spot = Math.pow(1 - dist / SPOTLIGHT_RADIUS, 1.6);
            }
          }
        }

        if (!isDisplaced && spot <= 0.02) {
          continue;
        }

        // Erase resting spot and redraw displaced / spotlight-illuminated character
        ctx.fillStyle = "#000000";
        ctx.fillRect(
          p.targetX - p.clearW * 0.5,
          p.targetY - p.clearH * 0.5,
          p.clearW,
          p.clearH
        );

        const tint = Math.min(1, spot * 0.78 + (isDisplaced ? 0.35 : 0));
        const r = Math.round(p.rgb[0] + (PALETTE.cyanGlow[0] - p.rgb[0]) * tint);
        const g = Math.round(p.rgb[1] + (PALETTE.cyanGlow[1] - p.rgb[1]) * tint);
        const b = Math.round(p.rgb[2] + (PALETTE.cyanGlow[2] - p.rgb[2]) * tint);
        const alpha = Math.min(0.88, p.baseAlpha + spot * 0.28 + (isDisplaced ? 0.14 : 0));

        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
        ctx.fillText(p.char, p.targetX + p.dispX, p.targetY + p.dispY);
      }

      drawAmbientParticles(ctx, width, height, ambientParticles, time, deltaTime);
      drawClickRipples(ctx, ripples);
      drawMagneticTrail(ctx, trailParticles);

      if (glitchTimer > 0) {
        const burstStrength = clamp01(glitchTimer / 0.45);
        drawDigitalGlitch(ctx, width, height, burstStrength, time);
      } else {
        const microCycle = time % 8.0;
        if (microCycle > 7.84) {
          drawDigitalGlitch(ctx, width, height, 0.32, time);
        }
      }
    }

    global.PortraitRenderer = {
      createPortraitData,
      randomizeParticleStarts,
      renderAnimatedFrame,
      TRAIL_SYMBOLS,
      TRAIL_COLORS,
    };
  }) (window);
