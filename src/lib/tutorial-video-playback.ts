const HAVE_METADATA = 1;

export function playTutorialVideoAt(
  video: HTMLVideoElement,
  startSeconds: number,
  isCurrentRequest: () => boolean,
  onPlaybackError?: (error: unknown) => void,
): void {
  const requestPlayback = () => {
    void video.play().catch((error: unknown) => {
      if (isCurrentRequest()) onPlaybackError?.(error);
    });
  };

  const seekAndPlay = (keepPendingPlayback = false) => {
    if (!isCurrentRequest() || video.readyState < HAVE_METADATA) return;

    const requestedStart = Number.isFinite(startSeconds) ? Math.max(0, startSeconds) : 0;
    const lastSeekableStart = Number.isFinite(video.duration)
      ? Math.max(0, video.duration - 0.25)
      : requestedStart;
    const targetSeconds = Math.min(requestedStart, lastSeekableStart);

    // Preserve the click's playback permission while metadata is loading. Once metadata is
    // ready, seeking before play prevents playback from restarting at the beginning.
    if (!keepPendingPlayback) video.pause();
    if (Math.abs(video.currentTime - targetSeconds) > 0.05) {
      video.currentTime = targetSeconds;
    }
    if (!keepPendingPlayback || video.paused) {
      requestPlayback();
    }
  };

  if (video.readyState >= HAVE_METADATA) {
    seekAndPlay();
  } else {
    video.addEventListener("loadedmetadata", () => seekAndPlay(true), { once: true });
    // Start in the click handler so browsers that require a user gesture can load the video.
    requestPlayback();
  }
}
