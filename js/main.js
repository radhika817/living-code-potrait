/**
 * Living Code Portrait — Phase 4 Main Controller
 * Manages photo loading, precomputed portrait data, smooth requestAnimationFrame
 * playback, Play/Pause buttons, Animation Speed, and Character Density controls.
 */

(function () {
  "use strict";

  const DEFAULT_PHOTO_PATH = "input/myphoto.jpg";

  const canvas = document.getElementById("portraitCanvas");
  const emptyState = document.getElementById("emptyState");
  const photoUpload = document.getElementById("photoUpload");
  const fileNameDisplay = document.getElementById("fileNameDisplay");
  const speedSlider = document.getElementById("speedSlider");
  const speedValue = document.getElementById("speedValue");
  const densitySlider = document.getElementById("densitySlider");
  const densityValue = document.getElementById("densityValue");
  const playBtn = document.getElementById("playBtn");
  const pauseBtn = document.getElementById("pauseBtn");
  const statusPill = document.getElementById("statusPill");

  let currentImage = null;
  let portraitData = null;

  let isPlaying = false;
  let animationFrameId = null;
  let animationTime = 0;
  let lastTimestamp = null;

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

  function updateStatus(text) {
    if (statusPill) {
      statusPill.textContent = text;
    }
  }

  function updatePlaybackButtons() {
    if (playBtn) {
      playBtn.classList.toggle("is-active", isPlaying);
    }
    if (pauseBtn) {
      pauseBtn.classList.toggle("is-active", !isPlaying && portraitData !== null);
    }
  }

  function getSpeedMultiplier() {
    const rawSpeed = Number(speedSlider ? speedSlider.value : 50);
    return 0.2 + (rawSpeed / 100) * 2.2;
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
      scaledDelta
    );

    animationFrameId = requestAnimationFrame(animationLoop);
  }

  function playAnimation() {
    if (!portraitData) return;

    if (!isPlaying) {
      isPlaying = true;
      lastTimestamp = null;
      updatePlaybackButtons();
      updateStatus(`Playing • ${portraitData.cells.length.toLocaleString()} chars`);
      animationFrameId = requestAnimationFrame(animationLoop);
    }
  }

  function pauseAnimation() {
    isPlaying = false;
    stopAnimationLoop();
    updatePlaybackButtons();

    if (portraitData) {
      updateStatus(`Paused • ${portraitData.cells.length.toLocaleString()} chars`);
    }
  }

  function rebuildPortraitGrid(autoPlay) {
    if (!currentImage || !canvas || !window.PortraitRenderer) {
      return;
    }

    const density = Number(densitySlider ? densitySlider.value : 60);

    try {
      portraitData = window.PortraitRenderer.createPortraitData(
        currentImage,
        canvas.width,
        canvas.height,
        density
      );
      hideStageMessage();

      // Render one immediate frame so changes are visible even while paused
      window.PortraitRenderer.renderAnimatedFrame(
        canvas,
        portraitData,
        animationTime,
        0
      );

      if (autoPlay && !isPlaying) {
        playAnimation();
      } else {
        updatePlaybackButtons();
        const label = isPlaying ? "Playing" : "Paused";
        updateStatus(`${label} • ${portraitData.cells.length.toLocaleString()} chars`);
      }
    } catch (error) {
      console.error("Failed to process portrait:", error);
      pauseAnimation();
      clearCanvas();
      currentImage = null;
      portraitData = null;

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
    pauseAnimation();
    currentImage = null;
    portraitData = null;
    clearCanvas();
    updatePlaybackButtons();

    if (fileNameDisplay) {
      fileNameDisplay.textContent = `Error loading: ${displayName}`;
    }
    showStageMessage("Image Could Not Be Loaded", reason);
    updateStatus("Image Load Error");
  }

  function handleFileSelected(event) {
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
  }

  function handleSpeedInput() {
    if (speedValue && speedSlider) {
      speedValue.textContent = `${speedSlider.value}%`;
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
    updatePlaybackButtons();

    if (speedSlider && speedValue) {
      speedValue.textContent = `${speedSlider.value}%`;
      speedSlider.addEventListener("input", handleSpeedInput);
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
