'use strict';

(() => {
  const UX = window.SoriUX;

  /* ===========================
     상수 및 라벨 매핑
     =========================== */
  const STATUS_LABELS = {
    waiting: '대기 중',
    decode: '변환 중',
    run: '전사 중',
    record: '녹음 중',
    done: '완료',
    stopped: '중단됨',
    error: '확인 필요',
  };

  const LANG_LABELS = {
    ko: '한국어',
    '': '언어 자동 감지',
    en: '영어',
    ja: '일본어',
    zh: '중국어',
  };

  const LANG_SHORT = {
    ko: '한국어',
    '': '자동',
    en: '영어',
    ja: '일본어',
    zh: '중국어',
  };

  const UPDATE_FALLBACK_LABELS = {
    idle: '',
    none: '최신 버전',
    latest: '최신 버전',
    'up-to-date': '최신 버전',
    checking: '업데이트 확인 중…',
    available: '업데이트 준비 중',
    downloading: '업데이트 받는 중…',
    downloaded: '종료 시 설치 예정',
    ready: '종료 시 설치 예정',
    error: '업데이트 확인 실패',
    disabled: '',
  };

  const MAX_LIVE_PEAKS = 180;
  const MARK_TOLERANCE_SEC = 0.5;
  const SVG_NS = 'http://www.w3.org/2000/svg';

  /* ===========================
     DOM 참조 수집
     =========================== */
  const $ = (id) => document.getElementById(id);

  const dom = {
    // 사이드바
    btnHome: $('btn-home'),
    sidebarSearch: $('sidebar-search'),
    btnSearchClear: $('btn-search-clear'),
    noteCount: $('note-count'),
    noteFilters: $('note-filters'),
    filterButtons: Array.from(document.querySelectorAll('#note-filters .filter-chip')),
    noteList: $('note-list'),
    noteEmpty: $('note-empty'),
    btnActivity: $('btn-activity'),
    activityDot: $('activity-dot'),
    activityText: $('activity-text'),
    btnFolder: $('btn-folder'),
    appVersion: $('app-version'),
    updateDot: $('update-dot'),
    updateMessage: $('update-message'),
    btnUpdate: $('btn-update'),

    // 주 작업 영역 및 공통
    workspace: $('workspace'),
    toastRegion: $('toast-region'),
    globalDropOverlay: $('global-drop-overlay'),

    // 홈 화면
    viewHome: $('view-home'),
    selectLang: $('select-lang'),
    selectModel: $('select-model'),
    dropZone: $('drop-zone'),
    btnRecord: $('btn-record'),
    btnPick: $('btn-pick'),
    deviceDock: $('device-dock'),
    selectDevice: $('select-device'),
    deviceKindBadge: $('device-kind-badge'),
    btnRefreshDevices: $('btn-refresh-devices'),
    deviceTip: $('device-tip'),
    btnProbe: $('btn-probe'),
    probeLabel: $('probe-label'),
    probeMeterCanvas: $('probe-meter-canvas'),
    probeCountdown: $('probe-countdown'),
    probeStatus: $('probe-status'),

    // 상세 화면 헤더 및 메타
    viewDetail: $('view-detail'),
    noteTitle: $('note-title'),
    btnPin: $('btn-pin'),
    btnReview: $('btn-review'),
    exportMenuAnchor: $('export-menu-anchor'),
    btnExport: $('btn-export'),
    menuExport: $('menu-export'),
    moreMenuAnchor: $('more-menu-anchor'),
    btnMore: $('btn-more'),
    menuMore: $('menu-more'),
    btnRetry: $('btn-retry'),
    btnDelete: $('btn-delete'),
    noteMeta: $('note-meta'),
    noteStatus: $('note-status'),
    btnCancel: $('btn-cancel'),
    noteAlert: $('note-alert'),
    noteAlertText: $('note-alert-text'),

    // 오디오 / 녹음 데크
    playerDeck: $('player-deck'),
    waveWrap: $('wave-wrap'),
    waveCanvas: $('wave-canvas'),
    waveHoverTip: $('wave-hover-tip'),
    btnBack5: $('btn-back5'),
    btnPlay: $('btn-play'),
    btnForward5: $('btn-forward5'),
    iconPlay: $('icon-play'),
    iconPause: $('icon-pause'),
    recBadge: $('rec-badge'),
    recDot: $('rec-dot'),
    recLabel: $('rec-label'),
    deckClock: $('deck-clock'),
    meterWrap: $('meter-wrap'),
    meterCanvas: $('meter-canvas'),
    playSpeed: $('play-speed'),
    btnMark: $('btn-mark'),
    markLabel: $('mark-label'),
    btnPauseRec: $('btn-pause-rec'),
    btnStopRec: $('btn-stop-rec'),

    // 탭 및 패널
    tabButtons: Array.from(document.querySelectorAll('.tab-btn')),
    badgeHighlights: $('badge-highlights'),
    badgeBookmarks: $('badge-bookmarks'),
    panelTranscript: $('panel-transcript'),
    panelMemo: $('panel-memo'),
    panelHighlights: $('panel-highlights'),
    panelBookmarks: $('panel-bookmarks'),

    // 전사문 탭
    findInput: $('find-input'),
    findCount: $('find-count'),
    btnFindPrev: $('btn-find-prev'),
    btnFindNext: $('btn-find-next'),
    btnFindClear: $('btn-find-clear'),
    btnCopy: $('btn-copy'),
    transcriptScroll: $('transcript-scroll'),
    transcriptRows: $('transcript-rows'),
    transcriptEmpty: $('transcript-empty'),
    transcriptHint: $('transcript-hint'),

    // 메모 / 핵심 구간 / 책갈피 탭
    memoInput: $('memo-input'),
    memoStatus: $('memo-status'),
    highlightsList: $('highlights-list'),
    highlightsEmpty: $('highlights-empty'),
    bookmarksList: $('bookmarks-list'),
    bookmarksEmpty: $('bookmarks-empty'),

    // 네이티브 대화상자
    retryDialog: $('retry-dialog'),
    retryDialogForm: $('retry-dialog-form'),
    retryCurrentMeta: $('retry-current-meta'),
    retryLang: $('retry-lang'),
    retryModel: $('retry-model'),
    btnRetryCancel: $('btn-retry-cancel'),
    btnRetryConfirm: $('btn-retry-confirm'),
    modelsDialog: $('models-dialog'),
    deleteDialog: $('delete-dialog'),
    deleteDialogForm: $('delete-dialog-form'),
    deleteNoteName: $('delete-note-name'),
    btnDeleteCancel: $('btn-delete-cancel'),
    btnDeleteConfirm: $('btn-delete-confirm'),
  };

  /* ===========================
     애플리케이션 상태 (개인 데이터는 메모리에만 유지)
     =========================== */
  const state = {
    bridgeReady: false,
    version: '',
    model: 'small',
    lang: 'ko',
    speed: 1,
    devices: [],
    selectedDeviceIndex: null,
    update: { state: 'idle', message: '' },
    updateChecking: false,

    query: '',
    filter: 'all',
    notes: [],
    currentId: null,
    note: null,
    activeTab: 'transcript',
    findQuery: '',
    findMatches: [],
    findMatchPos: -1,
    searchHitRowIndex: -1,

    probe: {
      active: false,
      starting: false,
      stopping: false,
      level: 0,
      remaining: 0,
      message: '',
      callSeq: 0,
      eventSeq: 0,
    },

    activity: {
      id: null,
      progress: '',
      recording: false,
      paused: false,
      pending: 0,
    },

    live: {
      id: null,
      elapsed: 0,
      level: 0,
      peaks: [],
    },

    playback: {
      id: null,
      position: 0,
      playing: false,
    },

    playPos: 0,
    currentRowIndex: -1,

    // 녹음·전사 중 내용 보존 캐시
    lineCache: new Map(),
    showingPreservedId: null,

    // 동시성 및 입력 보호 상태
    listSeq: 0,
    listBusy: false,
    listNeedAgain: false,
    searchTimer: null,
    getSeq: 0,
    noteRefreshBusy: false,
    noteRefreshAgainId: null,
    inFlightSaves: new Map(),
    editingCell: null,
    titleComposing: false,
    memoComposing: false,
    pinSaving: false,
    speedSaving: false,
    dialogTargetId: null,

    reviewOpen: false,
    cancelling: false,
    stopping: false,
    tempStatus: '',
    tempStatusTimer: null,
    hintFeedback: '',
    hintFeedbackTimer: null,
    memoFeedbackTimer: null,

    // 드래그·파형 상호작용
    dragDepth: 0,
    scrubbing: false,
    scrubPos: 0,
    hoverPos: null,
    hoverX: 0,
    waveRaf: 0,
    meterRaf: 0,
    probeMeterRaf: 0,
  };

  const modelView = window.SoriModels.create({
    call: (method, data) => apiCall(method, data),
    choose: (id) => saveSettings({ model: id }),
    toast: (message, isError) => showToast(message, isError),
    errorText: (err) => formatError(err),
  });

  /* ===========================
     유틸리티 함수
     =========================== */
  function stamp(seconds) {
    const safe = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
    const totalSec = Math.floor(Math.round(safe * 1000) / 1000);
    const h = Math.floor(totalSec / 3600);
    const rem = totalSec % 3600;
    const m = Math.floor(rem / 60);
    const s = rem % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return (h > 0 ? pad(h) + ':' : '') + pad(m) + ':' + pad(s);
  }

  function round2(value) {
    return Math.round(Math.max(0, Number(value) || 0) * 100) / 100;
  }

  function formatError(err, fallback) {
    if (err && typeof err.message === 'string' && err.message.trim()) {
      // Electron이 앞에 붙이는 영어 문구는 빼고 엔진이 보낸 안내만 보여 준다.
      return err.message.trim().replace(/^Error invoking remote method '[^']*': (?:\w*Error: )?/, '');
    }
    if (typeof err === 'string' && err.trim()) {
      return err.trim();
    }
    return fallback || '요청을 처리하는 중 오류가 발생했습니다.';
  }

  function normalizeLine(raw) {
    return {
      start: Number(raw && raw.start) || 0,
      end: Number(raw && raw.end) || 0,
      speaker: raw && raw.speaker != null ? String(raw.speaker) : '',
      body: raw && raw.body != null ? String(raw.body) : '',
    };
  }

  function normalizeMatch(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const field =
      raw.field === 'line' || raw.field === 'memo' || raw.field === 'title' ? raw.field : null;
    if (!field) return null;
    const text = raw.text != null ? String(raw.text) : '';
    const hasStart = raw.start !== null && raw.start !== undefined && raw.start !== '';
    const numStart = hasStart ? Number(raw.start) : NaN;
    const start = Number.isFinite(numStart) ? Math.max(0, numStart) : null;
    return { field, text, start };
  }

  function normalizeNote(raw) {
    const lines = Array.isArray(raw && raw.lines) ? raw.lines.map(normalizeLine) : [];
    const highlights = Array.isArray(raw && raw.highlights)
      ? raw.highlights.map(normalizeLine)
      : [];
    const peaks = Array.isArray(raw && raw.peaks)
      ? raw.peaks.map((v) => UX.clamp(Math.round(Number(v) || 0), 0, 255))
      : [];
    const marks = Array.isArray(raw && raw.marks)
      ? raw.marks
          .map((v) => Number(v))
          .filter((v) => Number.isFinite(v) && v >= 0)
          .sort((a, b) => a - b)
      : [];

    return {
      id: String(raw.id),
      title: raw.title != null ? String(raw.title) : '제목 없는 기록',
      created: raw.created != null ? String(raw.created) : '',
      state: raw.state != null ? String(raw.state) : 'done',
      duration: Math.max(0, Number(raw.duration) || 0),
      model: raw.model != null ? String(raw.model) : 'small',
      lang: raw.lang != null ? String(raw.lang) : 'ko',
      memo: raw.memo != null ? String(raw.memo) : '',
      error: raw.error != null ? String(raw.error) : '',
      pinned: Boolean(raw && raw.pinned),
      peaks,
      marks,
      lines,
      highlights,
    };
  }

  function isCurrentNoteActive() {
    return Boolean(state.currentId && state.activity.id === state.currentId);
  }

  function isRecordingCurrentNote() {
    return Boolean(isCurrentNoteActive() && state.activity.recording);
  }

  function isTranscriptEditable() {
    if (!state.note) return false;
    if (isCurrentNoteActive()) return false;
    if (state.note.state === 'waiting') return false;
    if (state.showingPreservedId === state.note.id) return false;
    return true;
  }

  function isAnyDialogOpen() {
    return Boolean(
      (dom.retryDialog && dom.retryDialog.open) ||
        (dom.modelsDialog && dom.modelsDialog.open) ||
        (dom.deleteDialog && dom.deleteDialog.open)
    );
  }

  function getSelectedDevice() {
    if (state.selectedDeviceIndex === null) return null;
    return state.devices.find((d) => d.index === state.selectedDeviceIndex) || null;
  }

  function hasInFlightSave(key) {
    return (state.inFlightSaves.get(key) || 0) > 0;
  }

  function trackedSave(key, taskFn) {
    const nextCount = (state.inFlightSaves.get(key) || 0) + 1;
    state.inFlightSaves.set(key, nextCount);
    return Promise.resolve()
      .then(taskFn)
      .catch((err) => {
        showToast(formatError(err, '변경 내용을 저장하지 못했습니다.'), true);
      })
      .finally(() => {
        const left = (state.inFlightSaves.get(key) || 1) - 1;
        if (left <= 0) {
          state.inFlightSaves.delete(key);
        } else {
          state.inFlightSaves.set(key, left);
        }
      });
  }

  async function apiCall(method, params = {}) {
    if (!state.bridgeReady) {
      throw new Error('앱 연결 인터페이스가 준비되지 않았습니다.');
    }
    return window.sori.call(method, params);
  }

  /* ===========================
     SVG 아이콘 생성 (안전 DOM 전용)
     =========================== */
  function createPinIconSvg() {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'ui-icon');

    const needle = document.createElementNS(SVG_NS, 'path');
    needle.setAttribute('d', 'M12 17v5');
    svg.appendChild(needle);

    const body = document.createElementNS(SVG_NS, 'path');
    body.setAttribute('class', 'pin-body');
    body.setAttribute(
      'd',
      'M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z'
    );
    svg.appendChild(body);
    return svg;
  }

  function createBookmarkMiniSvg() {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'ui-icon');

    const flag = document.createElementNS(SVG_NS, 'path');
    flag.setAttribute('d', 'M6.5 20.5V4.5h12l-2.8 4.8 2.8 4.7h-12');
    svg.appendChild(flag);
    return svg;
  }

  function createCloseIconSvg() {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'ui-icon');
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', 'M7 7l10 10M17 7L7 17');
    svg.appendChild(path);
    return svg;
  }

  /* ===========================
     토스트 알림 및 상태 피드백
     =========================== */
  function showToast(message, isError = false, durationMs = 4200) {
    const text = String(message || '').trim();
    if (!text) return;

    const existing = Array.from(dom.toastRegion.children).find(
      (node) => node.dataset.message === text
    );
    if (existing) {
      existing.remove();
    }

    const toast = document.createElement('div');
    toast.className = 'toast' + (isError ? ' is-error' : '');
    toast.dataset.message = text;
    toast.setAttribute('role', isError ? 'alert' : 'status');

    const body = document.createElement('span');
    body.textContent = text;

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'toast-close';
    closeBtn.setAttribute('aria-label', '알림 닫기');
    closeBtn.textContent = '×';

    let timer = null;
    const dismiss = () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      toast.remove();
    };

    closeBtn.addEventListener('click', dismiss);
    toast.appendChild(body);
    toast.appendChild(closeBtn);
    dom.toastRegion.appendChild(toast);

    while (dom.toastRegion.children.length > 3) {
      dom.toastRegion.firstElementChild.remove();
    }

    if (durationMs > 0) {
      timer = setTimeout(dismiss, durationMs);
    }
  }

  function setTempStatus(text) {
    state.tempStatus = text;
    if (state.tempStatusTimer) clearTimeout(state.tempStatusTimer);
    renderDetailStatus();
    state.tempStatusTimer = setTimeout(() => {
      state.tempStatus = '';
      state.tempStatusTimer = null;
      renderDetailStatus();
    }, 2600);
  }

  function setHintFeedback(text) {
    state.hintFeedback = text;
    if (state.hintFeedbackTimer) clearTimeout(state.hintFeedbackTimer);
    renderTranscriptHint();
    state.hintFeedbackTimer = setTimeout(() => {
      state.hintFeedback = '';
      state.hintFeedbackTimer = null;
      renderTranscriptHint();
    }, 2600);
  }

  /* ===========================
     사이드바 렌더링 및 필터
     =========================== */
  function renderFilterButtons() {
    for (const btn of dom.filterButtons) {
      const active = btn.dataset.filter === state.filter;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
  }

  function setListFilter(filterKey) {
    state.filter = filterKey || 'all';
    renderFilterButtons();
    renderNoteList();
  }

  function resetSidebarSearchAndFilter() {
    if (state.searchTimer) {
      clearTimeout(state.searchTimer);
      state.searchTimer = null;
    }
    state.query = '';
    dom.sidebarSearch.value = '';
    dom.btnSearchClear.hidden = true;
    state.filter = 'all';
    renderFilterButtons();
  }

  function renderNoteList() {
    const allNotes = state.notes;
    const filtered = UX.filterNotes(allNotes, state.filter);
    const query = state.query.trim();

    dom.noteCount.textContent =
      state.filter === 'all' ? String(filtered.length) : filtered.length + '/' + allNotes.length;
    dom.noteList.textContent = '';

    if (filtered.length === 0) {
      dom.noteEmpty.hidden = false;
      dom.noteEmpty.textContent = UX.getEmptyListMessage(allNotes.length, state.filter, query);
      return;
    }

    dom.noteEmpty.hidden = true;
    const frag = document.createDocumentFragment();

    for (const item of filtered) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'note-item' + (item.id === state.currentId ? ' is-selected' : '');
      btn.dataset.noteId = item.id;
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', item.id === state.currentId ? 'true' : 'false');
      btn.title = item.title || '제목 없는 기록';

      // 상단 줄: 제목(정확 일치 유지) + 고정 표시(별도 형제 요소)
      const topEl = document.createElement('span');
      topEl.className = 'note-item-top';

      const titleEl = document.createElement('span');
      titleEl.className = 'note-item-title';
      titleEl.textContent = item.title || '제목 없는 기록';
      topEl.appendChild(titleEl);

      if (item.pinned) {
        const pinBadge = document.createElement('span');
        pinBadge.className = 'note-pin-badge';
        pinBadge.title = '상단 고정됨';
        pinBadge.setAttribute('aria-hidden', 'true');
        pinBadge.appendChild(createPinIconSvg());
        topEl.appendChild(pinBadge);
      }

      // 하단 메타 줄: 날짜 + 책갈피 수 + 길이/상태
      const metaEl = document.createElement('span');
      metaEl.className = 'note-item-meta';

      const dateEl = document.createElement('span');
      dateEl.className = 'note-item-date';
      dateEl.textContent = item.created || '';

      const infoEl = document.createElement('span');
      infoEl.className = 'note-item-info';

      if (item.markCount > 0) {
        const markBadge = document.createElement('span');
        markBadge.className = 'note-mark-badge';
        markBadge.title = '책갈피 ' + item.markCount + '개';
        markBadge.appendChild(createBookmarkMiniSvg());
        const countSpan = document.createElement('span');
        countSpan.textContent = String(item.markCount);
        markBadge.appendChild(countSpan);
        infoEl.appendChild(markBadge);
      }

      if (item.state === 'done') {
        const durEl = document.createElement('span');
        durEl.className = 'note-item-duration';
        durEl.textContent = stamp(item.duration);
        infoEl.appendChild(durEl);
      } else {
        const tagEl = document.createElement('span');
        const stateKey = STATUS_LABELS[item.state] ? item.state : 'waiting';
        tagEl.className = 'note-state-tag is-' + stateKey;

        const dotEl = document.createElement('span');
        dotEl.className = 'state-mini-dot';
        dotEl.setAttribute('aria-hidden', 'true');

        const labelEl = document.createElement('span');
        labelEl.textContent = STATUS_LABELS[stateKey];

        tagEl.appendChild(dotEl);
        tagEl.appendChild(labelEl);
        infoEl.appendChild(tagEl);
      }

      metaEl.appendChild(dateEl);
      metaEl.appendChild(infoEl);
      btn.appendChild(topEl);
      btn.appendChild(metaEl);

      // 검색 시 제목 외(전사문/메모) 일치 발췌문 안전 하이라이트
      if (query && item.match && item.match.field !== 'title' && item.match.text.trim()) {
        const matchRow = document.createElement('span');
        matchRow.className = 'note-item-match';

        const tag = document.createElement('span');
        tag.className =
          'note-match-tag' + (item.match.field === 'memo' ? ' is-memo' : '');
        if (item.match.field === 'memo') {
          tag.textContent = '메모';
        } else if (item.match.start !== null) {
          tag.textContent = stamp(item.match.start);
        } else {
          tag.textContent = '전사문';
        }

        const excerpt = document.createElement('span');
        excerpt.className = 'note-match-text';
        UX.appendHighlightedText(excerpt, item.match.text, query, 'search-excerpt-mark');

        matchRow.appendChild(tag);
        matchRow.appendChild(excerpt);
        btn.appendChild(matchRow);
      }

      frag.appendChild(btn);
    }

    dom.noteList.appendChild(frag);
  }

  function updateSidebarSelection() {
    const items = dom.noteList.querySelectorAll('.note-item');
    for (const el of items) {
      const selected = el.dataset.noteId === state.currentId;
      el.classList.toggle('is-selected', selected);
      el.setAttribute('aria-selected', selected ? 'true' : 'false');
    }
  }

  function updateSidebarItemTitle(id, title) {
    const entry = state.notes.find((n) => n.id === id);
    if (entry) entry.title = title;
    const items = dom.noteList.querySelectorAll('.note-item');
    for (const el of items) {
      if (el.dataset.noteId === id) {
        el.title = title;
        const titleEl = el.querySelector('.note-item-title');
        if (titleEl) titleEl.textContent = title;
        break;
      }
    }
  }

  function renderActivityBanner() {
    const { id, progress, recording, paused, pending } = state.activity;
    dom.btnHome.disabled = !state.bridgeReady || recording;

    if (!id) {
      dom.btnActivity.hidden = true;
      dom.activityText.textContent = '';
      return;
    }

    const baseText =
      progress || (recording ? (paused ? '일시 정지' : '녹음 중') : '전사 진행 중');
    const suffix = pending > 0 ? ' · 대기 ' + pending : '';
    const fullText = baseText + suffix;

    dom.btnActivity.hidden = false;
    dom.activityText.textContent = fullText;
    dom.btnActivity.title = fullText + ' (클릭하여 이동)';

    dom.activityDot.classList.toggle('is-recording', recording && !paused);
    dom.activityDot.classList.toggle('is-paused', recording && paused);
  }

  function renderUpdateStatus() {
    const ver = state.version
      ? state.version.startsWith('v')
        ? state.version
        : 'v' + state.version
      : '';
    dom.appVersion.textContent = ver;

    const uState = (state.update && state.update.state) || 'idle';
    const rawMsg = (state.update && state.update.message) || '';
    const msg = rawMsg || UPDATE_FALLBACK_LABELS[uState] || '';

    dom.updateDot.dataset.state = state.updateChecking ? 'checking' : uState;
    dom.updateMessage.textContent = state.updateChecking ? '업데이트 확인 중…' : msg;
    dom.updateMessage.title = dom.updateMessage.textContent;

    const busy = state.updateChecking || uState === 'checking' || uState === 'downloading';
    dom.btnUpdate.disabled = !state.bridgeReady || busy;
    dom.btnUpdate.textContent = busy ? '확인 중' : '확인';
  }

  /* ===========================
     홈 화면 및 입력 테스트 렌더링
     =========================== */
  function renderHomeOptions() {
    dom.selectLang.value = state.lang;
    modelView.fill(dom.selectModel, state.model);
  }

  function renderDevices() {
    const select = dom.selectDevice;
    select.textContent = '';

    if (state.devices.length === 0) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = '연결된 녹음 장치가 없습니다';
      opt.disabled = true;
      opt.selected = true;
      select.appendChild(opt);
      select.disabled = true;
      select.title = '';
    } else {
      const frag = document.createDocumentFragment();
      for (const dev of state.devices) {
        const opt = document.createElement('option');
        opt.value = String(dev.index);
        const prefix = dev.loopback ? 'PC 소리' : '마이크';
        opt.textContent = prefix + ' · ' + dev.name;
        if (dev.index === state.selectedDeviceIndex) {
          opt.selected = true;
        }
        frag.appendChild(opt);
      }
      select.appendChild(frag);
    }

    renderDeviceTipAndActions();
  }

  function renderDeviceTipAndActions() {
    const dev = getSelectedDevice();
    const hasDevice = Boolean(dev);
    const hasActiveTask = Boolean(state.activity.id);
    const probing = state.probe.active;
    const probeLocked = probing || state.probe.starting || state.probe.stopping;

    dom.btnRecord.disabled = !state.bridgeReady || !hasDevice || hasActiveTask;
    if (!hasDevice) {
      dom.btnRecord.title = '연결된 녹음 장치가 없어 녹음할 수 없습니다.';
    } else if (hasActiveTask) {
      dom.btnRecord.title = '진행 중인 작업이 끝난 뒤 녹음할 수 있습니다.';
    } else {
      dom.btnRecord.title = '선택한 장치로 녹음 시작';
    }
    dom.btnPick.disabled = !state.bridgeReady || state.activity.recording;
    dom.btnRefreshDevices.disabled =
      !state.bridgeReady || state.activity.recording || probeLocked;
    dom.selectDevice.disabled =
      !state.bridgeReady || !hasDevice || state.activity.recording || probeLocked;

    dom.deviceDock.classList.toggle('is-loopback', Boolean(dev && dev.loopback));
    dom.deviceDock.classList.toggle('is-empty', !hasDevice);

    if (!hasDevice) {
      dom.deviceKindBadge.hidden = true;
      dom.selectDevice.title = '';
      dom.deviceTip.textContent =
        '연결된 녹음 장치가 없어 녹음할 수 없습니다. 장치를 연결한 뒤 새로고침하세요. 음성·영상 파일 불러오기는 바로 사용할 수 있습니다.';
    } else if (dev.loopback) {
      dom.deviceKindBadge.hidden = false;
      dom.deviceKindBadge.textContent = 'PC 소리 · 출력만 녹음';
      dom.deviceKindBadge.classList.add('is-loopback');
      dom.selectDevice.title = 'PC 소리 · ' + dev.name;
      dom.deviceTip.textContent =
        '선택한 출력 장치에서 재생되는 PC 소리만 기록합니다. 내 마이크 목소리는 녹음되지 않습니다.';
    } else {
      dom.deviceKindBadge.hidden = false;
      dom.deviceKindBadge.textContent = '마이크 · 주변 대화';
      dom.deviceKindBadge.classList.remove('is-loopback');
      dom.selectDevice.title = '마이크 · ' + dev.name;
      dom.deviceTip.textContent =
        '선택한 마이크로 주변 소리를 기록합니다. 대화를 녹음하기 전 참여자의 동의를 확인하세요.';
    }

    renderProbeControls();
  }

  function renderProbeControls() {
    const hasDevice = Boolean(getSelectedDevice());
    const probing = state.probe.active;
    const busy = state.probe.starting || state.probe.stopping;

    dom.btnProbe.disabled =
      !state.bridgeReady || !hasDevice || state.activity.recording || busy;
    dom.btnProbe.classList.toggle('is-probing', probing);
    dom.probeLabel.textContent = probing ? '테스트 중지' : '입력 테스트';
    dom.btnProbe.title = probing
      ? '진행 중인 입력 테스트 중지'
      : '선택한 장치로 5초간 입력 신호 확인';

    dom.probeCountdown.hidden = !probing;
    dom.probeCountdown.textContent = state.probe.remaining + '초';

    if (!hasDevice) {
      dom.probeStatus.textContent = '연결된 녹음 장치가 없어 입력 테스트를 사용할 수 없습니다.';
      dom.probeStatus.dataset.tone = 'idle';
    } else if (probing) {
      const base = state.probe.message.trim() || '입력 소리를 확인하는 중…';
      dom.probeStatus.textContent = base.includes('저장')
        ? base
        : base + ' · 테스트 소리는 저장되지 않습니다.';
      dom.probeStatus.dataset.tone = 'active';
    } else if (state.probe.message.trim()) {
      dom.probeStatus.textContent = state.probe.message.trim();
      dom.probeStatus.dataset.tone = UX.classifyProbeTone(false, state.probe.message);
    } else {
      dom.probeStatus.textContent =
        '5초간 입력 신호를 확인합니다. 테스트 소리는 저장되지 않습니다.';
      dom.probeStatus.dataset.tone = 'idle';
    }
  }

  function scheduleProbeMeterDraw() {
    if (state.probeMeterRaf) return;
    state.probeMeterRaf = window.requestAnimationFrame(() => {
      state.probeMeterRaf = 0;
      UX.drawSegmentedMeter(dom.probeMeterCanvas, {
        width: 168,
        height: 16,
        segments: 22,
        gap: 2,
        level: state.probe.active ? state.probe.level : 0,
        active: state.probe.active,
      });
    });
  }

  function stopProbeIfActive(sendApi = true) {
    const wasActive = state.probe.active || state.probe.starting;
    if (!wasActive) return;

    state.probe.active = false;
    state.probe.starting = false;
    state.probe.stopping = false;
    state.probe.level = 0;
    state.probe.remaining = 0;
    renderDeviceTipAndActions();
    scheduleProbeMeterDraw();

    if (sendApi && state.bridgeReady) {
      apiCall('probeStop').catch(() => {
        // 이미 종료된 테스트는 조용히 무시
      });
    }
  }

  /* ===========================
     뷰 전환
     =========================== */
  function renderView() {
    const showDetail = Boolean(state.currentId && state.note);
    dom.viewHome.hidden = showDetail;
    dom.viewDetail.hidden = !showDetail;
    updateSidebarSelection();

    if (showDetail) {
      scheduleWaveDraw();
      if (isRecordingCurrentNote()) {
        scheduleMeterDraw();
      }
    } else {
      renderDeviceTipAndActions();
      scheduleProbeMeterDraw();
    }
  }

  /* ===========================
     상세 화면 렌더링
     =========================== */
  function renderDetailHeaderAndMeta() {
    const note = state.note;
    if (!note) return;

    if (
      document.activeElement !== dom.noteTitle &&
      !state.titleComposing &&
      !hasInFlightSave('title:' + note.id)
    ) {
      dom.noteTitle.value = note.title;
    }
    dom.noteTitle.title = note.title || '제목 없는 기록';

    const modelText = modelView.name(note.model);
    const langText =
      LANG_SHORT[note.lang] != null ? LANG_SHORT[note.lang] : (note.lang || '자동').toUpperCase();
    const parts = [note.created, modelText, langText].filter(Boolean);
    if (note.duration > 0 && !isRecordingCurrentNote()) {
      parts.push(stamp(note.duration));
    }
    dom.noteMeta.textContent = parts.join('  ·  ');
    dom.noteMeta.title = dom.noteMeta.textContent;

    renderPinButton();
    renderDetailStatus();
    renderDetailAlert();
    renderDetailControls();
  }

  function renderPinButton() {
    const note = state.note;
    if (!note) return;
    const pinned = Boolean(note.pinned);
    dom.btnPin.setAttribute('aria-pressed', pinned ? 'true' : 'false');
    dom.btnPin.classList.toggle('is-pinned', pinned);
    dom.btnPin.title = pinned ? '고정 해제' : '목록 상단에 고정';
    dom.btnPin.setAttribute('aria-label', pinned ? '고정 해제' : '목록 상단에 고정');
    dom.btnPin.disabled = !state.bridgeReady || state.pinSaving;
  }

  function renderDetailStatus() {
    const note = state.note;
    if (!note) return;

    const active = isCurrentNoteActive();
    const recording = isRecordingCurrentNote();

    let label = '';
    if (state.tempStatus) {
      label = state.tempStatus;
    } else if (active) {
      label = state.activity.progress || STATUS_LABELS[note.state] || '작업 중';
    } else {
      label = STATUS_LABELS[note.state] || note.state;
    }

    dom.noteStatus.textContent = label;
    dom.noteStatus.title = label;
    dom.noteStatus.classList.remove('is-record', 'is-error', 'is-muted');
    if (recording) {
      dom.noteStatus.classList.add('is-record');
    } else if (!active && note.state === 'error') {
      dom.noteStatus.classList.add('is-error');
    } else if (!active && (note.state === 'stopped' || note.state === 'waiting')) {
      dom.noteStatus.classList.add('is-muted');
    }

    const showCancel = active && !recording;
    dom.btnCancel.hidden = !showCancel;
    dom.btnCancel.disabled = state.cancelling;
    dom.btnCancel.textContent = state.cancelling ? '중단하는 중' : '중단';
  }

  function renderDetailAlert() {
    const note = state.note;
    const errorText = note && note.error ? note.error.trim() : '';
    if (!errorText) {
      dom.noteAlert.hidden = true;
      dom.noteAlertText.textContent = '';
      dom.noteAlert.removeAttribute('title');
    } else {
      dom.noteAlert.hidden = false;
      dom.noteAlertText.textContent = errorText;
      dom.noteAlert.title = errorText;
    }
  }

  function renderDetailControls() {
    const note = state.note;
    if (!note) return;

    const active = isCurrentNoteActive();
    const recording = isRecordingCurrentNote();
    const waiting = note.state === 'waiting';
    const hasAudio = note.duration > 0;
    const isPlayingThis = Boolean(state.playback.playing && state.playback.id === note.id);
    const transportDisabled = !state.bridgeReady || !hasAudio || state.activity.recording;

    // 상단 액션 버튼
    renderPinButton();
    dom.btnReview.disabled = !state.bridgeReady || active || waiting || state.reviewOpen;
    dom.btnReview.textContent = state.reviewOpen ? '검토 창 열림…' : '기록 검토';
    dom.btnExport.disabled = !state.bridgeReady || active || waiting;
    dom.btnRetry.disabled = !state.bridgeReady || !hasAudio || Boolean(state.activity.id);
    dom.btnDelete.disabled = !state.bridgeReady || active;

    // 내보내기 메뉴 항목 상태
    const wavItem = dom.menuExport.querySelector('[data-export="wav"]');
    const srtItem = dom.menuExport.querySelector('[data-export="srt"]');
    if (wavItem) wavItem.disabled = !hasAudio;
    if (srtItem) srtItem.disabled = note.lines.length === 0;

    // 데크 시각 상태 및 재생/녹음 제어
    dom.playerDeck.classList.toggle('is-playing', isPlayingThis);
    dom.playerDeck.classList.toggle('is-recording', recording);

    dom.btnBack5.hidden = recording;
    dom.btnBack5.disabled = transportDisabled;

    dom.btnPlay.hidden = recording;
    dom.btnPlay.disabled = transportDisabled;
    dom.btnPlay.classList.toggle('is-playing', isPlayingThis);
    dom.iconPlay.hidden = isPlayingThis;
    dom.iconPause.hidden = !isPlayingThis;
    dom.btnPlay.setAttribute('aria-label', isPlayingThis ? '일시 정지' : '재생');
    dom.btnPlay.title = isPlayingThis ? '일시 정지 (Space)' : '재생 (Space)';

    dom.btnForward5.hidden = recording;
    dom.btnForward5.disabled = transportDisabled;

    dom.playSpeed.hidden = recording;
    dom.playSpeed.disabled = transportDisabled || state.speedSaving;
    dom.playSpeed.value = String(state.speed);

    dom.recBadge.hidden = !recording;
    dom.recBadge.classList.toggle('is-paused', Boolean(state.activity.paused));
    dom.recLabel.textContent = state.activity.paused ? 'PAUSED' : 'REC';
    dom.meterWrap.hidden = !recording;

    // 데크 우측: 책갈피, 녹음 제어
    dom.btnMark.disabled = !state.bridgeReady || (!hasAudio && !recording);
    dom.btnPauseRec.hidden = !recording;
    dom.btnPauseRec.disabled = state.stopping;
    dom.btnPauseRec.textContent = state.activity.paused ? '계속 녹음' : '일시 정지';

    dom.btnStopRec.hidden = !recording;
    dom.btnStopRec.disabled = state.stopping;

    // 파형 상호작용 커서
    dom.waveCanvas.classList.toggle('is-disabled', recording || !hasAudio);

    // 원문 복사 버튼
    dom.btnCopy.disabled = !state.bridgeReady || note.lines.length === 0;

    renderClockAndBookmarkButton();
    renderTranscriptHint();
    updateTranscriptEditability();
    renderTabBadges();
  }

  function renderClockAndBookmarkButton() {
    const note = state.note;
    if (!note) return;

    const recording = isRecordingCurrentNote();
    const curPos = recording
      ? state.live.elapsed
      : state.scrubbing
        ? state.scrubPos
        : state.playPos;

    if (recording) {
      dom.deckClock.textContent = stamp(curPos);
    } else {
      dom.deckClock.textContent = stamp(curPos) + ' / ' + stamp(note.duration);
    }

    dom.waveCanvas.setAttribute(
      'aria-valuemax',
      String(Math.round(recording ? curPos : note.duration))
    );
    dom.waveCanvas.setAttribute('aria-valuenow', String(Math.round(curPos)));

    const isMarkedHere = note.marks.some((m) => Math.abs(m - curPos) < MARK_TOLERANCE_SEC);
    dom.markLabel.textContent = isMarkedHere
      ? '책갈피 삭제'
      : '책갈피 ' + note.marks.length;
  }

  function renderTranscriptHint() {
    if (state.hintFeedback) {
      dom.transcriptHint.textContent = state.hintFeedback;
      dom.transcriptHint.classList.add('is-feedback');
      return;
    }

    dom.transcriptHint.classList.remove('is-feedback');
    const note = state.note;
    if (!note) {
      dom.transcriptHint.textContent = '';
      return;
    }

    if (isRecordingCurrentNote()) {
      dom.transcriptHint.textContent =
        '약 10초 단위의 미리보기입니다. 녹음 종료 후 선택한 모델로 전체 음성을 다시 전사합니다.';
    } else if (state.showingPreservedId === note.id) {
      dom.transcriptHint.textContent =
        '이전 전사 내용을 유지하고 있습니다. 새 전사 결과가 준비되면 차례로 교체됩니다.';
    } else if (isCurrentNoteActive() || note.state === 'waiting') {
      dom.transcriptHint.textContent =
        '작업이 끝나면 화자와 전사문을 클릭해 수정할 수 있습니다.';
    } else {
      dom.transcriptHint.textContent =
        '시각을 눌러 재생하세요. 수정은 자동 저장됩니다. 원문 복사 시 개인정보가 포함됩니다.';
    }
  }

  function renderTabBadges() {
    const note = state.note;
    const hCount = note ? note.highlights.length : 0;
    const mCount = note ? note.marks.length : 0;

    dom.badgeHighlights.hidden = hCount === 0;
    dom.badgeHighlights.textContent = String(hCount);

    dom.badgeBookmarks.hidden = mCount === 0;
    dom.badgeBookmarks.textContent = String(mCount);
  }

  /* ===========================
     전사문 테이블 렌더링, 찾기 순환 및 인라인 편집
     =========================== */
  function renderCellDisplay(cellEl, field, value, query) {
    if (field === 'speaker') {
      const hasValue = value.trim().length > 0;
      cellEl.classList.toggle('is-empty', !hasValue);
      if (hasValue) {
        UX.appendHighlightedText(cellEl, value, query, 'find-mark');
      } else {
        cellEl.textContent = '화자 입력';
      }
    } else {
      UX.appendHighlightedText(cellEl, value, query, 'find-mark');
    }
  }

  function createTranscriptRow(line, index, editable, query) {
    const row = document.createElement('div');
    row.className = 'transcript-row' + (editable ? ' is-editable' : '');
    row.dataset.index = String(index);

    const tsBtn = document.createElement('button');
    tsBtn.type = 'button';
    tsBtn.className = 'ts-btn';
    tsBtn.textContent = stamp(line.start);
    tsBtn.title = stamp(line.start) + '부터 재생';
    tsBtn.disabled = state.activity.recording || !(state.note && state.note.duration > 0);

    const speakerCell = document.createElement('div');
    speakerCell.className = 'cell-speaker';
    speakerCell.dataset.field = 'speaker';
    speakerCell.tabIndex = editable ? 0 : -1;
    renderCellDisplay(speakerCell, 'speaker', line.speaker, query);

    const bodyCell = document.createElement('div');
    bodyCell.className = 'cell-body';
    bodyCell.dataset.field = 'body';
    bodyCell.tabIndex = editable ? 0 : -1;
    renderCellDisplay(bodyCell, 'body', line.body, query);

    row.appendChild(tsBtn);
    row.appendChild(speakerCell);
    row.appendChild(bodyCell);
    return row;
  }

  function renderTranscriptRows(preserveScroll = false) {
    const prevScrollTop = preserveScroll ? dom.transcriptScroll.scrollTop : 0;
    closeCellEdit(true);

    const note = state.note;
    dom.transcriptRows.textContent = '';
    state.currentRowIndex = -1;

    if (!note) {
      dom.transcriptEmpty.hidden = true;
      return;
    }

    const editable = isTranscriptEditable();
    const query = state.findQuery.trim();
    const frag = document.createDocumentFragment();

    for (let i = 0; i < note.lines.length; i++) {
      frag.appendChild(createTranscriptRow(note.lines[i], i, editable, query));
    }

    dom.transcriptRows.appendChild(frag);
    applyTranscriptFind({ preserveIndex: preserveScroll });
    syncCurrentTranscriptRow(false);

    if (
      state.searchHitRowIndex >= 0 &&
      dom.transcriptRows.children[state.searchHitRowIndex]
    ) {
      dom.transcriptRows.children[state.searchHitRowIndex].classList.add('is-search-hit');
    }

    if (preserveScroll) {
      dom.transcriptScroll.scrollTop = prevScrollTop;
    }
  }

  function updateTranscriptEditability() {
    const editable = isTranscriptEditable();
    const canSeek = !state.activity.recording && Boolean(state.note && state.note.duration > 0);
    const rows = dom.transcriptRows.children;

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      row.classList.toggle('is-editable', editable);
      const tsBtn = row.querySelector('.ts-btn');
      if (tsBtn) tsBtn.disabled = !canSeek;
      const cells = row.querySelectorAll('.cell-speaker, .cell-body');
      for (const c of cells) {
        c.tabIndex = editable ? 0 : -1;
      }
    }

    if (!editable && state.editingCell) {
      closeCellEdit(true);
    }
  }

  function clearTranscriptFind() {
    state.findQuery = '';
    state.findMatches = [];
    state.findMatchPos = -1;
    dom.findInput.value = '';
    applyTranscriptFind();
  }

  function renderFindControls() {
    const query = state.findQuery.trim();
    const total = state.findMatches.length;

    dom.btnFindClear.hidden = state.findQuery.length === 0;
    dom.btnFindPrev.hidden = !query;
    dom.btnFindNext.hidden = !query;

    if (!query) {
      dom.findCount.hidden = true;
      dom.findCount.textContent = '';
      dom.findCount.classList.remove('is-empty');
      return;
    }

    dom.findCount.hidden = false;
    if (total === 0) {
      dom.findCount.textContent = '0건';
      dom.findCount.classList.add('is-empty');
      dom.btnFindPrev.disabled = true;
      dom.btnFindNext.disabled = true;
    } else if (state.findMatchPos >= 0 && state.findMatchPos < total) {
      dom.findCount.textContent = state.findMatchPos + 1 + ' / ' + total;
      dom.findCount.classList.remove('is-empty');
      dom.btnFindPrev.disabled = false;
      dom.btnFindNext.disabled = false;
    } else {
      dom.findCount.textContent = total + '건';
      dom.findCount.classList.remove('is-empty');
      dom.btnFindPrev.disabled = false;
      dom.btnFindNext.disabled = false;
    }
  }

  function syncActiveFindRowHighlight() {
    const rows = dom.transcriptRows.children;
    const activeRowIndex =
      state.findMatchPos >= 0 && state.findMatchPos < state.findMatches.length
        ? state.findMatches[state.findMatchPos]
        : -1;

    for (let i = 0; i < rows.length; i++) {
      rows[i].classList.toggle('is-find-active', i === activeRowIndex);
    }
    return activeRowIndex;
  }

  function applyTranscriptFind(options = {}) {
    const note = state.note;
    if (!note) return;

    const query = state.findQuery.trim();
    const lowerQ = query.toLocaleLowerCase();
    const rows = dom.transcriptRows.children;
    const matches = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const line = note.lines[i];
      if (!line) continue;

      row.hidden = false;
      const matched =
        Boolean(lowerQ) &&
        (line.speaker.toLocaleLowerCase().includes(lowerQ) ||
          line.body.toLocaleLowerCase().includes(lowerQ));
      if (matched) matches.push(i);

      const isEditingRow = state.editingCell && state.editingCell.index === i;
      if (!isEditingRow || state.editingCell.field !== 'speaker') {
        const spCell = row.querySelector('.cell-speaker');
        if (spCell) renderCellDisplay(spCell, 'speaker', line.speaker, query);
      }
      if (!isEditingRow || state.editingCell.field !== 'body') {
        const bdCell = row.querySelector('.cell-body');
        if (bdCell) renderCellDisplay(bdCell, 'body', line.body, query);
      }
    }

    state.findMatches = matches;
    if (!query || matches.length === 0) {
      state.findMatchPos = -1;
    } else if (options.preserveIndex) {
      if (state.findMatchPos >= matches.length) {
        state.findMatchPos = matches.length - 1;
      }
    } else {
      // 입력 중에는 첫 Enter가 1번 일치로 바로 탐색하도록 대기(-1)
      state.findMatchPos = -1;
    }

    syncActiveFindRowHighlight();
    renderFindControls();
    updateTranscriptEmptyState();
  }

  function stepTranscriptFind(direction) {
    const note = state.note;
    if (!note || !state.findQuery.trim() || state.findMatches.length === 0) return;

    const total = state.findMatches.length;
    if (state.findMatchPos < 0) {
      state.findMatchPos = direction >= 0 ? 0 : total - 1;
    } else {
      state.findMatchPos = (state.findMatchPos + direction + total) % total;
    }

    const rowIndex = syncActiveFindRowHighlight();
    renderFindControls();

    const rowEl = dom.transcriptRows.children[rowIndex];
    if (rowEl) {
      UX.scrollElementIntoCenter(dom.transcriptScroll, rowEl);
    }

    const line = note.lines[rowIndex];
    if (line && !isRecordingCurrentNote() && note.duration > 0) {
      seekPosition(line.start, false);
    }
  }

  function updateTranscriptEmptyState() {
    const note = state.note;
    if (!note) {
      dom.transcriptEmpty.hidden = true;
      return;
    }

    if (note.lines.length === 0) {
      dom.transcriptEmpty.hidden = false;
      if (isRecordingCurrentNote()) {
        dom.transcriptEmpty.textContent =
          '녹음 중입니다. 약 10초 단위로 미리보기 전사가 나타납니다.';
      } else if (note.state === 'waiting') {
        dom.transcriptEmpty.textContent =
          '전사 대기 중입니다. 차례가 되면 자동으로 시작됩니다.';
      } else if (isCurrentNoteActive() || note.state === 'decode' || note.state === 'run') {
        dom.transcriptEmpty.textContent = '음성을 전사하고 있습니다…';
      } else {
        dom.transcriptEmpty.textContent = '표시할 전사문이 없습니다.';
      }
      return;
    }

    dom.transcriptEmpty.hidden = true;
  }

  function findRowIndexForPosition(pos) {
    const lines = state.note ? state.note.lines : [];
    if (lines.length === 0) return -1;

    let lo = 0;
    let hi = lines.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (lines[mid].start <= pos) {
        lo = mid + 1;
      } else {
        hi = mid;
      }
    }
    return lo - 1;
  }

  function syncCurrentTranscriptRow(shouldScroll) {
    if (!state.note || isRecordingCurrentNote()) return;

    const nextIdx = findRowIndexForPosition(state.playPos);
    if (nextIdx === state.currentRowIndex) return;

    const rows = dom.transcriptRows.children;
    if (state.currentRowIndex >= 0 && rows[state.currentRowIndex]) {
      rows[state.currentRowIndex].classList.remove('is-current');
    }

    state.currentRowIndex = nextIdx;
    if (nextIdx >= 0 && rows[nextIdx]) {
      const targetRow = rows[nextIdx];
      targetRow.classList.add('is-current');

      if (
        shouldScroll &&
        !targetRow.hidden &&
        !state.editingCell &&
        state.activeTab === 'transcript'
      ) {
        const box = dom.transcriptScroll;
        const rowTop = targetRow.offsetTop;
        const rowBottom = rowTop + targetRow.offsetHeight;
        if (rowTop < box.scrollTop || rowBottom > box.scrollTop + box.clientHeight) {
          targetRow.scrollIntoView({ block: 'nearest' });
        }
      }
    }
  }

  function clearSearchHitHighlight() {
    if (state.searchHitRowIndex < 0) return;
    const prevEl = dom.transcriptRows.children[state.searchHitRowIndex];
    if (prevEl) prevEl.classList.remove('is-search-hit');
    state.searchHitRowIndex = -1;
  }

  function applySearchJump(match, searchQuery) {
    const note = state.note;
    if (!note || !match || !searchQuery) return;
    const noteId = note.id;

    if (match.field === 'memo') {
      setActiveTab('memo');
      window.requestAnimationFrame(() => {
        if (!state.note || state.currentId !== noteId) return;
        const val = dom.memoInput.value;
        const idx = val.toLocaleLowerCase().indexOf(searchQuery.toLocaleLowerCase());
        if (idx !== -1) {
          dom.memoInput.setSelectionRange(idx, idx + searchQuery.length);
          dom.memoInput.focus();
        }
      });
      return;
    }

    if (match.field === 'line') {
      setActiveTab('transcript');
      const lines = note.lines;
      let targetIdx = -1;

      if (match.start !== null) {
        targetIdx = lines.findIndex((l) => Math.abs(l.start - match.start) < 0.08);
        if (targetIdx === -1) {
          targetIdx = findRowIndexForPosition(match.start);
        }
      }
      if (targetIdx === -1) {
        const lowerQ = searchQuery.toLocaleLowerCase();
        targetIdx = lines.findIndex(
          (l) =>
            l.body.toLocaleLowerCase().includes(lowerQ) ||
            l.speaker.toLocaleLowerCase().includes(lowerQ)
        );
      }

      const targetTime =
        match.start !== null
          ? match.start
          : targetIdx >= 0 && lines[targetIdx]
            ? lines[targetIdx].start
            : null;

      // 자동 재생 없이 해당 시각으로 탐색
      if (targetTime !== null && !isRecordingCurrentNote() && note.duration > 0) {
        state.playPos = UX.clamp(targetTime, 0, note.duration);
        renderClockAndBookmarkButton();
        scheduleWaveDraw();
        syncCurrentTranscriptRow(false);
      }

      if (targetIdx >= 0) {
        clearSearchHitHighlight();
        state.searchHitRowIndex = targetIdx;
        window.requestAnimationFrame(() => {
          if (!state.note || state.currentId !== noteId) return;
          const rowEl = dom.transcriptRows.children[targetIdx];
          if (rowEl) {
            rowEl.classList.add('is-search-hit');
            UX.scrollElementIntoCenter(dom.transcriptScroll, rowEl);
          }
        });
      }
    }
  }

  function autoResizeTextarea(textarea) {
    textarea.style.height = 'auto';
    textarea.style.height = Math.max(30, textarea.scrollHeight) + 'px';
  }

  function startCellEdit(rowIndex, field) {
    if (!isTranscriptEditable() || !state.note) return;
    const line = state.note.lines[rowIndex];
    if (!line) return;

    if (
      state.editingCell &&
      state.editingCell.index === rowIndex &&
      state.editingCell.field === field
    ) {
      return;
    }

    closeCellEdit(false);

    const rowEl = dom.transcriptRows.children[rowIndex];
    if (!rowEl) return;
    const cellEl = rowEl.querySelector(field === 'speaker' ? '.cell-speaker' : '.cell-body');
    if (!cellEl) return;

    const noteId = state.note.id;
    let editor;

    if (field === 'speaker') {
      editor = document.createElement('input');
      editor.type = 'text';
      editor.className = 'cell-editor-input';
      editor.maxLength = 60;
      editor.placeholder = '화자 이름';
      editor.value = line.speaker;
      editor.setAttribute('aria-label', '화자 수정');
    } else {
      editor = document.createElement('textarea');
      editor.rows = 1;
      editor.className = 'cell-editor-textarea';
      editor.value = line.body;
      editor.setAttribute('aria-label', '전사문 수정');
    }

    cellEl.classList.remove('is-empty');
    cellEl.textContent = '';
    cellEl.appendChild(editor);

    state.editingCell = {
      id: noteId,
      index: rowIndex,
      start: line.start,
      field,
      cellEl,
      editor,
    };

    if (field === 'body') {
      autoResizeTextarea(editor);
    }

    editor.focus();
    const len = editor.value.length;
    editor.setSelectionRange(len, len);

    // 입력 즉시 edit API 호출 (창 종료 시 저장 유실 방지)
    editor.addEventListener('input', () => {
      if (!state.note || state.note.id !== noteId) return;
      const targetLine = state.note.lines[rowIndex];
      if (!targetLine) return;

      let value = editor.value;
      if (field === 'body' && /[\r\n]/.test(value)) {
        const pos = editor.selectionStart || 0;
        value = value.replace(/[\r\n]+/g, ' ');
        editor.value = value;
        const clampedPos = Math.min(pos, value.length);
        editor.setSelectionRange(clampedPos, clampedPos);
      }

      if (field === 'speaker') {
        targetLine.speaker = value;
      } else {
        targetLine.body = value;
        autoResizeTextarea(editor);
      }

      const payload = {
        id: noteId,
        start: targetLine.start,
        speaker: targetLine.speaker,
        body: targetLine.body,
      };
      trackedSave('line:' + noteId + ':' + targetLine.start, () => apiCall('edit', payload));
    });

    editor.addEventListener('keydown', (e) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        closeCellEdit(false);
        return;
      }
      if (e.key === 'Enter' && (field === 'speaker' || !e.shiftKey)) {
        e.preventDefault();
        closeCellEdit(false);
        return;
      }
      if (e.key === 'Tab') {
        e.preventDefault();
        moveCellFocus(rowIndex, field, e.shiftKey ? -1 : 1);
      }
    });

    editor.addEventListener('blur', () => {
      if (state.editingCell && state.editingCell.editor === editor) {
        closeCellEdit(false);
      }
    });
  }

  function moveCellFocus(rowIndex, field, dir) {
    if (!state.note) return;
    const total = state.note.lines.length;
    let nextRow = rowIndex;
    let nextField = field;

    if (dir > 0) {
      if (field === 'speaker') {
        nextField = 'body';
      } else {
        nextRow = rowIndex + 1;
        nextField = 'speaker';
      }
    } else {
      if (field === 'body') {
        nextField = 'speaker';
      } else {
        nextRow = rowIndex - 1;
        nextField = 'body';
      }
    }

    if (nextRow >= 0 && nextRow < total) {
      startCellEdit(nextRow, nextField);
      return;
    }

    closeCellEdit(false);
  }

  function closeCellEdit(silent) {
    const editing = state.editingCell;
    if (!editing) return;
    state.editingCell = null;

    const note = state.note;
    const line = note && note.id === editing.id ? note.lines[editing.index] : null;
    if (editing.cellEl && editing.cellEl.isConnected && line) {
      const val = editing.field === 'speaker' ? line.speaker : line.body;
      renderCellDisplay(editing.cellEl, editing.field, val, state.findQuery.trim());
    }

    if (!silent && state.findQuery.trim()) {
      applyTranscriptFind({ preserveIndex: true });
    }
  }

  /* ===========================
     메모 / 핵심 구간 / 책갈피 탭 렌더링
     =========================== */
  function renderMemo() {
    const note = state.note;
    if (!note) return;
    if (
      document.activeElement !== dom.memoInput &&
      !state.memoComposing &&
      !hasInFlightSave('memo:' + note.id)
    ) {
      dom.memoInput.value = note.memo;
    }
    dom.memoStatus.textContent = '입력 즉시 자동 저장됩니다.';
  }

  function renderHighlights() {
    const note = state.note;
    dom.highlightsList.textContent = '';

    if (!note || note.highlights.length === 0) {
      dom.highlightsEmpty.hidden = false;
      return;
    }

    dom.highlightsEmpty.hidden = true;
    const frag = document.createDocumentFragment();

    for (const item of note.highlights) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'jump-card';
      card.dataset.jumpPos = String(item.start);

      const timeChip = document.createElement('span');
      timeChip.className = 'jump-time';
      timeChip.textContent = stamp(item.start);

      const content = document.createElement('span');
      content.className = 'jump-content';

      if (item.speaker && item.speaker.trim()) {
        const sp = document.createElement('span');
        sp.className = 'jump-speaker';
        sp.textContent = item.speaker.trim();
        content.appendChild(sp);
      }

      const body = document.createElement('span');
      body.className = 'jump-body';
      body.textContent = item.body;
      content.appendChild(body);

      card.appendChild(timeChip);
      card.appendChild(content);
      frag.appendChild(card);
    }

    dom.highlightsList.appendChild(frag);
  }

  function renderBookmarks() {
    const note = state.note;
    dom.bookmarksList.textContent = '';

    if (!note || note.marks.length === 0) {
      dom.bookmarksEmpty.hidden = false;
      return;
    }

    dom.bookmarksEmpty.hidden = true;
    const frag = document.createDocumentFragment();

    for (const markSec of note.marks) {
      const matchedLine = note.lines.find((l) => l.end > markSec);
      const excerpt = matchedLine ? matchedLine.body : '표시한 위치';

      const card = document.createElement('div');
      card.className = 'jump-card';
      card.dataset.jumpPos = String(markSec);
      card.setAttribute('role', 'button');
      card.tabIndex = 0;

      const timeChip = document.createElement('span');
      timeChip.className = 'jump-time is-bookmark';
      timeChip.textContent = stamp(markSec);

      const content = document.createElement('span');
      content.className = 'jump-content';

      if (matchedLine && matchedLine.speaker && matchedLine.speaker.trim()) {
        const sp = document.createElement('span');
        sp.className = 'jump-speaker';
        sp.textContent = matchedLine.speaker.trim();
        content.appendChild(sp);
      }

      const body = document.createElement('span');
      body.className = 'jump-body';
      body.textContent = excerpt;
      content.appendChild(body);

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'jump-remove';
      removeBtn.dataset.removeMark = String(markSec);
      removeBtn.title = '책갈피 삭제';
      removeBtn.setAttribute('aria-label', stamp(markSec) + ' 책갈피 삭제');
      removeBtn.appendChild(createCloseIconSvg());

      card.appendChild(timeChip);
      card.appendChild(content);
      card.appendChild(removeBtn);
      frag.appendChild(card);
    }

    dom.bookmarksList.appendChild(frag);
  }

  function setActiveTab(tabName) {
    if (state.activeTab !== tabName) {
      closeCellEdit(true);
    }
    state.activeTab = tabName;

    for (const btn of dom.tabButtons) {
      const active = btn.dataset.tab === tabName;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    }

    dom.panelTranscript.hidden = tabName !== 'transcript';
    dom.panelMemo.hidden = tabName !== 'memo';
    dom.panelHighlights.hidden = tabName !== 'highlights';
    dom.panelBookmarks.hidden = tabName !== 'bookmarks';

    if (tabName === 'highlights') {
      renderHighlights();
    } else if (tabName === 'bookmarks') {
      renderBookmarks();
    }
  }

  /* ===========================
     파형 & 실시간 레벨 캔버스 렌더링
     =========================== */
  function scheduleWaveDraw() {
    if (state.waveRaf) return;
    state.waveRaf = window.requestAnimationFrame(() => {
      state.waveRaf = 0;
      drawWaveform();
    });
  }

  function drawWaveform() {
    const canvas = dom.waveCanvas;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const dpr = window.devicePixelRatio || 1;
    const targetW = Math.round(rect.width * dpr);
    const targetH = Math.round(rect.height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const w = rect.width;
    const h = rect.height;
    ctx.clearRect(0, 0, w, h);

    const note = state.note;
    if (!note) return;

    const recording = isRecordingCurrentNote();
    const fallbackLivePeaks =
      note.peaks.length === 0 && state.live.id === note.id ? state.live.peaks : [];
    const peaks = recording
      ? state.live.peaks
      : note.peaks.length > 0
        ? note.peaks
        : fallbackLivePeaks;
    const duration = recording ? Math.max(state.live.elapsed, 0.001) : note.duration;
    const pos = recording
      ? state.live.elapsed
      : state.scrubbing
        ? state.scrubPos
        : state.playPos;

    const playheadX = duration > 0 ? UX.clamp((pos / duration) * w, 0, w) : 0;
    const step = 5;
    const barW = 3;
    const count = Math.max(1, Math.floor(w / step));
    const n = peaks.length;

    if (n === 0) {
      ctx.fillStyle = '#33545C';
      for (let i = 0; i < count; i++) {
        UX.drawRoundedBar(ctx, i * step, (h - 3) / 2, barW, 3, 1.5);
      }
    } else {
      for (let i = 0; i < count; i++) {
        const startIdx = Math.floor((i * n) / count);
        const endIdx = Math.max(startIdx + 1, Math.floor(((i + 1) * n) / count));
        let maxVal = 0;
        for (let k = startIdx; k < endIdx && k < n; k++) {
          if (peaks[k] > maxVal) maxVal = peaks[k];
        }
        const barH = Math.max(3, ((h - 10) * maxVal) / 255);
        const x = i * step;

        if (recording) {
          ctx.fillStyle = i >= count - 3 ? '#98F0D6' : '#6EE0BE';
        } else {
          ctx.fillStyle = x <= playheadX ? '#6EE0BE' : '#4E7078';
        }
        UX.drawRoundedBar(ctx, x, (h - barH) / 2, barW, barH, 1.5);
      }
    }

    // 책갈피 마커 (포인트 코랄)
    if (duration > 0 && note.marks.length > 0) {
      for (const m of note.marks) {
        const mx = UX.clamp((m / duration) * (w - 2) + 1, 1, w - 1);
        ctx.fillStyle = '#F06A54';
        ctx.fillRect(mx - 1, 0, 2, h);
        ctx.beginPath();
        ctx.moveTo(mx - 4, 0);
        ctx.lineTo(mx + 4, 0);
        ctx.lineTo(mx, 6);
        ctx.closePath();
        ctx.fill();
      }
    }

    // 호버 위치 가이드
    if (!recording && duration > 0 && state.hoverPos !== null) {
      const hx = UX.clamp(state.hoverX, 0, w);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.fillRect(hx - 0.5, 0, 1, h);
    }

    // 재생 커서
    if (duration > 0 || recording) {
      const px = UX.clamp(playheadX, 1, w - 1);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(px - 1, 0, 2, h);
      UX.drawRoundedBar(ctx, px - 2.5, 0, 5, 4, 2);
    }
  }

  function scheduleMeterDraw() {
    if (state.meterRaf) return;
    state.meterRaf = window.requestAnimationFrame(() => {
      state.meterRaf = 0;
      UX.drawSegmentedMeter(dom.meterCanvas, {
        width: 92,
        height: 14,
        segments: 16,
        gap: 2,
        level: state.activity.paused ? 0 : state.live.level,
        active: !state.activity.paused,
      });
    });
  }

  /* ===========================
     데이터 로딩 및 동기화
     =========================== */
  function applyInit(data) {
    if (!data || typeof data !== 'object') return;
    state.version = data.version != null ? String(data.version) : '';
    state.model = data.model ? String(data.model) : 'small';
    modelView.apply(data.models, state.model);
    const rawLang = data.lang != null ? String(data.lang) : 'ko';
    state.lang = Object.prototype.hasOwnProperty.call(LANG_LABELS, rawLang) ? rawLang : 'ko';
    state.speed = UX.normalizeSpeed(data.speed != null ? data.speed : 1);
    dom.playSpeed.value = String(state.speed);

    state.update = {
      state: (data.update && data.update.state) || 'idle',
      message: (data.update && data.update.message) || '',
    };

    applyDeviceList(Array.isArray(data.devices) ? data.devices : []);
    renderHomeOptions();
    renderUpdateStatus();
    renderActivityBanner();
    scheduleProbeMeterDraw();
  }

  function applyDeviceList(devices) {
    state.devices = devices.map((d) => ({
      index: Number(d.index),
      name: d.name != null ? String(d.name) : '',
      loopback: Boolean(d.loopback),
    }));

    const stillExists = state.devices.some((d) => d.index === state.selectedDeviceIndex);
    if (!stillExists) {
      state.selectedDeviceIndex = state.devices.length > 0 ? state.devices[0].index : null;
      if (!state.probe.active) {
        state.probe.message = '';
      }
    }

    renderDevices();
  }

  function applyNoteList(rows) {
    state.notes = Array.isArray(rows)
      ? rows.map((r) => ({
          id: String(r.id),
          title: r.title != null ? String(r.title) : '제목 없는 기록',
          created: r.created != null ? String(r.created) : '',
          state: r.state != null ? String(r.state) : 'done',
          duration: Math.max(0, Number(r.duration) || 0),
          pinned: Boolean(r.pinned),
          markCount: Math.max(0, Number(r.markCount) || 0),
          match: normalizeMatch(r.match),
        }))
      : [];
    renderNoteList();
  }

  async function refreshList() {
    if (!state.bridgeReady) return;
    if (state.listBusy) {
      state.listNeedAgain = true;
      return;
    }

    state.listBusy = true;
    const seq = ++state.listSeq;
    const query = state.query.trim();

    try {
      const rows = await apiCall('list', { query });
      if (seq === state.listSeq) {
        applyNoteList(rows);
      }
    } catch (err) {
      showToast(formatError(err, '기록 목록을 불러오지 못했습니다.'), true);
    } finally {
      state.listBusy = false;
      if (state.listNeedAgain) {
        state.listNeedAgain = false;
        refreshList();
      }
    }
  }

  async function haltIfPlaying() {
    if (state.playback.playing) {
      state.playback.playing = false;
      renderDetailControls();
      try {
        await apiCall('halt');
      } catch (_err) {
        // 이미 정지된 상태일 수 있으므로 무시
      }
    }
  }

  async function selectNote(id, options = {}) {
    if (!id || !state.bridgeReady) return;
    const force = Boolean(options.force);
    const match = options.match || null;
    const searchQuery = options.searchQuery || '';

    // 홈을 벗어나면 입력 테스트 자동 중단
    stopProbeIfActive(!options.skipProbeStop);

    if (!force && state.currentId === id && state.note && state.note.id === id) {
      renderView();
      if (match && searchQuery) {
        // 재생 중 같은 노트를 검색해 재선택하면 정지가 끝난 뒤 같은 노트일 때만 이동
        if (state.playback.playing) {
          await haltIfPlaying();
          if (state.currentId !== id || !state.note || state.note.id !== id) return;
        }
        applySearchJump(match, searchQuery);
      }
      return;
    }

    closeAllMenus();
    closeCellEdit(true);
    await haltIfPlaying();

    const seq = ++state.getSeq;
    state.currentId = id;
    state.playPos = 0;
    state.currentRowIndex = -1;
    state.showingPreservedId = null;
    state.findQuery = '';
    state.findMatches = [];
    state.findMatchPos = -1;
    state.searchHitRowIndex = -1;
    dom.findInput.value = '';
    dom.btnFindClear.hidden = true;
    dom.btnFindPrev.hidden = true;
    dom.btnFindNext.hidden = true;
    dom.findCount.hidden = true;
    state.tempStatus = '';
    state.hintFeedback = '';
    updateSidebarSelection();

    try {
      const raw = await apiCall('get', { id });
      if (seq !== state.getSeq || state.currentId !== id) return;

      const fresh = normalizeNote(raw);
      // 진행 중인 전사 초기 구간에서 이전/미리보기 전사 보존
      if (
        (fresh.state === 'run' || fresh.state === 'decode') &&
        fresh.lines.length === 0 &&
        state.lineCache.has(id)
      ) {
        fresh.lines = state.lineCache.get(id).map((l) => ({ ...l }));
        state.showingPreservedId = id;
      } else if (fresh.lines.length > 0) {
        state.lineCache.set(id, fresh.lines.map((l) => ({ ...l })));
      }

      state.note = fresh;
      setActiveTab('transcript');
      renderDetailHeaderAndMeta();
      renderMemo();
      renderTranscriptRows(false);
      renderHighlights();
      renderBookmarks();
      renderView();

      if (match && searchQuery) {
        applySearchJump(match, searchQuery);
      }
    } catch (err) {
      if (seq === state.getSeq) {
        showToast(formatError(err, '노트를 열지 못했습니다.'), true);
      }
    }
  }

  async function refreshCurrentNote(id) {
    if (!id || state.currentId !== id || !state.bridgeReady) return;
    if (state.noteRefreshBusy) {
      state.noteRefreshAgainId = id;
      return;
    }

    state.noteRefreshBusy = true;
    // 갱신 요청은 새 노트를 여는 중인 요청을 무효화하지 않는다. 갱신끼리는 noteRefreshBusy로 직렬화한다.
    const seq = state.getSeq;

    try {
      const raw = await apiCall('get', { id });
      if (seq !== state.getSeq || state.currentId !== id) return;

      const fresh = normalizeNote(raw);
      const prev = state.note;

      // 입력 중인 제목·메모 보호 (녹음·전사 중 내용 유실 방지)
      if (
        document.activeElement === dom.noteTitle ||
        state.titleComposing ||
        hasInFlightSave('title:' + id)
      ) {
        fresh.title = dom.noteTitle.value.trim() || '제목 없는 기록';
      }
      if (
        document.activeElement === dom.memoInput ||
        state.memoComposing ||
        hasInFlightSave('memo:' + id)
      ) {
        fresh.memo = dom.memoInput.value;
      }

      // 녹음 종료 직후 또는 다시 전사 초기 구간에서 이전/미리보기 문장 보존
      if ((fresh.state === 'run' || fresh.state === 'decode') && fresh.lines.length === 0) {
        const fallbackLines =
          prev && prev.id === id && prev.lines.length > 0
            ? prev.lines
            : state.lineCache.get(id);
        if (fallbackLines && fallbackLines.length > 0) {
          fresh.lines = fallbackLines.map((l) => ({ ...l }));
          state.showingPreservedId = id;
        }
      } else {
        if (state.showingPreservedId === id) {
          state.showingPreservedId = null;
        }
        if (fresh.lines.length > 0) {
          state.lineCache.set(id, fresh.lines.map((l) => ({ ...l })));
        }
      }

      // 전송 중인 전사문 줄 값 보호
      if (prev && prev.id === id && prev.lines.length > 0) {
        const prevMap = new Map(prev.lines.map((l) => [l.start, l]));
        for (const line of fresh.lines) {
          if (hasInFlightSave('line:' + id + ':' + line.start)) {
            const localLine = prevMap.get(line.start);
            if (localLine) {
              line.speaker = localLine.speaker;
              line.body = localLine.body;
            }
          }
        }
      }

      const sameStructure =
        prev &&
        prev.id === id &&
        prev.lines.length === fresh.lines.length &&
        prev.lines.every((l, i) => Math.abs(l.start - fresh.lines[i].start) < 1e-6);

      state.note = fresh;
      if (!isRecordingCurrentNote()) {
        state.playPos = UX.clamp(state.playPos, 0, fresh.duration);
      }

      renderDetailHeaderAndMeta();
      if (
        document.activeElement !== dom.memoInput &&
        !state.memoComposing &&
        !hasInFlightSave('memo:' + id)
      ) {
        dom.memoInput.value = fresh.memo;
      }

      if (state.editingCell && state.editingCell.id === id && sameStructure) {
        const query = state.findQuery.trim();
        for (let i = 0; i < fresh.lines.length; i++) {
          const rowEl = dom.transcriptRows.children[i];
          if (!rowEl) continue;
          const isEditingThisRow = state.editingCell.index === i;
          if (!isEditingThisRow || state.editingCell.field !== 'speaker') {
            const spCell = rowEl.querySelector('.cell-speaker');
            if (spCell) renderCellDisplay(spCell, 'speaker', fresh.lines[i].speaker, query);
          }
          if (!isEditingThisRow || state.editingCell.field !== 'body') {
            const bdCell = rowEl.querySelector('.cell-body');
            if (bdCell) renderCellDisplay(bdCell, 'body', fresh.lines[i].body, query);
          }
        }
      } else {
        renderTranscriptRows(true);
      }

      renderHighlights();
      renderBookmarks();
      scheduleWaveDraw();
    } catch (_err) {
      // 삭제 직후 발생한 changed 이벤트 등 일시 오류는 조용히 무시
    } finally {
      state.noteRefreshBusy = false;
      const againId = state.noteRefreshAgainId;
      state.noteRefreshAgainId = null;
      if (againId && againId === state.currentId) {
        refreshCurrentNote(againId);
      }
    }
  }

  async function goHome(skipRecordingGuard = false) {
    if (!skipRecordingGuard && state.activity.recording && state.activity.id) {
      selectNote(state.activity.id);
      return;
    }

    closeAllMenus();
    closeCellEdit(true);
    await haltIfPlaying();

    state.getSeq++;
    state.currentId = null;
    state.note = null;
    state.playPos = 0;
    state.currentRowIndex = -1;
    state.showingPreservedId = null;
    state.searchHitRowIndex = -1;
    renderView();
  }

  /* ===========================
     백엔드 실시간 이벤트 처리
     =========================== */
  function handleEvent(ev) {
    if (!ev || typeof ev !== 'object') return;

    switch (ev.type) {
      case 'update': {
        state.update = {
          state: ev.state != null ? String(ev.state) : 'idle',
          message: ev.message != null ? String(ev.message) : '',
        };
        if (state.update.state !== 'checking') {
          state.updateChecking = false;
        }
        renderUpdateStatus();
        break;
      }

      case 'probe': {
        state.probe.eventSeq = state.probe.callSeq;
        state.probe.active = Boolean(ev.active);
        state.probe.starting = false;
        state.probe.stopping = false;
        state.probe.level = state.probe.active
          ? UX.clamp(Math.round(Number(ev.level) || 0), 0, 255)
          : 0;
        state.probe.remaining = state.probe.active
          ? UX.clamp(Math.round(Number(ev.remaining) || 0), 0, 5)
          : 0;
        state.probe.message = ev.message != null ? String(ev.message) : '';
        renderDeviceTipAndActions();
        scheduleProbeMeterDraw();
        break;
      }

      case 'activity': {
        const prev = { ...state.activity };
        const nextId = ev.id ? String(ev.id) : null;
        const nextRecording = Boolean(ev.recording);
        const nextPaused = Boolean(ev.paused);

        state.activity = {
          id: nextId,
          progress: ev.progress != null ? String(ev.progress) : '',
          recording: nextRecording,
          paused: nextPaused,
          pending: Math.max(0, Number(ev.pending) || 0),
        };

        if (nextRecording && (!prev.recording || prev.id !== nextId)) {
          state.live = { id: nextId, elapsed: 0, level: 0, peaks: [] };
          state.stopping = false;
          if (state.probe.active || state.probe.starting) {
            state.probe.active = false;
            state.probe.starting = false;
            state.probe.level = 0;
            state.probe.remaining = 0;
            scheduleProbeMeterDraw();
          }
        }
        if (prev.recording && !nextRecording) {
          state.stopping = false;
          state.live.level = 0;
          scheduleMeterDraw();
        }
        if (prev.id !== nextId) {
          state.cancelling = false;
        }

        renderActivityBanner();
        renderDeviceTipAndActions();

        if (state.note) {
          renderDetailStatus();
          renderDetailControls();
          scheduleWaveDraw();
          if (isRecordingCurrentNote()) {
            scheduleMeterDraw();
          }
        }
        break;
      }

      case 'changed': {
        refreshList();
        const changedId = ev.id ? String(ev.id) : null;
        if (changedId && changedId === state.currentId) {
          refreshCurrentNote(changedId);
        }
        break;
      }

      case 'line': {
        const targetId = ev.id ? String(ev.id) : null;
        if (!targetId || targetId !== state.currentId || !state.note || !ev.line) return;

        // 보존 중이던 이전 문장이 있었다면 새 전사 스트림 시작 시 교체
        if (state.showingPreservedId === targetId) {
          state.showingPreservedId = null;
          state.note.lines = [];
          dom.transcriptRows.textContent = '';
          state.currentRowIndex = -1;
          renderTranscriptHint();
        }

        const line = normalizeLine(ev.line);
        const lines = state.note.lines;
        const existingIdx = lines.findIndex((l) => Math.abs(l.start - line.start) < 1e-6);

        if (existingIdx !== -1) {
          lines[existingIdx] = line;
          state.lineCache.set(targetId, lines.map((l) => ({ ...l })));
          const rowEl = dom.transcriptRows.children[existingIdx];
          if (rowEl && (!state.editingCell || state.editingCell.index !== existingIdx)) {
            const q = state.findQuery.trim();
            const sp = rowEl.querySelector('.cell-speaker');
            const bd = rowEl.querySelector('.cell-body');
            if (sp) renderCellDisplay(sp, 'speaker', line.speaker, q);
            if (bd) renderCellDisplay(bd, 'body', line.body, q);
          }
          if (state.findQuery.trim()) applyTranscriptFind({ preserveIndex: true });
          return;
        }

        const box = dom.transcriptScroll;
        const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 84;

        if (lines.length === 0 || lines[lines.length - 1].start <= line.start) {
          const newIndex = lines.length;
          const findQuery = state.findQuery.trim();
          lines.push(line);
          state.lineCache.set(targetId, lines.map((l) => ({ ...l })));
          const rowEl = createTranscriptRow(
            line,
            newIndex,
            isTranscriptEditable(),
            findQuery
          );
          dom.transcriptRows.appendChild(rowEl);
          // 새 행을 이미 생성했으므로 검색어가 비어 있으면 전체 찾기 순회 대신 빈 상태만 갱신
          if (findQuery) {
            applyTranscriptFind({ preserveIndex: true });
          } else {
            updateTranscriptEmptyState();
          }
          dom.btnCopy.disabled = false;

          if (
            nearBottom &&
            !state.playback.playing &&
            !state.editingCell &&
            !findQuery
          ) {
            box.scrollTop = box.scrollHeight;
          }
        } else {
          lines.push(line);
          lines.sort((a, b) => a.start - b.start);
          state.lineCache.set(targetId, lines.map((l) => ({ ...l })));
          renderTranscriptRows(true);
          dom.btnCopy.disabled = false;
        }
        break;
      }

      case 'meter': {
        const targetId = ev.id ? String(ev.id) : null;
        const elapsed = Math.max(0, Number(ev.elapsed) || 0);
        const level = UX.clamp(Math.round(Number(ev.level) || 0), 0, 255);

        if (state.live.id !== targetId) {
          state.live = { id: targetId, elapsed, level, peaks: [] };
        }
        state.live.elapsed = elapsed;
        state.live.level = level;
        state.live.peaks.push(level);
        if (state.live.peaks.length > MAX_LIVE_PEAKS) {
          state.live.peaks.shift();
        }

        if (targetId && targetId === state.currentId && state.note) {
          renderClockAndBookmarkButton();
          scheduleWaveDraw();
          scheduleMeterDraw();
        }
        break;
      }

      case 'position': {
        const targetId = ev.id ? String(ev.id) : null;
        const position = Math.max(0, Number(ev.position) || 0);
        const playing = Boolean(ev.playing);
        const playbackChanged =
          state.playback.playing !== playing || state.playback.id !== targetId;

        state.playback = { id: targetId, position, playing };

        if (state.note && targetId === state.currentId && !isRecordingCurrentNote()) {
          if (!state.scrubbing) {
            state.playPos = UX.clamp(position, 0, state.note.duration);
          }
          // 재생 여부나 대상 노트가 바뀔 때만 전체 컨트롤을 갱신해 매 틱 tabIndex 재설정 지연 방지
          if (playbackChanged) {
            renderDetailControls();
          } else {
            renderClockAndBookmarkButton();
          }
          scheduleWaveDraw();
          syncCurrentTranscriptRow(playing);
        } else if (state.note && playbackChanged) {
          renderDetailControls();
        }
        break;
      }

      case 'modelProgress': {
        modelView.onProgress(ev);
        break;
      }

      case 'models': {
        // 선택한 모델을 지우면 엔진이 내장 모델로 되돌려 알려 준다.
        if (ev.model) state.model = String(ev.model);
        modelView.apply(ev.models, state.model);
        renderHomeOptions();
        if (state.note) renderDetailHeaderAndMeta();
        if (dom.retryDialog.open) modelView.fill(dom.retryModel, dom.retryModel.value);
        break;
      }

      case 'error': {
        showToast(ev.message || '작업 중 오류가 발생했습니다.', true, 6000);
        break;
      }

      case 'open': {
        if (ev.id) {
          const id = String(ev.id);
          resetSidebarSearchAndFilter();
          refreshList();
          selectNote(id);
        }
        break;
      }

      default:
        break;
    }
  }

  /* ===========================
     사용자 액션 핸들러
     =========================== */
  async function saveSettings(changes) {
    const before = { model: state.model, lang: state.lang };
    const next = { ...before, ...changes };
    Object.assign(state, next);
    try {
      await apiCall('settings', next);
    } catch (err) {
      // 저장되지 않은 값으로 전사가 시작되지 않게 이전 선택으로 돌린다.
      Object.assign(state, before);
      throw err;
    } finally {
      modelView.apply(null, state.model);
      renderHomeOptions();
    }
  }

  async function handleSettingsChange() {
    try {
      await saveSettings({ model: dom.selectModel.value, lang: dom.selectLang.value });
    } catch (err) {
      showToast(formatError(err, '설정을 저장하지 못했습니다.'), true);
    }
  }

  async function handleRefreshDevices() {
    if (
      state.activity.recording ||
      state.probe.active ||
      state.probe.starting ||
      state.probe.stopping
    ) {
      return;
    }
    dom.btnRefreshDevices.disabled = true;
    try {
      const devices = await apiCall('devices');
      applyDeviceList(Array.isArray(devices) ? devices : []);
    } catch (err) {
      showToast(formatError(err, '녹음 장치 목록을 불러오지 못했습니다.'), true);
    } finally {
      renderDeviceTipAndActions();
    }
  }

  async function handleToggleProbe() {
    if (!state.bridgeReady || state.activity.recording) return;

    if (state.probe.active) {
      if (state.probe.stopping) return;
      state.probe.stopping = true;
      renderProbeControls();
      try {
        await apiCall('probeStop');
      } catch (err) {
        state.probe.active = false;
        state.probe.level = 0;
        state.probe.remaining = 0;
        showToast(formatError(err, '입력 테스트를 중지하지 못했습니다.'), true);
      } finally {
        state.probe.stopping = false;
        renderDeviceTipAndActions();
        scheduleProbeMeterDraw();
      }
      return;
    }

    const dev = getSelectedDevice();
    if (!dev || state.probe.starting) return;

    const seq = ++state.probe.callSeq;
    state.probe.starting = true;
    state.probe.level = 0;
    state.probe.remaining = 5;
    state.probe.message = '입력 소리를 확인하는 중…';
    renderDeviceTipAndActions();
    scheduleProbeMeterDraw();

    try {
      await apiCall('probe', { device: dev.index });
      if (state.probe.callSeq === seq && state.probe.eventSeq < seq) {
        state.probe.active = true;
      }
    } catch (err) {
      if (state.probe.callSeq === seq) {
        state.probe.active = false;
        state.probe.level = 0;
        state.probe.remaining = 0;
        state.probe.message = formatError(err, '입력 테스트를 시작하지 못했습니다.');
        showToast(state.probe.message, true);
      }
    } finally {
      state.probe.starting = false;
      renderDeviceTipAndActions();
      scheduleProbeMeterDraw();
    }
  }

  async function handleStartRecord() {
    const dev = getSelectedDevice();
    if (!dev || state.activity.id) return;

    dom.btnRecord.disabled = true;
    try {
      // 백엔드가 녹음 시작 시 진행 중인 입력 테스트를 자동 중단함
      const newId = await apiCall('record', {
        device: dev.index,
        model: state.model,
        lang: state.lang,
      });
      if (newId) {
        const idStr = String(newId);
        state.probe.active = false;
        state.probe.starting = false;
        state.probe.stopping = false;
        state.probe.level = 0;
        state.probe.remaining = 0;
        resetSidebarSearchAndFilter();
        if (state.live.id !== idStr) {
          state.live = { id: idStr, elapsed: 0, level: 0, peaks: [] };
        }
        state.stopping = false;
        await refreshList();
        await selectNote(idStr, { force: true, skipProbeStop: true });
      }
    } catch (err) {
      showToast(formatError(err, '녹음을 시작하지 못했습니다.'), true);
      renderDeviceTipAndActions();
    }
  }

  async function handlePickFiles() {
    if (state.activity.recording || !state.bridgeReady) return;
    try {
      const firstId = await apiCall('pick', {
        model: state.model,
        lang: state.lang,
      });
      if (firstId) {
        resetSidebarSearchAndFilter();
        await refreshList();
        await selectNote(String(firstId));
      }
    } catch (err) {
      showToast(formatError(err, '파일을 불러오지 못했습니다.'), true);
    }
  }

  async function handleDropFiles(fileList) {
    if (state.activity.recording || !state.bridgeReady) return;
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    if (typeof window.sori.drop !== 'function') {
      showToast('파일 드롭 기능을 사용할 수 없습니다.', true);
      return;
    }

    try {
      const firstId = await window.sori.drop(files, {
        model: state.model,
        lang: state.lang,
      });
      if (firstId) {
        resetSidebarSearchAndFilter();
        await refreshList();
        await selectNote(String(firstId));
      }
    } catch (err) {
      showToast(formatError(err, '드롭한 파일을 처리하지 못했습니다.'), true);
    }
  }

  async function handleTogglePin() {
    const note = state.note;
    if (!note || !state.bridgeReady || state.pinSaving) return;

    const targetId = note.id;
    const nextPinned = !Boolean(note.pinned);
    state.pinSaving = true;
    renderPinButton();

    try {
      const confirmed = await apiCall('pin', { id: targetId, pinned: nextPinned });
      const finalPinned = typeof confirmed === 'boolean' ? confirmed : nextPinned;
      if (state.note && state.note.id === targetId) {
        state.note.pinned = finalPinned;
        renderPinButton();
        setTempStatus(finalPinned ? '목록 상단에 고정됨' : '고정 해제됨');
      }
      const listItem = state.notes.find((n) => n.id === targetId);
      if (listItem) {
        listItem.pinned = finalPinned;
        renderNoteList();
      }
      await refreshList();
    } catch (err) {
      showToast(formatError(err, '고정 상태를 변경하지 못했습니다.'), true);
    } finally {
      state.pinSaving = false;
      renderPinButton();
    }
  }

  async function handleSpeedChange() {
    if (!state.bridgeReady || state.activity.recording || state.speedSaving) return;

    const prevSpeed = state.speed;
    const nextSpeed = UX.normalizeSpeed(dom.playSpeed.value);
    state.speedSaving = true;
    renderDetailControls();

    try {
      // 재생 중 배속 변경 시 재생 재개는 엔진이 처리하므로 play를 중복 호출하지 않음
      const confirmed = await apiCall('speed', { speed: nextSpeed });
      state.speed = UX.normalizeSpeed(confirmed != null ? confirmed : nextSpeed);
      dom.playSpeed.value = String(state.speed);
    } catch (err) {
      state.speed = prevSpeed;
      dom.playSpeed.value = String(prevSpeed);
      showToast(formatError(err, '재생 배속을 변경하지 못했습니다.'), true);
    } finally {
      state.speedSaving = false;
      renderDetailControls();
    }
  }

  async function handleTogglePlay() {
    const note = state.note;
    if (!note || note.duration <= 0 || state.activity.recording) return;

    if (state.playback.playing && state.playback.id === note.id) {
      await haltIfPlaying();
      return;
    }

    let startPos = state.playPos;
    if (startPos >= note.duration - 0.05) {
      startPos = 0;
      state.playPos = 0;
    }

    await playAt(startPos);
  }

  async function playAt(position) {
    const note = state.note;
    if (!note || note.duration <= 0 || state.activity.recording) return;

    const target = UX.clamp(position, 0, note.duration);
    state.playPos = target;
    renderClockAndBookmarkButton();
    scheduleWaveDraw();
    syncCurrentTranscriptRow(false);

    try {
      await apiCall('play', { id: note.id, position: target });
    } catch (err) {
      showToast(formatError(err, '음성을 재생하지 못했습니다.'), true);
    }
  }

  async function seekPosition(position, forcePlay) {
    const note = state.note;
    if (
      !note ||
      note.duration <= 0 ||
      isRecordingCurrentNote() ||
      state.activity.recording
    ) {
      return;
    }

    const target = UX.clamp(position, 0, note.duration);
    const wasPlaying = Boolean(state.playback.playing && state.playback.id === note.id);
    const shouldPlay = forcePlay || wasPlaying;

    if (shouldPlay && target >= note.duration - 0.05 && !forcePlay) {
      await haltIfPlaying();
      state.playPos = note.duration;
      renderClockAndBookmarkButton();
      scheduleWaveDraw();
      syncCurrentTranscriptRow(false);
      return;
    }

    state.playPos = target;
    renderClockAndBookmarkButton();
    scheduleWaveDraw();
    syncCurrentTranscriptRow(false);

    if (shouldPlay) {
      await playAt(target);
    }
  }

  async function stepPlayback(deltaSeconds) {
    if (!state.note || state.note.duration <= 0 || isRecordingCurrentNote() || state.activity.recording) {
      return;
    }
    await seekPosition(state.playPos + deltaSeconds, false);
  }

  async function handleTogglePauseRecording() {
    if (!isRecordingCurrentNote() || state.stopping) return;
    dom.btnPauseRec.disabled = true;
    try {
      const paused = await apiCall('pause');
      state.activity.paused = Boolean(paused);
      state.activity.progress = state.activity.paused ? '일시 정지' : '녹음 중';
      renderActivityBanner();
      renderDetailStatus();
      renderDetailControls();
      scheduleMeterDraw();
    } catch (err) {
      showToast(formatError(err, '녹음 일시 정지 상태를 변경하지 못했습니다.'), true);
    } finally {
      dom.btnPauseRec.disabled = state.stopping;
    }
  }

  async function handleStopRecording() {
    if (!isRecordingCurrentNote() || state.stopping) return;
    state.stopping = true;
    renderDetailControls();
    try {
      await apiCall('stop');
    } catch (err) {
      state.stopping = false;
      renderDetailControls();
      showToast(formatError(err, '녹음을 종료하지 못했습니다.'), true);
    }
  }

  async function handleCancelTask() {
    if (!isCurrentNoteActive() || isRecordingCurrentNote() || state.cancelling) return;
    state.cancelling = true;
    renderDetailStatus();
    try {
      await apiCall('cancel');
    } catch (err) {
      state.cancelling = false;
      renderDetailStatus();
      showToast(formatError(err, '작업을 중단하지 못했습니다.'), true);
    }
  }

  async function handleToggleBookmark(explicitPosition) {
    const note = state.note;
    if (!note) return;

    const recording = isRecordingCurrentNote();
    if (!recording && note.duration <= 0) return;

    const rawPos =
      typeof explicitPosition === 'number'
        ? explicitPosition
        : recording
          ? state.live.elapsed
          : state.playPos;
    const pos = round2(rawPos);

    try {
      const updatedMarks = await apiCall('mark', { id: note.id, position: pos });
      if (!state.note || state.note.id !== note.id) return;

      if (Array.isArray(updatedMarks)) {
        state.note.marks = updatedMarks
          .map((v) => Number(v))
          .filter((v) => Number.isFinite(v) && v >= 0)
          .sort((a, b) => a - b);
      }

      // 목록의 책갈피 수 즉시 반영 후 동기화
      const listItem = state.notes.find((n) => n.id === note.id);
      if (listItem) {
        listItem.markCount = state.note.marks.length;
        renderNoteList();
      }

      renderClockAndBookmarkButton();
      renderTabBadges();
      renderBookmarks();
      scheduleWaveDraw();

      refreshList();
      if (!recording) {
        refreshCurrentNote(note.id);
      }
    } catch (err) {
      showToast(formatError(err, '책갈피를 변경하지 못했습니다.'), true);
    }
  }

  async function handleCopyTranscript() {
    const note = state.note;
    if (!note || note.lines.length === 0) return;
    try {
      await apiCall('copy', { id: note.id });
      setHintFeedback('가리지 않은 전사문 원문을 클립보드에 복사했습니다.');
    } catch (err) {
      showToast(formatError(err, '전사문을 복사하지 못했습니다.'), true);
    }
  }

  async function handleExport(kind) {
    closeAllMenus();
    const note = state.note;
    if (!note) return;

    if (kind === 'wav' && note.duration <= 0) {
      showToast('저장된 음성이 없습니다.', true);
      return;
    }
    if (kind === 'srt' && note.lines.length === 0) {
      showToast('자막으로 저장할 문장이 없습니다.', true);
      return;
    }

    try {
      const saved = await apiCall('export', { id: note.id, kind });
      if (saved === true) {
        setTempStatus('저장 완료');
        showToast('원문 파일 내보내기를 완료했습니다.');
      }
    } catch (err) {
      showToast(formatError(err, '파일을 내보내지 못했습니다.'), true);
    }
  }

  async function handleReview() {
    const note = state.note;
    if (!note || isCurrentNoteActive() || note.state === 'waiting' || state.reviewOpen) return;

    await haltIfPlaying();
    state.reviewOpen = true;
    renderDetailControls();

    const targetId = note.id;
    try {
      await apiCall('review', { id: targetId });
    } catch (err) {
      showToast(formatError(err, '기록 검토 창을 열지 못했습니다.'), true);
    } finally {
      state.reviewOpen = false;
      renderDetailControls();
      await refreshList();
      if (state.currentId === targetId) {
        await refreshCurrentNote(targetId);
      }
    }
  }

  function openRetryDialog() {
    closeAllMenus();
    closeCellEdit(true);
    const note = state.note;
    if (!note || note.duration <= 0 || state.activity.id) return;

    state.dialogTargetId = note.id;
    const curLang = Object.prototype.hasOwnProperty.call(LANG_LABELS, note.lang) ? note.lang : 'ko';

    dom.retryLang.value = curLang;
    // 노트에 쓴 모델을 지웠으면 현재 선택한 모델을 기본값으로 쓴다.
    modelView.fill(dom.retryModel, note.model);
    const curModel = dom.retryModel.value;
    dom.retryCurrentMeta.textContent =
      '현재 노트 설정: ' +
      (LANG_LABELS[curLang] || curLang) +
      ' · ' +
      modelView.label(note.model) +
      (modelView.isInstalled(note.model) ? '' : ' (지금은 이 PC에 없음)');

    if (typeof dom.retryDialog.showModal === 'function') {
      dom.retryDialog.showModal();
      dom.retryLang.focus();
    } else {
      executeRetry(note.id, curModel, curLang);
    }
  }

  async function executeRetry(targetId, model, lang) {
    if (!targetId || state.activity.id) return;
    if (state.note && state.note.id === targetId && state.note.lines.length > 0) {
      state.lineCache.set(targetId, state.note.lines.map((l) => ({ ...l })));
    }
    await haltIfPlaying();
    try {
      await apiCall('retry', { id: targetId, model, lang });
    } catch (err) {
      showToast(formatError(err, '다시 전사를 시작하지 못했습니다.'), true);
    }
  }

  function openDeleteDialog() {
    closeAllMenus();
    closeCellEdit(true);
    const note = state.note;
    if (!note || note.id === state.activity.id) return;

    state.dialogTargetId = note.id;
    dom.deleteNoteName.textContent = note.title || '제목 없는 기록';

    if (typeof dom.deleteDialog.showModal === 'function') {
      dom.deleteDialog.showModal();
      dom.btnDeleteCancel.focus();
    } else {
      executeDelete(note.id);
    }
  }

  async function executeDelete(targetId) {
    if (!targetId || targetId === state.activity.id) return;
    await haltIfPlaying();
    try {
      await apiCall('delete', { id: targetId });
      state.lineCache.delete(targetId);
      if (state.currentId === targetId) {
        await goHome(true);
      }
      await refreshList();
    } catch (err) {
      showToast(formatError(err, '노트를 삭제하지 못했습니다.'), true);
    }
  }

  async function handleOpenFolder() {
    try {
      await apiCall('folder');
    } catch (err) {
      showToast(formatError(err, '저장 폴더를 열지 못했습니다.'), true);
    }
  }

  async function handleCheckUpdate() {
    if (state.updateChecking || !state.bridgeReady) return;
    state.updateChecking = true;
    renderUpdateStatus();
    try {
      const res = await apiCall('update');
      if (res && typeof res === 'object') {
        state.update = {
          state: res.state != null ? String(res.state) : 'idle',
          message: res.message != null ? String(res.message) : '',
        };
      }
    } catch (err) {
      state.update = {
        state: 'error',
        message: formatError(err, '업데이트를 확인하지 못했습니다.'),
      };
    } finally {
      state.updateChecking = false;
      renderUpdateStatus();
    }
  }

  /* ===========================
     드롭다운 메뉴 및 대화상자 관리
     =========================== */
  function toggleMenu(menuEl, triggerBtn) {
    const willOpen = menuEl.hidden;
    closeAllMenus();
    if (willOpen) {
      menuEl.hidden = false;
      triggerBtn.setAttribute('aria-expanded', 'true');
    }
  }

  function closeAllMenus() {
    dom.menuExport.hidden = true;
    dom.btnExport.setAttribute('aria-expanded', 'false');
    dom.menuMore.hidden = true;
    dom.btnMore.setAttribute('aria-expanded', 'false');
  }

  function bindDialogEvents() {
    dom.btnRetryCancel.addEventListener('click', () => {
      dom.retryDialog.close('cancel');
    });

    dom.retryDialogForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const targetId = state.dialogTargetId;
      const chosenModel = dom.retryModel.value;
      const chosenLang = dom.retryLang.value;
      dom.retryDialog.close('confirm');
      executeRetry(targetId, chosenModel, chosenLang);
    });

    dom.retryDialog.addEventListener('click', (e) => {
      if (e.target === dom.retryDialog) {
        dom.retryDialog.close('cancel');
      }
    });

    dom.btnDeleteCancel.addEventListener('click', () => {
      dom.deleteDialog.close('cancel');
    });

    dom.deleteDialogForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const targetId = state.dialogTargetId;
      dom.deleteDialog.close('confirm');
      executeDelete(targetId);
    });

    dom.deleteDialog.addEventListener('click', (e) => {
      if (e.target === dom.deleteDialog) {
        dom.deleteDialog.close('cancel');
      }
    });
  }

  /* ===========================
     파형 포인터 / 드래그 / 키보드 상호작용
     =========================== */
  function calcWavePosFromClientX(clientX) {
    const rect = dom.waveCanvas.getBoundingClientRect();
    const duration = state.note ? state.note.duration : 0;
    if (rect.width <= 0 || duration <= 0) return { x: 0, pos: 0 };
    const relX = UX.clamp(clientX - rect.left, 0, rect.width);
    return { x: relX, pos: (relX / rect.width) * duration };
  }

  function updateWaveHoverTip(x, pos) {
    const rect = dom.waveCanvas.getBoundingClientRect();
    const clampedX = UX.clamp(x, 28, Math.max(28, rect.width - 28));
    dom.waveHoverTip.hidden = false;
    dom.waveHoverTip.textContent = stamp(pos);
    dom.waveHoverTip.style.left = clampedX + 'px';
  }

  function hideWaveHoverTip() {
    state.hoverPos = null;
    dom.waveHoverTip.hidden = true;
    scheduleWaveDraw();
  }

  function bindWaveformEvents() {
    const canvas = dom.waveCanvas;

    canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      if (
        !state.note ||
        state.note.duration <= 0 ||
        isRecordingCurrentNote() ||
        state.activity.recording
      ) {
        return;
      }
      const { x, pos } = calcWavePosFromClientX(e.clientX);
      state.scrubbing = true;
      state.scrubPos = pos;
      state.hoverX = x;
      state.hoverPos = pos;
      canvas.setPointerCapture(e.pointerId);
      updateWaveHoverTip(x, pos);
      renderClockAndBookmarkButton();
      scheduleWaveDraw();
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!state.note || state.note.duration <= 0 || isRecordingCurrentNote()) {
        hideWaveHoverTip();
        return;
      }
      const { x, pos } = calcWavePosFromClientX(e.clientX);
      state.hoverX = x;
      state.hoverPos = pos;
      updateWaveHoverTip(x, pos);

      if (state.scrubbing) {
        state.scrubPos = pos;
        renderClockAndBookmarkButton();
      }
      scheduleWaveDraw();
    });

    canvas.addEventListener('pointerup', (e) => {
      if (!state.scrubbing) return;
      const { pos } = calcWavePosFromClientX(e.clientX);
      state.scrubbing = false;
      if (canvas.hasPointerCapture(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
      }
      seekPosition(pos, false);
    });

    canvas.addEventListener('pointercancel', (e) => {
      if (!state.scrubbing) return;
      state.scrubbing = false;
      if (canvas.hasPointerCapture(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
      }
      renderClockAndBookmarkButton();
      scheduleWaveDraw();
    });

    canvas.addEventListener('pointerleave', () => {
      if (!state.scrubbing) {
        hideWaveHoverTip();
      }
    });

    // Space / 좌우 화살표 / B는 전역 상세 단축키가 waveCanvas에서 중복 없이 일괄 처리
    canvas.addEventListener('keydown', (e) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (
        !state.note ||
        state.note.duration <= 0 ||
        isRecordingCurrentNote() ||
        state.activity.recording
      ) {
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        handleTogglePlay();
      }
    });
  }

  /* ===========================
     드래그 앤 드롭 바인딩
     =========================== */
  function isFileDrag(e) {
    const types = e.dataTransfer && e.dataTransfer.types;
    if (!types) return false;
    return Array.from(types).includes('Files');
  }

  function setDragVisual(active) {
    dom.dropZone.classList.toggle('is-dragover', active && !state.currentId);
    dom.globalDropOverlay.hidden = !(active && Boolean(state.currentId));
  }

  function bindDragAndDrop() {
    window.addEventListener('dragenter', (e) => {
      if (!isFileDrag(e)) return;
      e.preventDefault();
      if (state.activity.recording) return;
      state.dragDepth++;
      setDragVisual(true);
    });

    window.addEventListener('dragover', (e) => {
      if (!isFileDrag(e)) return;
      e.preventDefault();
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = state.activity.recording ? 'none' : 'copy';
      }
    });

    window.addEventListener('dragleave', (e) => {
      if (!isFileDrag(e)) return;
      e.preventDefault();
      state.dragDepth = Math.max(0, state.dragDepth - 1);
      if (state.dragDepth === 0 || e.relatedTarget === null) {
        state.dragDepth = 0;
        setDragVisual(false);
      }
    });

    window.addEventListener('blur', () => {
      if (state.dragDepth > 0) {
        state.dragDepth = 0;
        setDragVisual(false);
      }
    });

    window.addEventListener('drop', (e) => {
      if (!isFileDrag(e)) return;
      e.preventDefault();
      state.dragDepth = 0;
      setDragVisual(false);
      if (!state.activity.recording && e.dataTransfer && e.dataTransfer.files) {
        handleDropFiles(e.dataTransfer.files);
      }
    });
  }

  /* ===========================
     UI 이벤트 바인딩
     =========================== */
  function bindUiEvents() {
    // 사이드바
    dom.btnHome.addEventListener('click', () => goHome(false));

    dom.sidebarSearch.addEventListener('input', () => {
      state.query = dom.sidebarSearch.value;
      dom.btnSearchClear.hidden = state.query.length === 0;
      if (state.searchTimer) clearTimeout(state.searchTimer);
      if (!state.query.trim()) {
        refreshList();
      } else {
        state.searchTimer = setTimeout(() => {
          state.searchTimer = null;
          refreshList();
        }, 80);
      }
    });

    dom.sidebarSearch.addEventListener('keydown', (e) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape' && state.query) {
        e.preventDefault();
        state.query = '';
        dom.sidebarSearch.value = '';
        dom.btnSearchClear.hidden = true;
        refreshList();
      }
    });

    dom.btnSearchClear.addEventListener('click', () => {
      state.query = '';
      dom.sidebarSearch.value = '';
      dom.btnSearchClear.hidden = true;
      dom.sidebarSearch.focus();
      refreshList();
    });

    dom.noteFilters.addEventListener('click', (e) => {
      const btn = e.target.closest('.filter-chip');
      if (btn && btn.dataset.filter) {
        setListFilter(btn.dataset.filter);
      }
    });

    dom.noteList.addEventListener('click', (e) => {
      const btn = e.target.closest('.note-item');
      if (!btn || !btn.dataset.noteId) return;
      const id = btn.dataset.noteId;
      const item = state.notes.find((n) => n.id === id);
      const searchQuery = state.query.trim();
      selectNote(id, {
        match: searchQuery && item ? item.match : null,
        searchQuery,
      });
    });

    dom.btnActivity.addEventListener('click', () => {
      if (state.activity.id) {
        selectNote(state.activity.id);
      }
    });

    dom.btnFolder.addEventListener('click', handleOpenFolder);
    dom.btnUpdate.addEventListener('click', handleCheckUpdate);

    // 홈 화면
    dom.selectLang.addEventListener('change', handleSettingsChange);
    dom.selectModel.addEventListener('change', handleSettingsChange);
    dom.selectDevice.addEventListener('change', () => {
      if (state.probe.active || state.probe.starting) return;
      const idx = Number(dom.selectDevice.value);
      state.selectedDeviceIndex = Number.isFinite(idx) ? idx : null;
      state.probe.message = '';
      state.probe.level = 0;
      renderDeviceTipAndActions();
      scheduleProbeMeterDraw();
    });
    dom.btnRefreshDevices.addEventListener('click', handleRefreshDevices);
    dom.btnProbe.addEventListener('click', handleToggleProbe);
    dom.btnRecord.addEventListener('click', handleStartRecord);
    dom.btnPick.addEventListener('click', handlePickFiles);

    // 상세 제목 (input 즉시 자동저장 + 조합 보호)
    dom.noteTitle.addEventListener('compositionstart', () => {
      state.titleComposing = true;
    });
    dom.noteTitle.addEventListener('compositionend', () => {
      state.titleComposing = false;
    });

    dom.noteTitle.addEventListener('input', () => {
      if (!state.note || !state.currentId) return;
      const id = state.currentId;
      const savedTitle = dom.noteTitle.value.trim() || '제목 없는 기록';
      state.note.title = savedTitle;
      dom.noteTitle.title = savedTitle;
      updateSidebarItemTitle(id, savedTitle);
      trackedSave('title:' + id, () => apiCall('save', { id, title: savedTitle }));
    });

    dom.noteTitle.addEventListener('blur', () => {
      if (!state.note || !state.currentId) return;
      const id = state.currentId;
      const normalized = dom.noteTitle.value.trim() || '제목 없는 기록';
      if (dom.noteTitle.value !== normalized) {
        dom.noteTitle.value = normalized;
        state.note.title = normalized;
        dom.noteTitle.title = normalized;
        updateSidebarItemTitle(id, normalized);
        trackedSave('title:' + id, () => apiCall('save', { id, title: normalized }));
      }
    });

    dom.noteTitle.addEventListener('keydown', (e) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Enter' || e.key === 'Escape') {
        e.preventDefault();
        dom.noteTitle.blur();
      }
    });

    // 상세 액션 및 메뉴
    dom.btnPin.addEventListener('click', handleTogglePin);
    dom.btnReview.addEventListener('click', handleReview);
    dom.btnExport.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleMenu(dom.menuExport, dom.btnExport);
    });
    dom.btnMore.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleMenu(dom.menuMore, dom.btnMore);
    });

    dom.menuExport.addEventListener('click', (e) => {
      const item = e.target.closest('[data-export]');
      if (item && !item.disabled) {
        handleExport(item.dataset.export);
      }
    });

    dom.btnRetry.addEventListener('click', openRetryDialog);
    dom.btnDelete.addEventListener('click', openDeleteDialog);
    dom.btnCancel.addEventListener('click', handleCancelTask);

    document.addEventListener('click', (e) => {
      if (!dom.exportMenuAnchor.contains(e.target) && !dom.moreMenuAnchor.contains(e.target)) {
        closeAllMenus();
      }
    });

    // 오디오 / 녹음 데크 버튼
    dom.btnBack5.addEventListener('click', () => stepPlayback(-5));
    dom.btnPlay.addEventListener('click', handleTogglePlay);
    dom.btnForward5.addEventListener('click', () => stepPlayback(5));
    dom.playSpeed.addEventListener('change', handleSpeedChange);
    dom.btnMark.addEventListener('click', () => handleToggleBookmark());
    dom.btnPauseRec.addEventListener('click', handleTogglePauseRecording);
    dom.btnStopRec.addEventListener('click', handleStopRecording);

    bindWaveformEvents();
    bindDragAndDrop();
    bindDialogEvents();

    // 탭 전환
    for (const tabBtn of dom.tabButtons) {
      tabBtn.addEventListener('click', () => {
        setActiveTab(tabBtn.dataset.tab);
      });
    }

    // 전사문 찾기(Enter/Shift+Enter 순환, Esc 해제) 및 원문 복사
    dom.findInput.addEventListener('input', () => {
      state.findQuery = dom.findInput.value;
      applyTranscriptFind();
    });

    dom.findInput.addEventListener('keydown', (e) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        stepTranscriptFind(e.shiftKey ? -1 : 1);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        if (state.findQuery) {
          clearTranscriptFind();
        } else {
          dom.findInput.blur();
        }
      }
    });

    dom.btnFindPrev.addEventListener('click', () => stepTranscriptFind(-1));
    dom.btnFindNext.addEventListener('click', () => stepTranscriptFind(1));

    dom.btnFindClear.addEventListener('click', () => {
      clearTranscriptFind();
      dom.findInput.focus();
    });

    dom.btnCopy.addEventListener('click', handleCopyTranscript);

    // 전사문 테이블 이벤트 위임 (시간 클릭 재생 / 화자·본문 편집)
    dom.transcriptRows.addEventListener('click', (e) => {
      clearSearchHitHighlight();

      const tsBtn = e.target.closest('.ts-btn');
      if (tsBtn) {
        const row = tsBtn.closest('.transcript-row');
        if (!row || !state.note) return;
        const idx = Number(row.dataset.index);
        const line = state.note.lines[idx];
        if (line) seekPosition(line.start, true);
        return;
      }

      if (e.target.closest('.cell-editor-input, .cell-editor-textarea')) {
        return;
      }

      const sel = window.getSelection();
      if (sel && sel.toString().length > 0) return;

      const cell = e.target.closest('.cell-speaker, .cell-body');
      if (cell) {
        const row = cell.closest('.transcript-row');
        if (!row) return;
        startCellEdit(Number(row.dataset.index), cell.dataset.field);
      }
    });

    dom.transcriptRows.addEventListener('dblclick', (e) => {
      if (e.target.closest('.cell-editor-input, .cell-editor-textarea')) return;
      const cell = e.target.closest('.cell-speaker, .cell-body');
      if (cell) {
        const row = cell.closest('.transcript-row');
        if (!row) return;
        startCellEdit(Number(row.dataset.index), cell.dataset.field);
      }
    });

    dom.transcriptRows.addEventListener('keydown', (e) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.target.closest('.cell-editor-input, .cell-editor-textarea')) return;
      if (e.key === 'Enter' || e.key === 'F2') {
        const cell = e.target.closest('.cell-speaker, .cell-body');
        if (cell) {
          const row = cell.closest('.transcript-row');
          if (!row) return;
          e.preventDefault();
          startCellEdit(Number(row.dataset.index), cell.dataset.field);
        }
      }
    });

    // 메모 (input 즉시 자동저장 + 조합 보호)
    dom.memoInput.addEventListener('compositionstart', () => {
      state.memoComposing = true;
    });
    dom.memoInput.addEventListener('compositionend', () => {
      state.memoComposing = false;
    });

    dom.memoInput.addEventListener('input', () => {
      if (!state.note || !state.currentId) return;
      const id = state.currentId;
      const memoText = dom.memoInput.value;
      state.note.memo = memoText;
      dom.memoStatus.textContent = '저장 중…';

      trackedSave('memo:' + id, () => apiCall('save', { id, memo: memoText })).then(() => {
        if (state.currentId !== id || hasInFlightSave('memo:' + id)) return;
        dom.memoStatus.textContent = '자동 저장됨';
        if (state.memoFeedbackTimer) clearTimeout(state.memoFeedbackTimer);
        state.memoFeedbackTimer = setTimeout(() => {
          dom.memoStatus.textContent = '입력 즉시 자동 저장됩니다.';
          state.memoFeedbackTimer = null;
        }, 1800);
      });
    });

    // 핵심 구간 클릭 재생
    dom.highlightsList.addEventListener('click', (e) => {
      const card = e.target.closest('.jump-card');
      if (!card) return;
      const pos = Number(card.dataset.jumpPos);
      if (Number.isFinite(pos)) {
        seekPosition(pos, true);
      }
    });

    // 책갈피 클릭 재생 및 개별 삭제
    dom.bookmarksList.addEventListener('click', (e) => {
      const removeBtn = e.target.closest('[data-remove-mark]');
      if (removeBtn) {
        e.stopPropagation();
        const pos = Number(removeBtn.dataset.removeMark);
        if (Number.isFinite(pos)) {
          handleToggleBookmark(pos);
        }
        return;
      }

      const card = e.target.closest('.jump-card');
      if (!card) return;
      const pos = Number(card.dataset.jumpPos);
      if (Number.isFinite(pos)) {
        seekPosition(pos, true);
      }
    });

    dom.bookmarksList.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      if (e.target.closest('[data-remove-mark]')) return;
      const card = e.target.closest('.jump-card');
      if (!card) return;
      e.preventDefault();
      const pos = Number(card.dataset.jumpPos);
      if (Number.isFinite(pos)) {
        seekPosition(pos, true);
      }
    });

    // 전역 단축키 (Ctrl+O, Ctrl+N, Ctrl+F, Escape, 상세 재생 Space/←/→/B)
    window.addEventListener('keydown', (e) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (isAnyDialogOpen()) return;

      if (e.key === 'Escape') {
        if (!dom.menuExport.hidden || !dom.menuMore.hidden) {
          e.preventDefault();
          closeAllMenus();
          return;
        }
        if (
          state.currentId &&
          state.note &&
          !dom.viewDetail.hidden &&
          state.activeTab === 'transcript' &&
          !state.editingCell &&
          state.findQuery
        ) {
          e.preventDefault();
          clearTranscriptFind();
        }
        return;
      }

      if (e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey) {
        const code = e.code || '';
        const key = (e.key || '').toLowerCase();

        if (code === 'KeyO' || key === 'o') {
          e.preventDefault();
          handlePickFiles();
        } else if (code === 'KeyN' || key === 'n') {
          e.preventDefault();
          goHome(false);
        } else if (code === 'KeyF' || key === 'f') {
          e.preventDefault();
          if (state.currentId && state.note) {
            setActiveTab('transcript');
            dom.findInput.focus();
            dom.findInput.select();
          } else {
            dom.sidebarSearch.focus();
            dom.sidebarSearch.select();
          }
        }
        return;
      }

      // 상세 플레이어 단축키 (Space, ←, →, B)
      if (!state.currentId || !state.note || dom.viewDetail.hidden) return;
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      if (!dom.menuExport.hidden || !dom.menuMore.hidden) return;
      if (state.editingCell) return;
      if (
        UX.isShortcutBlockedTarget(e.target, dom.waveCanvas) ||
        UX.isShortcutBlockedTarget(document.activeElement, dom.waveCanvas)
      ) {
        return;
      }

      const code = e.code || '';
      const recording = isRecordingCurrentNote();
      const canControlPlayback =
        !recording && !state.activity.recording && state.note.duration > 0;

      if (code === 'Space' && !e.shiftKey) {
        if (!canControlPlayback) return;
        e.preventDefault();
        if (!e.repeat) {
          handleTogglePlay();
        }
      } else if (e.key === 'ArrowLeft' && !e.shiftKey) {
        if (!canControlPlayback) return;
        e.preventDefault();
        stepPlayback(-5);
      } else if (e.key === 'ArrowRight' && !e.shiftKey) {
        if (!canControlPlayback) return;
        e.preventDefault();
        stepPlayback(5);
      } else if (code === 'KeyB') {
        if (!recording && state.note.duration <= 0) return;
        e.preventDefault();
        if (!e.repeat) {
          handleToggleBookmark();
        }
      }
    });
  }

  function setupResizeObserver() {
    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver(() => {
        if (!dom.viewDetail.hidden) {
          scheduleWaveDraw();
        }
      });
      observer.observe(dom.waveWrap);
    } else {
      window.addEventListener('resize', () => {
        if (!dom.viewDetail.hidden) {
          scheduleWaveDraw();
        }
      });
    }
  }

  /* ===========================
     초기화 진입점
     =========================== */
  async function bootstrap() {
    bindUiEvents();
    setupResizeObserver();
    renderFilterButtons();
    scheduleProbeMeterDraw();

    if (
      !window.sori ||
      typeof window.sori.call !== 'function' ||
      typeof window.sori.onEvent !== 'function'
    ) {
      state.bridgeReady = false;
      renderDevices();
      renderUpdateStatus();
      renderActivityBanner();
      showToast('앱 브리지(window.sori)를 찾을 수 없습니다.', true, 0);
      return;
    }

    state.bridgeReady = true;

    // 준비 즉시 onEvent를 먼저 등록한 뒤 init과 list 호출
    window.sori.onEvent(handleEvent);

    try {
      const [initData, listData] = await Promise.all([
        apiCall('init'),
        apiCall('list', { query: '' }),
      ]);
      applyInit(initData);
      applyNoteList(listData);
      renderView();
    } catch (err) {
      showToast(formatError(err, '앱을 초기화하지 못했습니다.'), true, 0);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
  } else {
    bootstrap();
  }
})();
