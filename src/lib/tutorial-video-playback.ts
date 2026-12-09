const HAVE_CURRENT_DATA = 2;
const SEEK_TIMEOUT_MS = 15_000;
const SEEK_TOLERANCE_SECONDS = 0.5;

export function playTutorialVideoAt(
  video: HTMLVideoElement,
  startSeconds: number,
  isCurrentRequest: () => boolean,
  onPlaybackError?: (error: unknown) => void,
): void {
  const reportError = (error: unknown) => {
    if (isCurrentRequest()) onPlaybackError?.(error);
  };

  const requestPlayback = () => {
    try {
      void video.play().catch(reportError);
    } catch (error) {
      reportError(error);
    }
  };

  const seekAndPlay = (keepPendingPlayback = false) => {
    if (!isCurrentRequest() || video.readyState < HAVE_CURRENT_DATA) return;

    const requestedStart = Number.isFinite(startSeconds) ? Math.max(0, startSeconds) : 0;
    const lastSeekableStart = Number.isFinite(video.duration)
      ? Math.max(0, video.duration - 0.25)
      : requestedStart;
    const targetSeconds = Math.min(requestedStart, lastSeekableStart);

    if (Math.abs(video.currentTime - targetSeconds) <= 0.05) {
      if (!keepPendingPlayback || video.paused) requestPlayback();
      return;
    }

    // On an already-loaded video, wait for the seek to finish before resuming playback.
    // This avoids mobile browsers continuing from the old position after a rapid pause/seek/play.
    if (!keepPendingPlayback) video.pause();

    let seekTimeout: ReturnType<typeof setTimeout> | null = null;
    const cleanup = () => {
      if (seekTimeout !== null) clearTimeout(seekTimeout);
      video.removeEventListener("seeked", finishSeek);
    };
    const finishSeek = () => {
      cleanup();
      if (!isCurrentRequest()) return;
      if (Math.abs(video.currentTime - targetSeconds) > SEEK_TOLERANCE_SECONDS) {
        const error = new Error("The video did not reach the requested scene.");
        error.name = "TutorialSeekError";
        reportError(error);
        return;
      }
      if (!keepPendingPlayback || video.paused) requestPlayback();
    };

    video.addEventListener("seeked", finishSeek, { once: true });
    seekTimeout = setTimeout(() => {
      video.removeEventListener("seeked", finishSeek);
      if (!isCurrentRequest()) return;
      if (Math.abs(video.currentTime - targetSeconds) > SEEK_TOLERANCE_SECONDS) {
        const error = new Error("The video seek timed out before reaching the requested scene.");
        error.name = "TutorialSeekTimeoutError";
        reportError(error);
        return;
      }
      if (!keepPendingPlayback || video.paused) requestPlayback();
    }, SEEK_TIMEOUT_MS);

    try {
      video.currentTime = targetSeconds;
    } catch (error) {
      cleanup();
      reportError(error);
    }
  };

  if (video.readyState >= HAVE_CURRENT_DATA) {
    seekAndPlay();
    return;
  }

  // `preload="metadata"` often leaves mobile browsers at HAVE_METADATA without a frame
  // available. Start loading in the click handler, then seek only after `loadeddata`.
  let dataTimeout: ReturnType<typeof setTimeout> | null = null;
  const handleLoadedData = () => {
    if (dataTimeout !== null) clearTimeout(dataTimeout);
    video.removeEventListener("loadeddata", handleLoadedData);
    seekAndPlay(true);
  };
  video.addEventListener("loadeddata", handleLoadedData, { once: true });
  dataTimeout = setTimeout(() => {
    video.removeEventListener("loadeddata", handleLoadedData);
    if (!isCurrentRequest()) return;
    const error = new Error("The video did not load a frame before the scene seek timed out.");
    error.name = "TutorialSeekTimeoutError";
    reportError(error);
  }, SEEK_TIMEOUT_MS);
  if (video.readyState >= HAVE_CURRENT_DATA) handleLoadedData();
  else requestPlayback();
}
