'use strict';

(() => {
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

  const MODEL_LABELS = {
    small: '정밀 · Small',
    base: '빠르게 · Base',
  };

  const MODEL_SHORT = {
    small: 'Small',
    base: 'Base',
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
    selectDevice: $('select-device'),
    deviceKindBadge: $('device-kind-badge'),
    btnRefreshDevices: $('btn-refresh-devices'),
    deviceTip: $('device-tip'),

    // 상세 화면 헤더 및 메타
    viewDetail: $('view-detail'),
    noteTitle: $('note-title'),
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
    waveWrap: $('wave-wrap'),
    waveCanvas: $('wave-canvas'),
    waveHoverTip: $('wave-hover-tip'),
    btnPlay: $('btn-play'),
    iconPlay: $('icon-play'),
    iconPause: $('icon-pause'),
    recBadge: $('rec-badge'),
    recDot: $('rec-dot'),
    recLabel: $('rec-label'),
    deckClock: $('deck-clock'),
    meterWrap: $('meter-wrap'),
    meterCanvas: $('meter-canvas'),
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
  };

  /* ===========================
     애플리케이션 상태 (개인 데이터는 메모리에만 유지)
     =========================== */
  const state = {
    bridgeReady: false,
    version: '',
    model: 'small',
    lang: 'ko',
    devices: [],
    selectedDeviceIndex: null,
    update: { state: 'idle', message: '' },
    updateChecking: false,

    query: '',
    notes: [],
    currentId: null,
    note: null,
    activeTab: 'transcript',
    findQuery: '',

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
  };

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

  function clamp(value, min, max) {
    if (!Number.isFinite(value)) return min;
    return Math.min(max, Math.max(min, value));
  }

  function round2(value) {
    return Math.round(Math.max(0, Number(value) || 0) * 100) / 100;
  }

  function formatError(err, fallback) {
    if (err && typeof err.message === 'string' && err.message.trim()) {
      return err.message.trim();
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

  function normalizeNote(raw) {
    const lines = Array.isArray(raw && raw.lines) ? raw.lines.map(normalizeLine) : [];
    const highlights = Array.isArray(raw && raw.highlights) ? raw.highlights.map(normalizeLine) : [];
    const peaks = Array.isArray(raw && raw.peaks)
      ? raw.peaks.map((v) => clamp(Math.round(Number(v) || 0), 0, 255))
      : [];
    const marks = Array.isArray(raw && raw.marks)
      ? raw.marks.map((v) => Number(v)).filter((v) => Number.isFinite(v) && v >= 0).sort((a, b) => a - b)
      : [];

    return {
      id: String(raw.id),
      title: raw.title != null ? String(raw.title) : '제목 없는 기록',
      created: raw.created != null ? String(raw.created) : '',
      state: raw.state != null ? String(raw.state) : 'done',
      duration: Math.max(0, Number(raw.duration) || 0),
      model: raw.model === 'base' ? 'base' : 'small',
      lang: raw.lang != null ? String(raw.lang) : 'ko',
      memo: raw.memo != null ? String(raw.memo) : '',
      error: raw.error != null ? String(raw.error) : '',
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
    return true;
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
     토스트 알림
     =========================== */
  function showToast(message, isError = false, durationMs = 4200) {
    const text = String(message || '').trim();
    if (!text) return;

    // 동일한 내용의 중복 토스트 방지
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
     사이드바 렌더링
     =========================== */
  function renderNoteList() {
    const notes = state.notes;
    dom.noteCount.textContent = String(notes.length);
    dom.noteList.textContent = '';

    if (notes.length === 0) {
      dom.noteEmpty.hidden = false;
      dom.noteEmpty.textContent = state.query.trim()
        ? '검색 결과가 없습니다.'
        : '첫 기록이 여기에 저장됩니다.';
      return;
    }

    dom.noteEmpty.hidden = true;
    const frag = document.createDocumentFragment();

    for (const item of notes) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'note-item' + (item.id === state.currentId ? ' is-selected' : '');
      btn.dataset.noteId = item.id;
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', item.id === state.currentId ? 'true' : 'false');
      btn.title = item.title || '제목 없는 기록';

      const titleEl = document.createElement('span');
      titleEl.className = 'note-item-title';
      titleEl.textContent = item.title || '제목 없는 기록';

      const metaEl = document.createElement('span');
      metaEl.className = 'note-item-meta';

      const dateEl = document.createElement('span');
      dateEl.className = 'note-item-date';
      dateEl.textContent = item.created || '';

      const infoEl = document.createElement('span');
      infoEl.className = 'note-item-info';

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
      btn.appendChild(titleEl);
      btn.appendChild(metaEl);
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

    const baseText = progress || (recording ? (paused ? '일시 정지' : '녹음 중') : '전사 진행 중');
    const suffix = pending > 0 ? ' · 대기 ' + pending : '';
    const fullText = baseText + suffix;

    dom.btnActivity.hidden = false;
    dom.activityText.textContent = fullText;
    dom.btnActivity.title = fullText + ' (클릭하여 이동)';

    dom.activityDot.classList.toggle('is-recording', recording && !paused);
    dom.activityDot.classList.toggle('is-paused', recording && paused);
  }

  function renderUpdateStatus() {
    const ver = state.version ? (state.version.startsWith('v') ? state.version : 'v' + state.version) : '';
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
     홈 화면 렌더링
     =========================== */
  function renderHomeOptions() {
    dom.selectLang.value = state.lang;
    dom.selectModel.value = state.model;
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
    } else {
      select.disabled = !state.bridgeReady || state.activity.recording;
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

    dom.btnRecord.disabled = !state.bridgeReady || !hasDevice || hasActiveTask;
    dom.btnPick.disabled = !state.bridgeReady || state.activity.recording;
    dom.btnRefreshDevices.disabled = !state.bridgeReady || state.activity.recording;
    dom.selectDevice.disabled = !state.bridgeReady || !hasDevice || state.activity.recording;

    if (!hasDevice) {
      dom.deviceKindBadge.hidden = true;
      dom.deviceTip.textContent =
        '녹음 장치를 연결한 뒤 새로고침하세요. 음성·영상 파일 전사는 바로 사용할 수 있습니다.';
    } else if (dev.loopback) {
      dom.deviceKindBadge.hidden = false;
      dom.deviceKindBadge.textContent = 'PC 소리';
      dom.deviceKindBadge.classList.add('is-loopback');
      dom.deviceTip.textContent =
        '선택한 출력 장치에서 재생하는 소리만 녹음합니다. 마이크 음성은 포함되지 않습니다.';
    } else {
      dom.deviceKindBadge.hidden = false;
      dom.deviceKindBadge.textContent = '마이크';
      dom.deviceKindBadge.classList.remove('is-loopback');
      dom.deviceTip.textContent =
        '선택한 마이크로 주변 소리를 녹음합니다. 녹음 전에 참여자의 동의를 확인하세요.';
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
    }
  }

  /* ===========================
     상세 화면 렌더링
     =========================== */
  function renderDetailHeaderAndMeta() {
    const note = state.note;
    if (!note) return;

    if (document.activeElement !== dom.noteTitle && !hasInFlightSave('title:' + note.id)) {
      dom.noteTitle.value = note.title;
    }

    const modelText = MODEL_SHORT[note.model] || note.model;
    const langText = LANG_SHORT[note.lang] != null ? LANG_SHORT[note.lang] : (note.lang || '자동').toUpperCase();
    const parts = [note.created, modelText, langText].filter(Boolean);
    dom.noteMeta.textContent = parts.join('  ·  ');

    renderDetailStatus();
    renderDetailAlert();
    renderDetailControls();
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

    // 상단 액션 버튼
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

    // 데크 좌측: 재생 vs 녹음 표시
    dom.btnPlay.hidden = recording;
    dom.btnPlay.disabled = !state.bridgeReady || !hasAudio || state.activity.recording;
    dom.iconPlay.hidden = isPlayingThis;
    dom.iconPause.hidden = !isPlayingThis;
    dom.btnPlay.setAttribute('aria-label', isPlayingThis ? '일시 정지' : '재생');
    dom.btnPlay.title = isPlayingThis ? '일시 정지' : '재생';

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

    // 복사 버튼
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
      : (state.scrubbing ? state.scrubPos : state.playPos);

    if (recording) {
      dom.deckClock.textContent = stamp(curPos);
    } else {
      dom.deckClock.textContent = stamp(curPos) + ' / ' + stamp(note.duration);
    }

    dom.waveCanvas.setAttribute('aria-valuemax', String(Math.round(recording ? curPos : note.duration)));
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
    } else if (isCurrentNoteActive() || note.state === 'waiting') {
      dom.transcriptHint.textContent = '작업이 끝나면 화자와 전사문을 클릭해 수정할 수 있습니다.';
    } else {
      dom.transcriptHint.textContent =
        '시간을 눌러 해당 구간부터 재생하세요. 화자와 문장을 클릭해 수정하면 즉시 자동 저장됩니다.';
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
     전사문 테이블 렌더링 및 인라인 편집
     =========================== */
  function appendHighlightedText(container, text, query) {
    container.textContent = '';
    if (!text) return;
    if (!query) {
      container.textContent = text;
      return;
    }

    const lowerText = text.toLocaleLowerCase();
    const lowerQuery = query.toLocaleLowerCase();
    const qLen = lowerQuery.length;
    if (!qLen) {
      container.textContent = text;
      return;
    }

    let cursor = 0;
    let idx = lowerText.indexOf(lowerQuery, cursor);
    if (idx === -1) {
      container.textContent = text;
      return;
    }

    const frag = document.createDocumentFragment();
    while (idx !== -1) {
      if (idx > cursor) {
        frag.appendChild(document.createTextNode(text.slice(cursor, idx)));
      }
      const mark = document.createElement('mark');
      mark.className = 'find-mark';
      mark.textContent = text.slice(idx, idx + qLen);
      frag.appendChild(mark);
      cursor = idx + qLen;
      idx = lowerText.indexOf(lowerQuery, cursor);
    }
    if (cursor < text.length) {
      frag.appendChild(document.createTextNode(text.slice(cursor)));
    }
    container.appendChild(frag);
  }

  function renderCellDisplay(cellEl, field, value, query) {
    if (field === 'speaker') {
      const hasValue = value.trim().length > 0;
      cellEl.classList.toggle('is-empty', !hasValue);
      if (hasValue) {
        appendHighlightedText(cellEl, value, query);
      } else {
        cellEl.textContent = '화자 입력';
      }
    } else {
      appendHighlightedText(cellEl, value, query);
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
    applyTranscriptFilter();
    syncCurrentTranscriptRow(false);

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

  function applyTranscriptFilter() {
    const note = state.note;
    if (!note) return;

    const query = state.findQuery.trim();
    const lowerQ = query.toLocaleLowerCase();
    const rows = dom.transcriptRows.children;
    let visibleCount = 0;

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const line = note.lines[i];
      if (!line) continue;

      const matched =
        !lowerQ ||
        line.speaker.toLocaleLowerCase().includes(lowerQ) ||
        line.body.toLocaleLowerCase().includes(lowerQ);

      row.hidden = !matched;
      if (matched) visibleCount++;

      // 현재 편집 중인 셀은 건드리지 않고 표시 텍스트만 하이라이트 갱신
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

    dom.btnFindClear.hidden = state.findQuery.length === 0;
    if (query) {
      dom.findCount.hidden = false;
      dom.findCount.textContent = visibleCount + ' / ' + note.lines.length;
    } else {
      dom.findCount.hidden = true;
      dom.findCount.textContent = '';
    }

    updateTranscriptEmptyState(visibleCount);
  }

  function updateTranscriptEmptyState(visibleCount) {
    const note = state.note;
    if (!note) {
      dom.transcriptEmpty.hidden = true;
      return;
    }

    if (note.lines.length === 0) {
      dom.transcriptEmpty.hidden = false;
      if (isRecordingCurrentNote()) {
        dom.transcriptEmpty.textContent = '녹음 중입니다. 약 10초 단위로 미리보기 전사가 나타납니다.';
      } else if (note.state === 'waiting') {
        dom.transcriptEmpty.textContent = '전사 대기 중입니다. 차례가 되면 자동으로 시작됩니다.';
      } else if (isCurrentNoteActive() || note.state === 'decode' || note.state === 'run') {
        dom.transcriptEmpty.textContent = '음성을 전사하고 있습니다…';
      } else {
        dom.transcriptEmpty.textContent = '표시할 전사문이 없습니다.';
      }
      return;
    }

    if (visibleCount === 0 && state.findQuery.trim()) {
      dom.transcriptEmpty.hidden = false;
      dom.transcriptEmpty.textContent = '찾는 내용이 포함된 전사문이 없습니다.';
    } else {
      dom.transcriptEmpty.hidden = true;
    }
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

      if (shouldScroll && !targetRow.hidden && !state.editingCell && state.activeTab === 'transcript') {
        const box = dom.transcriptScroll;
        const rowTop = targetRow.offsetTop;
        const rowBottom = rowTop + targetRow.offsetHeight;
        if (rowTop < box.scrollTop || rowBottom > box.scrollTop + box.clientHeight) {
          targetRow.scrollIntoView({ block: 'nearest' });
        }
      }
    }
  }

  function autoResizeTextarea(textarea) {
    textarea.style.height = 'auto';
    textarea.style.height = Math.max(28, textarea.scrollHeight) + 'px';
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
      if (e.isComposing) return;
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

    // 숨겨진 검색 필터 행 건너뛰기
    while (nextRow >= 0 && nextRow < total) {
      const rowEl = dom.transcriptRows.children[nextRow];
      if (rowEl && !rowEl.hidden) {
        startCellEdit(nextRow, nextField);
        return;
      }
      nextRow += dir > 0 ? 1 : -1;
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
      applyTranscriptFilter();
    }
  }

  /* ===========================
     메모 / 핵심 구간 / 책갈피 탭 렌더링
     =========================== */
  function renderMemo() {
    const note = state.note;
    if (!note) return;
    if (document.activeElement !== dom.memoInput && !hasInFlightSave('memo:' + note.id)) {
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
  function drawRoundedBar(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
    ctx.fill();
  }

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
    const peaks = recording ? state.live.peaks : note.peaks;
    const duration = recording ? Math.max(state.live.elapsed, 0.001) : note.duration;
    const pos = recording
      ? state.live.elapsed
      : (state.scrubbing ? state.scrubPos : state.playPos);

    const playheadX = duration > 0 ? clamp((pos / duration) * w, 0, w) : 0;
    const step = 5;
    const barW = 3;
    const count = Math.max(1, Math.floor(w / step));
    const n = peaks.length;

    if (n === 0) {
      ctx.fillStyle = '#33545C';
      for (let i = 0; i < count; i++) {
        drawRoundedBar(ctx, i * step, (h - 3) / 2, barW, 3, 1.5);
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
          ctx.fillStyle = i >= count - 3 ? '#95EED4' : '#6EE0BE';
        } else {
          ctx.fillStyle = x <= playheadX ? '#6EE0BE' : '#4E7078';
        }
        drawRoundedBar(ctx, x, (h - barH) / 2, barW, barH, 1.5);
      }
    }

    // 책갈피 마커 (포인트 코랄)
    if (duration > 0 && note.marks.length > 0) {
      for (const m of note.marks) {
        const mx = clamp((m / duration) * (w - 2) + 1, 1, w - 1);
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
      const hx = clamp(state.hoverX, 0, w);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.fillRect(hx - 0.5, 0, 1, h);
    }

    // 재생 커서
    if (duration > 0 || recording) {
      const px = clamp(playheadX, 1, w - 1);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(px - 1, 0, 2, h);
      drawRoundedBar(ctx, px - 2.5, 0, 5, 4, 2);
    }
  }

  function scheduleMeterDraw() {
    if (state.meterRaf) return;
    state.meterRaf = window.requestAnimationFrame(() => {
      state.meterRaf = 0;
      drawLiveMeter();
    });
  }

  function drawLiveMeter() {
    const canvas = dom.meterCanvas;
    const dpr = window.devicePixelRatio || 1;
    const w = 92;
    const h = 14;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const segments = 16;
    const gap = 2;
    const segW = (w - gap * (segments - 1)) / segments;
    const level = state.activity.paused ? 0 : state.live.level;
    const lit = Math.round((clamp(level, 0, 255) / 255) * segments);

    for (let i = 0; i < segments; i++) {
      const x = i * (segW + gap);
      if (i < lit) {
        if (i >= 14) {
          ctx.fillStyle = '#F06A54';
        } else if (i >= 11) {
          ctx.fillStyle = '#F2C56B';
        } else {
          ctx.fillStyle = '#6EE0BE';
        }
      } else {
        ctx.fillStyle = '#2A4E56';
      }
      drawRoundedBar(ctx, x, 2, segW, h - 4, 1.5);
    }
  }

  /* ===========================
     데이터 로딩 및 동기화
     =========================== */
  function applyInit(data) {
    if (!data || typeof data !== 'object') return;
    state.version = data.version != null ? String(data.version) : '';
    state.model = data.model === 'base' ? 'base' : 'small';
    const rawLang = data.lang != null ? String(data.lang) : 'ko';
    state.lang = Object.prototype.hasOwnProperty.call(LANG_LABELS, rawLang) ? rawLang : 'ko';
    state.update = {
      state: (data.update && data.update.state) || 'idle',
      message: (data.update && data.update.message) || '',
    };

    applyDeviceList(Array.isArray(data.devices) ? data.devices : []);
    renderHomeOptions();
    renderUpdateStatus();
    renderActivityBanner();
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
    if (!force && state.currentId === id && state.note && state.note.id === id) {
      renderView();
      return;
    }

    closeAllMenus();
    closeCellEdit(true);
    await haltIfPlaying();

    const seq = ++state.getSeq;
    state.currentId = id;
    state.playPos = 0;
    state.currentRowIndex = -1;
    state.findQuery = '';
    dom.findInput.value = '';
    dom.btnFindClear.hidden = true;
    dom.findCount.hidden = true;
    state.tempStatus = '';
    state.hintFeedback = '';
    updateSidebarSelection();

    try {
      const raw = await apiCall('get', { id });
      if (seq !== state.getSeq || state.currentId !== id) return;

      state.note = normalizeNote(raw);
      setActiveTab('transcript');
      renderDetailHeaderAndMeta();
      renderMemo();
      renderTranscriptRows(false);
      renderHighlights();
      renderBookmarks();
      renderView();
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
    const seq = ++state.getSeq;

    try {
      const raw = await apiCall('get', { id });
      if (seq !== state.getSeq || state.currentId !== id) return;

      const fresh = normalizeNote(raw);
      const prev = state.note;

      // 입력 중인 제목·메모 보호
      if (document.activeElement === dom.noteTitle || hasInFlightSave('title:' + id)) {
        fresh.title = dom.noteTitle.value.trim() || '제목 없는 기록';
      }
      if (document.activeElement === dom.memoInput || hasInFlightSave('memo:' + id)) {
        fresh.memo = dom.memoInput.value;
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
        state.playPos = clamp(state.playPos, 0, fresh.duration);
      }

      renderDetailHeaderAndMeta();
      if (document.activeElement !== dom.memoInput && !hasInFlightSave('memo:' + id)) {
        dom.memoInput.value = fresh.memo;
      }

      if (state.editingCell && state.editingCell.id === id && sameStructure) {
        // 현재 편집 중인 셀을 보존하고 나머지 행만 조용히 갱신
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

        const line = normalizeLine(ev.line);
        const lines = state.note.lines;
        const existingIdx = lines.findIndex((l) => Math.abs(l.start - line.start) < 1e-6);

        if (existingIdx !== -1) {
          lines[existingIdx] = line;
          const rowEl = dom.transcriptRows.children[existingIdx];
          if (rowEl && (!state.editingCell || state.editingCell.index !== existingIdx)) {
            const q = state.findQuery.trim();
            const sp = rowEl.querySelector('.cell-speaker');
            const bd = rowEl.querySelector('.cell-body');
            if (sp) renderCellDisplay(sp, 'speaker', line.speaker, q);
            if (bd) renderCellDisplay(bd, 'body', line.body, q);
          }
          if (state.findQuery.trim()) applyTranscriptFilter();
          return;
        }

        const box = dom.transcriptScroll;
        const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 84;

        // 일반 실시간 미리보기는 시간순 추가이므로 O(1) append 처리
        if (lines.length === 0 || lines[lines.length - 1].start <= line.start) {
          const newIndex = lines.length;
          lines.push(line);
          const rowEl = createTranscriptRow(
            line,
            newIndex,
            isTranscriptEditable(),
            state.findQuery.trim()
          );
          dom.transcriptRows.appendChild(rowEl);
          applyTranscriptFilter();
          dom.btnCopy.disabled = false;

          if (nearBottom && !state.playback.playing && !state.editingCell && !state.findQuery.trim()) {
            box.scrollTop = box.scrollHeight;
          }
        } else {
          lines.push(line);
          lines.sort((a, b) => a.start - b.start);
          renderTranscriptRows(true);
          dom.btnCopy.disabled = false;
        }
        break;
      }

      case 'meter': {
        const targetId = ev.id ? String(ev.id) : null;
        const elapsed = Math.max(0, Number(ev.elapsed) || 0);
        const level = clamp(Math.round(Number(ev.level) || 0), 0, 255);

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

        state.playback = { id: targetId, position, playing };

        if (state.note && targetId === state.currentId && !isRecordingCurrentNote()) {
          if (!state.scrubbing) {
            state.playPos = clamp(position, 0, state.note.duration);
          }
          renderDetailControls();
          scheduleWaveDraw();
          syncCurrentTranscriptRow(playing);
        } else if (state.note) {
          renderDetailControls();
        }
        break;
      }

      case 'error': {
        showToast(ev.message || '작업 중 오류가 발생했습니다.', true, 6000);
        break;
      }

      case 'open': {
        if (ev.id) {
          const id = String(ev.id);
          if (!state.notes.some((n) => n.id === id)) {
            refreshList();
          }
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
  async function handleSettingsChange() {
    state.lang = dom.selectLang.value;
    state.model = dom.selectModel.value === 'base' ? 'base' : 'small';
    try {
      await apiCall('settings', { model: state.model, lang: state.lang });
    } catch (err) {
      showToast(formatError(err, '설정을 저장하지 못했습니다.'), true);
    }
  }

  async function handleRefreshDevices() {
    if (state.activity.recording) return;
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

  async function handleStartRecord() {
    const dev = getSelectedDevice();
    if (!dev || state.activity.id) return;

    dom.btnRecord.disabled = true;
    try {
      const newId = await apiCall('record', {
        device: dev.index,
        model: state.model,
        lang: state.lang,
      });
      if (newId) {
        const idStr = String(newId);
        clearSidebarSearchSilently();
        if (state.live.id !== idStr) {
          state.live = { id: idStr, elapsed: 0, level: 0, peaks: [] };
        }
        state.stopping = false;
        await refreshList();
        await selectNote(idStr, { force: true });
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
        clearSidebarSearchSilently();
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
        clearSidebarSearchSilently();
        await refreshList();
        await selectNote(String(firstId));
      }
    } catch (err) {
      showToast(formatError(err, '드롭한 파일을 처리하지 못했습니다.'), true);
    }
  }

  function clearSidebarSearchSilently() {
    if (!state.query) return;
    state.query = '';
    dom.sidebarSearch.value = '';
    dom.btnSearchClear.hidden = true;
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

    const target = clamp(position, 0, note.duration);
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
    if (!note || note.duration <= 0 || isRecordingCurrentNote() || state.activity.recording) return;

    const target = clamp(position, 0, note.duration);
    state.playPos = target;
    renderClockAndBookmarkButton();
    scheduleWaveDraw();
    syncCurrentTranscriptRow(false);

    const shouldPlay = forcePlay || (state.playback.playing && state.playback.id === note.id);
    if (shouldPlay) {
      await playAt(target);
    }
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
        : (recording ? state.live.elapsed : state.playPos);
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

      renderClockAndBookmarkButton();
      renderTabBadges();
      renderBookmarks();
      scheduleWaveDraw();

      // 책갈피 변화가 핵심 구간 점수에 반영될 수 있으므로 비녹음 시 조용히 갱신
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
      setHintFeedback('전사문을 클립보드에 복사했습니다.');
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
        showToast('파일 내보내기를 완료했습니다.');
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

  async function handleRetry() {
    closeAllMenus();
    const note = state.note;
    if (!note || note.duration <= 0 || state.activity.id) return;

    const modelText = MODEL_LABELS[state.model] || state.model;
    const langText = LANG_LABELS[state.lang] != null ? LANG_LABELS[state.lang] : state.lang;
    const ok = window.confirm(
      `새 기록 화면의 설정(${modelText}, ${langText})으로 다시 전사할까요?\n완료되면 직접 수정한 문장과 화자가 교체됩니다. 메모와 책갈피는 유지됩니다.`
    );
    if (!ok) return;

    await haltIfPlaying();
    try {
      await apiCall('retry', {
        id: note.id,
        model: state.model,
        lang: state.lang,
      });
    } catch (err) {
      showToast(formatError(err, '다시 전사를 시작하지 못했습니다.'), true);
    }
  }

  async function handleDelete() {
    closeAllMenus();
    const note = state.note;
    if (!note || note.id === state.activity.id) return;

    const ok = window.confirm(
      '노트와 앱에 저장된 음성을 영구 삭제할까요?\n불러온 원본 파일은 유지됩니다.'
    );
    if (!ok) return;

    const targetId = note.id;
    await haltIfPlaying();
    try {
      await apiCall('delete', { id: targetId });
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
     드롭다운 메뉴 관리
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

  /* ===========================
     파형 포인터 / 드래그 / 키보드 상호작용
     =========================== */
  function calcWavePosFromClientX(clientX) {
    const rect = dom.waveCanvas.getBoundingClientRect();
    const duration = state.note ? state.note.duration : 0;
    if (rect.width <= 0 || duration <= 0) return { x: 0, pos: 0 };
    const relX = clamp(clientX - rect.left, 0, rect.width);
    return { x: relX, pos: (relX / rect.width) * duration };
  }

  function updateWaveHoverTip(x, pos) {
    const rect = dom.waveCanvas.getBoundingClientRect();
    const clampedX = clamp(x, 26, Math.max(26, rect.width - 26));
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
      if (!state.note || state.note.duration <= 0 || isRecordingCurrentNote() || state.activity.recording) {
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

    canvas.addEventListener('keydown', (e) => {
      if (!state.note || state.note.duration <= 0 || isRecordingCurrentNote() || state.activity.recording) {
        return;
      }
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        seekPosition(state.playPos - 5, false);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        seekPosition(state.playPos + 5, false);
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

    dom.btnSearchClear.addEventListener('click', () => {
      clearSidebarSearchSilently();
      dom.sidebarSearch.focus();
      refreshList();
    });

    dom.noteList.addEventListener('click', (e) => {
      const btn = e.target.closest('.note-item');
      if (btn && btn.dataset.noteId) {
        selectNote(btn.dataset.noteId);
      }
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
      const idx = Number(dom.selectDevice.value);
      state.selectedDeviceIndex = Number.isFinite(idx) ? idx : null;
      renderDeviceTipAndActions();
    });
    dom.btnRefreshDevices.addEventListener('click', handleRefreshDevices);
    dom.btnRecord.addEventListener('click', handleStartRecord);
    dom.btnPick.addEventListener('click', handlePickFiles);

    // 상세 제목 (input 즉시 자동저장)
    dom.noteTitle.addEventListener('input', () => {
      if (!state.note || !state.currentId) return;
      const id = state.currentId;
      const savedTitle = dom.noteTitle.value.trim() || '제목 없는 기록';
      state.note.title = savedTitle;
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
        updateSidebarItemTitle(id, normalized);
        trackedSave('title:' + id, () => apiCall('save', { id, title: normalized }));
      }
    });

    dom.noteTitle.addEventListener('keydown', (e) => {
      if (e.isComposing) return;
      if (e.key === 'Enter' || e.key === 'Escape') {
        e.preventDefault();
        dom.noteTitle.blur();
      }
    });

    // 상세 액션 및 메뉴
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

    dom.btnRetry.addEventListener('click', handleRetry);
    dom.btnDelete.addEventListener('click', handleDelete);
    dom.btnCancel.addEventListener('click', handleCancelTask);

    document.addEventListener('click', (e) => {
      if (!dom.exportMenuAnchor.contains(e.target) && !dom.moreMenuAnchor.contains(e.target)) {
        closeAllMenus();
      }
    });

    // 오디오 / 녹음 데크 버튼
    dom.btnPlay.addEventListener('click', handleTogglePlay);
    dom.btnMark.addEventListener('click', () => handleToggleBookmark());
    dom.btnPauseRec.addEventListener('click', handleTogglePauseRecording);
    dom.btnStopRec.addEventListener('click', handleStopRecording);

    bindWaveformEvents();
    bindDragAndDrop();

    // 탭 전환
    for (const tabBtn of dom.tabButtons) {
      tabBtn.addEventListener('click', () => {
        setActiveTab(tabBtn.dataset.tab);
      });
    }

    // 전사문 찾기 및 복사
    dom.findInput.addEventListener('input', () => {
      state.findQuery = dom.findInput.value;
      applyTranscriptFilter();
    });

    dom.btnFindClear.addEventListener('click', () => {
      state.findQuery = '';
      dom.findInput.value = '';
      applyTranscriptFilter();
      dom.findInput.focus();
    });

    dom.btnCopy.addEventListener('click', handleCopyTranscript);

    // 전사문 테이블 이벤트 위임 (시간 클릭 재생 / 화자·본문 편집)
    dom.transcriptRows.addEventListener('click', (e) => {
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

      // 텍스트 드래그 선택 중에는 편집 모드로 진입하지 않음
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

    // 메모 (input 즉시 자동저장)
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

    // 전역 단축키 (Ctrl+O, Ctrl+N, Ctrl+F, Escape)
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!dom.menuExport.hidden || !dom.menuMore.hidden) {
          e.preventDefault();
          closeAllMenus();
        }
        return;
      }

      if (!e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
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
