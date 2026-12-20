const APP_VERSION = '1.12.7';

function isMediaSegment(item) {
  return Boolean(item && item.type !== 'pause' && item.type !== 'timer' && item.type !== 'transition');
}

function countMediaSegments(segments) {
  if (!Array.isArray(segments)) return 0;
  return segments.filter(isMediaSegment).length;
}
const VIDEO_SOURCE_SVG = '<svg viewBox="0 0 24 24" width="11" height="11" fill="currentColor"><path d="M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z"/></svg>';
const IMAGE_SOURCE_SVG = '<svg viewBox="0 0 24 24" width="11" height="11" fill="currentColor"><path d="M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z"/></svg>';

function insertSegmentAfterSelection(newItem) {
  if (Number.isInteger(currentIndex) && currentIndex >= 0 && currentIndex < lesson.segments.length) {
    const insertAt = currentIndex + 1;
    lesson.segments.splice(insertAt, 0, newItem);
    return insertAt;
  }
  lesson.segments.push(newItem);
  return lesson.segments.length - 1;
}
let editingTimerIndex = null;

let confirmResolver = null;
let confirmStep = 1;
function showConfirmDialog(message) {
  const dlg = document.getElementById('confirmDialog');
  const msgEl = document.getElementById('confirmDialogMessage');
  const okBtn = document.getElementById('confirmOkBtn');
  if (!dlg || !msgEl || !okBtn) {
    return Promise.resolve(window.confirm(message));
  }
  confirmStep = 1;
  msgEl.textContent = message;
  okBtn.textContent = '삭제';
  if (confirmResolver) {
    confirmResolver(false);
    confirmResolver = null;
  }
  return new Promise((resolve) => {
    confirmResolver = resolve;
    dlg.showModal();
  });
}

function handleConfirmOkClick() {
  resolveConfirmDialog(true);
}

function resolveConfirmDialog(result) {
  const dlg = document.getElementById('confirmDialog');
  if (dlg && dlg.open) dlg.close();
  confirmStep = 1;
  const okBtn = document.getElementById('confirmOkBtn');
  if (okBtn) okBtn.textContent = '삭제';
  if (confirmResolver) {
    const r = confirmResolver;
    confirmResolver = null;
    r(Boolean(result));
  }
}
let editingImageIndex = null;
let pendingImageDataUrl = '';
const TRANSITION_LABELS = {
  fade: '페이드',
  flash: '화이트 플래시',
  'slide-left': '슬라이드 왼쪽',
  'slide-right': '슬라이드 오른쪽',
  zoom: '줌 인'
};
let activeTransitionState = { effect: null, duration: 1, token: null };
let transitionAdvanceTimer = null;
let editingTransitionIndex = null;
const PLAYLIST_VIEW_KEY = 'tube_curator_playlist_view';
let playlistViewMode = localStorage.getItem(PLAYLIST_VIEW_KEY) === 'list' ? 'list' : 'thumb';
const VIEW_THUMB_ICON_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M4 11h5V5H4v6zm0 7h5v-6H4v6zm6 0h5v-6h-5v6zm6 0h5v-6h-5v6zm-6-7h5V5h-5v6zm6-6v6h5V5h-5z"/></svg>';
const VIEW_LIST_ICON_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M3 13h2v-2H3v2zm0 4h2v-2H3v2zm0-8h2V7H3v2zm4 4h14v-2H7v2zm0 4h14v-2H7v2zM7 7v2h14V7H7z"/></svg>';

function updatePlaylistViewUI() {
  const listEl = document.getElementById('segmentList');
  const btn = document.getElementById('togglePlaylistViewBtn');
  if (listEl) {
    listEl.classList.toggle('view-list', playlistViewMode === 'list');
    listEl.classList.toggle('view-thumb', playlistViewMode === 'thumb');
  }
  if (btn) {
    const isThumb = playlistViewMode === 'thumb';
    btn.innerHTML = isThumb ? VIEW_THUMB_ICON_SVG : VIEW_LIST_ICON_SVG;
    btn.title = isThumb ? '보기 전환: 썸네일형 (클릭하여 리스트형)' : '보기 전환: 리스트형 (클릭하여 썸네일형)';
    btn.setAttribute('aria-label', btn.title);
  }
}
const FILE_SCHEMA_VERSION = 2;
const GITHUB_VERSION_URL = 'https://raw.githubusercontent.com/netsci10-web/TubeCutCut/main/version.json';
const STORAGE_KEY = 'tube_curator_files_v2';
const SESSION_ID = `main-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const syncChannel = new BroadcastChannel('tube-curator-sync');

function normalizeSegmentItem(rawSeg, idx = 0) {
  const s = rawSeg && typeof rawSeg === 'object' ? rawSeg : {};
  const rawType = s.type === 'pause' || s.type === 'timer' || s.type === 'transition' || s.type === 'image' ? s.type : 'video';
  if (rawType === 'image') {
    const dur = Math.max(0, Number(s.duration ?? 5) || 0);
    return {
      id: s.id || `seg-${Date.now()}-${idx}`,
      type: 'image',
      imageSrc: typeof s.imageSrc === 'string' ? s.imageSrc : '',
      duration: Math.round(dur),
      title: s.title || s.name || '그림 자료'
    };
  }
  if (rawType === 'transition') {
    const effect = TRANSITION_LABELS[s.effect] ? s.effect : 'fade';
    const dur = Math.max(0.1, Math.min(60, Number(s.duration ?? 1) || 1));
    return {
      id: s.id || `seg-${Date.now()}-${idx}`,
      type: 'transition',
      effect,
      duration: Math.round(dur * 10) / 10,
      title: s.title || s.name || TRANSITION_LABELS[effect]
    };
  }
  if (rawType === 'pause') {
    return {
      id: s.id || `seg-${Date.now()}-${idx}`,
      type: 'pause',
      title: s.title || s.name || '⏸ 수업 일시정지'
    };
  }
  if (rawType === 'timer') {
    const dur = Math.max(1, Number(s.duration ?? s.seconds ?? 5) || 5);
    return {
      id: s.id || `seg-${Date.now()}-${idx}`,
      type: 'timer',
      title: s.title || s.name || '⏱ 대기 타이머',
      duration: Math.round(dur)
    };
  }
  let videoId = typeof s.videoId === 'string' ? s.videoId.trim() : '';
  if (!videoId && typeof s.url === 'string') {
    const m = s.url.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([a-zA-Z0-9_-]{11})/);
    if (m) videoId = m[1];
  }
  const start = Math.max(0, Number(s.start ?? s.startTime ?? 0) || 0);
  const rawEnd = Number(s.end ?? s.endTime ?? start + 60);
  const end = Number.isFinite(rawEnd) && rawEnd > start ? rawEnd : start + 60;
  const useCaptions = typeof s.useCaptions === 'boolean'
    ? s.useCaptions
    : typeof s.captions === 'boolean'
      ? s.captions
      : false;
  const rawThumbTime = s.thumbTime;
  const parsedThumb = rawThumbTime !== null && rawThumbTime !== undefined && rawThumbTime !== ''
    ? Number(rawThumbTime)
    : null;
  const thumbTime = parsedThumb !== null && Number.isFinite(parsedThumb) && parsedThumb >= 0
    ? parsedThumb
    : null;
  const rawThumbDur = Number(s.thumbDuration);
  const thumbDuration = Number.isFinite(rawThumbDur) && rawThumbDur > 0 ? rawThumbDur : null;
  return {
    id: s.id || `seg-${Date.now()}-${idx}`,
    type: 'video',
    videoId,
    title: s.title || s.name || `구간 ${idx + 1}`,
    channel: s.channel || s.author || 'YouTube',
    start,
    end,
    useCaptions,
    loop: Boolean(s.loop),
    thumbTime,
    thumbDuration
  };
}

function normalizeLessonFile(rawFile, fallbackTitle = '새 강의', fallbackGroup = '기본 그룹', idx = 0) {
  const f = rawFile && typeof rawFile === 'object' ? rawFile : {};
  const rawSegments = Array.isArray(f.segments)
    ? f.segments
    : Array.isArray(f.items)
      ? f.items
      : Array.isArray(f.playlist)
        ? f.playlist
        : Array.isArray(f.clips)
          ? f.clips
          : [];
  const rawNote = typeof f.note === 'string'
    ? f.note
    : typeof f.summary === 'string'
      ? f.summary
      : typeof f.studyNote === 'string'
        ? f.studyNote
        : '';
  return {
    id: f.id || `file-${Date.now()}-${idx}`,
    schemaVersion: FILE_SCHEMA_VERSION,
    appVersion: f.appVersion || APP_VERSION,
    group: f.group || fallbackGroup,
    badge: f.badge || '일반',
    title: f.title || f.name || fallbackTitle,
    note: rawNote,
    segments: rawSegments.map((seg, sIdx) => normalizeSegmentItem(seg, sIdx))
  };
}

function migrateImportedPayload(parsed, fallbackTitle, targetGroup) {
  if (Array.isArray(parsed)) {
    if (parsed.length > 0 && parsed[0] && (Array.isArray(parsed[0].segments) || Array.isArray(parsed[0].items))) {
      return parsed.map((f, i) => normalizeLessonFile(f, `${fallbackTitle} ${i + 1}`, targetGroup, i));
    }
    return [normalizeLessonFile({ title: fallbackTitle, badge: '불러온 파일', segments: parsed }, fallbackTitle, targetGroup, 0)];
  }
  if (!parsed || typeof parsed !== 'object') return [];
  const list = Array.isArray(parsed.files)
    ? parsed.files
    : Array.isArray(parsed.lessons)
      ? parsed.lessons
      : null;
  if (list && list.length > 0) {
    return list.map((f, i) => normalizeLessonFile(f, `불러온 파일 ${i + 1}`, targetGroup, i));
  }
  if (Array.isArray(parsed.segments) || Array.isArray(parsed.items) || Array.isArray(parsed.playlist) || Array.isArray(parsed.clips)) {
    return [normalizeLessonFile(parsed, fallbackTitle, targetGroup, 0)];
  }
  return [];
}

function createEmptyLesson(title = '새 강의', badge = '일반', group = '기본 그룹') {
  return normalizeLessonFile({
    id: `file-${Date.now()}`,
    group,
    badge,
    title,
    note: '',
    segments: []
  }, title, group, 0);
}

let fileStore = loadFileStore();
let lesson = getActiveFile();
let currentIndex = 0;
let editingFileId = null;
let editingSegmentIndex = null;
let fileEditMode = false;
let draggedFileId = null;
let draggedGroupName = null;
let playlistEditMode = false;
let draggedSegIdx = null;
let previewPlayer = null;
let previewPlayerReady = false;
let previewClockTimer = null;
let previewDuration = 120;
let playerCaptionsState = true;
let activeSlot = 'A';
let players = { A: null, B: null };
let slotReady = { A: false, B: false };
let slotVideoId = { A: null, B: null };
let pendingSwapSlot = null;
let player = null;
let playerReady = false;
let monitorTimer = null;
let waitTimerInterval = null;
let waitTimerElapsed = 0;
let advancingLock = false;
let captionsEnabled = true;
let blackScreenActive = false;
const SPEED_OPTIONS = [1, 1.25, 1.5, 2, 0.75];
let speedIndex = 0;
const QUALITY_OPTIONS = [
  { key: 'default', label: '자동' },
  { key: 'hd1080', label: '1080p' },
  { key: 'hd720', label: '720p' },
  { key: 'large', label: '480p' },
  { key: 'medium', label: '360p' }
];
let qualityIndex = 0;

function loadFileStore() {
  try {
    localStorage.removeItem('tube_curator_files_v1');
    localStorage.removeItem('tube_curator_lesson_v1');
    localStorage.removeItem('tube_curator_lesson_v2');
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.files) && parsed.files.length > 0) {
        if (!Array.isArray(parsed.groups) || parsed.groups.length === 0) {
          parsed.groups = ['기본 그룹'];
        }
        parsed.files = parsed.files.map((f, i) =>
          normalizeLessonFile(f, `강의 ${i + 1}`, f?.group || parsed.groups[0], i)
        );
        return parsed;
      }
    }
  } catch (e) {
    console.warn('Failed to load file store:', e);
  }
  const initialFile = createEmptyLesson('새 강의', '일반', '기본 그룹');
  return {
    activeFileId: initialFile.id,
    groups: ['기본 그룹'],
    files: [initialFile]
  };
}

function getActiveFile() {
  const found = fileStore.files.find((f) => f.id === fileStore.activeFileId);
  return found || fileStore.files[0];
}

let lessonSyncSeq = 1;
let lastBroadcastLessonSeq = -1;

function saveLesson() {
  lessonSyncSeq += 1;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(fileStore));
}

function selectFile(fileId, switchTabToPlaylist = false) {
  const found = fileStore.files.find((f) => f.id === fileId);
  if (!found) return;
  fileStore.activeFileId = found.id;
  lesson = found;
  currentIndex = 0;
  saveLesson();
  if (lesson.segments.length > 0) {
    playSegment(0, switchTabToPlaylist);
  } else {
    renderUI();
    broadcastState();
  }
  if (switchTabToPlaylist) {
    activateTab('playlist');
  }
}

function activateTab(tabName) {
  document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tabName));
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${tabName}`));
}

function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }
  return `${m}:${String(r).padStart(2, '0')}`;
}

function parseTimeInput(val) {
  const trimmed = String(val).trim();
  if (/^\d+$/.test(trimmed)) return Number(trimmed);
  const parts = trimmed.split(':').map(Number);
  if (parts.some(Number.isNaN)) return null;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return null;
}

function extractVideoId(input) {
  const s = String(input).trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(s)) return s;
  try {
    const u = new URL(s);
    if (u.hostname.includes('youtu.be')) {
      return u.pathname.replace('/', '').slice(0, 11);
    }
    if (u.searchParams.get('v')) {
      return u.searchParams.get('v').slice(0, 11);
    }
    const shortsMatch = u.pathname.match(/\/shorts\/([a-zA-Z0-9_-]{11})/);
    if (shortsMatch) return shortsMatch[1];
  } catch (e) {
    return null;
  }
  return null;
}

function getSlotEl(slot) {
  return document.getElementById(slot === 'B' ? 'ytSlotB' : 'ytSlotA');
}

function getStandbySlot() {
  return activeSlot === 'A' ? 'B' : 'A';
}

function ensureSlotPlayer(slot, videoId, startSeconds, autoplay = false, captions = captionsEnabled) {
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
      player = existing;
      playerReady = true;
      applyCaptionsModule();
      applyPlaybackSettings();
      startMonitor();
    }
    return;
  }
  if (existing && typeof existing.destroy === 'function') {
    existing.destroy();
    players[slot] = null;
  }
  slotReady[slot] = false;
  slotVideoId[slot] = videoId;
  const elemId = slot === 'B' ? 'ytPlayerB' : 'ytPlayerA';
  const instance = new YT.Player(elemId, {
    videoId,
    playerVars: {
      autoplay: autoplay ? 1 : 0,
      controls: 0,
      disablekb: 1,
      fs: 0,
      iv_load_policy: 3,
      rel: 0,
      modestbranding: 1,
      cc_load_policy: captions ? 1 : 0,
      cc_lang_pref: 'ko',
      start: startSec
    },
    events: {
      onReady: () => {
        slotReady[slot] = true;
        if (slot === activeSlot) {
          player = players[slot];
          playerReady = true;
          playerCaptionsState = captionsEnabled;
          applyCaptionsModule();
          applyPlaybackSettings();
          startMonitor();
        }
      },
      onStateChange: (event) => {
        if (slot !== activeSlot) return;
        updatePlayPauseButton(event.data === YT.PlayerState.PLAYING);
        if (event.data === YT.PlayerState.PLAYING) {
          applyCaptionsModule();
          applyPlaybackSettings();
        }
        broadcastState();
        if (event.data === YT.PlayerState.ENDED) {
          handleSegmentEnd();
        }
      }
    }
  });
  players[slot] = instance;
  if (slot === activeSlot) {
    player = instance;
    playerReady = false;
    playerCaptionsState = captionsEnabled;
  }
}

function createPlayer(startSeconds, autoplay = false) {
  const seg = lesson.segments[currentIndex];
  if (!seg || !seg.videoId) return;
  playerCaptionsState = captionsEnabled;
  ensureSlotPlayer(activeSlot, seg.videoId, startSeconds, autoplay, captionsEnabled);
}

function swapActiveSlot(nextSlot) {
  if (!nextSlot || nextSlot === activeSlot) return;
  const oldSlot = activeSlot;
  const oldEl = getSlotEl(oldSlot);
  const newEl = getSlotEl(nextSlot);
  if (players[oldSlot] && slotReady[oldSlot] && typeof players[oldSlot].pauseVideo === 'function') {
    try { players[oldSlot].pauseVideo(); } catch (e) {}
  }
  activeSlot = nextSlot;
  player = players[nextSlot];
  playerReady = slotReady[nextSlot];
  if (oldEl) {
    oldEl.classList.remove('is-active', 'is-incoming', 'in-zoom', 'in-slide-left', 'in-slide-right', 'video-fx-slide-left', 'video-fx-slide-right');
  }
  if (newEl) {
    newEl.classList.remove('is-incoming', 'in-zoom', 'in-slide-left', 'in-slide-right', 'video-fx-slide-left', 'video-fx-slide-right');
    newEl.classList.add('is-active');
  }
  pendingSwapSlot = null;
}

function preloadNextVideo() {
  for (let i = currentIndex + 1; i < lesson.segments.length; i += 1) {
    const s = lesson.segments[i];
    if (s && s.type !== 'pause' && s.type !== 'timer' && s.type !== 'transition' && s.type !== 'image' && s.videoId) {
      const standby = getStandbySlot();
      ensureSlotPlayer(standby, s.videoId, s.start || 0, false, s.useCaptions !== false);
      break;
    }
  }
}

window.onYouTubeIframeAPIReady = function () {
  if (player) return;
  const seg = lesson.segments[currentIndex];
  if (seg && seg.type !== 'pause' && seg.type !== 'timer' && seg.videoId) {
    createPlayer(seg.start || 0, false);
  }
};
if (typeof YT !== 'undefined' && typeof YT.Player === 'function') {
  window.onYouTubeIframeAPIReady();
}

function stopWaitTimer() {
  if (waitTimerInterval) {
    clearInterval(waitTimerInterval);
    waitTimerInterval = null;
  }
}

function getItemDuration(item) {
  if (!item) return 0;
  if (item.type === 'pause') return 0;
  if (item.type === 'timer') return Math.max(1, Number(item.duration) || 5);
  if (item.type === 'transition') return Math.max(0.1, Math.min(60, Number(item.duration) || 1));
  if (item.type === 'image') return Math.max(0, Number(item.duration) || 0);
  return Math.max(1, item.end - item.start);
}

function renderSegmentedTrack() {
  const track = document.getElementById('segmentedProgressTrack');
  if (!track) return;
  track.innerHTML = '';

  lesson.segments.forEach((item, idx) => {
    if (item.autoPlay === false) return;
    const isBreak = item.type === 'pause' || item.type === 'timer' || item.type === 'transition';
    const dur = item.type === 'pause' ? 12 : getItemDuration(item);
    const segEl = document.createElement('div');
    segEl.className = 'seg-track-item';
    segEl.dataset.segIdx = String(idx);
    if (item.type === 'pause') segEl.classList.add('is-pause');
    if (item.type === 'timer') segEl.classList.add('is-timer');
    if (item.type === 'transition') segEl.classList.add('is-transition');
    if (idx < currentIndex) segEl.classList.add('done');
    if (idx === currentIndex) segEl.classList.add('active');
    segEl.style.flex = String(dur);
    segEl.title = item.type === 'pause'
      ? `${item.title} (일시정지)`
      : item.type === 'timer'
        ? `${item.title} (${formatTime(dur)} 대기)`
        : `${item.title} (${formatTime(dur)})`;

    const fillEl = document.createElement('div');
    fillEl.className = 'seg-track-fill';
    fillEl.style.width = idx < currentIndex ? '100%' : '0%';
    segEl.appendChild(fillEl);

    segEl.addEventListener('click', (e) => {
      if (isBreak) {
        playSegment(idx, true);
        return;
      }
      const rect = segEl.getBoundingClientRect();
      const ratio = rect.width > 0 ? Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)) : 0;
      const targetTime = Math.floor(item.start + ratio * (item.end - item.start));
      playSegmentAt(idx, targetTime, true);
    });
    track.appendChild(segEl);
  });
}

let latestElapsed = 0;

function broadcastState(forceFullLesson = false) {
  const isPlaying = playerReady && player && typeof player.getPlayerState === 'function'
    ? player.getPlayerState() === YT.PlayerState.PLAYING
    : false;
  const curSeg = lesson.segments[currentIndex];
  const effectiveElapsed = curSeg && curSeg.type === 'timer' ? waitTimerElapsed : latestElapsed;
  const shouldSendLesson = forceFullLesson || lastBroadcastLessonSeq !== lessonSyncSeq;
  if (shouldSendLesson) lastBroadcastLessonSeq = lessonSyncSeq;
  syncChannel.postMessage({
    kind: 'STATE_UPDATE',
    hostId: SESSION_ID,
    lesson: shouldSendLesson ? lesson : null,
    lessonSeq: lessonSyncSeq,
    currentIndex,
    currentElapsed: effectiveElapsed,
    isPlaying,
    captionsEnabled,
    blackScreenActive,
    speedRate: SPEED_OPTIONS[speedIndex],
    qualityLabel: QUALITY_OPTIONS[qualityIndex].label,
    transitionEffect: activeTransitionState.effect,
    transitionDuration: activeTransitionState.duration,
    transitionToken: activeTransitionState.token,
    transitionIncomingSrc: activeTransitionState.incomingSrc || ''
  });
}

let remoteWindowRef = null;
let remoteOpenState = false;
let lastRemoteHeartbeat = 0;

function updateRemoteBtnUI(isOpen) {
  remoteOpenState = isOpen;
  const btn = document.getElementById('openRemoteBtn');
  if (!btn) return;
  btn.title = isOpen ? '세컨 화면 닫기' : '세컨 화면 열기 (보조 모니터)';
  btn.setAttribute('aria-label', btn.title);
  btn.className = isOpen
    ? 'btn btn-primary btn-sm btn-order-icon'
    : 'btn btn-secondary btn-sm btn-order-icon';
}

syncChannel.onmessage = (event) => {
  const msg = event.data;
  if (!msg) return;
  if (msg.kind === 'REMOTE_OPENED') {
    lastRemoteHeartbeat = Date.now();
    updateRemoteBtnUI(true);
    return;
  }
  if (msg.kind === 'REMOTE_HEARTBEAT') {
    lastRemoteHeartbeat = Date.now();
    if (!remoteOpenState) updateRemoteBtnUI(true);
    return;
  }
  if (msg.kind === 'REMOTE_CLOSED') {
    remoteWindowRef = null;
    updateRemoteBtnUI(false);
    return;
  }
  if (msg.kind === 'REQUEST_STATE') {
    updateRemoteBtnUI(true);
    broadcastState(true);
    return;
  }
  if (msg.kind === 'COMMAND') {
    switch (msg.type) {
      case 'PREV':
        if (currentIndex > 0) playSegment(currentIndex - 1, true);
        break;
      case 'NEXT':
        if (currentIndex < lesson.segments.length - 1) playSegment(currentIndex + 1, true);
        break;
      case 'REPLAY':
        playSegment(currentIndex, true);
        break;
      case 'PLAY_PAUSE':
        handlePlayPauseClick();
        break;
      case 'TOGGLE_CAPTIONS':
        toggleCaptions();
        break;
      case 'CYCLE_SPEED':
        speedIndex = (speedIndex + 1) % SPEED_OPTIONS.length;
        applyPlaybackSettings();
        break;
      case 'CYCLE_QUALITY':
        qualityIndex = (qualityIndex + 1) % QUALITY_OPTIONS.length;
        applyPlaybackSettings();
        break;
      case 'SELECT_SEGMENT':
        playSegment(msg.index, true);
        break;
      case 'SEEK_AT':
        playSegmentAt(msg.index, msg.targetTime, true);
        break;
    }
    broadcastState();
  }
};

function updateProgressDisplay(currentElapsed) {
  const safeElapsed = Number.isFinite(Number(currentElapsed)) ? Number(currentElapsed) : 0;
  const seg = lesson.segments[currentIndex];
  const segTotal = seg ? Math.max(1, getItemDuration(seg)) : 1;
  const clampedElapsed = seg && seg.type === 'pause' ? 0 : Math.min(segTotal, Math.max(0, safeElapsed));
  const segPct = seg && seg.type === 'pause'
    ? 100
    : Math.min(100, Math.max(0, (clampedElapsed / segTotal) * 100));
  latestElapsed = clampedElapsed;

  let totalDuration = 0;
  let completedBefore = 0;
  lesson.segments.forEach((item, idx) => {
    if (item.autoPlay === false) return;
    const dur = getItemDuration(item);
    totalDuration += dur;
    if (idx < currentIndex) completedBefore += dur;
  });

  const curIsSkipped = seg && seg.autoPlay === false;
  const totalElapsed = completedBefore + (curIsSkipped ? 0 : clampedElapsed);
  const totalPct = totalDuration > 0 ? Math.min(100, Math.max(0, (totalElapsed / totalDuration) * 100)) : 0;

  const track = document.getElementById('segmentedProgressTrack');
  if (track) {
    const items = track.querySelectorAll('.seg-track-item');
    items.forEach((el) => {
      const segIdx = Number(el.dataset.segIdx);
      const fill = el.querySelector('.seg-track-fill');
      if (!fill) return;
      if (segIdx < currentIndex) {
        fill.style.width = '100%';
      } else if (segIdx === currentIndex) {
        fill.style.width = `${segPct}%`;
      } else {
        fill.style.width = '0%';
      }
    });
  }

  const mediaTotal = countMediaSegments(lesson.segments);
  const mediaIndex = lesson.segments.slice(0, currentIndex + 1).filter(isMediaSegment).length;
  document.getElementById('totalClock').textContent =
    mediaTotal > 0
      ? `${formatTime(totalElapsed)} / ${formatTime(totalDuration)} (${Math.round(totalPct)}%) · ${mediaIndex}/${mediaTotal}구간`
      : '0:00 / 0:00 (0%) · 0/0구간';
  broadcastState();
}

let isMuted = false;

const UNMUTED_SVG = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/></svg>';
const MUTED_SVG = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"/></svg>';

function updateMuteButtonUI() {
  const btn = document.getElementById('toggleMuteBtn');
  if (!btn) return;
  btn.innerHTML = isMuted ? MUTED_SVG : UNMUTED_SVG;
  btn.classList.toggle('is-active', isMuted);
  btn.title = isMuted ? '음소거 해제' : '음소거';
  btn.setAttribute('aria-label', btn.title);
}

function toggleMute() {
  isMuted = !isMuted;
  updateMuteButtonUI();
  if (playerReady && player) {
    try {
      if (isMuted && typeof player.mute === 'function') player.mute();
      else if (!isMuted && typeof player.unMute === 'function') player.unMute();
    } catch (e) {}
  }
}

function applyPlaybackSettings() {
  const rate = SPEED_OPTIONS[speedIndex];
  const quality = QUALITY_OPTIONS[qualityIndex];

  const speedLabel = document.getElementById('speedLabel');
  if (speedLabel) speedLabel.textContent = `${rate}x`;

  const qualityLabel = document.getElementById('qualityLabel');
  if (qualityLabel) qualityLabel.textContent = quality.label;

  if (!playerReady || !player) return;
  try {
    if (typeof player.setPlaybackRate === 'function') {
      player.setPlaybackRate(rate);
    }
    if (typeof player.setPlaybackQuality === 'function' && quality.key !== 'default') {
      player.setPlaybackQuality(quality.key);
    }
    if (isMuted && typeof player.mute === 'function') {
      player.mute();
    } else if (!isMuted && typeof player.unMute === 'function') {
      player.unMute();
    }
  } catch (e) {
    console.warn('Playback settings error:', e);
  }
}

function updateCaptionsButtonUI() {
  const btn = document.getElementById('toggleCaptionsBtn');
  if (!btn) return;
  btn.classList.toggle('is-active', captionsEnabled);
  btn.title = captionsEnabled ? '자막: 켜짐 (클릭하여 끄기)' : '자막: 꺼짐 (클릭하여 켜기)';
  btn.setAttribute('aria-label', btn.title);
}

function applyCaptionsModule() {
  updateCaptionsButtonUI();
  if (!playerReady || !player) return;
  try {
    if (captionsEnabled) {
      if (typeof player.loadModule === 'function') player.loadModule('captions');
      if (typeof player.setOption === 'function') {
        const tracks = typeof player.getOption === 'function' ? player.getOption('captions', 'tracklist') : null;
        if (Array.isArray(tracks) && tracks.length > 0) {
          const koTrack = tracks.find((t) => t.languageCode === 'ko') || tracks[0];
          player.setOption('captions', 'track', { languageCode: koTrack.languageCode });
        }
      }
    } else {
      if (typeof player.setOption === 'function') player.setOption('captions', 'track', {});
      if (typeof player.unloadModule === 'function') player.unloadModule('captions');
    }
  } catch (e) {
    console.warn('Captions toggle error:', e);
  }
}

function setCaptionsEnabled(enabled) {
  captionsEnabled = Boolean(enabled);
  const seg = lesson.segments[currentIndex];
  if (seg) {
    seg.useCaptions = captionsEnabled;
    saveLesson();
  }
  updateCaptionsButtonUI();
  renderSegmentListOnly();
  if (!playerReady || !player) {
    broadcastState();
    return;
  }
  const currentTime = typeof player.getCurrentTime === 'function' ? player.getCurrentTime() : (seg ? seg.start : 0);
  const wasPlaying = typeof player.getPlayerState === 'function' && player.getPlayerState() === YT.PlayerState.PLAYING;
  createPlayer(currentTime, wasPlaying);
  broadcastState();
}

function toggleCaptions() {
  setCaptionsEnabled(!captionsEnabled);
}

const PLAY_ICON_SVG = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
const PLAY_SM_ICON_SVG = '<svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
const PAUSE_ICON_SVG = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>';

function updatePlayPauseButton(isPlaying) {
  const btn = document.getElementById('playPauseBtn');
  if (!btn) return;
  btn.innerHTML = isPlaying ? PAUSE_ICON_SVG : PLAY_ICON_SVG;
  btn.title = isPlaying ? '일시정지' : '재생';
  btn.setAttribute('aria-label', btn.title);
}

function startMonitor() {
  if (monitorTimer) clearInterval(monitorTimer);
  monitorTimer = setInterval(() => {
    if (!playerReady || !player || typeof player.getCurrentTime !== 'function') return;
    const seg = lesson.segments[currentIndex];
    if (!seg || seg.type === 'pause' || seg.type === 'timer' || seg.type === 'transition' || seg.type === 'image') return;

    const now = player.getCurrentTime();
    const elapsed = Math.max(0, now - seg.start);
    updateProgressDisplay(elapsed);

    const state = player.getPlayerState();
    updatePlayPauseButton(state === YT.PlayerState.PLAYING);
    if (state === YT.PlayerState.PLAYING && now >= seg.end && !advancingLock) {
      advancingLock = true;
      handleSegmentEnd();
      setTimeout(() => {
        advancingLock = false;
      }, 1200);
    }
  }, 200);
}

const LOOP_ICON_SVG = '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z"/></svg>';

function findNextAutoPlayIndex(fromIdx) {
  for (let i = fromIdx + 1; i < lesson.segments.length; i += 1) {
    const s = lesson.segments[i];
    if (!s) continue;
    if (s.autoPlay === false) continue;
    return i;
  }
  return -1;
}

function handleSegmentEnd() {
  const currentSeg = lesson.segments[currentIndex];
  if (currentSeg && currentSeg.loop && currentSeg.type !== 'pause' && currentSeg.type !== 'timer') {
    playSegment(currentIndex, true);
    return;
  }
  const autoAdvance = document.getElementById('autoAdvanceToggle').checked;
  const nextAutoIdx = autoAdvance ? findNextAutoPlayIndex(currentIndex) : -1;
  if (autoAdvance && nextAutoIdx !== -1) {
    playSegment(nextAutoIdx, true);
  } else if (player && typeof player.pauseVideo === 'function') {
    player.pauseVideo();
  }
}

function handlePlayPauseClick() {
  const seg = lesson.segments[currentIndex];
  updateImageOverlay(seg);
  updateVideoStatusBadge(seg);
  if (seg && seg.type === 'image') {
    document.getElementById('currentChannel').textContent = '🖼 그림 자료';
    document.getElementById('currentSegmentTitle').textContent = seg.title;
    const dur = getItemDuration(seg);
    document.getElementById('currentTimeRange').textContent = dur > 0 ? `표시 시간: ${formatTime(dur)}` : '다음 구간 버튼을 눌러 진행';
  } else if (seg && seg.type === 'pause') {
    if (currentIndex < lesson.segments.length - 1) {
      playSegment(currentIndex + 1, true);
    }
    return;
  }
  if (seg && seg.type === 'timer') {
    if (waitTimerInterval) {
      stopWaitTimer();
      updatePlayPauseButton(false);
      broadcastState();
    } else {
      startTimerCountdown(seg);
    }
    return;
  }
  if (!playerReady || !player || typeof player.getPlayerState !== 'function') return;
  if (player.getPlayerState() === YT.PlayerState.PLAYING) {
    player.pauseVideo();
  } else {
    player.playVideo();
  }
}

function startTimerCountdown(seg) {
  stopWaitTimer();
  const dur = getItemDuration(seg);
  updateVideoStatusBadge(seg, dur - waitTimerElapsed);
  updatePlayPauseButton(true);
  broadcastState();
  waitTimerInterval = setInterval(() => {
    waitTimerElapsed += 1;
    const remaining = Math.max(0, dur - waitTimerElapsed);
    document.getElementById('currentTimeRange').textContent = `남은 대기: ${formatTime(remaining)}`;
    updateVideoStatusBadge(seg, remaining);
    updateProgressDisplay(waitTimerElapsed);
    broadcastState();
    if (waitTimerElapsed >= dur) {
      stopWaitTimer();
      handleSegmentEnd();
    }
  }, 1000);
}

function playSegment(index, autoplay = true) {
  const seg = lesson.segments[index];
  if (!seg) return;
  playSegmentAt(index, seg.start || 0, autoplay);
}

function getPreviewSrcForSegment(seg) {
  if (!seg) return '';
  if (seg.type === 'image' && seg.imageSrc) return seg.imageSrc;
  if (seg.videoId) return getSegmentThumbnailUrl(seg.videoId, seg.thumbTime, seg.thumbDuration, seg.thumbDataUrl, seg.thumbStill);
  return '';
}

function playTransitionEffect(effect, duration, incomingSeg = null) {
  const dur = Math.max(0.1, Math.min(60, Number(duration) || 1));
  const token = `fx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const incomingSrc = getPreviewSrcForSegment(incomingSeg);
  activeTransitionState = { effect: effect || 'fade', duration: dur, token, incomingSrc };
  const isSlide = effect === 'slide-left' || effect === 'slide-right';
  const isZoom = effect === 'zoom';
  const activeEl = getSlotEl(activeSlot);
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
    const standbyEl = getSlotEl(standby);
    ensureSlotPlayer(standby, incomingSeg.videoId, incomingSeg.start || 0, true, incomingSeg.useCaptions !== false);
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
    }
    return dur;
  }

  if ((isSlide || isZoom) && activeEl) {
    const incoming = document.getElementById('slideIncomingPanel');
    const incomingImg = document.getElementById('slideIncomingImg');
    if (incoming && incomingImg) {
      if (incomingSrc) incomingImg.src = incomingSrc;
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
    }
    return dur;
  }

  const overlay = document.getElementById('transitionOverlay');
  if (overlay) {
    overlay.className = 'transition-overlay';
    overlay.style.setProperty('--fx-dur', `${dur}s`);
    overlay.hidden = false;
    void overlay.offsetWidth;
    overlay.classList.add(`fx-${effect || 'fade'}`);
  }
  setTimeout(() => {
    if (overlay) {
      overlay.hidden = true;
      overlay.className = 'transition-overlay';
    }
  }, dur * 1000 + 80);
  return dur;
}

function updateImageOverlay(seg) {
  const overlay = document.getElementById('imageOverlay');
  const img = document.getElementById('imageOverlayImg');
  if (!overlay || !img) return;
  if (seg && seg.type === 'image' && seg.imageSrc) {
    if (img.src !== seg.imageSrc) img.src = seg.imageSrc;
    img.style.objectFit = seg.imageFit || 'contain';
    overlay.hidden = false;
  } else {
    overlay.hidden = true;
  }
}

function playSegmentAt(index, targetTime, autoplay = true) {
  if (index < 0 || index >= lesson.segments.length) return;
  stopWaitTimer();
  if (transitionAdvanceTimer) {
    clearTimeout(transitionAdvanceTimer);
    transitionAdvanceTimer = null;
  }
  currentIndex = index;
  const seg = lesson.segments[index];

  if (seg.type === 'image') {
    if (playerReady && player && typeof player.pauseVideo === 'function') {
      player.pauseVideo();
    }
    waitTimerElapsed = 0;
    updateImageOverlay(seg);
    renderUI();
    updateProgressDisplay(0);
    broadcastState();
    preloadNextVideo();
    const dur = getItemDuration(seg);
    if (dur > 0 && autoplay) {
      startTimerCountdown(seg);
    } else {
      updatePlayPauseButton(false);
    }
    return;
  }

  if (seg.type === 'transition') {
    if (playerReady && player && typeof player.pauseVideo === 'function') {
      player.pauseVideo();
    }
    const nextSeg = lesson.segments[currentIndex + 1] || null;
    const isFullDur = seg.effect === 'slide-left' || seg.effect === 'slide-right' || seg.effect === 'zoom';
    const dur = playTransitionEffect(seg.effect || 'fade', seg.duration || 1, nextSeg);
    renderUI();
    updateProgressDisplay(0);
    broadcastState();
    if (autoplay && currentIndex < lesson.segments.length - 1) {
      const nextIdx = currentIndex + 1;
      const delayMs = isFullDur ? Math.round(dur * 1000) : Math.round(dur * 500);
      transitionAdvanceTimer = setTimeout(() => {
        transitionAdvanceTimer = null;
        if (pendingSwapSlot) {
          swapActiveSlot(pendingSwapSlot);
          currentIndex = nextIdx;
          const nSeg = lesson.segments[nextIdx];
          if (nSeg) {
            captionsEnabled = nSeg.useCaptions !== false;
            playerCaptionsState = captionsEnabled;
            updateCaptionsButtonUI();
          }
          renderUI();
          updateProgressDisplay(0);
          applyCaptionsModule();
          applyPlaybackSettings();
          startMonitor();
          if (player && typeof player.playVideo === 'function') player.playVideo();
          broadcastState();
          preloadNextVideo();
          return;
        }
        playSegment(nextIdx, true);
      }, delayMs);
    }
    return;
  }

  if (seg.type === 'pause' || seg.type === 'timer') {
    if (playerReady && player && typeof player.pauseVideo === 'function') {
      player.pauseVideo();
    }
    waitTimerElapsed = 0;
    renderUI();
    updateProgressDisplay(0);
    broadcastState();
    preloadNextVideo();

    if (seg.type === 'timer' && autoplay) {
      startTimerCountdown(seg);
    } else {
      updatePlayPauseButton(false);
    }
    return;
  }

  const clampedTime = Math.min(Math.max(seg.start, targetTime), Math.max(seg.start, seg.end - 1));
  captionsEnabled = seg.useCaptions !== false;
  updateCaptionsButtonUI();

  renderUI();
  updateProgressDisplay(clampedTime - seg.start);

  if (pendingSwapSlot) {
    swapActiveSlot(pendingSwapSlot);
  }

  if (playerReady && player) {
    const currentUrl = typeof player.getVideoUrl === 'function' ? player.getVideoUrl() : '';
    const sameVideo = slotVideoId[activeSlot] === seg.videoId || currentUrl.includes(seg.videoId);
    const captionsChanged = playerCaptionsState !== captionsEnabled;
    playerCaptionsState = captionsEnabled;
    slotVideoId[activeSlot] = seg.videoId;

    if (sameVideo && typeof player.seekTo === 'function') {
      player.seekTo(clampedTime, true);
      if (captionsChanged) applyCaptionsModule();
      if (autoplay) player.playVideo();
    } else if (autoplay && typeof player.loadVideoById === 'function') {
      player.loadVideoById({ videoId: seg.videoId, startSeconds: Math.floor(clampedTime) });
      applyCaptionsModule();
      applyPlaybackSettings();
    } else if (!autoplay && typeof player.cueVideoById === 'function') {
      player.cueVideoById({ videoId: seg.videoId, startSeconds: Math.floor(clampedTime) });
      applyCaptionsModule();
      applyPlaybackSettings();
    } else {
      createPlayer(clampedTime, autoplay);
    }
  } else {
    createPlayer(clampedTime, autoplay);
  }
  preloadNextVideo();
}

function reorderGroup(fromName, toName) {
  if (!fromName || !toName || fromName === toName) return;
  const fromIdx = fileStore.groups.indexOf(fromName);
  const toIdx = fileStore.groups.indexOf(toName);
  if (fromIdx === -1 || toIdx === -1) return;
  const [moved] = fileStore.groups.splice(fromIdx, 1);
  fileStore.groups.splice(toIdx, 0, moved);
  saveLesson();
  renderFileList();
}

function renameGroup(oldName) {
  const next = prompt('새 그룹 이름을 입력하세요:', oldName);
  if (!next || !next.trim()) return;
  const trimmed = next.trim();
  if (trimmed === oldName) return;
  if (fileStore.groups.includes(trimmed)) {
    alert('이미 존재하는 그룹 이름입니다.');
    return;
  }
  const idx = fileStore.groups.indexOf(oldName);
  if (idx !== -1) fileStore.groups[idx] = trimmed;
  fileStore.files.forEach((f) => {
    if (f.group === oldName) f.group = trimmed;
  });
  saveLesson();
  renderUI();
}

function moveFileToGroup(fileId, targetGroup, targetFileId = null) {
  const idx = fileStore.files.findIndex((f) => f.id === fileId);
  if (idx === -1) return;
  const [moved] = fileStore.files.splice(idx, 1);
  moved.group = targetGroup;

  if (targetFileId && targetFileId !== fileId) {
    const targetIdx = fileStore.files.findIndex((f) => f.id === targetFileId);
    if (targetIdx !== -1) {
      fileStore.files.splice(targetIdx, 0, moved);
    } else {
      fileStore.files.push(moved);
    }
  } else {
    fileStore.files.push(moved);
  }
  saveLesson();
  renderFileList();
}

const EDIT_ICON_SVG = '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>';

function renderFileList() {
  const fileCountEl = document.getElementById('fileCount');
  if (fileCountEl) fileCountEl.textContent = fileStore.files.length;

  const container = document.getElementById('fileGroupContainer');
  if (!container) return;
  container.classList.toggle('file-edit-mode', fileEditMode);
  container.innerHTML = '';

  const editToggleBtn = document.getElementById('toggleFileEditModeBtn');
  if (editToggleBtn) {
    editToggleBtn.title = fileEditMode ? '순서 편집 완료' : '순서 편집';
    editToggleBtn.setAttribute('aria-label', editToggleBtn.title);
    editToggleBtn.className = fileEditMode
      ? 'btn btn-secondary btn-sm btn-order-icon btn-spaced is-order-active'
      : 'btn btn-secondary btn-sm btn-order-icon btn-spaced';
  }

  // Ensure every file's group exists in fileStore.groups
  fileStore.files.forEach((f) => {
    if (!f.group) f.group = fileStore.groups[0] || '기본 그룹';
    if (!fileStore.groups.includes(f.group)) {
      fileStore.groups.push(f.group);
    }
  });

  fileStore.groups.forEach((groupName) => {
    const groupFiles = fileStore.files.filter((f) => (f.group || '미분류') === groupName);
    const groupBox = document.createElement('div');
    groupBox.className = 'file-group-box';
    groupBox.dataset.group = groupName;

    const header = document.createElement('div');
    header.className = 'file-group-header';
    header.draggable = fileEditMode;
    header.innerHTML = `
      <div class="file-group-title-wrap">
        <span class="drag-handle" title="드래그하여 그룹 순서 변경">⋮⋮</span>
        <span>📁 ${escapeHtml(groupName)} (${groupFiles.length})</span>
      </div>
      ${fileEditMode ? `
        <div class="file-actions">
          <button class="btn-item-edit btn-rename-group" title="그룹 이름 변경" aria-label="그룹 이름 변경">${EDIT_ICON_SVG}</button>
          ${fileStore.groups.length > 1 ? '<button class="btn-delete btn-del-group" title="그룹 삭제" aria-label="그룹 삭제">✕</button>' : ''}
        </div>
      ` : ''}
    `;

    header.addEventListener('dragstart', (e) => {
      if (!fileEditMode) {
        e.preventDefault();
        return;
      }
      e.stopPropagation();
      draggedGroupName = groupName;
      draggedFileId = null;
      if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
    });
    header.addEventListener('dragend', () => {
      draggedGroupName = null;
      document.querySelectorAll('.file-group-box.group-drag-over').forEach((el) => el.classList.remove('group-drag-over'));
    });

    const renameGroupBtn = header.querySelector('.btn-rename-group');
    if (renameGroupBtn) {
      renameGroupBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        renameGroup(groupName);
      });
    }

    const delGroupBtn = header.querySelector('.btn-del-group');
    if (delGroupBtn) {
      delGroupBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        if (!(await showConfirmDialog(`"${groupName}" 그룹을 삭제할까요?\n(소속 파일은 다른 그룹으로 이동됩니다.)`))) return;
        const fallbackGroup = fileStore.groups.find((g) => g !== groupName) || '기본 그룹';
        fileStore.files.forEach((f) => {
          if (f.group === groupName) f.group = fallbackGroup;
        });
        fileStore.groups = fileStore.groups.filter((g) => g !== groupName);
        saveLesson();
        renderFileList();
      });
    }
    groupBox.appendChild(header);

    groupBox.addEventListener('dragover', (e) => {
      if (!fileEditMode) return;
      if (draggedGroupName && draggedGroupName !== groupName) {
        e.preventDefault();
        groupBox.classList.add('group-drag-over');
        return;
      }
      if (draggedFileId) {
        e.preventDefault();
        groupBox.classList.add('drag-over');
      }
    });
    groupBox.addEventListener('dragleave', () => {
      groupBox.classList.remove('drag-over');
      groupBox.classList.remove('group-drag-over');
    });
    groupBox.addEventListener('drop', (e) => {
      if (!fileEditMode) return;
      e.preventDefault();
      groupBox.classList.remove('drag-over');
      groupBox.classList.remove('group-drag-over');
      if (draggedGroupName) {
        reorderGroup(draggedGroupName, groupName);
        draggedGroupName = null;
        return;
      }
      if (draggedFileId) {
        const targetLi = e.target.closest('li.segment-item');
        const targetFileId = targetLi ? targetLi.dataset.fileId : null;
        moveFileToGroup(draggedFileId, groupName, targetFileId);
        draggedFileId = null;
      }
    });

    if (groupFiles.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'file-group-empty';
      empty.textContent = fileEditMode ? '여기로 파일을 드래그해 놓으세요' : '파일이 없습니다';
      groupBox.appendChild(empty);
    } else {
      const ul = document.createElement('ul');
      ul.className = 'segment-list';
      groupFiles.forEach((file) => {
        const isActive = file.id === fileStore.activeFileId;
        const li = document.createElement('li');
        li.className = `segment-item${isActive ? ' active' : ''}`;
        li.dataset.fileId = file.id;
        li.draggable = fileEditMode;

        li.innerHTML = `
          <span class="drag-handle" title="드래그하여 이동">⋮⋮</span>
          <div class="segment-info">
            <div class="segment-title">${escapeHtml(file.title)}</div>
            <div class="segment-meta">
              <span>${escapeHtml(file.badge || '미분류')}</span>
              <span>• ${countMediaSegments(file.segments)}개 구간</span>
            </div>
          </div>
          <div class="file-actions">
            <button class="btn-item-edit btn-edit-file" title="파일 정보 편집" aria-label="파일 정보 편집">${EDIT_ICON_SVG}</button>
            <button class="btn-delete btn-del-file" title="파일 삭제" aria-label="파일 삭제">✕</button>
          </div>
        `;

        li.addEventListener('dragstart', (e) => {
          if (!fileEditMode) {
            e.preventDefault();
            return;
          }
          draggedFileId = file.id;
          li.classList.add('dragging');
          if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
        });
        li.addEventListener('dragend', () => {
          li.classList.remove('dragging');
          draggedFileId = null;
          document.querySelectorAll('.file-group-box.drag-over').forEach((el) => el.classList.remove('drag-over'));
        });

        li.querySelector('.segment-auto-check, .break-auto-check')?.addEventListener('click', (e) => {
      e.stopPropagation();
    });
    li.querySelector('.seg-auto-checkbox')?.addEventListener('change', (e) => {
      e.stopPropagation();
      item.autoPlay = Boolean(e.target.checked);
      saveLesson();
      renderSegmentListOnly();
      renderSegmentedTrack();
      updateProgressDisplay(latestElapsed);
      broadcastState();
    });
    li.addEventListener('click', (e) => {
          if (e.target.closest('.btn-edit-file')) {
            e.stopPropagation();
            openEditFileModal(file.id);
            return;
          }
          if (e.target.closest('.btn-del-file')) {
            e.stopPropagation();
            deleteFile(file.id);
            return;
          }
          if (!fileEditMode) {
            selectFile(file.id, false);
          }
        });
        li.addEventListener('dblclick', (e) => {
          if (e.target.closest('.btn-edit-file') || e.target.closest('.btn-del-file')) return;
          if (!fileEditMode) {
            selectFile(file.id, true);
          }
        });
        ul.appendChild(li);
      });
      groupBox.appendChild(ul);
    }

    container.appendChild(groupBox);
  });
}

async function deleteFile(fileId) {
  if (fileStore.files.length <= 1) {
    alert('최소 1개 이상의 파일이 필요합니다.');
    return;
  }
  const target = fileStore.files.find((f) => f.id === fileId);
  if (!(await showConfirmDialog(`"${target ? target.title : '이 파일'}"을(를) 삭제할까요?`))) return;
  fileStore.files = fileStore.files.filter((f) => f.id !== fileId);
  if (fileStore.activeFileId === fileId) {
    fileStore.activeFileId = fileStore.files[0].id;
    lesson = fileStore.files[0];
    currentIndex = 0;
    playSegment(0, false);
  }
  saveLesson();
  renderUI();
}

function moveSegment(idx, delta) {
  const targetIdx = idx + delta;
  if (targetIdx < 0 || targetIdx >= lesson.segments.length) return;
  const [moved] = lesson.segments.splice(idx, 1);
  lesson.segments.splice(targetIdx, 0, moved);

  if (currentIndex === idx) {
    currentIndex = targetIdx;
  } else if (currentIndex === targetIdx) {
    currentIndex = idx;
  }

  saveLesson();
  renderUI();
  broadcastState();
}

function reorderSegment(fromIdx, toIdx) {
  if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || fromIdx >= lesson.segments.length || toIdx >= lesson.segments.length) return;
  const activeId = lesson.segments[currentIndex]?.id;
  const [moved] = lesson.segments.splice(fromIdx, 1);
  lesson.segments.splice(toIdx, 0, moved);

  if (activeId) {
    const newActiveIdx = lesson.segments.findIndex((s) => s.id === activeId);
    if (newActiveIdx !== -1) currentIndex = newActiveIdx;
  }

  saveLesson();
  renderUI();
  broadcastState();
}

let editingThumbDataUrl = null;
let editingThumbStill = null;

function setThumbStatus(msg, isWarn = false) {
  const el = document.getElementById('thumbStatusMsg');
  if (!el) return;
  el.textContent = msg || '';
  el.style.color = isWarn ? '#fbbf24' : '#4ade80';
}

function updateThumbStillButtons() {
  const activeVal = editingThumbDataUrl ? '' : (editingThumbStill || 'default');
  document.querySelectorAll('.thumb-still-btn').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.still === activeVal);
  });
}

function getSegmentThumbnailUrl(videoId, thumbTime = null, thumbDuration = null, thumbDataUrl = null, thumbStill = null) {
  if (thumbDataUrl) return thumbDataUrl;
  if (!videoId) return '';
  const id = encodeURIComponent(videoId);
  if (thumbStill === '1' || thumbStill === '2' || thumbStill === '3') {
    return `https://i.ytimg.com/vi/${id}/${thumbStill}.jpg`;
  }
  if (thumbStill === 'default') {
    return `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
  }
  if (thumbTime === null || thumbTime === undefined || thumbTime === '' || Number.isNaN(Number(thumbTime))) {
    return `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
  }
  const t = Math.max(0, Number(thumbTime));
  let frameIdx = 1;
  if (thumbDuration && thumbDuration > 0) {
    const ratio = t / thumbDuration;
    frameIdx = ratio < 0.33 ? 1 : ratio < 0.66 ? 2 : 3;
  } else {
    frameIdx = (Math.floor(t / 30) % 3) + 1;
  }
  return `https://i.ytimg.com/vi/${id}/${frameIdx}.jpg`;
}

function resizeImageBlobToDataUrl(blob, maxWidth = 480, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const im = new Image();
      im.onload = () => {
        const scale = Math.min(1, maxWidth / Math.max(1, im.width));
        const w = Math.max(1, Math.round(im.width * scale));
        const h = Math.max(1, Math.round(im.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(im, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      im.onerror = reject;
      im.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

function updateInputThumbPreview() {
  const img = document.getElementById('inputThumbPreview');
  const hint = document.getElementById('inputThumbPreviewHint');
  if (!img || !hint) return;
  updateThumbStillButtons();
  const videoId = extractVideoId(document.getElementById('inputUrl').value);
  if (!videoId && !editingThumbDataUrl) {
    img.hidden = true;
    img.removeAttribute('src');
    hint.hidden = false;
    hint.textContent = '영상 없음';
    return;
  }
  const rawThumb = document.getElementById('inputThumbTime').value.trim();
  const parsed = rawThumb ? parseTimeInput(rawThumb) : null;
  const url = getSegmentThumbnailUrl(videoId, parsed, previewDuration || null, editingThumbDataUrl, editingThumbStill);
  img.src = url;
  img.hidden = false;
  hint.hidden = true;
}

async function setThumbFromPreview() {
  const input = document.getElementById('inputThumbTime');
  if (!input) return;
  if (!previewPlayerReady || !previewPlayer || typeof previewPlayer.getCurrentTime !== 'function') return;
  const t = Math.max(0, previewPlayer.getCurrentTime());
  input.value = formatTime(Math.round(t));
  const videoId = extractVideoId(document.getElementById('inputUrl').value);
  if (!videoId) {
    updateInputThumbPreview();
    return;
  }
  setThumbStatus('프레임 추출 중...', true);
  try {
    const resp = await fetch('/api/extract-thumb', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ videoId, time: t })
    });
    const data = await resp.json();
    if (data && data.ok && data.dataUrl) {
      editingThumbDataUrl = data.dataUrl;
      editingThumbStill = null;
      setThumbStatus('정확한 프레임 추출 완료!', false);
      updateInputThumbPreview();
      return;
    }
    setThumbStatus(data && data.error ? data.error : '자동 추출 실패 — Ctrl+V 또는 이미지 업로드를 사용해 주세요.', true);
  } catch (e) {
    setThumbStatus('로컬 서버 없음 — Win+Shift+S 캡처 후 Ctrl+V 또는 이미지 업로드 가능', true);
  }
  editingThumbDataUrl = null;
  editingThumbStill = null;
  updateInputThumbPreview();
}

function renderSegmentListOnly() {
  const listEl = document.getElementById('segmentList');
  if (!listEl) return;
  listEl.classList.toggle('playlist-edit-mode', playlistEditMode);
  updatePlaylistViewUI();
  listEl.innerHTML = '';

  const editBtn = document.getElementById('togglePlaylistEditModeBtn');
  if (editBtn) {
    editBtn.title = playlistEditMode ? '순서 편집 완료' : '순서 편집';
    editBtn.setAttribute('aria-label', editBtn.title);
    editBtn.className = playlistEditMode
      ? 'btn btn-secondary btn-sm btn-order-icon is-order-active'
      : 'btn btn-secondary btn-sm btn-order-icon';
  }

  if (lesson.segments.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'file-group-empty';
    empty.textContent = '재생목록이 비어 있습니다. + 구간 추가 버튼을 눌러 영상을 추가하세요.';
    listEl.appendChild(empty);
    return;
  }

  lesson.segments.forEach((item, idx) => {
    const isBreak = item.type === 'pause' || item.type === 'timer' || item.type === 'transition';
    const li = document.createElement('li');
    const isAutoSkip = item.autoPlay === false;
    li.className = `segment-item${idx === currentIndex ? ' active' : ''}${isAutoSkip ? ' is-auto-skip' : ''}${item.type === 'pause' ? ' is-pause' : item.type === 'timer' ? ' is-timer' : item.type === 'transition' ? ' is-transition' : ''}`;
    li.draggable = playlistEditMode;

    if (isBreak) {
      const desc =
        item.type === 'pause'
          ? '⏸ 일시정지 (수동 진행)'
          : item.type === 'transition'
            ? `✨ 장면 전환 • ${getItemDuration(item)}초`
            : `⏱ 대기 타이머 • ${formatTime(getItemDuration(item))}`;
      const displayTitle =
        item.type === 'pause' && playlistViewMode === 'thumb'
          ? String(item.title || '').replace(/\s*\(설명\/토론\)\s*/g, '').trim() || '수업 일시정지'
          : item.type === 'timer' && playlistViewMode === 'thumb'
            ? `${String(item.title || '대기 타이머').replace(/\s*\(\d+:\d+(?::\d+)?\)\s*/g, '').trim() || '대기 타이머'} ${formatTime(getItemDuration(item))}`
            : item.type === 'transition' && playlistViewMode === 'thumb'
              ? `${TRANSITION_LABELS[item.effect] || item.title || '전환'} ${getItemDuration(item)}초`
              : item.title;
      li.innerHTML = `
        <span class="drag-handle" title="드래그하여 순서 변경">⋮⋮</span>
        <label class="break-auto-check" title="자동 연속 재생 포함"><input type="checkbox" class="seg-auto-checkbox" ${item.autoPlay !== false ? 'checked' : ''} /></label>
        <div class="segment-info">
          <div class="segment-title" title="${escapeHtml(item.title)}">${escapeHtml(displayTitle)}</div>
          <div class="segment-meta"><span>${desc}</span></div>
        </div>
        <div class="file-actions">
          ${item.type === 'timer' ? `<button class="btn-item-edit btn-edit-seg" title="타이머 시간 편집" aria-label="타이머 시간 편집">${EDIT_ICON_SVG}</button>` : ''}
          ${item.type === 'transition' ? `<button class="btn-item-edit btn-edit-seg" title="장면 전환 편집" aria-label="장면 전환 편집">${EDIT_ICON_SVG}</button>` : ''}
          <button class="btn-delete" title="항목 삭제" aria-label="항목 삭제">✕</button>
        </div>
        <span class="flow-arrow" aria-hidden="true">→</span>
      `;
    } else if (item.type === 'image') {
      const dur = getItemDuration(item);
      const desc = dur > 0 ? `🖼 그림 • ${formatTime(dur)}` : '🖼 그림 • 수동 진행';
      li.innerHTML = `
        <span class="drag-handle" title="드래그하여 순서 변경">⋮⋮</span>
        ${item.imageSrc ? `<div class="segment-thumb-wrap"><img class="segment-thumb" src="${escapeHtml(item.imageSrc)}" alt="" loading="lazy" /><span class="segment-source-badge is-image" title="그림 자료" aria-label="그림 자료">${IMAGE_SOURCE_SVG}</span><label class="segment-auto-check" title="자동 연속 재생 포함"><input type="checkbox" class="seg-auto-checkbox" ${item.autoPlay !== false ? 'checked' : ''} /></label></div>` : ''}
        <div class="segment-info">
          <div class="segment-title" title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</div>
          <div class="segment-meta"><span>${desc}</span></div>
        </div>
        <div class="file-actions">
          <button class="btn-item-edit btn-edit-seg" title="그림 편집" aria-label="그림 편집">${EDIT_ICON_SVG}</button>
          <button class="btn-delete" title="그림 삭제" aria-label="그림 삭제">✕</button>
        </div>
        <span class="flow-arrow" aria-hidden="true">→</span>
      `;
    } else {
      const thumbUrl = getSegmentThumbnailUrl(item.videoId, item.thumbTime, item.thumbDuration, item.thumbDataUrl, item.thumbStill);
      const hasCustomThumb = item.thumbTime !== null && item.thumbTime !== undefined && item.thumbTime !== '' && !Number.isNaN(Number(item.thumbTime));
      li.innerHTML = `
        <span class="drag-handle" title="드래그하여 순서 변경">⋮⋮</span>
        ${thumbUrl ? `<div class="segment-thumb-wrap"><img class="segment-thumb" src="${thumbUrl}" alt="" loading="lazy" /><span class="segment-source-badge is-video" title="유튜브 영상" aria-label="유튜브 영상">${VIDEO_SOURCE_SVG}</span><label class="segment-auto-check" title="자동 연속 재생 포함"><input type="checkbox" class="seg-auto-checkbox" ${item.autoPlay !== false ? 'checked' : ''} /></label>${hasCustomThumb ? `<span class="segment-thumb-badge">${formatTime(Number(item.thumbTime))}</span>` : ''}</div>` : ''}
        <div class="segment-info">
          <div class="segment-title" title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</div>
          <div class="segment-meta">
            <span class="segment-meta-channel">${escapeHtml(item.channel)}</span>
            <span>• ${formatTime(item.start)}~${formatTime(item.end)} (${formatTime(getItemDuration(item))})</span>
          </div>
        </div>
        <div class="file-actions">
          <button class="btn-item-edit btn-play-seg" title="이 구간 재생" aria-label="이 구간 재생">${PLAY_SM_ICON_SVG}</button>
          <button class="btn-item-edit btn-loop-seg${item.loop ? ' is-active' : ''}" title="${item.loop ? '구간 반복 재생: 켜짐' : '구간 반복 재생: 꺼짐'}" aria-label="구간 반복 재생">${LOOP_ICON_SVG}</button>
          <button class="btn-item-edit btn-edit-seg" title="구간 편집" aria-label="구간 편집">${EDIT_ICON_SVG}</button>
          <button class="btn-delete" title="구간 삭제" aria-label="구간 삭제">✕</button>
        </div>
        <span class="flow-arrow" aria-hidden="true">→</span>
      `;
    }

    li.addEventListener('dragstart', (e) => {
      if (!playlistEditMode) {
        e.preventDefault();
        return;
      }
      draggedSegIdx = idx;
      li.classList.add('dragging');
      if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
    });
    li.addEventListener('dragover', (e) => {
      if (!playlistEditMode || draggedSegIdx === null || draggedSegIdx === idx) return;
      e.preventDefault();
      li.classList.add('drag-over-item');
    });
    li.addEventListener('dragleave', () => {
      li.classList.remove('drag-over-item');
    });
    li.addEventListener('drop', (e) => {
      if (!playlistEditMode || draggedSegIdx === null) return;
      e.preventDefault();
      li.classList.remove('drag-over-item');
      reorderSegment(draggedSegIdx, idx);
      draggedSegIdx = null;
    });
    li.addEventListener('dragend', () => {
      li.classList.remove('dragging');
      draggedSegIdx = null;
      document.querySelectorAll('.segment-item.drag-over-item').forEach((el) => el.classList.remove('drag-over-item'));
    });
    li.querySelector('.segment-auto-check, .break-auto-check')?.addEventListener('click', (e) => {
      e.stopPropagation();
    });
    li.querySelector('.seg-auto-checkbox')?.addEventListener('change', (e) => {
      e.stopPropagation();
      item.autoPlay = Boolean(e.target.checked);
      saveLesson();
      renderSegmentListOnly();
      renderSegmentedTrack();
      updateProgressDisplay(latestElapsed);
      broadcastState();
    });
    li.addEventListener('click', (e) => {
      if (e.target.closest('.btn-play-seg')) {
        e.stopPropagation();
        playSegment(idx, true);
        return;
      }
      if (e.target.closest('.btn-loop-seg')) {
        e.stopPropagation();
        item.loop = !item.loop;
        saveLesson();
        renderSegmentListOnly();
        broadcastState();
        return;
      }
      if (e.target.closest('.btn-edit-seg')) {
        e.stopPropagation();
        if (item.type === 'timer') {
          openTimerModal(idx);
          return;
        }
        if (item.type === 'transition') {
          openTransitionModal(idx);
          return;
        }
        if (item.type === 'image') {
          openImageModal(idx);
          return;
        }
        openSegmentModal(idx);
        return;
      }
      if (e.target.closest('.btn-delete')) {
        e.stopPropagation();
        deleteSegment(idx);
        return;
      }
      playSegment(idx, true);
    });
    listEl.appendChild(li);
  });
}

function formatNoteHtml(raw) {
  const text = String(raw || '').trim();
  if (!text) return '<p>이 파일의 수업 활용 요약(학습 노트)을 작성해 주세요.</p>';
  if (/<[a-z][\s\S]*>/i.test(text)) {
    // Strip potentially unsafe script/event attributes while preserving rich formatting
    const temp = document.createElement('div');
    temp.innerHTML = text;
    temp.querySelectorAll('script, style, iframe, object').forEach((el) => el.remove());
    temp.querySelectorAll('*').forEach((el) => {
      Array.from(el.attributes).forEach((attr) => {
        if (attr.name.startsWith('on')) el.removeAttribute(attr.name);
      });
    });
    return temp.innerHTML;
  }
  return escapeHtml(text).replaceAll('\n', '<br>');
}

function updateVideoStatusBadge(seg, remainingOverride = null) {
  const badge = document.getElementById('videoStatusBadge');
  if (!badge) return;
  badge.classList.remove('is-pause', 'is-timer');
  if (seg && seg.type === 'pause') {
    badge.classList.add('is-pause');
    badge.textContent = '⏸ 일시정지';
    badge.hidden = false;
  } else if (seg && seg.type === 'timer') {
    const dur = getItemDuration(seg);
    const rem = remainingOverride !== null
      ? Math.max(0, remainingOverride)
      : Math.max(0, dur - waitTimerElapsed);
    badge.classList.add('is-timer');
    badge.textContent = `⏱ ${formatTime(rem)}`;
    badge.hidden = false;
  } else {
    badge.hidden = true;
    badge.textContent = '';
  }
}

function renderUI() {
  document.getElementById('lessonBadge').textContent = lesson.badge;
  document.getElementById('lessonTitle').textContent = lesson.title;
  const mediaCount = countMediaSegments(lesson.segments);
  document.getElementById('segCount').textContent = mediaCount;
  const plBadge = document.getElementById('playlistFileBadge');
  const plTitle = document.getElementById('playlistFileTitle');
  const plCount = document.getElementById('playlistFileCount');
  if (plBadge) plBadge.textContent = lesson.badge || '일반';
  if (plTitle) plTitle.textContent = lesson.title || '새 강의';
  if (plCount) plCount.textContent = `${mediaCount}구간`;
  renderFileList();

  document.getElementById('noteChannelBadge').textContent = lesson.badge || '수업 활용 요약';
  document.getElementById('noteTitle').textContent = lesson.title || '학습 노트';
  document.getElementById('noteBody').innerHTML = formatNoteHtml(lesson.note);

  const seg = lesson.segments[currentIndex];
  updateImageOverlay(seg);
  updateVideoStatusBadge(seg);
  if (seg && seg.type === 'image') {
    document.getElementById('currentChannel').textContent = '🖼 그림 자료';
    document.getElementById('currentSegmentTitle').textContent = seg.title;
    const dur = getItemDuration(seg);
    document.getElementById('currentTimeRange').textContent = dur > 0 ? `표시 시간: ${formatTime(dur)}` : '다음 구간 버튼을 눌러 진행';
  } else if (seg && seg.type === 'pause') {
    document.getElementById('currentChannel').textContent = '⏸ 일시정지';
    document.getElementById('currentSegmentTitle').textContent = seg.title;
    document.getElementById('currentTimeRange').textContent = '다음 구간 버튼을 눌러 진행';
  } else if (seg && seg.type === 'transition') {
    document.getElementById('currentChannel').textContent = '✨ 장면 전환';
    document.getElementById('currentSegmentTitle').textContent = TRANSITION_LABELS[seg.effect] || seg.title;
    document.getElementById('currentTimeRange').textContent = `전환 시간: ${getItemDuration(seg)}초`;
  } else if (seg && seg.type === 'timer') {
    document.getElementById('currentChannel').textContent = '⏱ 타이머';
    document.getElementById('currentSegmentTitle').textContent = seg.title;
    document.getElementById('currentTimeRange').textContent = `대기 시간: ${formatTime(getItemDuration(seg))}`;
  } else if (seg) {
    captionsEnabled = seg.useCaptions !== false;
    updateCaptionsButtonUI();
    document.getElementById('currentChannel').textContent = seg.channel;
    document.getElementById('currentSegmentTitle').textContent = seg.title;
    document.getElementById('currentTimeRange').textContent = `${formatTime(seg.start)} ~ ${formatTime(seg.end)}`;
  } else {
    document.getElementById('currentChannel').textContent = '-';
    document.getElementById('currentSegmentTitle').textContent = '재생목록이 비어 있습니다. 구간을 추가해 주세요.';
    document.getElementById('currentTimeRange').textContent = '0:00 ~ 0:00';
  }

  renderSegmentListOnly();
  renderSegmentedTrack();
  updateProgressDisplay(0);
}

async function deleteSegment(idx) {
  if (lesson.segments.length <= 1) {
    alert('최소 1개 이상의 학습 구간이 필요합니다.');
    return;
  }
  const target = lesson.segments[idx];
  if (!(await showConfirmDialog(`"${target ? target.title : '이 구간'}"을(를) 재생목록에서 삭제할까요?`))) return;
  lesson.segments.splice(idx, 1);
  if (currentIndex >= lesson.segments.length) {
    currentIndex = lesson.segments.length - 1;
  }
  saveLesson();
  playSegment(currentIndex, false);
}

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

// Tabs
document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => activateTab(btn.dataset.tab));
});

// Navigation buttons
document.getElementById('firstSegBtn')?.addEventListener('click', () => {
  if (lesson.segments.length > 0) playSegment(0, true);
});
document.getElementById('prevSegBtn').addEventListener('click', () => {
  if (currentIndex > 0) playSegment(currentIndex - 1, true);
});
document.getElementById('playPauseBtn').addEventListener('click', handlePlayPauseClick);
document.getElementById('nextSegBtn').addEventListener('click', () => {
  if (currentIndex < lesson.segments.length - 1) playSegment(currentIndex + 1, true);
});
document.getElementById('lastSegBtn')?.addEventListener('click', () => {
  if (lesson.segments.length > 0) playSegment(lesson.segments.length - 1, true);
});
document.getElementById('replaySegBtn').addEventListener('click', () => {
  playSegment(currentIndex, true);
});
document.getElementById('toggleMuteBtn')?.addEventListener('click', toggleMute);
document.getElementById('toggleCaptionsBtn').addEventListener('click', toggleCaptions);
document.getElementById('speedBtn').addEventListener('click', () => {
  speedIndex = (speedIndex + 1) % SPEED_OPTIONS.length;
  applyPlaybackSettings();
});
document.getElementById('qualityBtn').addEventListener('click', () => {
  qualityIndex = (qualityIndex + 1) % QUALITY_OPTIONS.length;
  applyPlaybackSettings();
});

const REMOTE_BOUNDS_KEY = 'tube_curator_remote_bounds';

function closeRemoteScreen() {
  try {
    if (remoteWindowRef && !remoteWindowRef.closed) {
      remoteWindowRef.close();
    }
  } catch (e) {}
  syncChannel.postMessage({ kind: 'CLOSE_REMOTE', hostId: SESSION_ID });
  remoteWindowRef = null;
  updateRemoteBtnUI(false);
}

window.addEventListener('beforeunload', closeRemoteScreen);
window.addEventListener('pagehide', closeRemoteScreen);

document.getElementById('openRemoteBtn').addEventListener('click', async () => {
  if ((remoteWindowRef && !remoteWindowRef.closed) || remoteOpenState) {
    closeRemoteScreen();
    return;
  }

  let features = 'width=1160,height=780';
  let savedBounds = null;
  try {
    const saved = JSON.parse(localStorage.getItem(REMOTE_BOUNDS_KEY) || 'null');
    if (saved && saved.width > 100 && saved.height > 100) {
      savedBounds = saved;
      features = `left=${Math.round(saved.left)},top=${Math.round(saved.top)},width=${Math.round(saved.width)},height=${Math.round(saved.height)}`;
    }
  } catch (e) {
    // Fallback to default features
  }

  // Request Window Management permission so Chrome allows opening/moving windows onto another monitor
  if (savedBounds && typeof window.getScreenDetails === 'function') {
    try {
      await window.getScreenDetails();
    } catch (e) {
      // Permission not granted or dismissed; continue with window.open
    }
  }

  remoteWindowRef = window.open(`remote.html?host=${encodeURIComponent(SESSION_ID)}`, 'TubeCuratorRemote', features);
  if (remoteWindowRef && savedBounds) {
    try {
      remoteWindowRef.moveTo(Math.round(savedBounds.left), Math.round(savedBounds.top));
      remoteWindowRef.resizeTo(Math.round(savedBounds.width), Math.round(savedBounds.height));
    } catch (e) {}
  }
  updateRemoteBtnUI(true);
});

const ENTER_FS_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z"/></svg>';
const EXIT_FS_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z"/></svg>';

function updateFullscreenBtnUI() {
  const fsBtn = document.getElementById('toggleFullscreenBtn');
  if (!fsBtn) return;
  const isFs = Boolean(document.fullscreenElement || document.webkitFullscreenElement || document.body.classList.contains('app-fullscreen-fallback'));
  fsBtn.innerHTML = isFs ? EXIT_FS_SVG : ENTER_FS_SVG;
  fsBtn.title = isFs ? '전체 화면 종료' : '전체 화면';
  fsBtn.setAttribute('aria-label', fsBtn.title);
  fsBtn.className = isFs
    ? 'btn btn-primary btn-sm btn-order-icon'
    : 'btn btn-secondary btn-sm btn-order-icon';
}

document.getElementById('toggleFullscreenBtn')?.addEventListener('click', () => {
  const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
  if (fsEl) {
    if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
    else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
    document.body.classList.remove('app-fullscreen-fallback');
    updateFullscreenBtnUI();
    return;
  }

  if (document.body.classList.contains('app-fullscreen-fallback')) {
    document.body.classList.remove('app-fullscreen-fallback');
    updateFullscreenBtnUI();
    return;
  }

  const target = document.documentElement;
  if (target.requestFullscreen) {
    try {
      const promise = target.requestFullscreen({ navigationUI: 'hide' });
      if (promise && typeof promise.catch === 'function') {
        promise.catch(() => {
          document.body.classList.add('app-fullscreen-fallback');
          updateFullscreenBtnUI();
        });
      }
    } catch (err) {
      document.body.classList.add('app-fullscreen-fallback');
      updateFullscreenBtnUI();
    }
  } else if (target.webkitRequestFullscreen) {
    target.webkitRequestFullscreen();
  } else {
    document.body.classList.add('app-fullscreen-fallback');
    updateFullscreenBtnUI();
  }
});
document.addEventListener('fullscreenchange', updateFullscreenBtnUI);
document.addEventListener('webkitfullscreenchange', updateFullscreenBtnUI);

// Study Note Panel visibility toggle
let notePanelVisible = true;
function setNotePanelVisible(visible) {
  notePanelVisible = visible;
  const layoutEl = document.querySelector('.layout');
  const notePanel = document.getElementById('notePanel');
  const toggleBtn = document.getElementById('toggleNotePanelBtn');

  if (notePanel) notePanel.hidden = !visible;
  if (layoutEl) layoutEl.classList.toggle('note-hidden', !visible);
  if (toggleBtn) {
    toggleBtn.title = visible ? '학습 노트: 보임 (클릭하여 숨기기)' : '학습 노트: 숨김 (클릭하여 보이기)';
    toggleBtn.setAttribute('aria-label', toggleBtn.title);
    toggleBtn.className = visible
      ? 'btn btn-primary btn-sm btn-order-icon'
      : 'btn btn-secondary btn-sm btn-order-icon';
  }
}

document.getElementById('toggleNotePanelBtn').addEventListener('click', () => {
  setNotePanelVisible(!notePanelVisible);
});
document.getElementById('hideNotePanelBtn').addEventListener('click', () => {
  setNotePanelVisible(false);
});

// Inline Rich Study Note editing
const noteBodyEl = document.getElementById('noteBody');
const noteEditorBoxEl = document.getElementById('noteEditorBox');
const noteRichEditorEl = document.getElementById('noteRichEditor');

function setInlineNoteEditing(editing) {
  if (!noteBodyEl || !noteEditorBoxEl || !noteRichEditorEl) return;
  noteBodyEl.hidden = editing;
  noteEditorBoxEl.hidden = !editing;
  if (editing) {
    noteRichEditorEl.innerHTML = lesson.note ? formatNoteHtml(lesson.note) : '';
    noteRichEditorEl.focus();
  }
}

document.querySelectorAll('#noteRichToolbar .rich-btn[data-cmd]').forEach((btn) => {
  btn.addEventListener('mousedown', (e) => e.preventDefault());
  btn.addEventListener('click', () => {
    const cmd = btn.dataset.cmd;
    const val = btn.dataset.val || null;
    noteRichEditorEl.focus();
    if (cmd === 'clearFormat') {
      document.execCommand('removeFormat', false, null);
      document.execCommand('formatBlock', false, 'P');
      return;
    }
    document.execCommand(cmd, false, val);
  });
});

const emojiPickerBar = document.getElementById('emojiPickerBar');
document.getElementById('toggleEmojiPickerBtn').addEventListener('mousedown', (e) => e.preventDefault());
document.getElementById('toggleEmojiPickerBtn').addEventListener('click', () => {
  if (emojiPickerBar) emojiPickerBar.hidden = !emojiPickerBar.hidden;
});

document.querySelectorAll('#emojiPickerBar .emoji-pick-btn').forEach((btn) => {
  btn.addEventListener('mousedown', (e) => e.preventDefault());
  btn.addEventListener('click', () => {
    noteRichEditorEl.focus();
    document.execCommand('insertText', false, btn.textContent);
    if (emojiPickerBar) emojiPickerBar.hidden = true;
  });
});

document.getElementById('editNoteInlineBtn').addEventListener('click', () => {
  setInlineNoteEditing(noteEditorBoxEl.hidden);
});
document.getElementById('cancelNoteInlineBtn').addEventListener('click', () => {
  setInlineNoteEditing(false);
});
document.getElementById('saveNoteInlineBtn').addEventListener('click', () => {
  lesson.note = noteRichEditorEl.innerHTML.trim();
  saveLesson();
  setInlineNoteEditing(false);
  renderUI();
  broadcastState();
});

// Add / Edit Segment Modal
const dialog = document.getElementById('addSegmentDialog');

let previewVideoId = null;

function stopPreviewClock() {
  if (previewClockTimer) {
    clearInterval(previewClockTimer);
    previewClockTimer = null;
  }
}

function startPreviewClock() {
  stopPreviewClock();
  previewClockTimer = setInterval(() => {
    if (!previewPlayerReady || !previewPlayer || typeof previewPlayer.getCurrentTime !== 'function') return;
    if (typeof previewPlayer.getDuration === 'function') {
      const d = previewPlayer.getDuration();
      if (d > 0 && d !== previewDuration) previewDuration = d;
    }
    const t = previewPlayer.getCurrentTime();
    const clock = document.getElementById('previewClock');
    if (clock) clock.textContent = formatTime(t);
    updatePreviewRangeUI(t);
  }, 250);
}

function destroyPreviewPlayer() {
  stopPreviewClock();
  if (previewPlayer && previewPlayerReady && typeof previewPlayer.pauseVideo === 'function') {
    try { previewPlayer.pauseVideo(); } catch (e) {}
  }
  updatePreviewPlayPauseUI(false);
}

function updatePreviewRangeUI(currentSec = null) {
  const dur = Math.max(1, previewDuration || 120);
  const startVal = parseTimeInput(document.getElementById('inputStart').value);
  const endVal = parseTimeInput(document.getElementById('inputEnd').value);
  const s = Math.min(dur, Math.max(0, startVal !== null ? startVal : 0));
  const e = Math.min(dur, Math.max(s, endVal !== null ? endVal : Math.min(dur, s + 60)));

  const startPct = (s / dur) * 100;
  const endPct = (e / dur) * 100;

  const startHandle = document.getElementById('previewStartHandle');
  const endHandle = document.getElementById('previewEndHandle');
  const selection = document.getElementById('previewRangeSelection');
  const startLabel = document.getElementById('previewStartLabel');
  const endLabel = document.getElementById('previewEndLabel');
  const durLabel = document.getElementById('previewDurationLabel');

  if (startHandle) startHandle.style.left = `${startPct}%`;
  if (endHandle) endHandle.style.left = `${endPct}%`;
  if (selection) {
    selection.style.left = `${startPct}%`;
    selection.style.width = `${Math.max(0, endPct - startPct)}%`;
  }
  if (startLabel) startLabel.textContent = formatTime(s);
  if (endLabel) endLabel.textContent = formatTime(e);
  if (durLabel) durLabel.textContent = formatTime(dur);

  if (currentSec !== null) {
    const playhead = document.getElementById('previewPlayhead');
    const playheadTime = document.getElementById('previewPlayheadTime');
    if (playhead) playhead.style.left = `${Math.min(100, Math.max(0, (currentSec / dur) * 100))}%`;
    if (playheadTime) playheadTime.textContent = formatTime(Math.max(0, currentSec));
  }
}

function loadPreviewPlayer(videoId, startSec = 0) {
  const box = document.getElementById('previewPlayerBox');
  if (box) box.hidden = false;

  const targetSec = Math.max(0, Math.floor(startSec || 0));
  updatePreviewRangeUI(targetSec);

  if (previewPlayer && previewPlayerReady) {
    if (previewVideoId === videoId && typeof previewPlayer.seekTo === 'function') {
      previewPlayer.seekTo(targetSec, true);
      if (typeof previewPlayer.pauseVideo === 'function') previewPlayer.pauseVideo();
    } else if (typeof previewPlayer.cueVideoById === 'function') {
      previewVideoId = videoId;
      previewPlayer.cueVideoById({ videoId, startSeconds: targetSec });
    }
    updatePreviewPlayPauseUI(false);
    startPreviewClock();
    return;
  }

  stopPreviewClock();
  if (previewPlayer && typeof previewPlayer.destroy === 'function') {
    previewPlayer.destroy();
    previewPlayer = null;
  }
  previewPlayerReady = false;
  previewVideoId = videoId;

  previewPlayer = new YT.Player('previewYtPlayer', {
    videoId,
    playerVars: {
      autoplay: 0,
      controls: 0,
      disablekb: 1,
      fs: 0,
      iv_load_policy: 3,
      rel: 0,
      modestbranding: 1,
      start: targetSec
    },
    events: {
      onReady: () => {
        previewPlayerReady = true;
        updatePreviewPlayPauseUI(false);
        if (typeof previewPlayer.getDuration === 'function') {
          const d = previewPlayer.getDuration();
          if (d > 0) previewDuration = d;
        }
        updatePreviewRangeUI(targetSec);
        startPreviewClock();
      },
      onStateChange: (event) => {
        updatePreviewPlayPauseUI(event.data === YT.PlayerState.PLAYING);
      }
    }
  });
}

function bindPreviewHandleDrag(handleEl, isStart) {
  if (!handleEl) return;
  handleEl.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const track = document.getElementById('previewRangeTrack');
    if (!track) return;

    let lastDraggedSec = null;
    const onMove = (ev) => {
      const rect = track.getBoundingClientRect();
      const ratio = rect.width > 0 ? Math.min(1, Math.max(0, (ev.clientX - rect.left) / rect.width)) : 0;
      const dur = Math.max(1, previewDuration || 120);
      let targetSec = Math.round(ratio * dur);

      const curStart = parseTimeInput(document.getElementById('inputStart').value) ?? 0;
      const curEnd = parseTimeInput(document.getElementById('inputEnd').value) ?? dur;

      if (isStart) {
        targetSec = Math.min(targetSec, Math.max(0, curEnd - 1));
        document.getElementById('inputStart').value = formatTime(targetSec);
      } else {
        targetSec = Math.max(targetSec, curStart + 1);
        document.getElementById('inputEnd').value = formatTime(targetSec);
      }
      lastDraggedSec = targetSec;
      updatePreviewRangeUI(targetSec);
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (lastDraggedSec !== null && previewPlayerReady && previewPlayer && typeof previewPlayer.seekTo === 'function') {
        previewPlayer.seekTo(lastDraggedSec, true);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  });
}

bindPreviewHandleDrag(document.getElementById('previewStartHandle'), true);
bindPreviewHandleDrag(document.getElementById('previewEndHandle'), false);

document.getElementById('previewRangeTrack')?.addEventListener('click', (e) => {
  if (e.target.classList.contains('preview-handle')) return;
  const track = e.currentTarget;
  const rect = track.getBoundingClientRect();
  const ratio = rect.width > 0 ? Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)) : 0;
  const targetSec = Math.round(ratio * Math.max(1, previewDuration || 120));
  if (previewPlayerReady && previewPlayer && typeof previewPlayer.seekTo === 'function') {
    previewPlayer.seekTo(targetSec, true);
  }
  updatePreviewRangeUI(targetSec);
});

document.getElementById('inputStart').addEventListener('input', () => updatePreviewRangeUI());
document.getElementById('inputEnd').addEventListener('input', () => updatePreviewRangeUI());

function seekPreviewBy(deltaSec) {
  if (!previewPlayerReady || !previewPlayer || typeof previewPlayer.getCurrentTime !== 'function') return;
  const next = Math.max(0, previewPlayer.getCurrentTime() + deltaSec);
  previewPlayer.seekTo(next, true);
  const clock = document.getElementById('previewClock');
  if (clock) clock.textContent = formatTime(next);
}

async function handleFindVideo() {
  const videoId = extractVideoId(document.getElementById('inputUrl').value);
  if (!videoId) {
    alert('올바른 유튜브 URL 또는 11자리 영상 ID를 먼저 입력해 주세요.');
    return;
  }

  const findBtn = document.getElementById('findVideoBtn');
  const origText = findBtn.textContent;
  findBtn.disabled = true;
  findBtn.textContent = '불러오는 중...';

  const startVal = parseTimeInput(document.getElementById('inputStart').value) || 0;
  loadPreviewPlayer(videoId, startVal);

  try {
    let info = null;
    try {
      const res = await fetch(`/api/yt-info?v=${encodeURIComponent(videoId)}`);
      if (res.ok) info = await res.json();
    } catch (_) {}
    if (!info) {
      const oembedRes = await fetch(`https://noembed.com/embed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}`);
      if (oembedRes.ok) {
        const oe = await oembedRes.json();
        info = { title: oe.title || '', channel: oe.author_name || '', duration: 0 };
      }
    }
    if (!info) throw new Error('API fetch failed');
    if (info.duration && info.duration > 0) previewDuration = info.duration;
    if (info.title) document.getElementById('inputTitle').value = info.title;
    if (info.channel) document.getElementById('inputChannel').value = info.channel;
    if (!document.getElementById('inputStart').value.trim()) {
      document.getElementById('inputStart').value = '0:00';
    }
    if (!document.getElementById('inputEnd').value.trim()) {
      const defaultEnd = info.duration && info.duration < 60 ? info.duration : 60;
      document.getElementById('inputEnd').value = formatTime(defaultEnd);
    }
    updatePreviewRangeUI();
  } catch (err) {
    console.warn('Metadata fetch failed:', err);
  } finally {
    findBtn.disabled = false;
    findBtn.textContent = origText;
  }
}

function openSegmentModal(segIdx = null) {
  if (playerReady && player && typeof player.pauseVideo === 'function') {
    player.pauseVideo();
    broadcastState();
  }
  editingSegmentIndex = segIdx;
  const form = document.getElementById('addSegmentForm');
  const titleEl = document.getElementById('segmentModalTitle');
  const submitBtn = form.querySelector('button[type="submit"]');
  destroyPreviewPlayer();

  if (segIdx !== null && lesson.segments[segIdx]) {
    const seg = lesson.segments[segIdx];
    titleEl.textContent = '재생 구간 편집';
    submitBtn.textContent = '수정 저장';
    document.getElementById('inputUrl').value = `https://www.youtube.com/watch?v=${seg.videoId}`;
    document.getElementById('inputStart').value = formatTime(seg.start);
    document.getElementById('inputEnd').value = formatTime(seg.end);
    document.getElementById('inputTitle').value = seg.title;
    document.getElementById('inputChannel').value = seg.channel;
    document.getElementById('inputUseCaptions').checked = seg.useCaptions !== false;
    document.getElementById('inputThumbTime').value =
      seg.thumbTime !== null && seg.thumbTime !== undefined && seg.thumbTime !== ''
        ? formatTime(Number(seg.thumbTime))
        : '';
    editingThumbDataUrl = seg.thumbDataUrl || null;
    editingThumbStill = seg.thumbStill || null;
    setThumbStatus(editingThumbDataUrl ? '사용자 지정 이미지 사용 중' : '', false);
    updateInputThumbPreview();
    loadPreviewPlayer(seg.videoId, seg.start);
  } else {
    titleEl.textContent = '새 유튜브 학습 구간 추가';
    submitBtn.textContent = '재생목록에 추가';
    form.reset();
    document.getElementById('inputUseCaptions').checked = false;
    document.getElementById('inputThumbTime').value = '';
    editingThumbDataUrl = null;
    editingThumbStill = null;
    setThumbStatus('', false);
    updateInputThumbPreview();
  }
  dialog.showModal();
}

document.getElementById('togglePlaylistEditModeBtn').addEventListener('click', () => {
  playlistEditMode = !playlistEditMode;
  renderSegmentListOnly();
});

document.getElementById('addPauseItemBtn').addEventListener('click', () => {
  const title = prompt('일시정지 구간 제목을 입력하세요:', '수업 일시정지');
  if (title === null) return;
  insertSegmentAfterSelection({
    id: `pause-${Date.now()}`,
    type: 'pause',
    title: title.trim() || '일시정지'
  });
  saveLesson();
  renderUI();
  broadcastState();
});

const timerDialog = document.getElementById('timerDialog');
function syncTimerDurPresetUI(val) {
  const num = Math.round(Number(val) || 0);
  document.querySelectorAll('#timerDurPresets .dur-preset-btn').forEach((btn) => {
    btn.classList.toggle('is-selected', Number(btn.dataset.dur) === num);
  });
}

document.querySelectorAll('#timerDurPresets .dur-preset-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const durInput = document.getElementById('inputTimerDuration');
    if (durInput) durInput.value = btn.dataset.dur;
    syncTimerDurPresetUI(btn.dataset.dur);
  });
});

document.getElementById('inputTimerDuration')?.addEventListener('input', (e) => {
  syncTimerDurPresetUI(e.target.value);
});

function openTimerModal(segIdx = null) {
  editingTimerIndex = segIdx;
  const titleEl = document.getElementById('timerModalTitle');
  const submitBtn = document.getElementById('submitTimerBtn');
  const nameInput = document.getElementById('inputTimerTitle');
  const durInput = document.getElementById('inputTimerDuration');
  if (segIdx !== null && lesson.segments[segIdx] && lesson.segments[segIdx].type === 'timer') {
    const seg = lesson.segments[segIdx];
    titleEl.textContent = '대기 타이머 편집';
    submitBtn.textContent = '수정 저장';
    nameInput.value = String(seg.title || '대기 타이머').replace(/\s*\(\d+:\d+(?::\d+)?\)\s*/g, '').trim() || '대기 타이머';
    durInput.value = String(getItemDuration(seg));
    syncTimerDurPresetUI(durInput.value);
  } else {
    titleEl.textContent = '대기 타이머 추가';
    submitBtn.textContent = '추가';
    nameInput.value = '대기 타이머';
    durInput.value = '5';
    syncTimerDurPresetUI(5);
  }
  timerDialog?.showModal();
}

document.getElementById('addTimerItemBtn').addEventListener('click', () => openTimerModal(null));
document.getElementById('closeTimerBtn')?.addEventListener('click', () => timerDialog?.close());
document.getElementById('cancelTimerBtn')?.addEventListener('click', () => timerDialog?.close());
document.getElementById('timerForm')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const title = document.getElementById('inputTimerTitle').value.trim() || '대기 타이머';
  const duration = Math.max(1, Math.round(Number(document.getElementById('inputTimerDuration').value) || 5));
  if (editingTimerIndex !== null && lesson.segments[editingTimerIndex]) {
    lesson.segments[editingTimerIndex] = {
      ...lesson.segments[editingTimerIndex],
      type: 'timer',
      title,
      duration
    };
  } else {
    insertSegmentAfterSelection({
      id: `timer-${Date.now()}`,
      type: 'timer',
      title,
      duration
    });
  }
  saveLesson();
  timerDialog?.close();
  renderUI();
  broadcastState();
});

document.getElementById('openAddModalBtn').addEventListener('click', () => openSegmentModal(null));
document.getElementById('findVideoBtn').addEventListener('click', handleFindVideo);
document.getElementById('previewBack10Btn').addEventListener('click', () => seekPreviewBy(-10));
document.getElementById('previewBack1Btn').addEventListener('click', () => seekPreviewBy(-1));
document.getElementById('previewFwd1Btn').addEventListener('click', () => seekPreviewBy(1));
document.getElementById('previewFwd10Btn').addEventListener('click', () => seekPreviewBy(10));
function setBoundaryFromPreview(isStart) {
  if (!previewPlayerReady || !previewPlayer || typeof previewPlayer.getCurrentTime !== 'function') return;
  const t = previewPlayer.getCurrentTime();
  document.getElementById(isStart ? 'inputStart' : 'inputEnd').value = formatTime(t);
  updatePreviewRangeUI(t);
}

function updatePreviewPlayPauseUI(isPlaying) {
  const btn = document.getElementById('previewPlayPauseBtn');
  if (!btn) return;
  btn.innerHTML = isPlaying
    ? '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>'
    : '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
  btn.title = isPlaying ? '일시정지' : '재생';
  btn.setAttribute('aria-label', isPlaying ? '미리보기 일시정지' : '미리보기 재생');
}

document.getElementById('previewPlayPauseBtn')?.addEventListener('click', () => {
  if (!previewPlayerReady || !previewPlayer || typeof previewPlayer.getPlayerState !== 'function') return;
  if (previewPlayer.getPlayerState() === YT.PlayerState.PLAYING) {
    previewPlayer.pauseVideo();
    updatePreviewPlayPauseUI(false);
  } else {
    previewPlayer.playVideo();
    updatePreviewPlayPauseUI(true);
  }
});

document.getElementById('setStartFromPreviewBtn').addEventListener('click', () => setBoundaryFromPreview(true));
document.getElementById('setEndFromPreviewBtn').addEventListener('click', () => setBoundaryFromPreview(false));

const playheadContextMenu = document.getElementById('playheadContextMenu');
const previewPlayheadEl = document.getElementById('previewPlayhead');
function hidePlayheadContextMenu() {
  if (playheadContextMenu) playheadContextMenu.hidden = true;
}
previewPlayheadEl?.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  e.stopPropagation();
  if (!playheadContextMenu) return;
  playheadContextMenu.hidden = false;
  const menuW = playheadContextMenu.offsetWidth || 180;
  const menuH = playheadContextMenu.offsetHeight || 88;
  const left = Math.min(window.innerWidth - menuW - 8, Math.max(8, e.clientX));
  const top = Math.min(window.innerHeight - menuH - 8, Math.max(8, e.clientY));
  playheadContextMenu.style.left = `${left}px`;
  playheadContextMenu.style.top = `${top}px`;
});
document.getElementById('ctxSetStartBtn')?.addEventListener('click', () => {
  setBoundaryFromPreview(true);
  hidePlayheadContextMenu();
});
document.getElementById('ctxSetEndBtn')?.addEventListener('click', () => {
  setBoundaryFromPreview(false);
  hidePlayheadContextMenu();
});
document.getElementById('ctxSetThumbBtn')?.addEventListener('click', () => {
  setThumbFromPreview();
  hidePlayheadContextMenu();
});
document.getElementById('inputSetThumbBtn')?.addEventListener('click', setThumbFromPreview);
document.getElementById('clearThumbBtn')?.addEventListener('click', () => {
  const input = document.getElementById('inputThumbTime');
  if (input) input.value = '';
  editingThumbDataUrl = null;
  editingThumbStill = 'default';
  setThumbStatus('기본 썸네일로 초기화됨', false);
  updateInputThumbPreview();
});
document.getElementById('inputThumbFile')?.addEventListener('change', async (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  try {
    editingThumbDataUrl = await resizeImageBlobToDataUrl(file);
    editingThumbStill = null;
    setThumbStatus('이미지 업로드 완료!', false);
    updateInputThumbPreview();
  } catch (err) {
    setThumbStatus('이미지 읽기 실패', true);
  }
  e.target.value = '';
});
document.querySelectorAll('.thumb-still-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    editingThumbDataUrl = null;
    editingThumbStill = btn.dataset.still || 'default';
    setThumbStatus('', false);
    updateInputThumbPreview();
  });
});
document.addEventListener('paste', async (e) => {
  if (!dialog || !dialog.open) return;
  const items = e.clipboardData && e.clipboardData.items;
  if (!items) return;
  for (const item of items) {
    if (item.type && item.type.startsWith('image/')) {
      const blob = item.getAsFile();
      if (!blob) continue;
      e.preventDefault();
      try {
        editingThumbDataUrl = await resizeImageBlobToDataUrl(blob);
        editingThumbStill = null;
        setThumbStatus('클립보드 이미지 붙여넣기 완료!', false);
        updateInputThumbPreview();
      } catch (err) {
        setThumbStatus('클립보드 이미지 처리 실패', true);
      }
      return;
    }
  }
});
document.getElementById('inputThumbTime')?.addEventListener('input', updateInputThumbPreview);
document.getElementById('inputUrl')?.addEventListener('input', updateInputThumbPreview);
document.addEventListener('click', (e) => {
  if (playheadContextMenu && !playheadContextMenu.hidden && !playheadContextMenu.contains(e.target)) {
    hidePlayheadContextMenu();
  }
});
dialog?.addEventListener('close', hidePlayheadContextMenu);
document.getElementById('inputSetStartBtn').addEventListener('click', () => setBoundaryFromPreview(true));
document.getElementById('inputSetEndBtn').addEventListener('click', () => setBoundaryFromPreview(false));
document.getElementById('closeModalBtn').addEventListener('click', () => {
  destroyPreviewPlayer();
  dialog.close();
});
document.getElementById('cancelModalBtn').addEventListener('click', () => {
  destroyPreviewPlayer();
  dialog.close();
});
dialog.addEventListener('close', destroyPreviewPlayer);

document.getElementById('addSegmentForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const videoId = extractVideoId(document.getElementById('inputUrl').value);
  const start = parseTimeInput(document.getElementById('inputStart').value);
  const end = parseTimeInput(document.getElementById('inputEnd').value);
  const title = document.getElementById('inputTitle').value.trim();
  const channel = document.getElementById('inputChannel').value.trim();
  const useCaptions = document.getElementById('inputUseCaptions').checked;
  const rawThumbStr = document.getElementById('inputThumbTime').value.trim();
  const thumbTime = rawThumbStr ? parseTimeInput(rawThumbStr) : null;
  const thumbDuration = thumbTime !== null && previewDuration > 0 ? previewDuration : null;

  if (!videoId) {
    alert('올바른 유튜브 URL 또는 11자리 영상 ID를 입력해 주세요.');
    return;
  }
  if (start === null || end === null || end <= start) {
    alert('시작 시간과 종료 시간을 올바르게 입력해 주세요. (종료 시간 > 시작 시간)');
    return;
  }

  let targetIdx;
  if (editingSegmentIndex !== null && lesson.segments[editingSegmentIndex]) {
    const existing = lesson.segments[editingSegmentIndex];
    lesson.segments[editingSegmentIndex] = {
      ...existing,
      videoId,
      start,
      end,
      channel,
      title,
      useCaptions,
      thumbTime,
      thumbDuration,
      thumbDataUrl: editingThumbDataUrl || null,
      thumbStill: editingThumbDataUrl ? null : (editingThumbStill || null)
    };
    targetIdx = editingSegmentIndex;
  } else {
    targetIdx = insertSegmentAfterSelection({
      id: `seg-${Date.now()}`,
      videoId,
      start,
      end,
      channel,
      title,
      useCaptions,
      thumbTime,
      thumbDuration,
      thumbDataUrl: editingThumbDataUrl || null,
      thumbStill: editingThumbDataUrl ? null : (editingThumbStill || null)
    });
  }

  saveLesson();
  editingSegmentIndex = null;
  e.target.reset();
  dialog.close();
  playSegment(targetIdx, false);
});

// File Edit / Create / Export / Import
const editFileDialog = document.getElementById('editFileDialog');

function openEditFileModal(fileId) {
  editingFileId = fileId;
  const target = fileStore.files.find((f) => f.id === fileId);
  document.getElementById('editFileDialogTitle').textContent = target ? '파일 정보 편집' : '새 파일 만들기';
  document.getElementById('inputFileTitle').value = target ? target.title : '';
  document.getElementById('inputFileBadge').value = target ? target.badge : '';

  const groupSelect = document.getElementById('inputFileGroup');
  if (groupSelect) {
    groupSelect.innerHTML = '';
    fileStore.groups.forEach((g) => {
      const opt = document.createElement('option');
      opt.value = g;
      opt.textContent = g;
      groupSelect.appendChild(opt);
    });
    groupSelect.value = (target && target.group) || fileStore.groups[0] || '미분류';
  }
  editFileDialog.showModal();
}

document.getElementById('newFileBtn').addEventListener('click', () => openEditFileModal(null));
document.getElementById('newGroupBtn').addEventListener('click', () => {
  const name = prompt('새 그룹 이름을 입력하세요:', '새 그룹');
  if (!name || !name.trim()) return;
  const trimmed = name.trim();
  if (!fileStore.groups.includes(trimmed)) {
    fileStore.groups.push(trimmed);
    saveLesson();
    renderFileList();
  }
});
document.getElementById('toggleFileEditModeBtn').addEventListener('click', () => {
  fileEditMode = !fileEditMode;
  renderFileList();
});
document.getElementById('closeEditFileBtn').addEventListener('click', () => editFileDialog.close());
document.getElementById('cancelEditFileBtn').addEventListener('click', () => editFileDialog.close());

document.getElementById('editFileForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const title = document.getElementById('inputFileTitle').value.trim();
  const badge = document.getElementById('inputFileBadge').value.trim();
  const group = document.getElementById('inputFileGroup')?.value || fileStore.groups[0] || '미분류';
  if (!title) return;

  if (editingFileId) {
    const target = fileStore.files.find((f) => f.id === editingFileId);
    if (target) {
      target.title = title;
      target.badge = badge || '미분류';
      target.group = group;
    }
  } else {
    const newFile = {
      id: `file-${Date.now()}`,
      group,
      title,
      badge: badge || '새 강의',
      segments: []
    };
    fileStore.files.push(newFile);
    fileStore.activeFileId = newFile.id;
    lesson = newFile;
    currentIndex = 0;
  }
  saveLesson();
  editFileDialog.close();
  renderUI();
  broadcastState();
});

// Export / Import (group-independent portable JSON)
document.getElementById('exportJsonBtn').addEventListener('click', () => {
  const exportPayload = {
    schemaVersion: FILE_SCHEMA_VERSION,
    appVersion: APP_VERSION,
    title: lesson.title,
    badge: lesson.badge,
    note: lesson.note || '',
    segments: lesson.segments
  };
  const blob = new Blob([JSON.stringify(exportPayload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${(lesson.title || 'tube-curator-lesson').replace(/[\\/:*?"<>|]/g, '_')}.json`;
  a.click();
  URL.revokeObjectURL(url);
});

document.getElementById('exportAllJsonBtn').addEventListener('click', () => {
  const exportPayload = {
    schemaVersion: FILE_SCHEMA_VERSION,
    appVersion: APP_VERSION,
    files: fileStore.files.map((f) => ({
      title: f.title,
      badge: f.badge,
      note: f.note || '',
      segments: f.segments
    }))
  };
  const blob = new Blob([JSON.stringify(exportPayload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'tube-curator-all-files.json';
  a.click();
  URL.revokeObjectURL(url);
});

document.getElementById('importJsonInput').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const targetGroup = getActiveFile()?.group || fileStore.groups[0] || '기본 그룹';

    const fallbackTitle = file.name.replace(/\.json$/i, '') || '불러온 파일';
    const importedList = migrateImportedPayload(parsed, fallbackTitle, targetGroup);
    if (importedList.length === 0) {
      throw new Error('Invalid lesson format');
    }
    let lastId = null;
    importedList.forEach((item) => {
      fileStore.files.push(item);
      lastId = item.id;
    });
    saveLesson();
    selectFile(lastId, false);
  } catch (err) {
    alert('올바른 강의 JSON 파일이 아닙니다.');
  }
  e.target.value = '';
});

// PowerPoint Wireless Presenter Remote & Keyboard Shortcuts
document.addEventListener('keydown', (e) => {
  const active = document.activeElement;
  if (
    active &&
    (active.tagName === 'INPUT' ||
      active.tagName === 'TEXTAREA' ||
      active.tagName === 'SELECT' ||
      active.isContentEditable)
  ) {
    return;
  }
  if (document.querySelector('dialog[open]')) return;

  switch (e.key) {
    case 'PageDown':
    case 'ArrowRight':
    case 'ArrowDown':
      e.preventDefault();
      if (currentIndex < lesson.segments.length - 1) {
        playSegment(currentIndex + 1, true);
      }
      break;
    case 'PageUp':
    case 'ArrowLeft':
    case 'ArrowUp':
      e.preventDefault();
      if (currentIndex > 0) {
        playSegment(currentIndex - 1, true);
      }
      break;
    case ' ':
    case 'k':
    case 'K':
    case 'F5':
    case 'MediaPlayPause':
      e.preventDefault();
      handlePlayPauseClick();
      break;
    case 'b':
    case 'B':
    case '.':
      e.preventDefault();
      blackScreenActive = !blackScreenActive;
      if (blackScreenActive && playerReady && player && typeof player.pauseVideo === 'function') {
        player.pauseVideo();
      }
      broadcastState();
      break;
    case 'c':
    case 'C':
      e.preventDefault();
      toggleCaptions();
      break;
    case 'r':
    case 'R':
      e.preventDefault();
      playSegment(currentIndex, true);
      break;
  }
});

// Gemini AI Function-Calling Controller
const GEMINI_KEY_STORAGE = 'tube_curator_gemini_key';
const geminiDialog = document.getElementById('geminiDialog');
const geminiKeyInput = document.getElementById('geminiApiKeyInput');
const geminiLogEl = document.getElementById('geminiLog');
const geminiCmdInput = document.getElementById('geminiCommandInput');

if (geminiKeyInput) {
  geminiKeyInput.value = localStorage.getItem(GEMINI_KEY_STORAGE) || '';
}

document.getElementById('openGeminiBtn')?.addEventListener('click', () => {
  geminiDialog.showModal();
  geminiCmdInput?.focus();
});
document.getElementById('closeGeminiBtn')?.addEventListener('click', () => geminiDialog.close());

document.getElementById('saveGeminiKeyBtn')?.addEventListener('click', () => {
  const key = geminiKeyInput.value.trim();
  localStorage.setItem(GEMINI_KEY_STORAGE, key);
  appendGeminiLog('ai', key ? '✅ Gemini API 키가 저장되었습니다.' : 'API 키가 비워졌습니다.');
});

function appendGeminiLog(role, text) {
  if (!geminiLogEl) return;
  const div = document.createElement('div');
  div.className = `gemini-msg ${role === 'user' ? 'gemini-msg-user' : 'gemini-msg-ai'}`;
  div.textContent = text;
  geminiLogEl.appendChild(div);
  geminiLogEl.scrollTop = geminiLogEl.scrollHeight;
}

const GEMINI_TOOLS = [
  {
    functionDeclarations: [
      {
        name: 'play_pause',
        description: '현재 영상 재생 또는 일시정지 토글 (수업 일시정지 구간이면 다음 구간으로 진행)'
      },
      { name: 'next_segment', description: '재생목록의 다음 구간으로 이동' },
      { name: 'prev_segment', description: '재생목록의 이전 구간으로 이동' },
      { name: 'replay_segment', description: '현재 구간 처음부터 다시 재생' },
      {
        name: 'play_segment_by_index',
        description: '재생목록에서 특정 번호(1부터 시작)의 구간을 재생',
        parameters: {
          type: 'OBJECT',
          properties: {
            index: { type: 'INTEGER', description: '1부터 시작하는 구간 번호' },
            start_seconds: { type: 'INTEGER', description: '선택 사항: 구간 내 이동할 초(seconds)' }
          },
          required: ['index']
        }
      },
      {
        name: 'set_captions',
        description: '자막 켜기(true) 또는 끄기(false)',
        parameters: {
          type: 'OBJECT',
          properties: { enabled: { type: 'BOOLEAN' } },
          required: ['enabled']
        }
      },
      {
        name: 'set_speed',
        description: '재생 속도 설정 (0.75, 1, 1.25, 1.5, 2 중 하나)',
        parameters: {
          type: 'OBJECT',
          properties: { rate: { type: 'NUMBER' } },
          required: ['rate']
        }
      },
      {
        name: 'select_file',
        description: '파일 제목 키워드로 파일 선택 및 재생목록 열기',
        parameters: {
          type: 'OBJECT',
          properties: {
            title_keyword: { type: 'STRING' },
            play_first: { type: 'BOOLEAN' }
          },
          required: ['title_keyword']
        }
      },
      {
        name: 'add_pause_item',
        description: '현재 재생목록 끝에 수업 일시정지(Pause) 항목 추가',
        parameters: {
          type: 'OBJECT',
          properties: { title: { type: 'STRING' } },
          required: ['title']
        }
      },
      {
        name: 'add_timer_item',
        description: '현재 재생목록 끝에 대기 타이머 항목 추가',
        parameters: {
          type: 'OBJECT',
          properties: {
            seconds: { type: 'INTEGER' },
            title: { type: 'STRING' }
          },
          required: ['seconds']
        }
      },
      {
        name: 'update_study_note',
        description: '현재 선택된 파일의 학습 노트(수업 활용 요약)를 HTML 형식으로 작성/수정',
        parameters: {
          type: 'OBJECT',
          properties: { html_content: { type: 'STRING' } },
          required: ['html_content']
        }
      },
      {
        name: 'toggle_note_panel',
        description: '학습 노트 패널 보이기(true) 또는 숨기기(false)',
        parameters: {
          type: 'OBJECT',
          properties: { visible: { type: 'BOOLEAN' } },
          required: ['visible']
        }
      },
      {
        name: 'toggle_black_screen',
        description: '세컨 화면 블랙 스크린 켜기(true) 또는 끄기(false)',
        parameters: {
          type: 'OBJECT',
          properties: { active: { type: 'BOOLEAN' } },
          required: ['active']
        }
      }
    ]
  }
];

function executeGeminiTool(name, args = {}) {
  switch (name) {
    case 'play_pause':
      handlePlayPauseClick();
      return '재생/일시정지를 전환했습니다.';
    case 'next_segment':
      if (currentIndex < lesson.segments.length - 1) {
        playSegment(currentIndex + 1, true);
        return `다음 구간(${currentIndex + 1}번)으로 이동했습니다.`;
      }
      return '마지막 구간입니다.';
    case 'prev_segment':
      if (currentIndex > 0) {
        playSegment(currentIndex - 1, true);
        return `이전 구간(${currentIndex + 1}번)으로 이동했습니다.`;
      }
      return '첫 번째 구간입니다.';
    case 'replay_segment':
      playSegment(currentIndex, true);
      return '현재 구간을 처음부터 다시 재생합니다.';
    case 'play_segment_by_index': {
      const idx = Number(args.index) - 1;
      if (idx >= 0 && idx < lesson.segments.length) {
        const seg = lesson.segments[idx];
        const t = typeof args.start_seconds === 'number' ? args.start_seconds : (seg.start || 0);
        playSegmentAt(idx, t, true);
        return `${args.index}번 구간("${seg.title}")을 재생합니다.`;
      }
      return `${args.index}번 구간을 찾을 수 없습니다.`;
    }
    case 'set_captions':
      setCaptionsEnabled(Boolean(args.enabled));
      return `자막을 ${args.enabled ? '켰습니다' : '껐습니다'}.`;
    case 'set_speed': {
      const idx = SPEED_OPTIONS.indexOf(Number(args.rate));
      if (idx !== -1) {
        speedIndex = idx;
        applyPlaybackSettings();
        return `재생 속도를 ${args.rate}x로 설정했습니다.`;
      }
      return '지원되는 배속(0.75, 1, 1.25, 1.5, 2)이 아닙니다.';
    }
    case 'select_file': {
      const kw = String(args.title_keyword || '').toLowerCase();
      const found = fileStore.files.find((f) => f.title.toLowerCase().includes(kw) || (f.badge || '').toLowerCase().includes(kw));
      if (found) {
        selectFile(found.id, args.play_first !== false);
        return `"${found.title}" 파일을 선택했습니다.`;
      }
      return `"${args.title_keyword}"에 해당하는 파일을 찾지 못했습니다.`;
    }
    case 'add_pause_item':
      insertSegmentAfterSelection({
        id: `pause-${Date.now()}`,
        type: 'pause',
        title: args.title || '수업 일시정지'
      });
      saveLesson();
      renderUI();
      broadcastState();
      return `일시정지("${args.title || '수업 일시정지'}") 항목을 추가했습니다.`;
    case 'add_timer_item': {
      const dur = Math.max(1, Math.round(Number(args.seconds) || 5));
      const title = args.title || `대기 타이머 (${formatTime(dur)})`;
      insertSegmentAfterSelection({ id: `timer-${Date.now()}`, type: 'timer', duration: dur, title });
      saveLesson();
      renderUI();
      broadcastState();
      return `${dur}초 타이머를 추가했습니다.`;
    }
    case 'update_study_note':
      lesson.note = String(args.html_content || '').trim();
      saveLesson();
      renderUI();
      broadcastState();
      return '현재 파일의 학습 노트를 업데이트했습니다.';
    case 'toggle_note_panel':
      setNotePanelVisible(Boolean(args.visible));
      return `학습 노트 패널을 ${args.visible ? '표시' : '숨김'} 처리했습니다.`;
    case 'toggle_black_screen':
      blackScreenActive = Boolean(args.active);
      if (blackScreenActive && playerReady && player && typeof player.pauseVideo === 'function') {
        player.pauseVideo();
      }
      broadcastState();
      return `세컨 화면 블랙 스크린을 ${blackScreenActive ? '켰습니다' : '껐습니다'}.`;
    default:
      return `알 수 없는 명령: ${name}`;
  }
}

document.getElementById('geminiCommandForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const cmdText = geminiCmdInput.value.trim();
  const apiKey = (localStorage.getItem(GEMINI_KEY_STORAGE) || geminiKeyInput.value).trim();
  if (!cmdText) return;
  if (!apiKey) {
    appendGeminiLog('ai', '먼저 상단에 Gemini API Key를 입력하고 저장(✓)해 주세요.');
    return;
  }

  appendGeminiLog('user', cmdText);
  geminiCmdInput.value = '';
  const sendBtn = document.getElementById('geminiSendBtn');
  if (sendBtn) sendBtn.disabled = true;

  const contextSummary = {
    activeFile: { title: lesson.title, badge: lesson.badge, currentIndex: currentIndex + 1 },
    playlist: lesson.segments.map((s, i) => ({
      index: i + 1,
      type: s.type || 'video',
      title: s.title,
      channel: s.channel || '',
      range: s.type ? '' : `${formatTime(s.start)}~${formatTime(s.end)}`
    })),
    allFiles: fileStore.files.map((f) => ({ title: f.title, badge: f.badge, segments: f.segments.length }))
  };

  try {
    const res = await fetch('/api/gemini', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        apiKey,
        payload: {
          systemInstruction: {
            parts: [{
              text: `당신은 '튜브큐레이터' 교육용 유튜브 큐레이션 앱의 AI 어시스턴트입니다. 사용자의 요청에 따라 제공된 도구(functionDeclarations)를 호출해 앱을 제어하고 결과를 한국어로 간결하게 답하세요.\n현재 앱 상태: ${JSON.stringify(contextSummary)}`
            }]
          },
          contents: [{ role: 'user', parts: [{ text: cmdText }] }],
          tools: GEMINI_TOOLS
        }
      })
    });
    const data = await res.json();
    if (!res.ok) {
      appendGeminiLog('ai', `오류: ${data.error || res.statusText}`);
      return;
    }
    const parts = data?.candidates?.[0]?.content?.parts || [];
    const results = [];
    const texts = [];
    parts.forEach((p) => {
      if (p.functionCall) {
        const msg = executeGeminiTool(p.functionCall.name, p.functionCall.args || {});
        results.push(`⚡ ${msg}`);
      }
      if (p.text) {
        texts.push(p.text);
      }
    });
    const reply = [...results, ...texts].join('\n') || '명령을 처리했습니다.';
    appendGeminiLog('ai', reply);
  } catch (err) {
    appendGeminiLog('ai', `요청 실패: ${err.message}`);
  } finally {
    if (sendBtn) sendBtn.disabled = false;
  }
});

// Web Speech API voice input for Gemini commands
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const voiceBtn = document.getElementById('geminiVoiceBtn');
if (voiceBtn) {
  if (!SpeechRecognition) {
    voiceBtn.style.display = 'none';
  } else {
    const recognition = new SpeechRecognition();
    recognition.lang = 'ko-KR';
    recognition.interimResults = false;
    voiceBtn.addEventListener('click', () => {
      voiceBtn.classList.add('btn-primary');
      recognition.start();
    });
    recognition.onresult = (ev) => {
      const transcript = ev.results[0][0].transcript;
      geminiCmdInput.value = transcript;
      document.getElementById('geminiCommandForm').dispatchEvent(new Event('submit'));
    };
    recognition.onend = () => voiceBtn.classList.remove('btn-primary');
    recognition.onerror = () => voiceBtn.classList.remove('btn-primary');
  }
}

// Expose clean global API & HTTP Command Bridge for Antigravity / external agents
window.tubeCurator = {
  exec: (name, args = {}) => executeGeminiTool(name, args),
  getState: () => ({
    activeFile: { id: lesson.id, title: lesson.title, badge: lesson.badge, currentIndex: currentIndex + 1 },
    playlist: lesson.segments.map((s, i) => ({
      index: i + 1,
      type: s.type || 'video',
      title: s.title,
      channel: s.channel || '',
      range: s.type ? '' : `${formatTime(s.start)}~${formatTime(s.end)}`
    })),
    files: fileStore.files.map((f) => ({ id: f.id, group: f.group, title: f.title, badge: f.badge, count: f.segments.length }))
  })
};

const isLocalBridgeServer = /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname);
let lastPostedStateAt = 0;
if (isLocalBridgeServer) {
  setInterval(async () => {
    try {
      const res = await fetch('/api/commands');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.commands) && data.commands.length > 0) {
          data.commands.forEach((cmd) => executeGeminiTool(cmd.name, cmd.args || {}));
        }
      }
      const now = Date.now();
      if (now - lastPostedStateAt > 1500) {
        lastPostedStateAt = now;
        fetch('/api/state', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(window.tubeCurator.getState())
        }).catch(() => {});
      }
    } catch (e) {
      // Ignore transient polling errors
    }
  }, 400);
}

setInterval(() => {
  if (!remoteOpenState) return;
  if (remoteWindowRef && remoteWindowRef.closed) {
    remoteWindowRef = null;
    updateRemoteBtnUI(false);
    return;
  }
  if (!remoteWindowRef && lastRemoteHeartbeat > 0 && Date.now() - lastRemoteHeartbeat > 2200) {
    updateRemoteBtnUI(false);
  }
}, 500);

const PANE_WIDTHS_KEY = "tube_curator_pane_widths";

function applySavedPaneWidths() {
  try {
    const raw = localStorage.getItem(PANE_WIDTHS_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    const root = document.documentElement;
    if (Number.isFinite(parsed.sidebarW)) {
      root.style.setProperty("--sidebar-w", `${Math.max(240, Math.min(720, parsed.sidebarW))}px`);
    }
    if (Number.isFinite(parsed.noteW)) {
      root.style.setProperty("--note-w", `${Math.max(220, Math.min(720, parsed.noteW))}px`);
    }
  } catch (e) {}
}

function savePaneWidths(sidebarW, noteW) {
  try {
    const prev = JSON.parse(localStorage.getItem(PANE_WIDTHS_KEY) || "{}");
    localStorage.setItem(
      PANE_WIDTHS_KEY,
      JSON.stringify({
        sidebarW: Number.isFinite(sidebarW) ? Math.round(sidebarW) : prev.sidebarW,
        noteW: Number.isFinite(noteW) ? Math.round(noteW) : prev.noteW,
      })
    );
  } catch (e) {}
}

function initColumnResizer() {
  const layoutEl = document.querySelector(".layout");
  const playerCol = document.querySelector(".player-column");
  const sidebarCol = document.querySelector(".sidebar-column");
  const noteCol = document.getElementById("notePanel");
  const resizerLeft = document.getElementById("resizerLeft");
  const resizerRight = document.getElementById("resizerRight");
  if (!layoutEl || !playerCol || !sidebarCol || !resizerLeft) return;

  applySavedPaneWidths();

  function attachDrag(handle, mode) {
    if (!handle) return;
    handle.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || window.innerWidth <= 1120) return;
      e.preventDefault();
      handle.setPointerCapture(e.pointerId);
      handle.classList.add("dragging");
      document.body.classList.add("is-col-resizing");

      const startX = e.clientX;
      const startPlayerW = playerCol.getBoundingClientRect().width;
      const startSidebarW = sidebarCol.getBoundingClientRect().width;
      const startNoteW = noteCol ? noteCol.getBoundingClientRect().width : 330;
      const noteVisible = noteCol && !noteCol.hidden;
      const layoutW = layoutEl.clientWidth;
      const minPlayer = 320;
      const minSidebar = 240;
      const minNote = 220;

      const onMove = (ev) => {
        const dx = ev.clientX - startX;
        if (mode === "left") {
          const maxSidebar = Math.max(
            minSidebar,
            layoutW - minPlayer - (noteVisible ? startNoteW + 36 : 18)
          );
          const nextSidebar = Math.max(minSidebar, Math.min(maxSidebar, startSidebarW - dx));
          document.documentElement.style.setProperty("--sidebar-w", `${Math.round(nextSidebar)}px`);
        } else if (mode === "right" && noteVisible) {
          const sum = startSidebarW + startNoteW;
          const nextNote = Math.max(minNote, Math.min(sum - minSidebar, startNoteW - dx));
          const nextSidebar = sum - nextNote;
          document.documentElement.style.setProperty("--sidebar-w", `${Math.round(nextSidebar)}px`);
          document.documentElement.style.setProperty("--note-w", `${Math.round(nextNote)}px`);
        }
      };

      const onUp = (ev) => {
        handle.releasePointerCapture?.(ev.pointerId);
        handle.classList.remove("dragging");
        document.body.classList.remove("is-col-resizing");
        handle.removeEventListener("pointermove", onMove);
        handle.removeEventListener("pointerup", onUp);
        handle.removeEventListener("pointercancel", onUp);
        const curSidebar = sidebarCol.getBoundingClientRect().width;
        const curNote = noteVisible && noteCol ? noteCol.getBoundingClientRect().width : undefined;
        savePaneWidths(curSidebar, curNote);
      };

      handle.addEventListener("pointermove", onMove);
      handle.addEventListener("pointerup", onUp);
      handle.addEventListener("pointercancel", onUp);
    });
  }

  attachDrag(resizerLeft, "left");
  attachDrag(resizerRight, "right");
}

initColumnResizer();

const ytLoginDialog = document.getElementById('ytLoginDialog');
document.getElementById('openYtLoginBtn')?.addEventListener('click', () => {
  ytLoginDialog?.showModal();
});
document.getElementById('closeYtLoginBtn')?.addEventListener('click', () => {
  ytLoginDialog?.close();
});
document.getElementById('ytPopupLoginBtn')?.addEventListener('click', () => {
  const w = 520;
  const h = 700;
  const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - w) / 2));
  const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - h) / 2));
  window.open(
    'https://www.youtube.com/',
    'ytLoginPopup',
    `width=${w},height=${h},left=${left},top=${top},noopener=no`
  );
});
document.getElementById('ytReloadPlayerBtn')?.addEventListener('click', () => {
  const seg = lesson.segments[currentIndex];
  if (seg && seg.type !== 'pause' && seg.type !== 'timer') {
    const curTime = playerReady && player && typeof player.getCurrentTime === 'function'
      ? player.getCurrentTime()
      : (seg.start || 0);
    const wasPlaying = playerReady && player && typeof player.getPlayerState === 'function'
      && player.getPlayerState() === YT.PlayerState.PLAYING;
    createPlayer(curTime, wasPlaying);
  }
  syncChannel.postMessage({ kind: 'RELOAD_REMOTE' });
  broadcastState();
  ytLoginDialog?.close();
});

const settingsDialog = document.getElementById('settingsDialog');
const settingsUpdateDot = document.getElementById('settingsUpdateDot');
const updateStatusBox = document.getElementById('updateStatusBox');
const checkUpdateBtn = document.getElementById('checkUpdateBtn');
const applyUpdateBtn = document.getElementById('applyUpdateBtn');
let latestRemoteVersionInfo = null;

function compareSemver(a, b) {
  const pa = String(a || '0.0.0').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '0.0.0').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i += 1) {
    if ((pa[i] || 0) > (pb[i] || 0)) return 1;
    if ((pa[i] || 0) < (pb[i] || 0)) return -1;
  }
  return 0;
}

async function checkForGitHubUpdates(silent = false) {
  if (!silent && updateStatusBox) {
    updateStatusBox.classList.remove('has-update');
    updateStatusBox.textContent = 'GitHub에서 최신 버전을 확인하는 중...';
  }
  try {
    const res = await fetch(`${GITHUB_VERSION_URL}?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const info = await res.json();
    latestRemoteVersionInfo = info;
    const remoteVer = info.version || APP_VERSION;
    const hasUpdate = compareSemver(remoteVer, APP_VERSION) > 0;
    if (settingsUpdateDot) settingsUpdateDot.hidden = !hasUpdate;
    if (applyUpdateBtn) applyUpdateBtn.hidden = !hasUpdate;
    if (updateStatusBox) {
      updateStatusBox.classList.toggle('has-update', hasUpdate);
      if (hasUpdate) {
        updateStatusBox.innerHTML = `새 버전 <strong>v${escapeHtml(remoteVer)}</strong>이 있습니다.${info.notes ? `<br>${escapeHtml(info.notes)}` : ''}`;
      } else {
        updateStatusBox.textContent = `현재 최신 버전(v${APP_VERSION})을 사용 중입니다.`;
      }
    }
  } catch (err) {
    if (!silent && updateStatusBox) {
      updateStatusBox.textContent = '업데이트 확인에 실패했습니다. 네트워크 연결을 확인해 주세요.';
    }
  }
}

document.getElementById('openSettingsBtn')?.addEventListener('click', () => {
  const curVerEl = document.getElementById('settingsCurrentVersion');
  if (curVerEl) curVerEl.textContent = `v${APP_VERSION}`;
  settingsDialog?.showModal();
  checkForGitHubUpdates(false);
});
document.getElementById('closeSettingsBtn')?.addEventListener('click', () => {
  settingsDialog?.close();
});
checkUpdateBtn?.addEventListener('click', () => {
  checkForGitHubUpdates(false);
});
applyUpdateBtn?.addEventListener('click', async () => {
  applyUpdateBtn.disabled = true;
  applyUpdateBtn.textContent = '업데이트 중...';
  try {
    if (isLocalBridgeServer) {
      const res = await fetch('/api/update', { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || '업데이트 실패');
      if (updateStatusBox) {
        updateStatusBox.textContent = `${data.message || '업데이트 완료!'} 페이지를 새로고침합니다...`;
      }
      setTimeout(() => window.location.reload(), 600);
    } else {
      window.location.reload();
    }
  } catch (err) {
    if (updateStatusBox) {
      updateStatusBox.textContent = `업데이트 적용 중 오류: ${err.message}`;
    }
    applyUpdateBtn.disabled = false;
    applyUpdateBtn.textContent = '지금 업데이트';
  }
});

const transitionDialog = document.getElementById('transitionDialog');
function setSelectedTransitionEffect(effect) {
  const val = TRANSITION_LABELS[effect] ? effect : 'fade';
  const hiddenInput = document.getElementById('inputTransitionEffect');
  if (hiddenInput) hiddenInput.value = val;
  document.querySelectorAll('#transitionPickerGrid .transition-choice').forEach((btn) => {
    btn.classList.toggle('is-selected', btn.dataset.effect === val);
  });
}

document.querySelectorAll('#transitionPickerGrid .transition-choice').forEach((btn) => {
  btn.addEventListener('click', () => setSelectedTransitionEffect(btn.dataset.effect));
});

function syncTransitionDurPresetUI(val) {
  const num = Math.round((Number(val) || 1) * 10) / 10;
  document.querySelectorAll('#transitionDurPresets .dur-preset-btn').forEach((btn) => {
    btn.classList.toggle('is-selected', Number(btn.dataset.dur) === num);
  });
}

document.querySelectorAll('#transitionDurPresets .dur-preset-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const durInput = document.getElementById('inputTransitionDuration');
    if (durInput) durInput.value = btn.dataset.dur;
    syncTransitionDurPresetUI(btn.dataset.dur);
  });
});

document.getElementById('inputTransitionDuration')?.addEventListener('input', (e) => {
  syncTransitionDurPresetUI(e.target.value);
});

function openTransitionModal(segIdx = null) {
  editingTransitionIndex = segIdx;
  const titleEl = document.getElementById('transitionModalTitle');
  const submitBtn = document.getElementById('submitTransitionBtn');
  const durInput = document.getElementById('inputTransitionDuration');
  if (segIdx !== null && lesson.segments[segIdx] && lesson.segments[segIdx].type === 'transition') {
    const seg = lesson.segments[segIdx];
    titleEl.textContent = '장면 전환 편집';
    submitBtn.textContent = '수정 저장';
    setSelectedTransitionEffect(seg.effect);
    durInput.value = String(getItemDuration(seg));
    syncTransitionDurPresetUI(durInput.value);
  } else {
    titleEl.textContent = '장면 전환 추가';
    submitBtn.textContent = '추가';
    setSelectedTransitionEffect('fade');
    durInput.value = '1';
    syncTransitionDurPresetUI(1);
  }
  transitionDialog?.showModal();
}

document.getElementById('addTransitionItemBtn')?.addEventListener('click', () => openTransitionModal(null));
document.getElementById('closeTransitionBtn')?.addEventListener('click', () => transitionDialog?.close());
document.getElementById('cancelTransitionBtn')?.addEventListener('click', () => transitionDialog?.close());
document.getElementById('transitionForm')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const effect = document.getElementById('inputTransitionEffect').value;
  const duration = Math.max(0.1, Math.min(60, Math.round((Number(document.getElementById('inputTransitionDuration').value) || 1) * 10) / 10));
  const title = TRANSITION_LABELS[effect] || '장면 전환';
  if (editingTransitionIndex !== null && lesson.segments[editingTransitionIndex]) {
    lesson.segments[editingTransitionIndex] = {
      ...lesson.segments[editingTransitionIndex],
      type: 'transition',
      effect,
      duration,
      title
    };
  } else {
    insertSegmentAfterSelection({
      id: `seg-${Date.now()}`,
      type: 'transition',
      effect,
      duration,
      title
    });
  }
  saveLesson();
  transitionDialog?.close();
  renderUI();
  broadcastState();
});

const imageDialog = document.getElementById('imageDialog');
function updateImageModalPreview(src) {
  const img = document.getElementById('inputImagePreview');
  const hint = document.getElementById('inputImagePreviewHint');
  if (!img || !hint) return;
  if (src) {
    img.src = src;
    img.hidden = false;
    hint.hidden = true;
  } else {
    img.hidden = true;
    img.removeAttribute('src');
    hint.hidden = false;
  }
}

function openImageModal(segIdx = null) {
  editingImageIndex = segIdx;
  pendingImageDataUrl = '';
  const titleEl = document.getElementById('imageModalTitle');
  const submitBtn = document.getElementById('submitImageBtn');
  const titleInput = document.getElementById('inputImageTitle');
  const urlInput = document.getElementById('inputImageUrl');
  const fileInput = document.getElementById('inputImageFile');
  const durInput = document.getElementById('inputImageDuration');
  const fitInput = document.getElementById('inputImageFit');
  const previewImg = document.getElementById('inputImagePreview');
  if (fileInput) fileInput.value = '';

  if (segIdx !== null && lesson.segments[segIdx] && lesson.segments[segIdx].type === 'image') {
    const seg = lesson.segments[segIdx];
    titleEl.textContent = '그림 편집';
    submitBtn.textContent = '수정 저장';
    titleInput.value = seg.title || '그림 자료';
    if (seg.imageSrc && seg.imageSrc.startsWith('data:')) {
      pendingImageDataUrl = seg.imageSrc;
      urlInput.value = '';
    } else {
      urlInput.value = seg.imageSrc || '';
    }
    durInput.value = String(getItemDuration(seg));
    const fit = seg.imageFit || 'contain';
    if (fitInput) fitInput.value = fit;
    if (previewImg) previewImg.style.objectFit = fit;
    updateImageModalPreview(seg.imageSrc || '');
  } else {
    titleEl.textContent = '그림 추가';
    submitBtn.textContent = '추가';
    titleInput.value = '그림 자료';
    urlInput.value = '';
    durInput.value = '5';
    if (fitInput) fitInput.value = 'contain';
    if (previewImg) previewImg.style.objectFit = 'contain';
    updateImageModalPreview('');
  }
  imageDialog?.showModal();
}

document.getElementById('addImageItemBtn')?.addEventListener('click', () => openImageModal(null));
document.getElementById('closeImageBtn')?.addEventListener('click', () => imageDialog?.close());
document.getElementById('cancelImageBtn')?.addEventListener('click', () => imageDialog?.close());
document.getElementById('inputImageFile')?.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    pendingImageDataUrl = String(reader.result || '');
    document.getElementById('inputImageUrl').value = '';
    updateImageModalPreview(pendingImageDataUrl);
  };
  reader.readAsDataURL(file);
});
document.getElementById('inputImageUrl')?.addEventListener('input', (e) => {
  const val = e.target.value.trim();
  if (val) {
    pendingImageDataUrl = '';
    updateImageModalPreview(val);
  } else {
    updateImageModalPreview(pendingImageDataUrl);
  }
});
document.getElementById('inputImageFit')?.addEventListener('change', (e) => {
  const previewImg = document.getElementById('inputImagePreview');
  if (previewImg) previewImg.style.objectFit = e.target.value || 'contain';
});
document.getElementById('imageForm')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const title = document.getElementById('inputImageTitle').value.trim() || '그림 자료';
  const urlVal = document.getElementById('inputImageUrl').value.trim();
  const imageSrc = pendingImageDataUrl || urlVal;
  if (!imageSrc) {
    alert('이미지 파일을 선택하거나 이미지 URL을 입력해 주세요.');
    return;
  }
  const duration = Math.max(0, Math.round(Number(document.getElementById('inputImageDuration').value) || 0));
  const imageFit = document.getElementById('inputImageFit')?.value || 'contain';
  if (editingImageIndex !== null && lesson.segments[editingImageIndex]) {
    lesson.segments[editingImageIndex] = {
      ...lesson.segments[editingImageIndex],
      type: 'image',
      title,
      imageSrc,
      duration,
      imageFit
    };
  } else {
    insertSegmentAfterSelection({
      id: `seg-${Date.now()}`,
      type: 'image',
      title,
      imageSrc,
      duration,
      imageFit
    });
  }
  saveLesson();
  imageDialog?.close();
  renderUI();
  broadcastState();
});

document.getElementById('togglePlaylistViewBtn')?.addEventListener('click', () => {
  playlistViewMode = playlistViewMode === 'thumb' ? 'list' : 'thumb';
  try {
    localStorage.setItem(PLAYLIST_VIEW_KEY, playlistViewMode);
  } catch (e) {}
  renderSegmentListOnly();
});

document.getElementById('confirmOkBtn')?.addEventListener('click', handleConfirmOkClick);
document.getElementById('confirmCancelBtn')?.addEventListener('click', () => resolveConfirmDialog(false));
document.getElementById('closeConfirmBtn')?.addEventListener('click', () => resolveConfirmDialog(false));
document.getElementById('confirmDialog')?.addEventListener('cancel', (e) => {
  e.preventDefault();
  resolveConfirmDialog(false);
});

setTimeout(() => checkForGitHubUpdates(true), 2500);
renderUI();
