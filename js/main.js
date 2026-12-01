/**
 * Living Code Portrait — Phase 2 Main Controller
 * Loads input/myphoto.jpg on startup, handles manual photo uploads,
 * connects the Character Density slider, and manages loading/error states.
 */

(function () {
  "use strict";

  const DEFAULT_PHOTO_PATH = "input/myphoto.jpg";

  const canvas = document.getElementById("portraitCanvas");
  const emptyState = document.getElementById("emptyState");
  const photoUpload = document.getElementById("photoUpload");
  const fileNameDisplay = document.getElementById("fileNameDisplay");
  const densitySlider = document.getElementById("densitySlider");
  const densityValue = document.getElementById("densityValue");
  const statusPill = document.getElementById("statusPill");

  let currentImage = null;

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

  function renderCurrentPortrait() {
    if (!currentImage || !canvas || !window.PortraitRenderer) {
      return;
    }

    const density = Number(densitySlider ? densitySlider.value : 60);

    try {
      const result = window.PortraitRenderer.renderStaticPortrait(
        canvas,
        currentImage,
        density
      );
      hideStageMessage();
      updateStatus(
        `Neon Portrait • ${result.cellCount.toLocaleString()} chars`
      );
    } catch (error) {
      console.error("Failed to render portrait:", error);
      clearCanvas();
      currentImage = null;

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
      if (fileNameDisplay) {
        fileNameDisplay.textContent = `Loaded: ${displayName} (${img.naturalWidth}×${img.naturalHeight})`;
      }
      renderCurrentPortrait();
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
    currentImage = null;
    clearCanvas();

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

  function handleDensityInput() {
    const density = densitySlider.value;
    if (densityValue) {
      densityValue.textContent = `${density}%`;
    }
    renderCurrentPortrait();
  }

  function init() {
    clearCanvas();

    if (densitySlider && densityValue) {
      densityValue.textContent = `${densitySlider.value}%`;
      densitySlider.addEventListener("input", handleDensityInput);
    }

    if (photoUpload) {
      photoUpload.addEventListener("change", handleFileSelected);
    }

    if (fileNameDisplay) {
      fileNameDisplay.textContent = `Loading ${DEFAULT_PHOTO_PATH}...`;
    }

    loadImageFromSource(DEFAULT_PHOTO_PATH, DEFAULT_PHOTO_PATH);
  }

  document.addEventListener("DOMContentLoaded", init);
})();

