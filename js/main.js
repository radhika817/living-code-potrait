/**
 * Living Code Portrait — Interactive Particle Transformation Controller
 * Manages photo loading, Particle-to-ASCII assembly, pointer/mouse cursor
 * interactions (magnetic code trail, spotlight, click ripples), playback
 * controls, sliders, and 1920 x 1080 Canvas Video Export.
 */

(function () {
  "use strict";

  const DEFAULT_PHOTO_PATH = "input/myphoto.jpg";
  const GLITCH_DURATION_SEC = 0.45;
  const MAX_TRAIL_PARTICLES = 110;
  const MAX_RIPPLES = 6;

  const canvas = document.getElementById("portraitCanvas");
  const emptyState = document.getElementById("emptyState");
  const photoUpload = document.getElementById("photoUpload");
  const uploadBtnLabel = document.querySelector('label[for="photoUpload"]');
  const fileNameDisplay = document.getElementById("fileNameDisplay");

  const transformSpeedSlider = document.getElementById("transformSpeedSlider");
  const transformSpeedValue = document.getElementById("transformSpeedValue");
  const speedSlider = document.getElementById("speedSlider");
  const speedValue = document.getElementById("speedValue");
  const brightnessSlider = document.getElementById("brightnessSlider");
  const brightnessValue = document.getElementById("brightnessValue");
  const densitySlider = document.getElementById("densitySlider");
  const densityValue = document.getElementById("densityValue");

  const playBtn = document.getElementById("playBtn");
  const pauseBtn = document.getElementById("pauseBtn");
  const restartBtn = document.getElementById("restartBtn");
  const exportBtn = document.getElementById("exportBtn");
  const exportBtnIcon = document.getElementById("exportBtnIcon");
  const exportBtnLabel = document.getElementById("exportBtnLabel");
  const exportStatus = document.getElementById("exportStatus");
  const statusPill = document.getElementById("statusPill");

  let currentImage = null;
  let portraitData = null;

  let isPlaying = false;
  let isPaused = false;
  let animationFrameId = null;
  let lastTimestamp = null;

  let transformProgress = 0; // 0 -> 1
  let animationTime = 0;
  let glitchTimer = 0;

  // Cursor interaction state (included inside canvas & exported video)
  const interaction = {
    cursor: {
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      lastSpawnX: null,
      lastSpawnY: null,
    },
    trailParticles: [],
    ripples: [],
  };

  let trailColorIndex = 0;
  let rippleColorIndex = 0;

  function formatDuration(totalSeconds) {
    const mins = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
    const secs = String(totalSeconds % 60).padStart(2, "0");
    return `${mins}:${secs}`;
  }

  function formatBytes(bytes) {
    if (bytes < 1024 * 1024) {
      return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function showStageMessage(title, hint) {
    if (!emptyState) return;
    const titleEl = emptyState.querySelector(".empty-title");
    const hintEl = emptyState.querySelector(".empty-hint");
    if (titleEl) titleEl.textContent = title;
    if (hintEl) hintEl.textContent = hint;
    emptyState.style.display = "flex";
  }

  function hideStageMessage() {
    if (!emptyState) return;
    emptyState.style.display = "none";
  }

  function clearCanvas() {
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  function updateStatus(text, isRecordingNow) {
    if (statusPill) {
      statusPill.textContent = text;
      statusPill.classList.toggle("is-recording", Boolean(isRecordingNow));
    }
  }

  function updateLivePlaybackStatus() {
    if (!portraitData || isRecordingActive()) {
      return;
    }

    const pct = Math.round(transformProgress * 100);
    if (!isPlaying) {
      updateStatus(`Paused (${pct}%) • ${portraitData.totalChars.toLocaleString()} chars`);
      return;
    }

    if (transformProgress < 1) {
      updateStatus(
        `Assembling ${pct}% • ${portraitData.particles.length.toLocaleString()} particles`
      );
    } else {
      updateStatus(`Living Code • ${portraitData.totalChars.toLocaleString()} chars`);
    }
  }

  function setExportStatus(message, stateClass) {
    if (!exportStatus) return;
    exportStatus.textContent = message;
    exportStatus.classList.remove("is-recording", "is-success", "is-error");
    if (stateClass) {
      exportStatus.classList.add(stateClass);
    }
  }

  function isRecordingActive() {
    return Boolean(window.VideoExporter && window.VideoExporter.isRecording());
  }

  function updateControlStates() {
    const hasPortrait = portraitData !== null;
    const recording = isRecordingActive();

    if (playBtn) {
      playBtn.disabled = !hasPortrait;
      playBtn.classList.toggle("is-active", isPlaying && hasPortrait);
    }
    if (pauseBtn) {
      pauseBtn.disabled = !hasPortrait || recording;
      pauseBtn.classList.toggle("is-active", isPaused && hasPortrait);
    }
    if (restartBtn) {
      restartBtn.disabled = !hasPortrait || recording;
    }
    if (photoUpload) {
      photoUpload.disabled = recording;
    }
    if (uploadBtnLabel) {
      uploadBtnLabel.classList.toggle("is-disabled", recording);
    }
    if (exportBtn) {
      exportBtn.disabled = !hasPortrait;
      exportBtn.classList.toggle("is-recording", recording);
    }
  }

  function getTransformDurationSeconds() {
    const raw = Number(transformSpeedSlider ? transformSpeedSlider.value : 50);
    return 9.5 - ((raw - 1) / 99) * 7.0;
  }

  function getSpeedMultiplier() {
    const rawSpeed = Number(speedSlider ? speedSlider.value : 50);
    return 0.25 + (rawSpeed / 100) * 2.35;
  }

  function getBrightnessPercent() {
    return Number(brightnessSlider ? brightnessSlider.value : 100);
  }

  function getDensityPercent() {
    return Number(densitySlider ? densitySlider.value : 60);
  }

      /**
       * Convert screen pointer coordinates into exact 1920 x 1080 canvas coordinates,
       * accounting for CSS object-fit: cover and object-position: center 42%.
       */
      function screenToCanvasCoords(clientX, clientY) {
        if (!canvas) return null;
        const rect = canvas.getBoundingClientRect();
        if (!rect || rect.width <= 0 || rect.height <= 0) {
          return null;
        }

        const cw = canvas.width;
        const ch = canvas.height;
        const scale = Math.max(rect.width / cw, rect.height / ch);
        const renderedW = cw * scale;
        const renderedH = ch * scale;
        const offsetX = (rect.width - renderedW) * 0.5;
        const offsetY = (rect.height - renderedH) * 0.42;

        return {
          x: Math.min(cw, Math.max(0, (clientX - rect.left - offsetX) / scale)),
          y: Math.min(ch, Math.max(0, (clientY - rect.top - offsetY) / scale)),
        };
      }

      function spawnTrailParticle(x, y, vx, vy) {
        const renderer = window.PortraitRenderer;
        const symbols = renderer && renderer.TRAIL_SYMBOLS
          ? renderer.TRAIL_SYMBOLS
          : ["0", "1", "@", "#", "*", "+", "%"];
        const colors = renderer && renderer.TRAIL_COLORS
          ? renderer.TRAIL_COLORS
          : [[0, 215, 118], [216, 72, 148], [130, 78, 198]];

        if (interaction.trailParticles.length >= MAX_TRAIL_PARTICLES) {
          interaction.trailParticles.shift();
        }

        const color = colors[trailColorIndex % colors.length];
        trailColorIndex += 1;

        interaction.trailParticles.push({
          x: x + (Math.random() - 0.5) * 14,
          y: y + (Math.random() - 0.5) * 14,
          vx: vx * 0.14 + (Math.random() - 0.5) * 48,
          vy: vy * 0.14 + (Math.random() - 0.5) * 48,
          char: symbols[Math.floor(Math.random() * symbols.length)],
          rgb: color,
          size: 10 + Math.floor(Math.random() * 4),
          life: 0.55 + Math.random() * 0.25,
          maxLife: 0.8,
        });
      }

      function handlePointerMove(event) {
        if (!portraitData || !canvas) return;
        const pt = screenToCanvasCoords(event.clientX, event.clientY);
        if (!pt) return;

        const cursor = interaction.cursor;
        if (cursor.active) {
          const dx = pt.x - cursor.x;
          const dy = pt.y - cursor.y;
          cursor.vx = Math.max(-900, Math.min(900, dx * 22));
          cursor.vy = Math.max(-900, Math.min(900, dy * 22));
        } else {
          cursor.vx = 0;
          cursor.vy = 0;
        }

        cursor.active = true;
        cursor.x = pt.x;
        cursor.y = pt.y;

        if (!isPlaying) {
          return;
        }

          if(
            cursor.lastSpawnX === null ||
              Math.hypot(pt.x - cursor.lastSpawnX, pt.y - cursor.lastSpawnY) >= 12
    ) {
          spawnTrailParticle(pt.x, pt.y, cursor.vx, cursor.vy);
          if (Math.hypot(cursor.vx, cursor.vy) > 220) {
            spawnTrailParticle(pt.x, pt.y, cursor.vx, cursor.vy);
          }
          cursor.lastSpawnX = pt.x;
          cursor.lastSpawnY = pt.y;
        }
      }

      function handlePointerLeave() {
        interaction.cursor.active = false;
        interaction.cursor.vx = 0;
        interaction.cursor.vy = 0;
        interaction.cursor.lastSpawnX = null;
        interaction.cursor.lastSpawnY = null;
      }

      function handlePointerDown(event) {
        if (!portraitData || !canvas) return;
        const pt = screenToCanvasCoords(event.clientX, event.clientY);
        if (!pt) return;

        interaction.cursor.active = true;
        interaction.cursor.x = pt.x;
        interaction.cursor.y = pt.y;

        if (!isPlaying) {
          return;
        }

        const renderer = window.PortraitRenderer;
        const colors = renderer && renderer.TRAIL_COLORS
          ? renderer.TRAIL_COLORS
          : [[0, 215, 118], [216, 72, 148], [130, 78, 198]];

        if (interaction.ripples.length >= MAX_RIPPLES) {
          interaction.ripples.shift();
        }

        const rgb = colors[rippleColorIndex % colors.length];
        rippleColorIndex += 1;

        interaction.ripples.push({
          x: pt.x,
          y: pt.y,
          radius: 10,
          maxRadius: 270,
          speed: 480,
          rgb,
        });

        // Burst a few code symbols outward on click
        for (let k = 0; k < 5; k += 1) {
          const angle = (Math.PI * 2 * k) / 5 + Math.random() * 0.5;
          spawnTrailParticle(pt.x, pt.y, Math.cos(angle) * 320, Math.sin(angle) * 320);
        }
      }

      function renderFrameWithDelta(animDelta, rawDelta) {
        if (!portraitData || !canvas || !window.PortraitRenderer) {
          return;
        }
        window.PortraitRenderer.renderAnimatedFrame(
          canvas,
          portraitData,
          {
            transformProgress,
            animationTime,
            deltaTime: animDelta,
            rawDelta: rawDelta || 0,
            glitchTimer,
          },
          interaction
        );
      }

      function stopAnimationLoop() {
        if (animationFrameId !== null) {
          cancelAnimationFrame(animationFrameId);
          animationFrameId = null;
        }
        lastTimestamp = null;
      }

      function animationLoop(timestamp) {
        if (!isPlaying || !portraitData || !canvas || !window.PortraitRenderer) {
          stopAnimationLoop();
          return;
        }

        if (lastTimestamp === null) {
          lastTimestamp = timestamp;
        }

        const rawDelta = Math.min(0.05, Math.max(0, (timestamp - lastTimestamp) / 1000));
        lastTimestamp = timestamp;

        const animDelta = rawDelta * getSpeedMultiplier();
        animationTime += animDelta;

        const wasAssembling = transformProgress < 1;
        if (wasAssembling) {
          transformProgress = Math.min(
            1,
            transformProgress + rawDelta / getTransformDurationSeconds()
          );
          if (transformProgress >= 1) {
            glitchTimer = GLITCH_DURATION_SEC;
          }
        } else if (glitchTimer > 0) {
          glitchTimer = Math.max(0, glitchTimer - rawDelta);
        }

        renderFrameWithDelta(animDelta, rawDelta);

        if (
          wasAssembling ||
          Math.floor(animationTime * 4) !== Math.floor((animationTime - animDelta) * 4)
        ) {
          updateLivePlaybackStatus();
        }

        animationFrameId = requestAnimationFrame(animationLoop);
      }

      function resetTransformationState() {
        transformProgress = 0;
        animationTime = 0;
        glitchTimer = 0;
        lastTimestamp = null;
        interaction.trailParticles.length = 0;
        interaction.ripples.length = 0;

        if (portraitData && canvas && window.PortraitRenderer) {
          window.PortraitRenderer.randomizeParticleStarts(
            portraitData,
            canvas.width,
            canvas.height
          );
        }
      }

      function startLoop() {
        stopAnimationLoop();
        isPlaying = true;
        isPaused = false;
        updateControlStates();
        updateLivePlaybackStatus();
        animationFrameId = requestAnimationFrame(animationLoop);
      }

      function handlePlayClick() {
        if (!portraitData) return;

        if (!isPaused) {
          resetTransformationState();
          clearCanvas();
          renderFrameWithDelta(0, 0);
        }
        startLoop();
      }

      function handlePauseClick() {
        if (isRecordingActive() || !portraitData) {
          return;
        }

        isPlaying = false;
        isPaused = true;
        stopAnimationLoop();
        updateControlStates();
        updateLivePlaybackStatus();
      }

      function handleReplayClick() {
        if (isRecordingActive() || !portraitData) {
          return;
        }

        resetTransformationState();
        clearCanvas();
        renderFrameWithDelta(0, 0);
        startLoop();
      }

      function setExportButtonAppearance(recording, elapsedSeconds) {
        if (exportBtnIcon) {
          exportBtnIcon.innerHTML = recording ? "&#9632;" : "&#9673;";
        }
        if (exportBtnLabel) {
          exportBtnLabel.textContent = recording
            ? `Stop (${formatDuration(elapsedSeconds || 0)})`
            : "Export Video";
        }
      }

      function handleExportClick() {
        if (!portraitData || !canvas) {
          setExportStatus("Load a portrait before exporting.", "is-error");
          return;
        }

        if (!window.VideoExporter) {
          setExportStatus("Video exporter module could not be loaded.", "is-error");
          return;
        }

        if (window.VideoExporter.isRecording()) {
          setExportStatus("Finalizing and saving video...", "is-recording");
          window.VideoExporter.stopRecording();
          return;
        }

        resetTransformationState();
        clearCanvas();
        startLoop();
        renderFrameWithDelta(0, 0);

        const started = window.VideoExporter.startRecording(canvas, {
          onStart(info) {
            setExportButtonAppearance(true, 0);
            updateControlStates();
            setExportStatus(
              `Recording 1920×1080 (${info.extension.toUpperCase()}) — click Stop after assembly`,
              "is-recording"
            );
            updateStatus("● Recording 00:00 • 1920×1080", true);
          },

          onProgress(seconds) {
            setExportButtonAppearance(true, seconds);
            updateStatus(`● Recording ${formatDuration(seconds)} • 1920×1080`, true);
          },

          onComplete(result) {
            setExportButtonAppearance(false, 0);
            updateControlStates();
            setExportStatus(
              `Saved ${result.fileName} (${formatBytes(result.sizeBytes)}, ${result.durationSeconds}s)`,
              "is-success"
            );
            updateLivePlaybackStatus();
          },

          onError(errorMessage) {
            setExportButtonAppearance(false, 0);
            updateControlStates();
            setExportStatus(errorMessage, "is-error");
            updateLivePlaybackStatus();
          },
        });

        if (started) {
          renderFrameWithDelta(0, 0);
        }
      }

      function rebuildPortrait(restartTransformation) {
        if (!currentImage || !canvas || !window.PortraitRenderer) {
          return;
        }

        const density = getDensityPercent();
        const brightness = getBrightnessPercent();
        const existingAmbient = portraitData ? portraitData.ambientParticles : null;

        try {
          portraitData = window.PortraitRenderer.createPortraitData(
            currentImage,
            canvas.width,
            canvas.height,
            density,
            brightness,
            existingAmbient
          );
          hideStageMessage();

          if (restartTransformation) {
            resetTransformationState();
            clearCanvas();
            renderFrameWithDelta(0, 0);
            startLoop();
          } else {
            renderFrameWithDelta(0, 0);
            updateControlStates();
            updateLivePlaybackStatus();
          }
        } catch (error) {
          console.error("Failed to process portrait:", error);
          if (isRecordingActive()) {
            window.VideoExporter.stopRecording();
          }
          isPlaying = false;
          isPaused = false;
          stopAnimationLoop();
          clearCanvas();
          currentImage = null;
          portraitData = null;
          updateControlStates();

          if (error && error.name === "SecurityError") {
            showStageMessage(
              "Local Server Required",
              "Run a local server (e.g. python3 -m http.server) or use Upload Photograph."
            );
            updateStatus("Pixel Read Blocked (file://)");
          } else {
            showStageMessage(
              "Could Not Render Portrait",
              "Please try uploading another image file."
            );
            updateStatus("Render Error");
          }
        }
      }

      function loadImageFromSource(src, displayName) {
        const img = new Image();

        img.onload = function () {
          if (img.naturalWidth === 0 || img.naturalHeight === 0) {
            handleLoadError(displayName, "The image appears to be empty or unreadable.");
            return;
          }

          currentImage = img;
          if (fileNameDisplay) {
            fileNameDisplay.textContent = `Photo: ${displayName} (${img.naturalWidth}×${img.naturalHeight})`;
          }
          if (!isRecordingActive()) {
            setExportStatus("1920×1080 Desktop Export Ready", "");
          }

          rebuildPortrait(true);
        };

        img.onerror = function () {
          handleLoadError(
            displayName,
            "Check that the file exists and is a valid image (JPG, PNG, WebP)."
          );
        };

        img.src = src;
      }

      function handleLoadError(displayName, reason) {
        if (isRecordingActive()) {
          window.VideoExporter.stopRecording();
        }
        isPlaying = false;
        isPaused = false;
        stopAnimationLoop();
        currentImage = null;
        portraitData = null;
        clearCanvas();
        updateControlStates();

        if (fileNameDisplay) {
          fileNameDisplay.textContent = `Error loading: ${displayName}`;
        }
        showStageMessage("Image Could Not Be Loaded", reason);
        setExportStatus("Load a valid portrait to enable export", "is-error");
        updateStatus("Image Load Error");
      }

      function handleFileSelected(event) {
        if (isRecordingActive()) {
          return;
        }

        const file = event.target.files && event.target.files[0];
        if (!file) {
          return;
        }

        if (!file.type.startsWith("image/")) {
          handleLoadError(file.name, "Please choose an image file (JPG, PNG, or WebP).");
          photoUpload.value = "";
          return;
        }

        const reader = new FileReader();

        reader.onload = function (loadEvent) {
          if (loadEvent.target && typeof loadEvent.target.result === "string") {
            loadImageFromSource(loadEvent.target.result, file.name);
          } else {
            handleLoadError(file.name, "Could not read the selected file.");
          }
        };

        reader.onerror = function () {
          handleLoadError(file.name, "Failed to read the selected file from disk.");
        };

        reader.readAsDataURL(file);
        photoUpload.value = "";
      }

      function handleTransformSpeedInput() {
        if (transformSpeedValue && transformSpeedSlider) {
          transformSpeedValue.textContent = `${transformSpeedSlider.value}%`;
        }
      }

      function handleSpeedInput() {
        if (speedValue && speedSlider) {
          speedValue.textContent = `${speedSlider.value}%`;
        }
      }

      function handleBrightnessInput() {
        if (brightnessValue && brightnessSlider) {
          brightnessValue.textContent = `${brightnessSlider.value}%`;
        }
        rebuildPortrait(false);
      }

      function handleDensityInput() {
        if (densityValue && densitySlider) {
          densityValue.textContent = `${densitySlider.value}%`;
        }
        rebuildPortrait(false);
      }

      function handleVisibilityChange() {
        if (!document.hidden) {
          lastTimestamp = null;
        }
      }

      function cleanupListeners() {
        stopAnimationLoop();
        if (canvas) {
          canvas.removeEventListener("pointermove", handlePointerMove);
          canvas.removeEventListener("pointerleave", handlePointerLeave);
          canvas.removeEventListener("pointercancel", handlePointerLeave);
          canvas.removeEventListener("pointerdown", handlePointerDown);
        }
        document.removeEventListener("visibilitychange", handleVisibilityChange);
      }

      function init() {
        clearCanvas();
        updateControlStates();

        if (transformSpeedSlider && transformSpeedValue) {
          transformSpeedValue.textContent = `${transformSpeedSlider.value}%`;
          transformSpeedSlider.addEventListener("input", handleTransformSpeedInput);
        }

        if (speedSlider && speedValue) {
          speedValue.textContent = `${speedSlider.value}%`;
          speedSlider.addEventListener("input", handleSpeedInput);
        }

        if (brightnessSlider && brightnessValue) {
          brightnessValue.textContent = `${brightnessSlider.value}%`;
          brightnessSlider.addEventListener("input", handleBrightnessInput);
        }

        if (densitySlider && densityValue) {
          densityValue.textContent = `${densitySlider.value}%`;
          densitySlider.addEventListener("input", handleDensityInput);
        }

        if (playBtn) {
          playBtn.addEventListener("click", handlePlayClick);
        }
        if (pauseBtn) {
          pauseBtn.addEventListener("click", handlePauseClick);
        }
        if (restartBtn) {
          restartBtn.addEventListener("click", handleReplayClick);
        }
        if (exportBtn) {
          exportBtn.addEventListener("click", handleExportClick);
        }
        if (photoUpload) {
          photoUpload.addEventListener("change", handleFileSelected);
        }

        if (canvas) {
          canvas.addEventListener("pointermove", handlePointerMove, { passive: true });
          canvas.addEventListener("pointerleave", handlePointerLeave);
          canvas.addEventListener("pointercancel", handlePointerLeave);
          canvas.addEventListener("pointerdown", handlePointerDown, { passive: true });
        }

        document.addEventListener("visibilitychange", handleVisibilityChange);
        window.addEventListener("pagehide", cleanupListeners, { once: true });

        if (fileNameDisplay) {
          fileNameDisplay.textContent = `Loading ${DEFAULT_PHOTO_PATH}...`;
        }

        loadImageFromSource(DEFAULT_PHOTO_PATH, DEFAULT_PHOTO_PATH);
      }

      document.addEventListener("DOMContentLoaded", init);
    }) ();
