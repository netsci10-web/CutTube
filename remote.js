const channel = new BroadcastChannel('tube-curator-sync');
const targetHostId = new URLSearchParams(window.location.search).get('host');

let player = null;
let playerReady = false;
let pendingState = null;
let currentVideoId = null;
let currentCaptions = null;
let lastSpeed = 1;

function applyRemoteCaptions(enabled) {
  currentCaptions = enabled;
  if (!playerReady || !player) return;
  try {
    if (enabled) {
      if (typeof player.loadModule === 'function') player.loadModule('captions');
      if (typeof player.setOption === 'function') {
        const tracks = typeof player.getOption === 'function' ? player.getOption('captions', 'tracklist') : null;
        if (Array.isArray(tracks) && tracks.length > 0) {
          const koTrack = tracks.find((t) => t.languageCode === 'ko') || tracks[0];
          player.setOption('captions', 'track', { languageCode: koTrack.languageCode });
        }
      }
    } else if (typeof player.unloadModule === 'function') {
      player.unloadModule('captions');
    }
  } catch (e) {
    // Ignore caption module errors on videos without captions
  }
}

function createRemotePlayer(videoId, startSeconds, autoplay, captionsEnabled) {
  currentVideoId = videoId;
  currentCaptions = captionsEnabled;
  if (player && typeof player.destroy === 'function') {
    player.destroy();
    player = null;
  }
  playerReady = false;
  player = new YT.Player('remotePlayer', {
    videoId,
    playerVars: {
      autoplay: autoplay ? 1 : 0,
      mute: 1,
      controls: 0,
      disablekb: 1,
      fs: 0,
      iv_load_policy: 3,
      rel: 0,
      modestbranding: 1,
      cc_load_policy: captionsEnabled ? 1 : 0,
      cc_lang_pref: 'ko',
      start: Math.floor(startSeconds)
    },
    events: {
      onReady: () => {
        playerReady = true;
        if (pendingState) {
          syncFromState(pendingState);
        }
      }
    }
  });
}

window.onYouTubeIframeAPIReady = function () {
  if (pendingState) {
    syncFromState(pendingState);
  }
  channel.postMessage({ kind: 'REQUEST_STATE' });
};
if (typeof YT !== 'undefined' && typeof YT.Player === 'function') {
  window.onYouTubeIframeAPIReady();
}

let lastTransitionToken = null;

function playRemoteTransition(effect, duration, token, incomingSrc = '') {
  if (!token || token === lastTransitionToken) return;
  lastTransitionToken = token;
  let overlay = document.getElementById('transitionOverlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'transitionOverlay';
    overlay.className = 'transition-overlay';
    overlay.hidden = true;
    document.body.appendChild(overlay);
  }
  const dur = Math.max(0.1, Math.min(60, Number(duration) || 1));
  const isSlide = effect === 'slide-left' || effect === 'slide-right';
  const isZoom = effect === 'zoom';
  const playerWrap = document.getElementById('remotePlayer');

  if ((isSlide || isZoom) && playerWrap) {
    let incoming = document.getElementById('slideIncomingPanel');
    if (!incoming) {
      incoming = document.createElement('div');
      incoming.id = 'slideIncomingPanel';
      incoming.className = 'slide-incoming-panel';
      incoming.innerHTML = '<img id="slideIncomingImg" class="slide-incoming-img" alt="" />';
      document.body.appendChild(incoming);
    }
    const imgEl = document.getElementById('slideIncomingImg');
    if (imgEl && incomingSrc) imgEl.src = incomingSrc;
    incoming.className = 'slide-incoming-panel';
    incoming.style.setProperty('--fx-dur', `${dur}s`);
    incoming.hidden = false;
    playerWrap.classList.remove('video-fx-zoom', 'video-fx-slide-left', 'video-fx-slide-right');
    playerWrap.style.setProperty('--fx-dur', `${dur}s`);
    void incoming.offsetWidth;
    void playerWrap.offsetWidth;
    if (isSlide) {
      playerWrap.classList.add(`video-fx-${effect}`);
      incoming.classList.add(`in-${effect}`);
    } else {
      incoming.classList.add('in-zoom');
    }
    setTimeout(() => {
      playerWrap.classList.remove('video-fx-zoom', 'video-fx-slide-left', 'video-fx-slide-right');
      incoming.hidden = true;
      incoming.className = 'slide-incoming-panel';
    }, dur * 1000 + 250);
    return;
  }

  overlay.className = 'transition-overlay';
  overlay.style.setProperty('--fx-dur', `${dur}s`);
  overlay.hidden = false;
  void overlay.offsetWidth;
  overlay.classList.add(`fx-${effect || 'fade'}`);
  if (effect === 'zoom' && playerWrap) {
    playerWrap.classList.remove('video-fx-zoom', 'video-fx-slide-left', 'video-fx-slide-right');
    playerWrap.style.setProperty('--fx-dur', `${dur}s`);
    void playerWrap.offsetWidth;
    playerWrap.classList.add('video-fx-zoom');
  }
  setTimeout(() => {
    overlay.hidden = true;
    overlay.className = 'transition-overlay';
    if (playerWrap) playerWrap.classList.remove('video-fx-zoom', 'video-fx-slide-left', 'video-fx-slide-right');
  }, dur * 1000 + 80);
}

function syncFromState(state) {
  pendingState = state;
  const { lesson, currentIndex, currentElapsed, isPlaying, captionsEnabled, blackScreenActive, speedRate, transitionEffect, transitionDuration, transitionToken, transitionIncomingSrc } = state;
  if (transitionToken) {
    playRemoteTransition(transitionEffect, transitionDuration, transitionToken, transitionIncomingSrc || '');
  }
  const blackOverlay = document.getElementById('blackOverlay');
  if (blackOverlay) blackOverlay.hidden = !blackScreenActive;
  if (!lesson || !Array.isArray(lesson.segments)) return;
  const seg = lesson.segments[currentIndex];
  let badge = document.getElementById('videoStatusBadge');
  if (!badge) {
    badge = document.createElement('div');
    badge.id = 'videoStatusBadge';
    badge.className = 'video-status-badge';
    badge.hidden = true;
    document.body.appendChild(badge);
  }
  if (badge) {
    badge.classList.remove('is-pause', 'is-timer');
    if (seg && seg.type === 'pause') {
      badge.classList.add('is-pause');
      badge.textContent = '⏸ 일시정지';
      badge.hidden = false;
    } else if (seg && seg.type === 'timer') {
      const dur = Math.max(1, Number(seg.duration) || 5);
      const rem = Math.max(0, dur - Math.floor(currentElapsed || 0));
      const m = Math.floor(rem / 60);
      const s = Math.floor(rem % 60);
      badge.classList.add('is-timer');
      badge.textContent = `⏱ ${m}:${String(s).padStart(2, '0')}`;
      badge.hidden = false;
    } else {
      badge.hidden = true;
      badge.textContent = '';
    }
  }
  if (!seg) return;

  let imgOverlay = document.getElementById('imageOverlay');
  if (seg.type === 'image' && seg.imageSrc) {
    if (!imgOverlay) {
      imgOverlay = document.createElement('div');
      imgOverlay.id = 'imageOverlay';
      imgOverlay.className = 'image-overlay';
      imgOverlay.innerHTML = '<img id="imageOverlayImg" class="image-overlay-img" alt="" />';
      document.body.appendChild(imgOverlay);
    }
    const imgEl = document.getElementById('imageOverlayImg');
    if (imgEl && imgEl.src !== seg.imageSrc) imgEl.src = seg.imageSrc;
    imgOverlay.hidden = false;
    if (playerReady && player && typeof player.pauseVideo === 'function') {
      player.pauseVideo();
    }
    return;
  } else if (imgOverlay) {
    imgOverlay.hidden = true;
  }

  if (seg.type === 'pause' || seg.type === 'timer' || !seg.videoId) {
    if (playerReady && player && typeof player.pauseVideo === 'function') {
      player.pauseVideo();
    }
    return;
  }

  const targetTime = seg.start + Math.max(0, currentElapsed || 0);

  if (!player) {
    if (typeof YT !== 'undefined' && YT.Player) {
      createRemotePlayer(seg.videoId, targetTime, isPlaying, captionsEnabled);
    }
    return;
  }

  if (!playerReady) return;

  if (currentVideoId !== seg.videoId) {
    currentVideoId = seg.videoId;
    if (isPlaying && typeof player.loadVideoById === 'function') {
      player.loadVideoById({ videoId: seg.videoId, startSeconds: Math.floor(targetTime) });
      applyRemoteCaptions(captionsEnabled);
    } else if (!isPlaying && typeof player.cueVideoById === 'function') {
      player.cueVideoById({ videoId: seg.videoId, startSeconds: Math.floor(targetTime) });
      applyRemoteCaptions(captionsEnabled);
    } else if (typeof YT !== 'undefined' && YT.Player) {
      createRemotePlayer(seg.videoId, targetTime, isPlaying, captionsEnabled);
    }
    return;
  }

  if (currentCaptions !== captionsEnabled) {
    applyRemoteCaptions(captionsEnabled);
  }

  if (typeof player.getCurrentTime === 'function') {
    const remoteTime = player.getCurrentTime();
    if (Math.abs(remoteTime - targetTime) > 1.5 && typeof player.seekTo === 'function') {
      player.seekTo(targetTime, true);
    }
  }

  if (typeof player.getPlayerState === 'function') {
    const ytState = player.getPlayerState();
    if (isPlaying && ytState !== YT.PlayerState.PLAYING && ytState !== YT.PlayerState.BUFFERING) {
      player.playVideo();
    } else if (!isPlaying && ytState === YT.PlayerState.PLAYING) {
      player.pauseVideo();
    }
  }

  if (speedRate && speedRate !== lastSpeed && typeof player.setPlaybackRate === 'function') {
    lastSpeed = speedRate;
    player.setPlaybackRate(speedRate);
  }
}

channel.onmessage = (event) => {
  const msg = event.data;
  if (!msg) return;
  if (targetHostId && msg.hostId && msg.hostId !== targetHostId) return;
  if (msg.kind === 'CLOSE_REMOTE') {
    window.close();
    return;
  }
  if (msg.kind === 'RELOAD_REMOTE') {
    window.location.reload();
    return;
  }
  if (msg.kind === 'STATE_UPDATE') {
    syncFromState(msg);
  }
};

const REMOTE_BOUNDS_KEY = 'tube_curator_remote_bounds';
let boundsRestored = false;

function restoreRemoteBounds() {
  try {
    const saved = JSON.parse(localStorage.getItem(REMOTE_BOUNDS_KEY) || 'null');
    if (saved && saved.width > 100 && saved.height > 100) {
      window.moveTo(Math.round(saved.left), Math.round(saved.top));
      window.resizeTo(Math.round(saved.width), Math.round(saved.height));
      setTimeout(() => {
        window.moveTo(Math.round(saved.left), Math.round(saved.top));
        window.resizeTo(Math.round(saved.width), Math.round(saved.height));
        boundsRestored = true;
      }, 200);
      return;
    }
  } catch (e) {
    // Ignore restore errors
  }
  boundsRestored = true;
}

function saveRemoteBounds() {
  if (!boundsRestored) return;
  try {
    const left = typeof window.screenX === 'number' ? window.screenX : window.screenLeft;
    const top = typeof window.screenY === 'number' ? window.screenY : window.screenTop;
    const width = window.outerWidth || window.innerWidth;
    const height = window.outerHeight || window.innerHeight;
    if (width > 100 && height > 100) {
      localStorage.setItem(REMOTE_BOUNDS_KEY, JSON.stringify({ left, top, width, height }));
    }
  } catch (e) {
    // Ignore storage errors
  }
}

restoreRemoteBounds();
window.addEventListener('resize', saveRemoteBounds);
setInterval(() => {
  if (window.opener && window.opener.closed) {
    window.close();
    return;
  }
  saveRemoteBounds();
  channel.postMessage({ kind: 'REMOTE_HEARTBEAT' });
}, 800);

window.addEventListener('beforeunload', () => {
  saveRemoteBounds();
  channel.postMessage({ kind: 'REMOTE_CLOSED' });
});

channel.postMessage({ kind: 'REMOTE_OPENED' });
