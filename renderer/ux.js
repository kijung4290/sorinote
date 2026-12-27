'use strict';

/* 소리노트 UI 보조 유틸리티
 * - 안전한 텍스트 하이라이트(textContent 기반)
 * - 목록 필터링, 배속 정규화, 프로브 미터 렌더링, 단축키 충돌 방지
 */
(() => {
  const PLAYBACK_SPEEDS = [0.75, 1, 1.25, 1.5, 2];

  const FILTER_EMPTY_MESSAGES = {
    all: '첫 기록이 여기에 저장됩니다.',
    pinned: '고정한 기록이 없습니다.',
    bookmarked: '책갈피가 있는 기록이 없습니다.',
    attention: '확인이 필요한 기록이 없습니다.',
  };

  function clamp(value, min, max) {
    if (!Number.isFinite(value)) return min;
    return Math.min(max, Math.max(min, value));
  }

  function normalizeSpeed(value) {
    const num = Number(value);
    if (!Number.isFinite(num)) return 1;
    let best = 1;
    let bestDiff = Infinity;
    for (const candidate of PLAYBACK_SPEEDS) {
      const diff = Math.abs(candidate - num);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = candidate;
      }
    }
    return bestDiff <= 0.15 ? best : 1;
  }

  function formatSpeedOption(speed) {
    return String(normalizeSpeed(speed)) + 'x';
  }

  function filterNotes(notes, filterKey) {
    if (!Array.isArray(notes) || filterKey === 'all') {
      return Array.isArray(notes) ? notes : [];
    }
    if (filterKey === 'pinned') {
      return notes.filter((item) => Boolean(item.pinned));
    }
    if (filterKey === 'bookmarked') {
      return notes.filter((item) => Number(item.markCount) > 0);
    }
    if (filterKey === 'attention') {
      return notes.filter((item) => item.state === 'stopped' || item.state === 'error');
    }
    return notes;
  }

  function getEmptyListMessage(totalCount, filterKey, query) {
    const hasQuery = Boolean(query && query.trim());
    if (totalCount === 0) {
      return hasQuery ? '검색 결과가 없습니다.' : FILTER_EMPTY_MESSAGES.all;
    }
    if (hasQuery && filterKey !== 'all') {
      return '선택한 필터에 맞는 검색 결과가 없습니다.';
    }
    return FILTER_EMPTY_MESSAGES[filterKey] || FILTER_EMPTY_MESSAGES.all;
  }

  function appendHighlightedText(container, text, query, markClassName = 'find-mark') {
    container.textContent = '';
    if (!text) return false;
    if (!query) {
      container.textContent = text;
      return false;
    }

    const lowerText = text.toLocaleLowerCase();
    const lowerQuery = query.toLocaleLowerCase();
    const qLen = lowerQuery.length;
    if (!qLen) {
      container.textContent = text;
      return false;
    }

    let cursor = 0;
    let idx = lowerText.indexOf(lowerQuery, cursor);
    if (idx === -1) {
      container.textContent = text;
      return false;
    }

    const frag = document.createDocumentFragment();
    while (idx !== -1) {
      if (idx > cursor) {
        frag.appendChild(document.createTextNode(text.slice(cursor, idx)));
      }
      const mark = document.createElement('mark');
      mark.className = markClassName;
      mark.textContent = text.slice(idx, idx + qLen);
      frag.appendChild(mark);
      cursor = idx + qLen;
      idx = lowerText.indexOf(lowerQuery, cursor);
    }
    if (cursor < text.length) {
      frag.appendChild(document.createTextNode(text.slice(cursor)));
    }
    container.appendChild(frag);
    return true;
  }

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

  function drawSegmentedMeter(canvas, options) {
    if (!canvas) return;
    const width = options.width || 168;
    const height = options.height || 16;
    const segments = options.segments || 22;
    const gap = options.gap || 2;
    const level = clamp(Number(options.level) || 0, 0, 255);
    const active = options.active !== false;
    const inactiveColor = options.inactiveColor || '#26474F';

    const dpr = window.devicePixelRatio || 1;
    const targetW = Math.round(width * dpr);
    const targetH = Math.round(height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const segW = (width - gap * (segments - 1)) / segments;
    const lit = active ? Math.round((level / 255) * segments) : 0;
    const warnStart = Math.floor(segments * 0.68);
    const peakStart = Math.floor(segments * 0.86);

    for (let i = 0; i < segments; i++) {
      const x = i * (segW + gap);
      if (i < lit) {
        if (i >= peakStart) {
          ctx.fillStyle = '#F06A54';
        } else if (i >= warnStart) {
          ctx.fillStyle = '#F2C56B';
        } else {
          ctx.fillStyle = '#6EE0BE';
        }
      } else {
        ctx.fillStyle = inactiveColor;
      }
      drawRoundedBar(ctx, x, 2, segW, height - 4, 1.6);
    }
  }

  function classifyProbeTone(active, message) {
    if (active) return 'active';
    const text = String(message || '').trim();
    if (!text) return 'idle';
    if (/(중단|취소|중지)/.test(text)) return 'muted';
    if (/(무음|없|약하|작|실패|오류|않|확인)/.test(text)) return 'warn';
    if (/(정상|감지|양호|성공|충분|확인됨|좋)/.test(text)) return 'ok';
    return 'idle';
  }

  function isShortcutBlockedTarget(target, waveCanvas) {
    if (!target || target === document.body || target === document.documentElement) {
      return false;
    }
    if (waveCanvas && target === waveCanvas) {
      return false;
    }
    if (target.nodeType !== 1) return false;

    const tag = target.tagName;
    if (
      tag === 'INPUT' ||
      tag === 'TEXTAREA' ||
      tag === 'SELECT' ||
      tag === 'OPTION' ||
      tag === 'BUTTON' ||
      tag === 'A'
    ) {
      return true;
    }
    if (target.isContentEditable) return true;

    if (
      target.closest(
        'input, textarea, select, button, a, dialog, [contenteditable="true"], [role="button"], [role="menu"], [role="menuitem"], [role="tab"], [role="listbox"], [role="option"]'
      )
    ) {
      return true;
    }
    return false;
  }

  function scrollElementIntoCenter(container, element) {
    if (!container || !element) return;
    const containerRect = container.getBoundingClientRect();
    const elemRect = element.getBoundingClientRect();
    const offset = elemRect.top - containerRect.top + container.scrollTop;
    const targetTop = offset - (container.clientHeight - elemRect.height) / 2;
    container.scrollTop = Math.max(0, targetTop);
  }

  window.SoriUX = Object.freeze({
    PLAYBACK_SPEEDS,
    clamp,
    normalizeSpeed,
    formatSpeedOption,
    filterNotes,
    getEmptyListMessage,
    appendHighlightedText,
    drawRoundedBar,
    drawSegmentedMeter,
    classifyProbeTone,
    isShortcutBlockedTarget,
    scrollElementIntoCenter,
  });
})();
