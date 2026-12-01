/**
 * Living Code Portrait — Desktop Video Exporter
 * Uses HTMLCanvasElement.captureStream() and MediaRecorder to record the
 * 1920 x 1080 portrait canvas only (never the whole webpage) and download it.
 */

(function (global) {
  "use strict";

  const TARGET_FPS = 30;
  const TARGET_BITRATE = 10000000; // 10 Mbps for crisp 1920x1080 neon characters

  let activeRecorder = null;
  let activeStream = null;
  let recordedChunks = [];
  let progressTimerId = null;
  let recordingStartMs = 0;

  /**
   * Check whether this browser supports capturing and recording a canvas stream.
   */
  function isSupported(canvas) {
    const hasCapture =
      canvas &&
      (typeof canvas.captureStream === "function" ||
        typeof canvas.mozCaptureStream === "function");
    const hasRecorder = typeof global.MediaRecorder !== "undefined";
    return Boolean(hasCapture && hasRecorder);
  }

  /**
   * Choose the best video MIME type supported by the user's browser (prefer WebM).
   */
  function getPreferredFormat() {
    if (
      typeof global.MediaRecorder === "undefined" ||
      typeof global.MediaRecorder.isTypeSupported !== "function"
    ) {
      return { mimeType: "", extension: "webm" };
    }

    const candidates = [
      { mimeType: "video/webm;codecs=vp9", extension: "webm" },
      { mimeType: "video/webm;codecs=vp8", extension: "webm" },
      { mimeType: "video/webm", extension: "webm" },
      { mimeType: "video/mp4", extension: "mp4" },
    ];

    for (let i = 0; i < candidates.length; i += 1) {
      if (global.MediaRecorder.isTypeSupported(candidates[i].mimeType)) {
        return candidates[i];
      }
    }

    return { mimeType: "", extension: "webm" };
  }

  function cleanupStreamAndTimer() {
    if (progressTimerId !== null) {
      clearInterval(progressTimerId);
      progressTimerId = null;
    }
    if (activeStream) {
      const tracks = activeStream.getTracks();
      for (let i = 0; i < tracks.length; i += 1) {
        tracks[i].stop();
      }
      activeStream = null;
    }
  }

  function createMediaRecorder(stream, mimeType) {
    if (mimeType) {
      try {
        return new global.MediaRecorder(stream, {
          mimeType,
          videoBitsPerSecond: TARGET_BITRATE,
        });
      } catch (errWithBitrate) {
        try {
          return new global.MediaRecorder(stream, { mimeType });
        } catch (errWithMime) {
          // Fall through to browser default constructor
        }
      }
    }
    return new global.MediaRecorder(stream);
  }

  function triggerDownload(blob, extension, canvas) {
    const timestamp = new Date()
      .toISOString()
      .replace(/[:.]/g, "-")
      .slice(0, 19);
    const width = canvas && canvas.width ? canvas.width : 1920;
    const height = canvas && canvas.height ? canvas.height : 1080;
    const fileName = `living-code-portrait-${width}x${height}-${timestamp}.${extension}`;

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);

    return fileName;
  }

  function isRecording() {
    return activeRecorder !== null && activeRecorder.state === "recording";
  }

  /**
   * Begin recording the portrait canvas stream.
   */
  function startRecording(canvas, callbacks) {
    const cb = callbacks || {};

    if (isRecording()) {
      return false;
    }

    if (!isSupported(canvas)) {
      if (cb.onError) {
        cb.onError(
          "Video export is not supported in this browser. Try Chrome, Edge, or Firefox."
        );
      }
      return false;
    }

    const format = getPreferredFormat();
    const captureFn = canvas.captureStream || canvas.mozCaptureStream;

    try {
      activeStream = captureFn.call(canvas, TARGET_FPS);
      if (!activeStream || activeStream.getVideoTracks().length === 0) {
        throw new Error("Could not capture a video track from the canvas.");
      }

      recordedChunks = [];
      activeRecorder = createMediaRecorder(activeStream, format.mimeType);
    } catch (error) {
      cleanupStreamAndTimer();
      activeRecorder = null;
      if (cb.onError) {
        cb.onError(
          error && error.message
            ? error.message
            : "Could not start canvas video recording."
        );
      }
      return false;
    }

    const recorder = activeRecorder;
    recordingStartMs = Date.now();

    recorder.ondataavailable = function (event) {
      if (event.data && event.data.size > 0) {
        recordedChunks.push(event.data);
      }
    };

    recorder.onerror = function (event) {
      const msg =
        event && event.error && event.error.message
          ? event.error.message
          : "An unexpected error occurred while recording the video.";
      cleanupStreamAndTimer();
      activeRecorder = null;
      recordedChunks = [];
      if (cb.onError) {
        cb.onError(msg);
      }
    };

    recorder.onstop = function () {
      const elapsedSeconds = Math.max(
        1,
        Math.round((Date.now() - recordingStartMs) / 1000)
      );
      const outputMime =
        recorder.mimeType || format.mimeType || "video/webm";
      const outputExt = outputMime.includes("mp4") ? "mp4" : format.extension;
      const chunksCopy = recordedChunks.slice();

      cleanupStreamAndTimer();
      activeRecorder = null;
      recordedChunks = [];

      if (chunksCopy.length === 0) {
        if (cb.onError) {
          cb.onError("No video frames were captured. Please record for at least 1 second.");
        }
        return;
      }

      const blob = new Blob(chunksCopy, { type: outputMime });
      if (blob.size === 0) {
        if (cb.onError) {
          cb.onError("Recorded video was empty. Please try exporting again.");
        }
        return;
      }

      const fileName = triggerDownload(blob, outputExt, canvas);

      if (cb.onComplete) {
        cb.onComplete({
          fileName,
          sizeBytes: blob.size,
          durationSeconds: elapsedSeconds,
          mimeType: outputMime,
        });
      }
    };

    // Start collecting chunks every 250ms so even short clips stay complete
    try {
      recorder.start(250);
    } catch (startError) {
      cleanupStreamAndTimer();
      activeRecorder = null;
      recordedChunks = [];
      if (cb.onError) {
        cb.onError(
          startError && startError.message
            ? startError.message
            : "Could not start video recording on this browser."
        );
      }
      return false;
    }

    progressTimerId = setInterval(function () {
      const seconds = Math.floor((Date.now() - recordingStartMs) / 1000);
      if (cb.onProgress) {
        cb.onProgress(seconds);
      }
    }, 250);

    if (cb.onStart) {
      cb.onStart({
        mimeType: recorder.mimeType || format.mimeType || "browser default",
        extension: format.extension,
      });
    }

    return true;
  }

  /**
   * Stop an active recording and trigger file assembly + download.
   */
  function stopRecording() {
    if (!activeRecorder) {
      return false;
    }
    if (activeRecorder.state === "recording") {
      activeRecorder.stop();
      return true;
    }
    return false;
  }

  global.VideoExporter = {
    isSupported,
    isRecording,
    getPreferredFormat,
    startRecording,
    stopRecording,
  };
})(window);
