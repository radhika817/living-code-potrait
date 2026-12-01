/**
 * Living Code Portrait — Phase 6 Main Controller
 * Connects photo loading, real-time animation, interactive sliders, Play/Pause,
 * and 1080 x 1920 Canvas Video Export.
 */

(function () {
  "use strict";

  const DEFAULT_PHOTO_PATH = "input/myphoto.jpg";

  const canvas = document.getElementById("portraitCanvas");
  const emptyState = document.getElementById("emptyState");
  const photoUpload = document.getElementById("photoUpload");
  const uploadBtnLabel = document.querySelector('label[for="photoUpload"]');
  const fileNameDisplay = document.getElementById("fileNameDisplay");

  const speedSlider = document.getElementById("speedSlider");
  const speedValue = document.getElementById("speedValue");
  const brightnessSlider = document.getElementById("brightnessSlider");
  const brightnessValue = document.getElementById("brightnessValue");
  const densitySlider = document.getElementById("densitySlider");
  const densityValue = document.getElementById("densityValue");

  const playBtn = document.getElementById("playBtn");
  const pauseBtn = document.getElementById("pauseBtn");
  const exportBtn = document.getElementById("exportBtn");
  const exportBtnIcon = document.getElementById("exportBtnIcon");
  const exportBtnLabel = document.getElementById("exportBtnLabel");
  const exportStatus = document.getElementById("exportStatus");
  const statusPill = document.getElementById("statusPill");

  let currentImage = null;
  let portraitData = null;

  let isPlaying = false;
  let animationFrameId = null;
  let animationTime = 0;
  let lastTimestamp = null;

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
      // Prevent pausing mid-recording so the exported video has zero frozen frames
      pauseBtn.disabled = !hasPortrait || recording;
      pauseBtn.classList.toggle("is-active", !isPlaying && hasPortrait);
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
    if (photoUpload) {
      photoUpload.disabled = recording;
    }
    if (exportBtn) {
      exportBtn.disabled = !hasPortrait;
      exportBtn.classList.toggle("is-recording", recording);
    }
  }

  function getSpeedMultiplier() {
    const rawSpeed = Number(speedSlider ? speedSlider.value : 50);
    return 0.2 + (rawSpeed / 100) * 2.5;
  }

  function getBrightnessPercent() {
    return Number(brightnessSlider ? brightnessSlider.value : 100);
  }

  function getDensityPercent() {
    return Number(densitySlider ? densitySlider.value : 60);
  }

  function renderFrozenFrame() {
    if (!portraitData || !canvas || !window.PortraitRenderer) {
      return;
    }
    window.PortraitRenderer.renderAnimatedFrame(
      canvas,
      portraitData,
      animationTime,
      0,
      { brightness: getBrightnessPercent() }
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

    // Clamp deltaTime so switching browser tabs never causes a sudden jump
    const rawDelta = Math.min(0.05, Math.max(0, (timestamp - lastTimestamp) / 1000));
    lastTimestamp = timestamp;

    const scaledDelta = rawDelta * getSpeedMultiplier();
    animationTime += scaledDelta;

    window.PortraitRenderer.renderAnimatedFrame(
      canvas,
      portraitData,
      animationTime,
      scaledDelta,
      { brightness: getBrightnessPercent() }
    );

    animationFrameId = requestAnimationFrame(animationLoop);
  }

  function playAnimation() {
    if (!portraitData || isPlaying) {
      return;
    }

    // Guarantee only a single requestAnimationFrame loop can run
    stopAnimationLoop();
    isPlaying = true;
    updateControlStates();

    if (!isRecordingActive()) {
      updateStatus(`Playing • ${portraitData.cells.length.toLocaleString()} chars`);
    }

    animationFrameId = requestAnimationFrame(animationLoop);
  }

  function pauseAnimation() {
    if (isRecordingActive()) {
      return;
    }

    isPlaying = false;
    stopAnimationLoop();
    updateControlStates();

    if (portraitData) {
      updateStatus(`Paused • ${portraitData.cells.length.toLocaleString()} chars`);
    }
  }

  function setExportButtonAppearance(recording, elapsedSeconds) {
    if (exportBtnIcon) {
      exportBtnIcon.innerHTML = recording ? "&#9632;" : "&#9673;";
    }
    if (exportBtnLabel) {
      exportBtnLabel.textContent = recording
        ? `Stop Recording (${formatDuration(elapsedSeconds || 0)})`
        : "Export Video";
    }
  }

  function handleExportClick() {
    if (!portraitData || !canvas) {
      setExportStatus("Upload or load a portrait before exporting.", "is-error");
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

    // Ensure animation is actively running and draw a fresh frame immediately
    // so the video stream starts with a full glowing portrait (no black frames)
    if (!isPlaying) {
      playAnimation();
    }
    renderFrozenFrame();

    const started = window.VideoExporter.startRecording(canvas, {
      onStart(info) {
        setExportButtonAppearance(true, 0);
        updateControlStates();
        setExportStatus(
          `Recording 1080×1920 (${info.extension.toUpperCase()}) — click Stop when ready`,
          "is-recording"
        );
        updateStatus("● Recording 00:00 • 1080×1920", true);
      },

      onProgress(seconds) {
        setExportButtonAppearance(true, seconds);
        updateStatus(`● Recording ${formatDuration(seconds)} • 1080×1920`, true);
      },

      onComplete(result) {
        setExportButtonAppearance(false, 0);
        updateControlStates();
        setExportStatus(
          `Saved ${result.fileName} (${formatBytes(result.sizeBytes)}, ${result.durationSeconds}s)`,
          "is-success"
        );
        if (portraitData) {
          const stateLabel = isPlaying ? "Playing" : "Paused";
          updateStatus(
            `${stateLabel} • ${portraitData.cells.length.toLocaleString()} chars`
          );
        }
      },

      onError(errorMessage) {
        setExportButtonAppearance(false, 0);
        updateControlStates();
        setExportStatus(errorMessage, "is-error");
        if (portraitData) {
          const stateLabel = isPlaying ? "Playing" : "Paused";
          updateStatus(
            `${stateLabel} • ${portraitData.cells.length.toLocaleString()} chars`
          );
        }
      },
    });

    if (started) {
      // Paint immediately after MediaRecorder starts so frame 0 is populated
      renderFrozenFrame();
    }
  }

  function rebuildPortraitGrid(autoPlay) {
    if (!currentImage || !canvas || !window.PortraitRenderer) {
      return;
    }

    const density = getDensityPercent();
    const existingRain = portraitData ? portraitData.rainDrops : null;

    try {
      portraitData = window.PortraitRenderer.createPortraitData(
        currentImage,
        canvas.width,
        canvas.height,
        density,
        existingRain
      );
      hideStageMessage();
      renderFrozenFrame();

      if (autoPlay && !isPlaying) {
        playAnimation();
      } else {
        updateControlStates();
        if (!isRecordingActive()) {
          const label = isPlaying ? "Playing" : "Paused";
          updateStatus(`${label} • ${portraitData.cells.length.toLocaleString()} chars`);
        }
      }
    } catch (error) {
      console.error("Failed to process portrait:", error);
      if (isRecordingActive()) {
        window.VideoExporter.stopRecording();
      }
      isPlaying = false;
      stopAnimationLoop();
      clearCanvas();
      currentImage = null;
      portraitData = null;
      updateControlStates();

      if (error && error.name === "SecurityError") {
        showStageMessage(
          "Local Server Required",
          "Run a local server (e.g. python3 -m http.server) or use Upload Photograph to select an image."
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
      animationTime = 0;

      if (fileNameDisplay) {
        fileNameDisplay.textContent = `Loaded: ${displayName} (${img.naturalWidth}×${img.naturalHeight})`;
      }
      if (!isRecordingActive()) {
        setExportStatus("Ready to export 1080×1920 video", "");
      }

      rebuildPortraitGrid(true);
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

  function handleSpeedInput() {
    if (speedValue && speedSlider) {
      speedValue.textContent = `${speedSlider.value}%`;
    }
  }

  function handleBrightnessInput() {
    if (brightnessValue && brightnessSlider) {
      brightnessValue.textContent = `${brightnessSlider.value}%`;
    }
    if (!isPlaying && portraitData) {
      renderFrozenFrame();
    }
  }

  function handleDensityInput() {
    if (densityValue && densitySlider) {
      densityValue.textContent = `${densitySlider.value}%`;
    }
    rebuildPortraitGrid(false);
  }

  function handleVisibilityChange() {
    if (!document.hidden) {
      lastTimestamp = null;
    }
  }

  function init() {
    clearCanvas();
    updateControlStates();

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
      playBtn.addEventListener("click", playAnimation);
    }

    if (pauseBtn) {
      pauseBtn.addEventListener("click", pauseAnimation);
    }

    if (exportBtn) {
      exportBtn.addEventListener("click", handleExportClick);
    }

    if (photoUpload) {
      photoUpload.addEventListener("change", handleFileSelected);
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);

    if (fileNameDisplay) {
      fileNameDisplay.textContent = `Loading ${DEFAULT_PHOTO_PATH}...`;
    }

    loadImageFromSource(DEFAULT_PHOTO_PATH, DEFAULT_PHOTO_PATH);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
