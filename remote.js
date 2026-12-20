const channel = new BroadcastChannel('tube-curator-sync');
const targetHostId = new URLSearchParams(window.location.search).get('host');

let activeSlot = 'A';
let players = { A: null, B: null };
let slotReady = { A: false, B: false };
let slotVideoId = { A: null, B: null };
let pendingSwapSlot = null;
let player = null;
let playerReady = false;
let pendingState = null;
let currentVideoId = null;
let currentCaptions = null;
let lastSpeed = 1;
let cachedLesson = null;
let lastSeekAt = 0;

function preloadRemoteNextVideo(activeLesson, fromIdx) {
  if (!activeLesson || !Array.isArray(activeLesson.segments)) return;
  for (let i = fromIdx + 1; i < activeLesson.segments.length; i += 1) {
    const s = activeLesson.segments[i];
    if (!s || s.autoPlay === false) continue;
    if (s.type !== 'pause' && s.type !== 'timer' && s.type !== 'transition' && s.type !== 'image' && s.videoId) {
      const standby = getStandbySlot();
      ensureRemoteSlotPlayer(standby, s.videoId, s.start || 0, false, s.useCaptions !== false);
      break;
    }
  }
}

function getRemoteSlotEl(slot) {
  return document.getElementById(slot === 'B' ? 'remoteSlotB' : 'remoteSlotA');
}

function getStandbySlot() {
  return activeSlot === 'A' ? 'B' : 'A';
}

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

function ensureRemoteSlotPlayer(slot, videoId, startSeconds, autoplay, captionsEnabled) {
  if (!videoId || typeof YT === 'undefined' || typeof YT.Player !== 'function') return;
  const startSec = Math.max(0, Math.floor(startSeconds || 0));
  const existing = players[slot];
  if (existing && slotReady[slot]) {
    if (slotVideoId[slot] !== videoId) {
      slotVideoId[slot] = videoId;
      if (autoplay && typeof existing.loadVideoById === 'function') {
        existing.loadVideoById({ videoId, startSeconds: startSec });
      } else if (typeof existing.cueVideoById === 'function') {
        existing.cueVideoById({ videoId, startSeconds: startSec });
      }
    } else if (typeof existing.seekTo === 'function') {
      existing.seekTo(startSec, true);
      if (autoplay && typeof existing.playVideo === 'function') {
        existing.playVideo();
      } else if (!autoplay && typeof existing.pauseVideo === 'function') {
        existing.pauseVideo();
      }
    }
    if (slot === activeSlot) {
      currentVideoId = videoId;
      player = existing;
      playerReady = true;
      applyRemoteCaptions(captionsEnabled);
    }
    return;
  }
  if (existing && typeof existing.destroy === 'function') {
    existing.destroy();
    players[slot] = null;
  }
  slotReady[slot] = false;
  slotVideoId[slot] = videoId;
  const elemId = slot === 'B' ? 'remotePlayerB' : 'remotePlayerA';
  const instance = new YT.Player(elemId, {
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
      start: startSec
    },
    events: {
      onReady: () => {
        slotReady[slot] = true;
        if (slot === activeSlot) {
          player = players[slot];
          playerReady = true;
          currentVideoId = videoId;
          currentCaptions = captionsEnabled;
          if (pendingState) syncFromState(pendingState);
        }
      }
    }
  });
  players[slot] = instance;
  if (slot === activeSlot) {
    player = instance;
    playerReady = false;
    currentVideoId = videoId;
    currentCaptions = captionsEnabled;
  }
}

function createRemotePlayer(videoId, startSeconds, autoplay, captionsEnabled) {
  ensureRemoteSlotPlayer(activeSlot, videoId, startSeconds, autoplay, captionsEnabled);
}

function swapRemoteSlot(nextSlot) {
  if (!nextSlot || nextSlot === activeSlot) return;
  const oldSlot = activeSlot;
  const oldEl = getRemoteSlotEl(oldSlot);
  const newEl = getRemoteSlotEl(nextSlot);
  if (players[oldSlot] && slotReady[oldSlot] && typeof players[oldSlot].pauseVideo === 'function') {
    try { players[oldSlot].pauseVideo(); } catch (e) {}
  }
  activeSlot = nextSlot;
  player = players[nextSlot];
  playerReady = slotReady[nextSlot];
  currentVideoId = slotVideoId[nextSlot];
  if (oldEl) {
    oldEl.classList.remove('is-active', 'is-incoming', 'in-zoom', 'in-slide-left', 'in-slide-right', 'video-fx-slide-left', 'video-fx-slide-right');
  }
  if (newEl) {
    newEl.classList.remove('is-incoming', 'in-zoom', 'in-slide-left', 'in-slide-right', 'video-fx-slide-left', 'video-fx-slide-right');
    newEl.classList.add('is-active');
  }
  pendingSwapSlot = null;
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

function playRemoteTransition(effect, duration, token, incomingSrc = '', incomingSeg = null) {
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
  const activeEl = getRemoteSlotEl(activeSlot);
  const incomingIsVideo = Boolean(
    incomingSeg &&
    incomingSeg.type !== 'image' &&
    incomingSeg.type !== 'pause' &&
    incomingSeg.type !== 'timer' &&
    incomingSeg.type !== 'transition' &&
    incomingSeg.videoId
  );

  if ((isSlide || isZoom) && incomingIsVideo && activeEl) {
    const standby = getStandbySlot();
    const standbyEl = getRemoteSlotEl(standby);
    ensureRemoteSlotPlayer(standby, incomingSeg.videoId, incomingSeg.start || 0, true, incomingSeg.useCaptions !== false);
    pendingSwapSlot = standby;
    if (standbyEl) {
      standbyEl.classList.remove('is-active', 'is-incoming', 'in-zoom', 'in-slide-left', 'in-slide-right', 'video-fx-slide-left', 'video-fx-slide-right');
      activeEl.classList.remove('is-incoming', 'in-zoom', 'in-slide-left', 'in-slide-right', 'video-fx-slide-left', 'video-fx-slide-right');
      standbyEl.style.setProperty('--fx-dur', `${dur}s`);
      activeEl.style.setProperty('--fx-dur', `${dur}s`);
      standbyEl.classList.add('is-incoming');
      void standbyEl.offsetWidth;
      void activeEl.offsetWidth;
      if (isSlide) {
        activeEl.classList.add(`video-fx-${effect}`);
        standbyEl.classList.add(`in-${effect}`);
      } else {
        standbyEl.classList.add('in-zoom');
      }
      setTimeout(() => {
        if (pendingSwapSlot === standby) {
          swapRemoteSlot(standby);
        }
      }, dur * 1000 + 80);
    }
    return;
  }

  if ((isSlide || isZoom) && activeEl) {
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
    activeEl.classList.remove('video-fx-zoom', 'video-fx-slide-left', 'video-fx-slide-right');
    activeEl.style.setProperty('--fx-dur', `${dur}s`);
    void incoming.offsetWidth;
    void activeEl.offsetWidth;
    if (isSlide) {
      activeEl.classList.add(`video-fx-${effect}`);
      incoming.classList.add(`in-${effect}`);
    } else {
      incoming.classList.add('in-zoom');
    }
    setTimeout(() => {
      activeEl.classList.remove('video-fx-zoom', 'video-fx-slide-left', 'video-fx-slide-right');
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
  setTimeout(() => {
    overlay.hidden = true;
    overlay.className = 'transition-overlay';
  }, dur * 1000 + 80);
}

function syncFromState(state) {
  pendingState = state;
  if (state.lesson) cachedLesson = state.lesson;
  const lesson = state.lesson || cachedLesson;
  const { currentIndex, currentElapsed, isPlaying, captionsEnabled, blackScreenActive, speedRate, transitionEffect, transitionDuration, transitionToken, transitionIncomingSrc } = state;
  const nextSegForFx = lesson && Array.isArray(lesson.segments) ? lesson.segments[currentIndex + 1] || null : null;
  if (transitionToken) {
    playRemoteTransition(transitionEffect, transitionDuration, transitionToken, transitionIncomingSrc || '', nextSegForFx);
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
    if (imgEl) imgEl.style.objectFit = seg.imageFit || 'contain';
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

  if (pendingSwapSlot && seg.type !== 'transition') {
    swapRemoteSlot(pendingSwapSlot);
  }

  if (currentVideoId !== seg.videoId) {
    currentVideoId = seg.videoId;
    slotVideoId[activeSlot] = seg.videoId;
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
    const nowMs = Date.now();
    if (Math.abs(remoteTime - targetTime) > 0.4 && nowMs - lastSeekAt > 600 && typeof player.seekTo === 'function') {
      lastSeekAt = nowMs;
      player.seekTo(targetTime, true);
    }
  }

  preloadRemoteNextVideo(lesson, currentIndex);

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
