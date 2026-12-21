const APP_VERSION = '1.18.18';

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
  const cancelBtn = document.getElementById('confirmCancelBtn');
  const titleEl = dlg?.querySelector('.modal-header h3');
  if (!dlg || !msgEl || !okBtn) {
    return Promise.resolve(window.confirm(message));
  }
  confirmStep = 1;
  if (titleEl) titleEl.textContent = '삭제 확인';
  msgEl.textContent = message;
  if (cancelBtn) cancelBtn.hidden = false;
  okBtn.textContent = '삭제';
  okBtn.className = 'btn btn-danger';
  if (confirmResolver) {
    confirmResolver(false);
    confirmResolver = null;
  }
  return new Promise((resolve) => {
    confirmResolver = resolve;
    dlg.showModal();
  });
}

function showNoticeDialog(message, title = '안내') {
  const dlg = document.getElementById('confirmDialog');
  const msgEl = document.getElementById('confirmDialogMessage');
  const okBtn = document.getElementById('confirmOkBtn');
  const cancelBtn = document.getElementById('confirmCancelBtn');
  const titleEl = dlg?.querySelector('.modal-header h3');
  if (!dlg || !msgEl || !okBtn) {
    window.alert(message);
    return Promise.resolve();
  }
  confirmStep = 1;
  if (titleEl) titleEl.textContent = title;
  msgEl.textContent = message;
  if (cancelBtn) cancelBtn.hidden = true;
  okBtn.textContent = '확인';
  okBtn.className = 'btn btn-primary';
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
  const titleEl = dlg?.querySelector('.modal-header h3');
  const cancelBtn = document.getElementById('confirmCancelBtn');
  const okBtn = document.getElementById('confirmOkBtn');
  if (titleEl) titleEl.textContent = '삭제 확인';
  if (cancelBtn) cancelBtn.hidden = false;
  if (okBtn) {
    okBtn.textContent = '삭제';
    okBtn.className = 'btn btn-danger';
  }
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
  zoom: '줌 인',
  'cross-dissolve': '디졸브',
  'slide-up': '슬라이드 위로',
  'slide-down': '슬라이드 아래로',
  'wipe-left': '와이프',
  iris: '아이리스'
};
const TRANSITION_ICONS = {
  fade: '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><rect x="3" y="5" width="11" height="14" rx="2" opacity="0.45"/><rect x="10" y="5" width="11" height="14" rx="2"/></svg>',
  flash: '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><path d="M12 2l2.4 5.6L20 10l-5.6 2.4L12 18l-2.4-5.6L4 10l5.6-2.4L12 2z"/></svg>',
  'slide-left': '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><rect x="11" y="4" width="10" height="16" rx="2" opacity="0.35"/><path d="M14 12l-5-4v2.5H3v3h6V16l5-4z" transform="rotate(180 8.5 12)"/></svg>',
  'slide-right': '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><rect x="3" y="4" width="10" height="16" rx="2" opacity="0.35"/><path d="M21 12l-5-4v2.5h-6v3h6V16l5-4z"/></svg>',
  zoom: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>',
  'cross-dissolve': '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><rect x="2" y="5" width="12" height="14" rx="2" opacity="0.55"/><rect x="10" y="5" width="12" height="14" rx="2" opacity="0.75"/></svg>',
  'slide-up': '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><rect x="4" y="3" width="16" height="9" rx="2" opacity="0.35"/><path d="M12 10l-4.5 5H10v6h4v-6h2.5L12 10z"/></svg>',
  'slide-down': '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><rect x="4" y="12" width="16" height="9" rx="2" opacity="0.35"/><path d="M12 14l4.5-5H14V3h-4v6H7.5L12 14z"/></svg>',
  'wipe-left': '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><rect x="3" y="5" width="8" height="14" rx="1.5" opacity="0.35"/><rect x="13" y="5" width="8" height="14" rx="1.5"/><line x1="12" y1="3" x2="12" y2="21" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  iris: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="2" opacity="0.45"/><circle cx="12" cy="12" r="4.5" fill="currentColor" fill-opacity="0.35"/></svg>'
};
const SLOT_FX_CLASSES = [
  'is-incoming',
  'in-zoom',
  'in-slide-left',
  'in-slide-right',
  'in-slide-up',
  'in-slide-down',
  'in-cross-dissolve',
  'in-wipe-left',
  'in-iris',
  'in-fade',
  'in-flash',
  'video-fx-zoom',
  'video-fx-slide-left',
  'video-fx-slide-right',
  'video-fx-slide-up',
  'video-fx-slide-down'
];
let activeTransitionState = { effect: null, duration: 1, token: null };
let transitionAdvanceTimer = null;
let editingTransitionIndex = null;
const PLAYLIST_VIEW_KEY = 'tube_curator_playlist_view';
const _savedPlaylistView = localStorage.getItem(PLAYLIST_VIEW_KEY);
let playlistViewMode = ['list', 'compact', 'card', 'thumb'].includes(_savedPlaylistView)
  ? _savedPlaylistView
  : 'list';
const UP_NEXT_KEY = 'tube_curator_up_next';
const UP_NEXT_LEAD_SECONDS = 5;
let upNextEnabled = localStorage.getItem(UP_NEXT_KEY) === 'true';
const YT_ERROR_LABELS = {
  2: '잘못된 영상 ID',
  5: 'HTML5 재생 오류',
  100: '삭제/비공개 영상',
  101: '임베드 재생 금지',
  150: '임베드 재생 금지',
  153: '임베드 재생 차단'
};
let playerToastTimer = null;
let errorSkipTimer = null;
let consecutiveErrorSkips = 0;
let undoState = null;
let undoToastTimer = null;

function hideUndoToast() {
  const el = document.getElementById('undoToast');
  if (undoToastTimer) {
    clearTimeout(undoToastTimer);
    undoToastTimer = null;
  }
  undoState = null;
  if (el) el.hidden = true;
}

function showUndoToast(message, snapshot, durationMs = 5000) {
  const el = document.getElementById('undoToast');
  const msgEl = document.getElementById('undoToastMessage');
  if (!el || !msgEl) return;
  if (undoToastTimer) {
    clearTimeout(undoToastTimer);
    undoToastTimer = null;
  }
  undoState = snapshot;
  msgEl.textContent = message;
  el.hidden = false;
  undoToastTimer = setTimeout(() => {
    hideUndoToast();
  }, durationMs);
}

function captureSegmentUndoSnapshot(wasDelete = false) {
  return {
    fileId: typeof fileStore !== 'undefined' && fileStore ? fileStore.activeFileId : null,
    segments: JSON.parse(JSON.stringify(lesson.segments)),
    currentIndex,
    wasDelete
  };
}

function performUndo() {
  if (!undoState) return false;
  const activeFileId = typeof fileStore !== 'undefined' && fileStore ? fileStore.activeFileId : null;
  if (undoState.fileId !== activeFileId) {
    hideUndoToast();
    return false;
  }
  const snapshot = undoState;
  hideUndoToast();
  lesson.segments = snapshot.segments;
  currentIndex = Math.max(0, Math.min(snapshot.currentIndex, lesson.segments.length - 1));
  saveLesson();
  if (snapshot.wasDelete) {
    playSegment(currentIndex, false);
  } else {
    renderUI();
    broadcastState();
  }
  return true;
}

function showPlayerToast(message, durationMs = 3000) {
  const el = document.getElementById('playerToast');
  if (!el) return;
  if (playerToastTimer) {
    clearTimeout(playerToastTimer);
    playerToastTimer = null;
  }
  el.textContent = message;
  el.hidden = false;
  playerToastTimer = setTimeout(() => {
    playerToastTimer = null;
    el.hidden = true;
  }, durationMs);
}

function handlePlayerError(errorCode) {
  hideUpNextBanner();
  if (errorSkipTimer) return;
  const currentSeg = lesson.segments[currentIndex];
  const segTitle = currentSeg && currentSeg.title ? `"${currentSeg.title}" ` : '';
  const reason = YT_ERROR_LABELS[errorCode] || `오류 코드 ${errorCode}`;
  const autoAdvanceEl = document.getElementById('autoAdvanceToggle');
  const autoAdvance = Boolean(autoAdvanceEl && autoAdvanceEl.checked);
  const activeCount = autoAdvance
    ? lesson.segments.filter((s) => s && s.autoPlay !== false).length
    : lesson.segments.length;

  consecutiveErrorSkips += 1;
  if (activeCount > 0 && consecutiveErrorSkips >= activeCount) {
    consecutiveErrorSkips = 0;
    showPlayerToast(`재생 불가(${reason}) — 연속 실패가 활성 항목 수(${activeCount}개)에 도달해 자동 이동을 중단했습니다`, 4500);
    return;
  }

  const nextIdx = getUpNextTargetIndex(currentIndex);
  if (nextIdx !== -1) {
    showPlayerToast(`${segTitle}재생 불가(${reason}) → 다음 항목으로 이동`, 2600);
    errorSkipTimer = setTimeout(() => {
      errorSkipTimer = null;
      playSegment(nextIdx, true);
    }, 1500);
  } else {
    consecutiveErrorSkips = 0;
    showPlayerToast(`${segTitle}재생 불가(${reason}) — 이동할 다음 항목이 없습니다`, 4000);
  }
}
const VIEW_THUMB_ICON_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M4 11h5V5H4v6zm0 7h5v-6H4v6zm6 0h5v-6h-5v6zm6 0h5v-6h-5v6zm-6-7h5V5h-5v6zm6-6v6h5V5h-5z"/></svg>';
const VIEW_CARD_ICON_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm0 2v7h16V6H4zm0 9v3h16v-3H4z"/></svg>';
const VIEW_LIST_ICON_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M3 13h2v-2H3v2zm0 4h2v-2H3v2zm0-8h2V7H3v2zm4 4h14v-2H7v2zm0 4h14v-2H7v2zM7 7v2h14V7H7z"/></svg>';
const VIEW_COMPACT_ICON_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M3 6h18v2H3V6zm0 5h18v2H3v-2zm0 5h18v2H3v-2z"/></svg>';

function updatePlaylistViewUI() {
  const listEl = document.getElementById('segmentList');
  const btn = document.getElementById('togglePlaylistViewBtn');
  if (listEl) {
    listEl.classList.toggle('view-compact', playlistViewMode === 'compact');
    listEl.classList.toggle('view-list', playlistViewMode === 'list');
    listEl.classList.toggle('view-card', playlistViewMode === 'card');
    listEl.classList.toggle('view-thumb', playlistViewMode === 'thumb');
  }
  if (btn) {
    if (playlistViewMode === 'card') {
      btn.innerHTML = VIEW_CARD_ICON_SVG;
      btn.title = '보기 전환: 카드 뷰 (클릭하여 썸네일형)';
    } else if (playlistViewMode === 'list') {
      btn.innerHTML = VIEW_LIST_ICON_SVG;
      btn.title = '보기 전환: 리스트형 (클릭하여 컴팩트 모드)';
    } else if (playlistViewMode === 'compact') {
      btn.innerHTML = VIEW_COMPACT_ICON_SVG;
      btn.title = '보기 전환: 컴팩트 모드 (클릭하여 카드 뷰)';
    } else {
      btn.innerHTML = VIEW_THUMB_ICON_SVG;
      btn.title = '보기 전환: 썸네일형 (클릭하여 리스트형)';
    }
    btn.setAttribute('aria-label', btn.title);
  }
}
const FILE_SCHEMA_VERSION = 2;
const GITHUB_VERSION_URL = 'https://raw.githubusercontent.com/netsci10-web/CutTube/main/version.json';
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
  const rawSpeed = Number(s.speed);
  const speed = [0.75, 1, 1.25, 1.5, 2].includes(rawSpeed) ? rawSpeed : 1;
  const rawVol = s.volume;
  const parsedVol = rawVol !== null && rawVol !== undefined && rawVol !== '' ? Number(rawVol) : 100;
  const volume = Number.isFinite(parsedVol) ? Math.max(0, Math.min(100, Math.round(parsedVol))) : 100;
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
    thumbDuration,
    speed,
    volume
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

const EARTH_LANDFORMS_SEED_KEY = 'tube_curator_seeded_landforms_v1';
const EARTH_LANDFORMS_FILE_ID = 'builtin-earth-landforms-v1';

let fileStore = loadFileStore();
let lesson = getActiveFile();
let currentIndex = lesson && Array.isArray(lesson.segments) && lesson.segments.length > 0
  ? Math.min(Math.max(0, Number(lesson.lastIndex) || 0), lesson.segments.length - 1)
  : 0;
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
let currentVolume = 100;
let speedIndex = 0;
const QUALITY_OPTIONS = [
  { key: 'default', label: '자동' },
  { key: 'hd1080', label: '1080p' },
  { key: 'hd720', label: '720p' },
  { key: 'large', label: '480p' },
  { key: 'medium', label: '360p' }
];
let qualityIndex = 0;

function createEarthLandformsLesson() {
  return normalizeLessonFile({
    id: EARTH_LANDFORMS_FILE_ID,
    group: '과학',
    badge: '과학 · 지구의 지형',
    title: '지구의 여러 지형: 산·들·바다·호수·사막·화산·빙하',
    note: `<h4>지구의 여러 지형 한눈에 정리</h4>
<ul>
  <li><b>산 (Mountain)</b>: 지각 판의 충돌과 횡압력(습곡·단층)으로 땅이 솟아올라 형성된 높은 지형</li>
  <li><b>들 / 평야 (Plain)</b>: 하천이 운반한 모래와 흙이 쌓여 만들어진 넓고 평탄한 지형(선상지·범람원·삼각주)</li>
  <li><b>바다 (Ocean / Coast)</b>: 지구 표면의 약 71%를 차지하며, 파도의 침식과 퇴적으로 해식 절벽·갯벌·해안 단구 등을 형성</li>
  <li><b>호수 (Lake)</b>: 지각 변동, 화산 분화구, 빙하, 하천 변화, 사주(석호) 등에 의해 물이 고여 만들어진 지형</li>
  <li><b>사막 (Desert)</b>: 증발량이 강수량보다 훨씬 많아 건조하며, 큰 일교차의 풍화와 바람의 작용으로 형성</li>
  <li><b>화산 (Volcano)</b>: 지하의 마그마가 지표로 분출하면서 용암과 화산재가 쌓여 만들어진 지형</li>
  <li><b>빙하 (Glacier)</b>: 높은 산이나 극지방에 쌓인 눈이 굳어 움직이며 U자곡·피오르 등을 깎아내는 얼음 지형</li>
</ul>`,
    segments: [
      {
        id: 'landform-mountain',
        type: 'video',
        videoId: 'IPYnLvHRKkc',
        title: '1. 산 — 세계적인 산맥과 형성 과정',
        channel: '어쩌다사회선생님',
        start: 0,
        end: 216,
        useCaptions: false
      },
      {
        id: 'landform-plain',
        type: 'video',
        videoId: 'ShOODgF9AxQ',
        title: '2. 들(평야) — 하천이 만든 범람원과 평야',
        channel: 'EBSi',
        start: 0,
        end: 180,
        useCaptions: false
      },
      {
        id: 'landform-ocean',
        type: 'video',
        videoId: 'UEiaYCJvulg',
        title: '3. 바다 — 파도가 만든 해식 절벽·대지·해안 단구',
        channel: '국가지질공원',
        start: 0,
        end: 67,
        useCaptions: false
      },
      {
        id: 'landform-lake',
        type: 'video',
        videoId: 'n780Ayouspg',
        title: '4. 호수 — 바다에 생긴 호수 석호의 신비',
        channel: '생물누리TV',
        start: 0,
        end: 244,
        useCaptions: false
      },
      {
        id: 'landform-desert',
        type: 'video',
        videoId: 'eBJ9mIFxJuU',
        title: '5. 사막 — 사막의 형성 원인',
        channel: '여니소리',
        start: 0,
        end: 139,
        useCaptions: false
      },
      {
        id: 'landform-volcano',
        type: 'video',
        videoId: 'Fr5n_yhjcDA',
        title: '6. 화산 — 화산이 폭발하는 원리',
        channel: 'EBS 컬렉션 - 사이언스',
        start: 0,
        end: 138,
        useCaptions: false
      },
      {
        id: 'landform-glacier',
        type: 'video',
        videoId: 'm4RUE8UOxA8',
        title: '7. 빙하 — 빙하는 어떻게 만들어질까?',
        channel: '극지 톡톡',
        start: 0,
        end: 173,
        useCaptions: false
      }
    ]
  }, '지구의 여러 지형: 산·들·바다·호수·사막·화산·빙하', '과학', 0);
}

function ensureEarthLandformsLesson(store) {
  if (!store || !Array.isArray(store.files) || !Array.isArray(store.groups)) return false;
  let changed = false;
  let alreadySeeded = false;
  try {
    alreadySeeded = localStorage.getItem(EARTH_LANDFORMS_SEED_KEY) === '1';
  } catch (e) {}

  if (!alreadySeeded) {
    if (!store.groups.includes('과학')) {
      store.groups.push('과학');
      changed = true;
    }
    const exists = store.files.some((f) => f && f.id === EARTH_LANDFORMS_FILE_ID);
    if (!exists) {
      store.files.push(createEarthLandformsLesson());
      changed = true;
    }
    try {
      localStorage.setItem(EARTH_LANDFORMS_SEED_KEY, '1');
    } catch (e) {}
  } else {
    // Update previously seeded mountain video if still on the old videoId
    const builtin = store.files.find((f) => f && f.id === EARTH_LANDFORMS_FILE_ID);
    if (builtin && Array.isArray(builtin.segments)) {
      const mSeg = builtin.segments.find((s) => s && s.id === 'landform-mountain' && s.videoId === 'rw7EkTIyinY');
      if (mSeg) {
        mSeg.videoId = 'IPYnLvHRKkc';
        mSeg.title = '1. 산 — 세계적인 산맥과 형성 과정';
        mSeg.channel = '어쩌다사회선생님';
        mSeg.start = 0;
        mSeg.end = 216;
        changed = true;
      }
    }
  }

  if (changed) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch (e) {}
  }
  return changed;
}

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
        ensureEarthLandformsLesson(parsed);
        return parsed;
      }
    }
  } catch (e) {
    console.warn('Failed to load file store:', e);
  }
  const initialFile = createEmptyLesson('새 강의', '일반', '기본 그룹');
  const store = {
    activeFileId: initialFile.id,
    groups: ['기본 그룹'],
    files: [initialFile]
  };
  ensureEarthLandformsLesson(store);
  return store;
}

function getActiveFile() {
  const found = fileStore.files.find((f) => f.id === fileStore.activeFileId);
  return found || fileStore.files[0];
}

let lessonSyncSeq = 1;
let lastBroadcastLessonSeq = -1;
const REPEAT_MODE_KEY = 'tube_curator_repeat_mode';
const _savedRepeat = localStorage.getItem(REPEAT_MODE_KEY);
let repeatMode = ['off', 'one', 'all'].includes(_savedRepeat) ? _savedRepeat : 'off';

function updateRepeatModeUI() {
  const btn = document.getElementById('repeatModeBtn');
  if (!btn) return;
  btn.classList.toggle('is-repeat-one', repeatMode === 'one');
  btn.classList.toggle('is-repeat-all', repeatMode === 'all');
  if (repeatMode === 'one') {
    btn.title = '반복 모드: 현재 구간 반복 (클릭하여 전체 반복)';
  } else if (repeatMode === 'all') {
    btn.title = '반복 모드: 전체 반복 (클릭하여 꺼짐)';
  } else {
    btn.title = '반복 모드: 꺼짐 (클릭하여 현재 구간 반복)';
  }
  btn.setAttribute('aria-label', btn.title);
}

window.addEventListener('offline', () => {
  showPlayerToast('인터넷 연결이 끊겼습니다. 연결이 복구되면 다시 재생해 주세요.', 5000);
});
window.addEventListener('online', () => {
  showPlayerToast('인터넷 연결이 복구되었습니다.', 2500);
});

let lastSegmentLoadAt = 0;
let autoplayCheckTimer = null;
let pendingSeekTarget = null;
let pendingSeekUntil = 0;

function syncSegmentOrders() {
  if (!lesson || !Array.isArray(lesson.segments)) return;
  lesson.segments.forEach((s, idx) => {
    if (s && typeof s === 'object') s.order = idx;
  });
  const cur = lesson.segments[currentIndex];
  lesson.activeSegmentId = cur && cur.id ? cur.id : null;
}

function saveLesson() {
  if (typeof lesson !== 'undefined' && lesson && Array.isArray(lesson.segments)) {
    lesson.lastIndex = Math.max(0, Math.min(currentIndex, Math.max(0, lesson.segments.length - 1)));
    syncSegmentOrders();
  }
  lessonSyncSeq += 1;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fileStore));
  } catch (e) {
    console.warn('Failed to save lesson:', e);
    showPlayerToast('저장 공간이 부족해 변경사항을 저장하지 못했습니다. JSON으로 백업하거나 큰 이미지를 줄여 주세요.', 5000);
  }
}

function selectFile(fileId, switchTabToPlaylist = false) {
  const found = fileStore.files.find((f) => f.id === fileId);
  if (!found) return;
  fileStore.activeFileId = found.id;
  lesson = found;
  let targetIdx = 0;
  if (lesson.segments.length > 0) {
    const firstVideoIdx = lesson.segments.findIndex((s) => s && s.type !== 'pause' && s.type !== 'timer' && s.type !== 'transition' && s.type !== 'image' && s.videoId);
    const firstMediaIdx = lesson.segments.findIndex(isMediaSegment);
    targetIdx = firstVideoIdx >= 0 ? firstVideoIdx : (firstMediaIdx >= 0 ? firstMediaIdx : 0);
  }
  currentIndex = targetIdx;
  saveLesson();
  if (lesson.segments.length > 0) {
    playSegment(targetIdx, false);
    updatePlayPauseButton(false);
  } else {
    renderUI();
    updatePlayPauseButton(false);
    broadcastState();
  }
  if (switchTabToPlaylist) {
    activateTab('playlist');
  }
}

function activateTab(tabName) {
  document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tabName));
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${tabName}`));
  if (typeof renderPlaylistTabsBar === 'function') renderPlaylistTabsBar();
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
    const pathMatch = u.pathname.match(/\/(?:shorts|live|embed)\/([a-zA-Z0-9_-]{11})/);
    if (pathMatch) return pathMatch[1];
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
          consecutiveErrorSkips = 0;
          applyCaptionsModule();
          applyPlaybackSettings();
        }
        broadcastState();
        if (event.data === YT.PlayerState.ENDED) {
          handleSegmentEnd();
        }
      },
      onError: (event) => {
        if (slot !== activeSlot) return;
        handlePlayerError(event.data);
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
    oldEl.classList.remove('is-active', ...SLOT_FX_CLASSES);
  }
  if (newEl) {
    newEl.classList.remove(...SLOT_FX_CLASSES);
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

function syncPlaybackSettingsFromSegment(seg) {
  if (!seg || !isMediaSegment(seg) || seg.type === 'image') return;
  const segSpeed = Number(seg.speed);
  const idx = SPEED_OPTIONS.indexOf(segSpeed);
  speedIndex = idx !== -1 ? idx : 0;
  const segVol = seg.volume;
  const parsedVol = segVol !== null && segVol !== undefined && segVol !== '' ? Number(segVol) : 100;
  currentVolume = Number.isFinite(parsedVol) ? Math.max(0, Math.min(100, Math.round(parsedVol))) : 100;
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
    if (typeof player.setVolume === 'function') {
      player.setVolume(currentVolume);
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

    const now = Number(player.getCurrentTime()) || 0;
    const ytDuration = typeof player.getDuration === 'function' ? Number(player.getDuration()) || 0 : 0;
    const segEnd = Number(seg.end);
    const effectiveEnd = ytDuration > 0 && Number.isFinite(segEnd) && segEnd > ytDuration ? ytDuration : segEnd;
    if (pendingSeekTarget !== null) {
      if (Math.abs(now - pendingSeekTarget) <= 1.2 || Date.now() >= pendingSeekUntil) {
        pendingSeekTarget = null;
        pendingSeekUntil = 0;
      } else {
        updateProgressDisplay(Math.max(0, pendingSeekTarget - (Number(seg.start) || 0)));
        return;
      }
    }
    const elapsed = Math.max(0, now - (Number(seg.start) || 0));
    updateProgressDisplay(elapsed);

    const state = player.getPlayerState();
    updatePlayPauseButton(state === YT.PlayerState.PLAYING);
    if (state === YT.PlayerState.PLAYING) {
      updateUpNextBanner(effectiveEnd - now);
    } else if (state !== YT.PlayerState.BUFFERING) {
      hideUpNextBanner();
    }
    if (state === YT.PlayerState.PLAYING && now >= effectiveEnd && !advancingLock && Date.now() - lastSegmentLoadAt > 800) {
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

function getUpNextTargetIndex(fromIdx) {
  const autoAdvanceEl = document.getElementById('autoAdvanceToggle');
  const autoAdvance = Boolean(autoAdvanceEl && autoAdvanceEl.checked);
  if (autoAdvance) return findNextAutoPlayIndex(fromIdx);
  return fromIdx + 1 < lesson.segments.length ? fromIdx + 1 : -1;
}

function getUpNextPreviewIndex(fromIdx) {
  const autoAdvanceEl = document.getElementById('autoAdvanceToggle');
  const autoAdvance = Boolean(autoAdvanceEl && autoAdvanceEl.checked);
  for (let i = fromIdx + 1; i < lesson.segments.length; i += 1) {
    const s = lesson.segments[i];
    if (!s) continue;
    if (!isMediaSegment(s)) continue;
    if (autoAdvance && s.autoPlay === false) continue;
    return i;
  }
  return -1;
}

function formatUpNextTimeRange(seg) {
  if (!seg) return '';
  if (isMediaSegment(seg) && seg.type !== 'image') {
    return `(${formatTime(Number(seg.start) || 0)} ~ ${formatTime(Number(seg.end) || 0)})`;
  }
  const dur = getItemDuration(seg);
  if (dur > 0) return `(${formatTime(dur)})`;
  return '';
}

function hideUpNextBanner() {
  const banner = document.getElementById('upNextBanner');
  if (!banner) return;
  banner.hidden = true;
  delete banner.dataset.nextIndex;
}

function updateUpNextBanner(remainingSeconds) {
  const banner = document.getElementById('upNextBanner');
  if (!banner) return;
  if (!upNextEnabled) {
    hideUpNextBanner();
    return;
  }
  const currentSeg = lesson.segments[currentIndex];
  if (!currentSeg || (currentSeg.loop && currentSeg.type !== 'pause' && currentSeg.type !== 'timer')) {
    hideUpNextBanner();
    return;
  }
  if (!Number.isFinite(remainingSeconds) || remainingSeconds <= 0 || remainingSeconds > UP_NEXT_LEAD_SECONDS) {
    hideUpNextBanner();
    return;
  }
  const nextIdx = getUpNextPreviewIndex(currentIndex);
  if (nextIdx === -1 || !lesson.segments[nextIdx]) {
    hideUpNextBanner();
    return;
  }
  const nextSeg = lesson.segments[nextIdx];
  const titleEl = document.getElementById('upNextTitle');
  const timeEl = document.getElementById('upNextTime');
  const countdownEl = document.getElementById('upNextCountdown');
  if (titleEl) titleEl.textContent = nextSeg.title || '다음 구간';
  if (timeEl) timeEl.textContent = formatUpNextTimeRange(nextSeg);
  if (countdownEl) countdownEl.textContent = `${Math.ceil(remainingSeconds)}초`;
  banner.dataset.nextIndex = String(nextIdx);
  banner.hidden = false;
}

function handleSegmentEnd() {
  hideUpNextBanner();
  const currentSeg = lesson.segments[currentIndex];
  if (repeatMode === 'one' || (currentSeg && currentSeg.loop && currentSeg.type !== 'pause' && currentSeg.type !== 'timer')) {
    playSegment(currentIndex, true);
    return;
  }
  const autoAdvance = document.getElementById('autoAdvanceToggle').checked;
  let nextAutoIdx = autoAdvance ? findNextAutoPlayIndex(currentIndex) : -1;
  if (autoAdvance && nextAutoIdx === -1 && repeatMode === 'all') {
    nextAutoIdx = findNextAutoPlayIndex(-1);
  }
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
    updateUpNextBanner(remaining);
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
  const safeEffect = TRANSITION_LABELS[effect] ? effect : 'fade';
  const dur = Math.max(0.1, Math.min(60, Number(duration) || 1));
  const token = `fx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const incomingSrc = getPreviewSrcForSegment(incomingSeg);
  activeTransitionState = { effect: safeEffect, duration: dur, token, incomingSrc };
  const isPushSlide = safeEffect === 'slide-left' || safeEffect === 'slide-right' || safeEffect === 'slide-up' || safeEffect === 'slide-down';
  const isOverlayFlash = safeEffect === 'fade' || safeEffect === 'flash';
  const activeEl = getSlotEl(activeSlot);
  const incomingIsVideo = Boolean(
    incomingSeg &&
    incomingSeg.type !== 'image' &&
    incomingSeg.type !== 'pause' &&
    incomingSeg.type !== 'timer' &&
    incomingSeg.type !== 'transition' &&
    incomingSeg.videoId
  );

  // Use dual-slot outgoing (previous last frame) -> incoming (next first frame) for ALL transitions
  if (incomingIsVideo && activeEl) {
    const standby = getStandbySlot();
    const standbyEl = getSlotEl(standby);
    ensureSlotPlayer(standby, incomingSeg.videoId, incomingSeg.start || 0, true, incomingSeg.useCaptions !== false);
    pendingSwapSlot = standby;
    if (standbyEl) {
      standbyEl.classList.remove('is-active', ...SLOT_FX_CLASSES);
      activeEl.classList.remove(...SLOT_FX_CLASSES);
      standbyEl.style.setProperty('--fx-dur', `${dur}s`);
      activeEl.style.setProperty('--fx-dur', `${dur}s`);
      standbyEl.classList.add('is-incoming');
      void standbyEl.offsetWidth;
      void activeEl.offsetWidth;
      if (isPushSlide) {
        activeEl.classList.add(`video-fx-${safeEffect}`);
      }
      standbyEl.classList.add(`in-${safeEffect}`);
    }
    if (isOverlayFlash) {
      const overlay = document.getElementById('transitionOverlay');
      if (overlay) {
        overlay.className = 'transition-overlay';
        overlay.style.setProperty('--fx-dur', `${dur}s`);
        overlay.hidden = false;
        void overlay.offsetWidth;
        overlay.classList.add(`fx-${safeEffect}`);
        setTimeout(() => {
          overlay.hidden = true;
          overlay.className = 'transition-overlay';
        }, dur * 1000 + 180);
      }
    }
    return dur;
  }

  if (activeEl && !isOverlayFlash) {
    const incoming = document.getElementById('slideIncomingPanel');
    const incomingImg = document.getElementById('slideIncomingImg');
    if (incoming && incomingImg) {
      if (incomingSrc) incomingImg.src = incomingSrc;
      incoming.className = 'slide-incoming-panel';
      incoming.style.setProperty('--fx-dur', `${dur}s`);
      incoming.hidden = false;
      activeEl.classList.remove(...SLOT_FX_CLASSES);
      activeEl.style.setProperty('--fx-dur', `${dur}s`);
      void incoming.offsetWidth;
      void activeEl.offsetWidth;
      if (isPushSlide) {
        activeEl.classList.add(`video-fx-${safeEffect}`);
      }
      incoming.classList.add(`in-${safeEffect}`);
      setTimeout(() => {
        activeEl.classList.remove(...SLOT_FX_CLASSES);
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
    overlay.classList.add(`fx-${safeEffect}`);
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

function scheduleAutoplayCheck() {
  if (autoplayCheckTimer) clearTimeout(autoplayCheckTimer);
  autoplayCheckTimer = setTimeout(() => {
    autoplayCheckTimer = null;
    if (document.hidden || !playerReady || !player || typeof player.getPlayerState !== 'function') return;
    const seg = lesson.segments[currentIndex];
    if (!seg || seg.type === 'pause' || seg.type === 'timer' || seg.type === 'transition' || seg.type === 'image') return;
    const st = player.getPlayerState();
    if (st === -1 || st === YT.PlayerState.CUED) {
      showPlayerToast('브라우저 자동 재생이 제한되었습니다. 재생 버튼을 눌러 시작해 주세요.', 3500);
    }
  }, 1800);
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden && playerReady && player) {
    startMonitor();
    broadcastState();
  }
});

function playSegmentAt(index, targetTime, autoplay = true) {
  if (index < 0 || index >= lesson.segments.length) return;
  lastSegmentLoadAt = Date.now();
  if (autoplayCheckTimer) {
    clearTimeout(autoplayCheckTimer);
    autoplayCheckTimer = null;
  }
  hideUpNextBanner();
  if (errorSkipTimer) {
    clearTimeout(errorSkipTimer);
    errorSkipTimer = null;
  }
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
    const isFullDur = true;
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
            syncPlaybackSettingsFromSegment(nSeg);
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
  pendingSeekTarget = clampedTime;
  pendingSeekUntil = Date.now() + 2000;
  captionsEnabled = seg.useCaptions !== false;
  updateCaptionsButtonUI();
  syncPlaybackSettingsFromSegment(seg);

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

    const pState = typeof player.getPlayerState === 'function' ? player.getPlayerState() : -1;
    if (sameVideo && pState !== -1 && typeof player.seekTo === 'function') {
      player.seekTo(clampedTime, true);
      if (captionsChanged) applyCaptionsModule();
      applyPlaybackSettings();
      if (autoplay) {
        player.playVideo();
      } else if (typeof player.pauseVideo === 'function') {
        player.pauseVideo();
      }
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
  if (autoplay) scheduleAutoplayCheck();
  broadcastState();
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
  if (activeGroupTab === oldName) activeGroupTab = trimmed;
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
const OPEN_PLAYLIST_ICON_SVG = '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><path d="M10 17l5-5-5-5v3H4v4h6v3zm10-12h-2v14h2V5z"/></svg>';
let activeGroupTab = null;

function renderPlaylistTabsBar() {
  const tabsList = document.getElementById('playlistTabsList');
  if (!tabsList) return;
  if (!Array.isArray(fileStore.groups) || fileStore.groups.length === 0) {
    fileStore.groups = ['기본 그룹'];
  }
  if (!activeGroupTab || !fileStore.groups.includes(activeGroupTab)) {
    const curFile = getActiveFile();
    activeGroupTab = curFile && fileStore.groups.includes(curFile.group) ? curFile.group : fileStore.groups[0];
  }
  const inFilesView = document.getElementById('tab-files')?.classList.contains('active');
  tabsList.innerHTML = '';
  fileStore.groups.forEach((groupName) => {
    const count = fileStore.files.filter((f) => (f.group || fileStore.groups[0]) === groupName).length;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `playlist-tab-btn${inFilesView && activeGroupTab === groupName ? ' active' : ''}`;
    btn.textContent = `${groupName} (${count})`;
    btn.title = `${groupName} 탭 (더블클릭: 이름 변경)`;
    btn.addEventListener('click', () => {
      activeGroupTab = groupName;
      activateTab('files');
      renderFileList();
    });
    btn.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      renameGroup(groupName);
    });
    btn.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openTabContextMenu(groupName, e.clientX, e.clientY);
    });
    tabsList.appendChild(btn);
  });
}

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

  renderPlaylistTabsBar();

  const visibleGroups = activeGroupTab && fileStore.groups.includes(activeGroupTab)
    ? [activeGroupTab]
    : fileStore.groups;

  visibleGroups.forEach((groupName) => {
    const groupFiles = fileStore.files.filter((f) => (f.group || '미분류') === groupName);
    const groupBox = document.createElement('div');
    groupBox.className = 'file-group-box';
    groupBox.dataset.group = groupName;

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
            <div class="segment-title">· ${escapeHtml(file.title)}</div>
            <div class="segment-meta">
              <span>${escapeHtml(file.badge || '미분류')}</span>
              <span>• ${countMediaSegments(file.segments)}개 구간</span>
            </div>
          </div>
          <div class="file-actions">
            <button class="btn-item-edit btn-open-playlist" title="재생목록 열기" aria-label="재생목록 열기">${OPEN_PLAYLIST_ICON_SVG}</button>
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

    li.addEventListener('click', (e) => {
          if (e.target.closest('.btn-open-playlist')) {
            e.stopPropagation();
            selectFile(file.id, true);
            return;
          }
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
            if (file.id !== fileStore.activeFileId) {
              selectFile(file.id, false);
            }
          }
        });
        li.addEventListener('dblclick', (e) => {
          if (e.target.closest('.btn-open-playlist') || e.target.closest('.btn-edit-file') || e.target.closest('.btn-del-file')) return;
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
  const snapshot = captureSegmentUndoSnapshot(false);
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
  showUndoToast('재생목록 순서를 변경했습니다.', snapshot);
}

function reorderSegment(fromIdx, toIdx) {
  if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || fromIdx >= lesson.segments.length || toIdx >= lesson.segments.length) return;
  const snapshot = captureSegmentUndoSnapshot(false);
  const activeId = lesson.segments[currentIndex]?.id;
  const [moved] = lesson.segments.splice(fromIdx, 1);
  lesson.segments.splice(toIdx, 0, moved);

  if (activeId) {
    const newActiveIdx = lesson.segments.findIndex((s) => s.id === activeId);
    if (newActiveIdx !== -1) currentIndex = newActiveIdx;
  }
  syncSegmentOrders();

  saveLesson();
  renderUI();
  broadcastState();
  showUndoToast('재생목록 순서를 변경했습니다.', snapshot);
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
    empty.className = 'file-group-empty empty-state-card';
    empty.innerHTML = `
      <div class="empty-state-title">재생목록이 비어 있습니다</div>
      <div class="empty-state-desc">첫 유튜브 학습 구간이나 그림 자료를 추가해 수업을 구성해 보세요.</div>
      <div class="empty-state-actions">
        <button type="button" class="btn btn-primary btn-sm" id="emptyAddSegmentBtn">+ 첫 유튜브 구간 추가</button>
      </div>
    `;
    empty.querySelector('#emptyAddSegmentBtn')?.addEventListener('click', () => {
      openSegmentModal(null);
    });
    listEl.appendChild(empty);
    return;
  }

  let mediaSeq = 0;
  lesson.segments.forEach((item, idx) => {
    const isBreak = item.type === 'pause' || item.type === 'timer' || item.type === 'transition';
    if (!isBreak) mediaSeq += 1;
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
      const transitionIconHtml = item.type === 'transition'
        ? `<span class="transition-title-icon" aria-hidden="true">${TRANSITION_ICONS[item.effect] || TRANSITION_ICONS.fade}</span>`
        : '';
      li.innerHTML = `
        <span class="drag-handle" title="드래그하여 순서 변경">⋮⋮</span>
        <label class="break-auto-check" title="연속 재생 포함"><input type="checkbox" class="seg-auto-checkbox" ${item.autoPlay !== false ? 'checked' : ''} /></label>
        <div class="segment-info">
          <div class="segment-title${item.type === 'transition' ? ' has-transition-icon' : ''}" title="${escapeHtml(item.title)}">${transitionIconHtml}<span>${escapeHtml(displayTitle)}</span></div>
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
      const memoText = String(item.memo || item.note || '').trim();
      li.innerHTML = `
        <span class="drag-handle" title="드래그하여 순서 변경">⋮⋮</span>
        <label class="compact-auto-check" title="연속 재생 포함"><input type="checkbox" class="seg-auto-checkbox" ${item.autoPlay !== false ? 'checked' : ''} /></label>
        ${item.imageSrc ? `<div class="segment-thumb-wrap"><img class="segment-thumb" src="${escapeHtml(item.imageSrc)}" alt="" loading="lazy" /><span class="segment-source-badge is-image" title="그림 자료" aria-label="그림 자료">${IMAGE_SOURCE_SVG}</span><label class="segment-auto-check" title="연속 재생 포함"><input type="checkbox" class="seg-auto-checkbox" ${item.autoPlay !== false ? 'checked' : ''} /></label></div>` : ''}
        <div class="segment-info">
          <div class="segment-title" title="${escapeHtml(item.title)}"><span class="segment-order-badge is-image">${mediaSeq}</span>${escapeHtml(item.title)}</div>
          <div class="segment-meta"><span>${desc}</span></div>
          ${memoText ? `<div class="segment-memo">${escapeHtml(memoText)}</div>` : ''}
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
      const memoText = String(item.memo || item.note || '').trim();
      const segSpeed = Number(item.speed) || 1;
      const segVol = item.volume !== null && item.volume !== undefined && item.volume !== '' ? Math.round(Number(item.volume)) : 100;
      const avChips = `${segSpeed !== 1 ? `<span class="seg-av-chip">${segSpeed}x</span>` : ''}${Number.isFinite(segVol) && segVol !== 100 ? `<span class="seg-av-chip">🔊${segVol}%</span>` : ''}`;
      li.innerHTML = `
        <span class="drag-handle" title="드래그하여 순서 변경">⋮⋮</span>
        <label class="compact-auto-check" title="연속 재생 포함"><input type="checkbox" class="seg-auto-checkbox" ${item.autoPlay !== false ? 'checked' : ''} /></label>
        ${thumbUrl ? `<div class="segment-thumb-wrap"><img class="segment-thumb" src="${thumbUrl}" alt="" loading="lazy" /><span class="segment-source-badge is-video" title="유튜브 영상" aria-label="유튜브 영상">${VIDEO_SOURCE_SVG}</span><label class="segment-auto-check" title="연속 재생 포함"><input type="checkbox" class="seg-auto-checkbox" ${item.autoPlay !== false ? 'checked' : ''} /></label>${hasCustomThumb ? `<span class="segment-thumb-badge">${formatTime(Number(item.thumbTime))}</span>` : ''}</div>` : ''}
        <div class="segment-info">
          <div class="segment-title" title="${escapeHtml(item.title)}"><span class="segment-order-badge is-video">${mediaSeq}</span>${escapeHtml(item.title)}</div>
          <div class="segment-meta">
            <span class="segment-meta-channel">${escapeHtml(item.channel)}</span>
            <span>• ${formatTime(item.start)}~${formatTime(item.end)} (${formatTime(getItemDuration(item))})</span>${avChips}
          </div>
          ${memoText ? `<div class="segment-memo">${escapeHtml(memoText)}</div>` : ''}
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
    li.querySelectorAll('.segment-auto-check, .break-auto-check, .compact-auto-check').forEach((lbl) => {
      lbl.addEventListener('click', (e) => {
        e.stopPropagation();
      });
    });
    li.querySelectorAll('.seg-auto-checkbox').forEach((cb) => {
      cb.addEventListener('change', (e) => {
        e.stopPropagation();
        item.autoPlay = Boolean(e.target.checked);
        saveLesson();
        renderSegmentListOnly();
        renderSegmentedTrack();
        updateProgressDisplay(latestElapsed);
        broadcastState();
      });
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
      if (idx !== currentIndex) {
        playSegment(idx, false);
      }
    });
    li.addEventListener('dblclick', (e) => {
      if (e.target.closest('.file-actions, .segment-auto-check, .break-auto-check')) return;
      if (idx === currentIndex) {
        handlePlayPauseClick();
      } else {
        playSegment(idx, true);
      }
    });
    listEl.appendChild(li);
  });
  updateRepeatModeUI();
  const activeItemEl = listEl.querySelector('.segment-item.active');
  if (activeItemEl && typeof activeItemEl.scrollIntoView === 'function') {
    activeItemEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
}

function formatNoteHtml(raw) {
  const text = String(raw || '').trim();
  if (!text) return '<p>이 파일의 수업 활용 요약(학습 노트)을 작성해 주세요.</p>';
  if (/<[a-z][\s\S]*>/i.test(text)) {
    const temp = document.createElement('div');
    temp.innerHTML = text;
    temp.querySelectorAll('script, style, iframe, object, embed, svg, math, form, input, button, textarea, select, link, meta, base').forEach((el) => el.remove());
    temp.querySelectorAll('*').forEach((el) => {
      Array.from(el.attributes).forEach((attr) => {
        const name = attr.name.toLowerCase();
        const val = String(attr.value || '').trim().replace(/[\u0000-\u0020]+/g, '').toLowerCase();
        if (name.startsWith('on')) {
          el.removeAttribute(attr.name);
        } else if ((name === 'href' || name === 'src' || name === 'xlink:href' || name === 'formaction') &&
          (val.startsWith('javascript:') || val.startsWith('vbscript:') || val.startsWith('data:text/html'))) {
          el.removeAttribute(attr.name);
        }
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
  const segCountEl = document.getElementById('segCount');
  if (segCountEl) segCountEl.textContent = mediaCount;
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
  const snapshot = captureSegmentUndoSnapshot(true);
  lesson.segments.splice(idx, 1);
  if (currentIndex >= lesson.segments.length) {
    currentIndex = lesson.segments.length - 1;
  }
  saveLesson();
  playSegment(currentIndex, false);
  showUndoToast(`"${target ? target.title : '항목'}"을(를) 삭제했습니다.`, snapshot);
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

function goHomeScreen() {
  document.querySelectorAll('dialog[open]').forEach((dlg) => {
    try { dlg.close(); } catch (e) {}
  });
  fileEditMode = false;
  playlistEditMode = false;
  activateTab('files');
  if (lesson && Array.isArray(lesson.segments) && lesson.segments.length > 0) {
    playSegment(0, false);
  } else {
    if (playerReady && player && typeof player.pauseVideo === 'function') {
      try { player.pauseVideo(); } catch (e) {}
    }
    renderUI();
    broadcastState();
  }
  const fileContainer = document.getElementById('fileGroupContainer');
  if (fileContainer) fileContainer.scrollTop = 0;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

document.getElementById('backToPlaylistTabsBtn')?.addEventListener('click', () => {
  activateTab('files');
  renderPlaylistTabsBar();
});

document.getElementById('addPlaylistTabBtn')?.addEventListener('click', () => {
  const nextNum = fileStore.groups.length + 1;
  const name = prompt('새 플레이 리스트 탭 이름을 입력하세요:', `플레이 리스트 ${nextNum}`);
  if (!name || !name.trim()) return;
  const trimmed = name.trim();
  if (!fileStore.groups.includes(trimmed)) {
    fileStore.groups.push(trimmed);
  }
  activeGroupTab = trimmed;
  saveLesson();
  activateTab('files');
  renderFileList();
});

const tabContextMenu = document.getElementById('tabContextMenu');
const ctxRenameTabBtn = document.getElementById('ctxRenameTabBtn');
const ctxDeleteTabBtn = document.getElementById('ctxDeleteTabBtn');
let contextMenuGroupName = null;

function hideTabContextMenu() {
  if (tabContextMenu) tabContextMenu.hidden = true;
  contextMenuGroupName = null;
}

function openTabContextMenu(groupName, x, y) {
  if (!tabContextMenu) return;
  contextMenuGroupName = groupName;
  const hasFiles = fileStore.files.some((f) => (f.group || fileStore.groups[0]) === groupName);
  if (ctxDeleteTabBtn) {
    ctxDeleteTabBtn.disabled = fileStore.groups.length <= 1;
    ctxDeleteTabBtn.title = fileStore.groups.length <= 1
      ? '마지막 탭은 삭제할 수 없습니다.'
      : hasFiles
        ? '내용이 있는 탭입니다 (클릭 시 안내)'
        : '이 탭 삭제';
  }
  tabContextMenu.hidden = false;
  const menuW = tabContextMenu.offsetWidth || 140;
  const menuH = tabContextMenu.offsetHeight || 76;
  const left = Math.min(window.innerWidth - menuW - 8, Math.max(8, x));
  const top = Math.min(window.innerHeight - menuH - 8, Math.max(8, y));
  tabContextMenu.style.left = `${left}px`;
  tabContextMenu.style.top = `${top}px`;
}

ctxRenameTabBtn?.addEventListener('click', () => {
  const target = contextMenuGroupName;
  hideTabContextMenu();
  if (target) renameGroup(target);
});

ctxDeleteTabBtn?.addEventListener('click', async () => {
  const target = contextMenuGroupName;
  hideTabContextMenu();
  if (!target || fileStore.groups.length <= 1) return;
  const hasFiles = fileStore.files.some((f) => (f.group || fileStore.groups[0]) === target);
  if (hasFiles) {
    await showNoticeDialog(
      `"${target}" 탭 안에 내용이 있어 삭제할 수 없습니다.\n삭제하려면 먼저 탭 안의 항목을 모두 비워 주세요.`,
      '탭 삭제 불가'
    );
    return;
  }
  if (!(await showConfirmDialog(`"${target}" 탭을 삭제할까요?`))) return;
  fileStore.groups = fileStore.groups.filter((g) => g !== target);
  if (activeGroupTab === target) activeGroupTab = fileStore.groups[0];
  saveLesson();
  renderUI();
});

document.addEventListener('click', (e) => {
  if (tabContextMenu && !tabContextMenu.hidden && !tabContextMenu.contains(e.target)) {
    hideTabContextMenu();
  }
});

const brandHomeBtn = document.getElementById('brandHomeBtn');
brandHomeBtn?.addEventListener('click', goHomeScreen);
brandHomeBtn?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    goHomeScreen();
  }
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
function seekCurrentSegmentBy(deltaSec) {
  const seg = lesson && lesson.segments ? lesson.segments[currentIndex] : null;
  if (!seg || seg.type === 'pause' || seg.type === 'timer' || seg.type === 'transition' || seg.type === 'image') return;
  if (!playerReady || !player || typeof player.getCurrentTime !== 'function' || typeof player.seekTo !== 'function') return;
  const cur = Number(player.getCurrentTime()) || seg.start || 0;
  const minT = Number(seg.start) || 0;
  const maxT = Number(seg.end) > minT ? Number(seg.end) : cur + 60;
  const target = Math.max(minT, Math.min(maxT, cur + deltaSec));
  pendingSeekTarget = target;
  pendingSeekUntil = Date.now() + 2000;
  player.seekTo(target, true);
  updateProgressDisplay(target - minT);
  broadcastState();
}

document.getElementById('back1Btn')?.addEventListener('click', () => seekCurrentSegmentBy(-10));
document.getElementById('fwd1Btn')?.addEventListener('click', () => seekCurrentSegmentBy(10));
document.getElementById('replaySegBtn').addEventListener('click', () => {
  playSegment(currentIndex, true);
});
document.getElementById('toggleMuteBtn')?.addEventListener('click', toggleMute);
document.getElementById('toggleCaptionsBtn').addEventListener('click', toggleCaptions);
document.getElementById('speedBtn').addEventListener('click', () => {
  speedIndex = (speedIndex + 1) % SPEED_OPTIONS.length;
  const seg = lesson.segments[currentIndex];
  if (seg && isMediaSegment(seg) && seg.type !== 'image') {
    seg.speed = SPEED_OPTIONS[speedIndex];
    saveLesson();
    renderSegmentListOnly();
  }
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

let savedNoteRange = null;
function saveCurrentNoteSelection() {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || !noteRichEditorEl) return;
  const range = sel.getRangeAt(0);
  if (noteRichEditorEl.contains(range.commonAncestorContainer)) {
    savedNoteRange = range.cloneRange();
  }
}

function applyNoteColorCommand(cmd, color) {
  if (!noteRichEditorEl || !color) return;
  noteRichEditorEl.focus();
  if (savedNoteRange) {
    const sel = window.getSelection();
    if (sel) {
      sel.removeAllRanges();
      sel.addRange(savedNoteRange);
    }
  }
  try {
    document.execCommand('styleWithCSS', false, true);
  } catch (e) {}
  if (cmd === 'hiliteColor') {
    const ok = document.execCommand('hiliteColor', false, color);
    if (!ok) document.execCommand('backColor', false, color);
  } else {
    document.execCommand(cmd, false, color);
  }
  saveCurrentNoteSelection();
}

const NOTE_SAMPLE_COLORS = [
  '#c00000', '#ff0000', '#ffc000', '#ffff00', '#92d050',
  '#00b050', '#00b0f0', '#0070c0', '#002060', '#7030a0',
  '#ffffff', '#e5e7eb', '#9ca3af', '#374151', '#000000'
];
let activeNoteColorMode = 'foreColor';

const noteColorPaletteBar = document.getElementById('noteColorPaletteBar');
const notePaletteTitle = document.getElementById('notePaletteTitle');
const notePaletteSwatches = document.getElementById('notePaletteSwatches');
const notePaletteClearBtn = document.getElementById('notePaletteClearBtn');
const notePaletteCustomBtn = document.getElementById('notePaletteCustomBtn');
const noteTextColorBtn = document.getElementById('noteTextColorBtn');
const noteBgColorBtn = document.getElementById('noteBgColorBtn');
const noteTextColorInput = document.getElementById('noteTextColorInput');
const noteTextColorBar = document.getElementById('noteTextColorBar');
const noteBgColorInput = document.getElementById('noteBgColorInput');
const noteBgColorBar = document.getElementById('noteBgColorBar');

function openNoteColorPalette(mode) {
  saveCurrentNoteSelection();
  if (!noteColorPaletteBar) return;
  const sameOpen = !noteColorPaletteBar.hidden && activeNoteColorMode === mode;
  if (sameOpen) {
    noteColorPaletteBar.hidden = true;
    return;
  }
  activeNoteColorMode = mode;
  if (notePaletteTitle) notePaletteTitle.textContent = mode === 'hiliteColor' ? '글자 배경색 (형광펜)' : '글자 색';
  if (notePaletteClearBtn) notePaletteClearBtn.hidden = mode !== 'hiliteColor';
  noteColorPaletteBar.hidden = false;
}

if (notePaletteSwatches) {
  notePaletteSwatches.innerHTML = '';
  NOTE_SAMPLE_COLORS.forEach((hex) => {
    const sw = document.createElement('button');
    sw.type = 'button';
    sw.className = 'note-swatch-btn';
    sw.style.background = hex;
    sw.title = hex;
    sw.setAttribute('aria-label', `색상 ${hex}`);
    sw.addEventListener('mousedown', (e) => e.preventDefault());
    sw.addEventListener('click', () => {
      if (activeNoteColorMode === 'hiliteColor') {
        if (noteBgColorBar) noteBgColorBar.style.background = hex;
        if (noteBgColorInput) noteBgColorInput.value = hex;
        applyNoteColorCommand('hiliteColor', hex);
      } else {
        if (noteTextColorBar) noteTextColorBar.style.background = hex;
        if (noteTextColorInput) noteTextColorInput.value = hex;
        applyNoteColorCommand('foreColor', hex);
      }
      if (noteColorPaletteBar) noteColorPaletteBar.hidden = true;
    });
    notePaletteSwatches.appendChild(sw);
  });
}

noteTextColorBtn?.addEventListener('mousedown', (e) => {
  e.preventDefault();
  saveCurrentNoteSelection();
});
noteTextColorBtn?.addEventListener('click', () => openNoteColorPalette('foreColor'));

noteBgColorBtn?.addEventListener('mousedown', (e) => {
  e.preventDefault();
  saveCurrentNoteSelection();
});
noteBgColorBtn?.addEventListener('click', () => openNoteColorPalette('hiliteColor'));

notePaletteClearBtn?.addEventListener('mousedown', (e) => e.preventDefault());
notePaletteClearBtn?.addEventListener('click', () => {
  applyNoteColorCommand('hiliteColor', 'transparent');
  if (noteBgColorBar) noteBgColorBar.style.background = 'transparent';
  if (noteColorPaletteBar) noteColorPaletteBar.hidden = true;
});

notePaletteCustomBtn?.addEventListener('mousedown', (e) => {
  e.preventDefault();
  saveCurrentNoteSelection();
});
notePaletteCustomBtn?.addEventListener('click', () => {
  if (activeNoteColorMode === 'hiliteColor') {
    noteBgColorInput?.click();
  } else {
    noteTextColorInput?.click();
  }
});

noteTextColorInput?.addEventListener('input', (e) => {
  const color = e.target.value;
  if (noteTextColorBar) noteTextColorBar.style.background = color;
  applyNoteColorCommand('foreColor', color);
});

noteBgColorInput?.addEventListener('input', (e) => {
  const color = e.target.value;
  if (noteBgColorBar) noteBgColorBar.style.background = color;
  applyNoteColorCommand('hiliteColor', color);
});

noteRichEditorEl?.addEventListener('keyup', saveCurrentNoteSelection);
noteRichEditorEl?.addEventListener('mouseup', saveCurrentNoteSelection);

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
    const segSpeedEl = document.getElementById('inputSpeed');
    if (segSpeedEl) segSpeedEl.value = String(SPEED_OPTIONS.includes(Number(seg.speed)) ? Number(seg.speed) : 1);
    const segVol = seg.volume !== null && seg.volume !== undefined && seg.volume !== '' ? Math.max(0, Math.min(100, Math.round(Number(seg.volume)))) : 100;
    const segVolEl = document.getElementById('inputVolume');
    const segVolValEl = document.getElementById('inputVolumeVal');
    if (segVolEl) segVolEl.value = String(Number.isFinite(segVol) ? segVol : 100);
    if (segVolValEl) segVolValEl.textContent = String(Number.isFinite(segVol) ? segVol : 100);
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
    const segSpeedEl = document.getElementById('inputSpeed');
    if (segSpeedEl) segSpeedEl.value = '1';
    const segVolEl = document.getElementById('inputVolume');
    const segVolValEl = document.getElementById('inputVolumeVal');
    if (segVolEl) segVolEl.value = '100';
    if (segVolValEl) segVolValEl.textContent = '100';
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
  let end = parseTimeInput(document.getElementById('inputEnd').value);
  const title = document.getElementById('inputTitle').value.trim();
  const channel = document.getElementById('inputChannel').value.trim();
  const useCaptions = document.getElementById('inputUseCaptions').checked;
  const rawSpeedVal = Number(document.getElementById('inputSpeed')?.value);
  const speed = SPEED_OPTIONS.includes(rawSpeedVal) ? rawSpeedVal : 1;
  const rawVolVal = Number(document.getElementById('inputVolume')?.value);
  const volume = Number.isFinite(rawVolVal) ? Math.max(0, Math.min(100, Math.round(rawVolVal))) : 100;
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
  if (previewDuration > 0 && end > previewDuration) {
    end = Math.floor(previewDuration);
    if (end <= start) {
      alert(`영상 총 길이(${formatTime(previewDuration)})보다 시작 시간이 크거나 같습니다.`);
      return;
    }
    showPlayerToast(`종료 시간을 영상 총 길이(${formatTime(end)})로 자동 보정했습니다.`, 3000);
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
      speed,
      volume,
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
      speed,
      volume,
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
  const tabName = (activeGroupTab || getActiveFile()?.group || (fileStore.groups && fileStore.groups[0]) || 'cuttube')
    .trim()
    .replace(/[\\/:*?"<>|]/g, '_');
  a.download = `${tabName}-all-files.json`;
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
    let skippedCount = 0;
    const validatedList = importedList.map((item) => {
      const validSegs = (item.segments || []).filter((s) => {
        if (!s || s.type === 'pause' || s.type === 'timer' || s.type === 'transition' || s.type === 'image') return true;
        const okId = typeof s.videoId === 'string' && /^[a-zA-Z0-9_-]{11}$/.test(s.videoId);
        const okTime = Number.isFinite(Number(s.start)) && Number.isFinite(Number(s.end)) && Number(s.end) > Number(s.start);
        if (!okId || !okTime) {
          skippedCount += 1;
          return false;
        }
        return true;
      });
      return { ...item, segments: validSegs };
    });
    let lastId = null;
    validatedList.forEach((item) => {
      fileStore.files.push(item);
      lastId = item.id;
    });
    saveLesson();
    selectFile(lastId, false);
    if (skippedCount > 0) {
      showPlayerToast(`불러오기 완료: 필수 항목이 누락되거나 시간이 잘못된 ${skippedCount}개 구간은 제외되었습니다.`, 4500);
    }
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

  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
    if (undoState) {
      e.preventDefault();
      performUndo();
      return;
    }
  }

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

document.getElementById('transitionPickerGrid')?.addEventListener('click', (e) => {
  const btn = e.target.closest('.transition-choice');
  if (!btn) return;
  setSelectedTransitionEffect(btn.dataset.effect);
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

const IMAGE_FIT_DESCRIPTIONS = {
  fill: '크기에 맞춰 늘리기: 가로·세로 비율을 무시하고 창 크기에 딱 맞게 늘립니다.',
  contain: '이미지 채우기: 원본 비율을 유지하면서 창 안에 전체가 보이도록 가장 크게 맞춥니다 (여백 발생 가능).',
  cover: '비례에 맞춰 채워 자르기: 원본 비율을 유지하며 창을 빈틈없이 채우고, 넘는 부분은 잘라냅니다.'
};

function setImageFitUI(fit) {
  const safeFit = IMAGE_FIT_DESCRIPTIONS[fit] ? fit : 'contain';
  const fitInput = document.getElementById('inputImageFit');
  const previewImg = document.getElementById('inputImagePreview');
  const descEl = document.getElementById('imageFitDesc');
  if (fitInput) fitInput.value = safeFit;
  if (previewImg) previewImg.style.objectFit = safeFit;
  if (descEl) descEl.textContent = IMAGE_FIT_DESCRIPTIONS[safeFit];
  document.querySelectorAll('#imageFitOptions .image-fit-btn').forEach((btn) => {
    const selected = btn.dataset.fit === safeFit;
    btn.classList.toggle('is-selected', selected);
    btn.setAttribute('aria-checked', selected ? 'true' : 'false');
  });
}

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
    setImageFitUI(seg.imageFit || 'contain');
    updateImageModalPreview(seg.imageSrc || '');
  } else {
    titleEl.textContent = '그림 추가';
    submitBtn.textContent = '추가';
    titleInput.value = '그림 자료';
    urlInput.value = '';
    durInput.value = '5';
    setImageFitUI('contain');
    updateImageModalPreview('');
  }
  imageDialog?.showModal();
}

document.getElementById('addImageItemBtn')?.addEventListener('click', () => openImageModal(null));
document.getElementById('closeImageBtn')?.addEventListener('click', () => imageDialog?.close());
document.getElementById('cancelImageBtn')?.addEventListener('click', () => imageDialog?.close());
document.getElementById('inputImageFile')?.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const keepOriginal = file.type === 'image/svg+xml' || file.type === 'image/gif';
  try {
    if (keepOriginal) {
      pendingImageDataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
    } else {
      pendingImageDataUrl = await resizeImageBlobToDataUrl(file, 1600, 0.85);
    }
  } catch (err) {
    pendingImageDataUrl = await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
    });
  }
  const urlInput = document.getElementById('inputImageUrl');
  if (urlInput) urlInput.value = '';
  updateImageModalPreview(pendingImageDataUrl);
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
document.querySelectorAll('#imageFitOptions .image-fit-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    setImageFitUI(btn.dataset.fit || 'contain');
  });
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
  playlistViewMode = playlistViewMode === 'list'
    ? 'compact'
    : playlistViewMode === 'compact'
      ? 'card'
      : playlistViewMode === 'card'
        ? 'thumb'
        : 'list';
  try {
    localStorage.setItem(PLAYLIST_VIEW_KEY, playlistViewMode);
  } catch (e) {}
  renderSegmentListOnly();
});

let preFullscreenScrollTop = 0;
document.addEventListener('fullscreenchange', () => {
  const listEl = document.getElementById('segmentList');
  if (!listEl) return;
  if (document.fullscreenElement) {
    preFullscreenScrollTop = listEl.scrollTop;
  } else {
    requestAnimationFrame(() => {
      listEl.scrollTop = preFullscreenScrollTop;
    });
  }
});

document.getElementById('repeatModeBtn')?.addEventListener('click', () => {
  repeatMode = repeatMode === 'off' ? 'one' : repeatMode === 'one' ? 'all' : 'off';
  try {
    localStorage.setItem(REPEAT_MODE_KEY, repeatMode);
  } catch (e) {}
  updateRepeatModeUI();
  const label = repeatMode === 'one' ? '현재 구간 반복' : repeatMode === 'all' ? '전체 반복' : '반복 꺼짐';
  showPlayerToast(`반복 모드: ${label}`, 1800);
});

document.getElementById('confirmOkBtn')?.addEventListener('click', handleConfirmOkClick);

const THEME_STORAGE_KEY = 'tube_curator_theme';
const APP_THEMES = [
  { id: 'midnight', name: '미드나잇 네이비', bg: '#0b1020', surface: '#131a2e', surface2: '#1b2440', border: '#2a3558', text: '#eef2ff', muted: '#9aa7c7', accent: '#5b8cff', accentHover: '#7aa3ff' },
  { id: 'obsidian', name: '옵시디언 블랙', bg: '#09090b', surface: '#111114', surface2: '#1a1a20', border: '#2e2e38', text: '#f4f4f5', muted: '#a1a1aa', accent: '#6366f1', accentHover: '#818cf8' },
  { id: 'ocean', name: '딥 오션', bg: '#04141c', surface: '#09222f', surface2: '#0f3042', border: '#1d4b63', text: '#e0f2fe', muted: '#7dd3fc', accent: '#06b6d4', accentHover: '#22d3ee' },
  { id: 'forest', name: '포레스트 그린', bg: '#071510', surface: '#0e241c', surface2: '#153429', border: '#255242', text: '#ecfdf5', muted: '#86efac', accent: '#10b981', accentHover: '#34d399' },
  { id: 'amber', name: '앰버 선셋', bg: '#160e08', surface: '#23160d', surface2: '#312013', border: '#543721', text: '#fff7ed', muted: '#fdba74', accent: '#f59e0b', accentHover: '#fbbf24' },
  { id: 'purple', name: '로열 퍼플', bg: '#110a1f', surface: '#1c1232', surface2: '#271a44', border: '#432d73', text: '#f5f3ff', muted: '#c4b5fd', accent: '#a855f7', accentHover: '#c084fc' },
  { id: 'rose', name: '로즈 다크', bg: '#1a0b12', surface: '#28111c', surface2: '#381827', border: '#5c2840', text: '#fff1f2', muted: '#fda4af', accent: '#f43f5e', accentHover: '#fb7185' },
  { id: 'nord', name: '노드 슬레이트', bg: '#1e2430', surface: '#272f3d', surface2: '#323c4d', border: '#455268', text: '#eceff4', muted: '#b0bccf', accent: '#88c0d0', accentHover: '#a3d1df' },
  { id: 'daylight', name: '데이라이트 (밝음)', bg: '#f1f5f9', surface: '#ffffff', surface2: '#e2e8f0', border: '#cbd5e1', text: '#0f172a', muted: '#475569', accent: '#2563eb', accentHover: '#3b82f6' },
  { id: 'paper', name: '웜 페이퍼 (밝음)', bg: '#f5f0e6', surface: '#fdfaf3', surface2: '#ebe3d3', border: '#d6cab4', text: '#292118', muted: '#6b5c49', accent: '#c2410c', accentHover: '#ea580c' }
];

function applyAppTheme(themeId) {
  const theme = APP_THEMES.find((t) => t.id === themeId) || APP_THEMES[0];
  const root = document.documentElement;
  root.style.setProperty('--bg', theme.bg);
  root.style.setProperty('--surface', theme.surface);
  root.style.setProperty('--surface-2', theme.surface2);
  root.style.setProperty('--border', theme.border);
  root.style.setProperty('--text', theme.text);
  root.style.setProperty('--muted', theme.muted);
  root.style.setProperty('--accent', theme.accent);
  root.style.setProperty('--accent-hover', theme.accentHover);
  root.dataset.theme = theme.id;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme.id);
  } catch (e) {}
  document.querySelectorAll('.theme-option-btn').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.themeId === theme.id);
  });
}

(function initThemePicker() {
  const grid = document.getElementById('themeGrid');
  const btn = document.getElementById('themePickerBtn');
  const pop = document.getElementById('themePopover');
  const saved = localStorage.getItem(THEME_STORAGE_KEY) || 'midnight';
  if (grid) {
    grid.innerHTML = '';
    APP_THEMES.forEach((t) => {
      const opt = document.createElement('button');
      opt.type = 'button';
      opt.className = 'theme-option-btn';
      opt.dataset.themeId = t.id;
      opt.innerHTML = `<span class="theme-swatch" style="background:linear-gradient(135deg, ${t.bg} 45%, ${t.accent} 55%);"></span><span>${escapeHtml(t.name)}</span>`;
      opt.addEventListener('click', () => {
        applyAppTheme(t.id);
        if (pop) pop.hidden = true;
      });
      grid.appendChild(opt);
    });
  }
  applyAppTheme(saved);
  btn?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (pop) pop.hidden = !pop.hidden;
  });
  document.addEventListener('click', (e) => {
    if (pop && !pop.hidden && !pop.contains(e.target) && e.target !== btn && !btn?.contains(e.target)) {
      pop.hidden = true;
    }
  });
})();
document.getElementById('confirmCancelBtn')?.addEventListener('click', () => resolveConfirmDialog(false));
document.getElementById('closeConfirmBtn')?.addEventListener('click', () => resolveConfirmDialog(false));
document.getElementById('confirmDialog')?.addEventListener('cancel', (e) => {
  e.preventDefault();
  resolveConfirmDialog(false);
});

const upNextToggleEl = document.getElementById('upNextToggle');
if (upNextToggleEl) {
  upNextToggleEl.checked = upNextEnabled;
  upNextToggleEl.addEventListener('change', (e) => {
    upNextEnabled = Boolean(e.target.checked);
    try {
      localStorage.setItem(UP_NEXT_KEY, String(upNextEnabled));
    } catch (err) {}
    if (!upNextEnabled) hideUpNextBanner();
  });
}

document.getElementById('inputVolume')?.addEventListener('input', (e) => {
  const valEl = document.getElementById('inputVolumeVal');
  if (valEl) valEl.textContent = String(Math.round(Number(e.target.value) || 0));
});

document.getElementById('undoToastBtn')?.addEventListener('click', () => {
  performUndo();
});

document.getElementById('upNextBanner')?.addEventListener('click', (e) => {
  const nextIdx = Number(e.currentTarget.dataset.nextIndex);
  if (Number.isInteger(nextIdx) && nextIdx >= 0 && nextIdx < lesson.segments.length) {
    hideUpNextBanner();
    playSegment(nextIdx, true);
  }
});

setTimeout(() => checkForGitHubUpdates(true), 2500);
renderUI();
