/**
 * Living Code Portrait — Cinematic Sequence & Reel Controller
 * Coordinates the 0 -> 1 top-to-bottom code reveal, post-reveal living code
 * animation, Play / Pause / Restart controls, Reveal Speed, Animation Speed,
 * Brightness, Density, editable Reel text overlay, and 1080 x 1920 Video Export.
 */

(function () {
  "use strict";

  const DEFAULT_PHOTO_PATH = "input/myphoto.jpg";

  const canvas = document.getElementById("portraitCanvas");
  const emptyState = document.getElementById("emptyState");
  const photoUpload = document.getElementById("photoUpload");
  const uploadBtnLabel = document.querySelector('label[for="photoUpload"]');
  const fileNameDisplay = document.getElementById("fileNameDisplay");

  const revealSpeedSlider = document.getElementById("revealSpeedSlider");
  const revealSpeedValue = document.getElementById("revealSpeedValue");
  const speedSlider = document.getElementById("speedSlider");
  const speedValue = document.getElementById("speedValue");
  const brightnessSlider = document.getElementById("brightnessSlider");
  const brightnessValue = document.getElementById("brightnessValue");
  const densitySlider = document.getElementById("densitySlider");
  const densityValue = document.getElementById("densityValue");

  const headingInput = document.getElementById("headingInput");
  const subtitleInput = document.getElementById("subtitleInput");
  const toggleOverlayText = document.getElementById("toggleOverlayText");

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

  // Core animation sequence state
  let revealProgress = 0;  // 0 -> 1 (top-to-bottom reveal)
  let animationTime = 0;   // Continuous time for rain, waves, flicker
  let postRevealTime = 0;  // Seconds elapsed after revealProgress reaches 1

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

    if (!isPlaying) {
      const pct = Math.round(revealProgress * 100);
      updateStatus(`Paused (${pct}%) • ${portraitData.totalChars.toLocaleString()} chars`);
      return;
    }

    if (revealProgress < 1) {
      const pct = Math.round(revealProgress * 100);
      updateStatus(`Revealing ${pct}% • ${portraitData.totalChars.toLocaleString()} chars`);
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

  /**
   * Default Reveal Speed (50%) completes the full portrait reveal in ~5.4 seconds.
   * Range: ~8.5s (1%) down to ~2.2s (100%).
   */
  function getRevealDurationSeconds() {
    const raw = Number(revealSpeedSlider ? revealSpeedSlider.value : 50);
    return 8.5 - ((raw - 1) / 99) * 6.3;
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

  function getOverlayOptions() {
    return {
      visible: toggleOverlayText ? toggleOverlayText.checked : true,
      heading: headingInput ? headingInput.value : "And somehow",
      subtitle: subtitleInput ? subtitleInput.value : "it turned interesting..",
    };
  }

  function renderFrameWithDelta(deltaTime) {
    if (!portraitData || !canvas || !window.PortraitRenderer) {
      return;
    }
    window.PortraitRenderer.renderAnimatedFrame(
      canvas,
      portraitData,
      {
        revealProgress,
        animationTime,
        postRevealTime,
        deltaTime,
      },
      getOverlayOptions()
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

    const wasRevealing = revealProgress < 1;
    if (wasRevealing) {
      revealProgress = Math.min(1, revealProgress + rawDelta / getRevealDurationSeconds());
    } else {
      postRevealTime += rawDelta;
    }

    renderFrameWithDelta(animDelta);

    if (wasRevealing || Math.floor(animationTime * 4) !== Math.floor((animationTime - animDelta) * 4)) {
      updateLivePlaybackStatus();
    }

    animationFrameId = requestAnimationFrame(animationLoop);
  }

  function resetSequenceState() {
    revealProgress = 0;
    animationTime = 0;
    postRevealTime = 0;
    lastTimestamp = null;
    if (portraitData && window.PortraitRenderer) {
      window.PortraitRenderer.resetRainDrops(portraitData);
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

  /**
   * Play starts the reveal sequence from the beginning (or resumes if paused).
   */
  function handlePlayClick() {
    if (!portraitData) return;

    if (!isPaused) {
      resetSequenceState();
      renderFrameWithDelta(0);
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

  /**
   * Restart always repeats the top-to-bottom reveal from progress = 0.
   */
  function handleRestartClick() {
    if (isRecordingActive() || !portraitData) {
      return;
    }

    resetSequenceState();
    renderFrameWithDelta(0);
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

  /**
   * Export records the full sequence from black screen + code rain + reveal
   * through the final living portrait and fade-in text at 1080 x 1920.
   */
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

    // Restart sequence from 0 so the exported video captures the full reveal
    resetSequenceState();
    startLoop();
    renderFrameWithDelta(0);

    const started = window.VideoExporter.startRecording(canvas, {
      onStart(info) {
        setExportButtonAppearance(true, 0);
        updateControlStates();
        setExportStatus(
          `Recording full sequence (${info.extension.toUpperCase()}) — click Stop after reveal`,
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
      renderFrameWithDelta(0);
    }
  }

  function rebuildPortrait(restartReveal) {
    if (!currentImage || !canvas || !window.PortraitRenderer) {
      return;
    }

    const density = getDensityPercent();
    const brightness = getBrightnessPercent();
    const existingRain = portraitData ? portraitData.rainDrops : null;

    try {
      portraitData = window.PortraitRenderer.createPortraitData(
        currentImage,
        canvas.width,
        canvas.height,
        density,
        brightness,
        existingRain
      );
      hideStageMessage();

      if (restartReveal) {
        resetSequenceState();
        renderFrameWithDelta(0);
        startLoop();
      } else {
        renderFrameWithDelta(0);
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
          "Run a local server (e.g. python3 -m http.server) or use Upload Photo."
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
        setExportStatus("1080×1920 Reel Export Ready", "");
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

  function handleRevealSpeedInput() {
    if (revealSpeedValue && revealSpeedSlider) {
      revealSpeedValue.textContent = `${revealSpeedSlider.value}%`;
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

  function handleOverlayInput() {
    if (!isPlaying && portraitData) {
      renderFrameWithDelta(0);
    }
  }

  function handleVisibilityChange() {
    if (!document.hidden) {
      lastTimestamp = null;
    }
  }

  function init() {
    clearCanvas();
    updateControlStates();

    if (revealSpeedSlider && revealSpeedValue) {
      revealSpeedValue.textContent = `${revealSpeedSlider.value}%`;
      revealSpeedSlider.addEventListener("input", handleRevealSpeedInput);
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

    if (headingInput) {
      headingInput.addEventListener("input", handleOverlayInput);
    }
    if (subtitleInput) {
      subtitleInput.addEventListener("input", handleOverlayInput);
    }
    if (toggleOverlayText) {
      toggleOverlayText.addEventListener("change", handleOverlayInput);
    }

    if (playBtn) {
      playBtn.addEventListener("click", handlePlayClick);
    }
    if (pauseBtn) {
      pauseBtn.addEventListener("click", handlePauseClick);
    }
    if (restartBtn) {
      restartBtn.addEventListener("click", handleRestartClick);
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
