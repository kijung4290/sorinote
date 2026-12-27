'use strict';

/* 전사 모델 선택란과 모델 관리 대화상자.
 * 설치 여부·용량·다운로드 상태는 엔진이 보낸 목록만 따르고, 여기에는 설명 문구만 둔다. */
window.SoriModels = (() => {
  // 시간과 메모리는 그래픽카드 없는 PC 한 대에서 약 1분짜리 합성 음성으로 잰 값을 어림한 것이다.
  const INFO = {
    tiny: { name: 'Tiny', tag: '가장 가볍게', desc: '내용을 대강 훑어볼 때 씁니다. 한국어는 잘못 적는 곳이 많을 수 있습니다.' },
    base: { name: 'Base', tag: '빠르게', desc: '1시간 녹음에 약 4분 걸립니다.' },
    small: { name: 'Small', tag: '정밀', desc: '1시간 녹음에 약 12분 걸립니다. 처음 쓰는 분께 권합니다.' },
    medium: { name: 'Medium', tag: '더 정밀', desc: '1시간 녹음에 약 30분, 메모리 약 2GB가 필요합니다.' },
    'large-v3-turbo': { name: 'Large v3 Turbo', tag: '더 정밀', desc: '1시간 녹음에 약 30분, 메모리 약 2GB가 필요합니다.' },
    'large-v3': { name: 'Large v3', tag: '가장 정밀', desc: '1시간 녹음에 약 50분, 메모리 약 3.5GB가 필요합니다.' },
  };
  const has = (id) => Object.prototype.hasOwnProperty.call(INFO, id);

  function size(bytes) {
    const mb = Math.max(0, Number(bytes) || 0) / 1e6;
    return mb >= 1000 ? (mb / 1000).toFixed(2) + 'GB' : Math.round(mb) + 'MB';
  }

  function percent(received, total) {
    return total > 0 ? Math.min(100, Math.floor((received / total) * 100)) : 0;
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  /* call(method, data): 엔진 호출, choose(id): 전사에 쓸 모델 변경, toast(message, isError), errorText(err) */
  function create({ call, choose, toast, errorText }) {
    const $ = (id) => document.getElementById(id);
    const dialog = $('models-dialog');
    const list = $('models-list');
    const openButton = $('btn-models');
    const openLabel = $('btn-models-label');

    let models = [];
    let current = 'small';
    let ready = false;
    let progress = null; // { id, received, total, cancelling }
    let confirming = null;
    let busy = null;
    let returnFocus = null;
    const errors = new Map();

    const find = (id) => models.find((m) => m.id === id);
    const isInstalled = (id) => Boolean(find(id) && find(id).installed);

    function name(id) {
      const model = find(id);
      return (model && model.name) || (has(id) && INFO[id].name) || String(id);
    }

    function label(id) {
      return has(id) ? INFO[id].tag + ' · ' + name(id) : name(id);
    }

    /* 설치된 모델만 선택지로 넣는다. 목록을 아직 못 받았으면 현재 값만 표시한다. */
    function fill(select, value) {
      const ids = models.filter((m) => m.installed).map((m) => m.id);
      if (ids.length === 0) ids.push(value);
      select.replaceChildren(
        ...ids.map((id) => {
          const option = el('option', '', label(id));
          option.value = id;
          return option;
        })
      );
      select.value = ids.includes(value) ? value : ids.includes(current) ? current : ids[0];
      select.title = label(select.value);
    }

    function button(action, model, text, className, description) {
      const node = el('button', 'btn btn-compact ' + className, text);
      node.type = 'button';
      node.dataset.action = action;
      node.dataset.model = model.id;
      node.setAttribute('aria-label', name(model.id) + ' ' + (description || text));
      return node;
    }

    function actions(model, downloading) {
      const box = el('div', 'model-actions');
      if (confirming === model.id) {
        const partialOnly = !model.installed;
        box.append(
          el('span', 'model-confirm', partialOnly ? '받던 파일을 지울까요?' : '이 PC에서 지울까요?'),
          button('keep', model, '취소', 'btn-secondary', '삭제 취소'),
          button('remove', model, '삭제', 'btn-danger', '삭제 확인')
        );
      } else if (downloading) {
        const cancelling = Boolean(progress && progress.cancelling);
        const cancel = button('cancel', model, cancelling ? '취소하는 중…' : '취소', 'btn-secondary', '받기 취소');
        cancel.disabled = cancelling;
        box.append(cancel);
      } else {
        if (model.deletable) box.append(button('ask', model, '삭제', 'btn-ghost-danger'));
        if (!model.installed) {
          const get = button('download', model, model.partial > 0 ? '이어받기' : '받기', 'btn-primary');
          const other = models.some((m) => m.downloading) || Boolean(progress);
          get.disabled = other;
          if (other) get.title = '한 번에 하나씩 받을 수 있습니다.';
          box.append(get);
        } else if (model.id === current) {
          box.append(el('span', 'model-current', '사용 중'));
        } else {
          box.append(button('use', model, '사용', 'btn-secondary', '사용하기'));
        }
      }
      if (busy === model.id) for (const b of box.querySelectorAll('button')) b.disabled = true;
      return box;
    }

    function status(model, downloading) {
      if (downloading) return '받는 중';
      if (model.source === 'builtin') return '앱에 포함됨';
      if (model.source === 'cache') return '이 PC에 있던 파일 사용';
      if (model.installed) return '받음 · ' + size(model.bytes);
      if (model.partial > 0) return size(model.bytes) + ' 중 ' + size(model.partial) + ' 받음';
      return '받기 전 · ' + size(model.bytes);
    }

    function row(model) {
      const downloading = progress ? progress.id === model.id : Boolean(model.downloading);
      const item = el('li', 'model-row');
      item.dataset.model = model.id;
      item.classList.toggle('is-current', model.id === current);

      const info = el('div', 'model-info');
      const head = el('div', 'model-head');
      head.append(el('strong', 'model-name', name(model.id)));
      if (has(model.id)) head.append(el('span', 'model-tag', INFO[model.id].tag));
      head.append(el('span', 'model-status', status(model, downloading)));
      info.append(head);
      if (has(model.id)) info.append(el('p', 'model-desc', INFO[model.id].desc));
      item.append(info, actions(model, downloading));

      if (downloading) {
        const line = el('div', 'model-progress');
        const track = el('div', 'model-track');
        track.setAttribute('role', 'progressbar');
        track.setAttribute('aria-label', name(model.id) + ' 받기');
        track.setAttribute('aria-valuemin', '0');
        track.setAttribute('aria-valuemax', '100');
        track.append(el('div', 'model-bar'));
        line.append(track, el('span', 'model-amount'));
        item.append(line);
      }
      if (errors.has(model.id)) {
        const message = el('p', 'model-error', errors.get(model.id));
        message.setAttribute('role', 'alert');
        item.append(message);
      }
      return item;
    }

    /* 진행률은 자주 바뀌므로 목록을 다시 그리지 않고 막대와 숫자만 고친다. */
    function renderProgress() {
      const active = models.find((m) => m.downloading);
      const now = progress || (active && { id: active.id, received: active.partial, total: active.bytes });
      const value = now ? percent(now.received, now.total) : 0;
      openLabel.textContent = now ? '받는 중 ' + value + '%' : '모델 관리';
      openButton.classList.toggle('is-downloading', Boolean(now));
      openButton.title = now ? name(now.id) + ' 모델을 받고 있습니다.' : '모델 받기·바꾸기·삭제';
      const track = now && list.querySelector('.model-track');
      if (!track) return;
      track.setAttribute('aria-valuenow', String(value));
      track.firstChild.style.width = value + '%';
      list.querySelector('.model-amount').textContent =
        value + '% · ' + size(now.received) + ' / ' + size(now.total);
    }

    function render() {
      openButton.disabled = !ready;
      if (dialog.open) {
        const active = document.activeElement;
        const waiting = active === document.body || active === $('btn-models-close') ? returnFocus : null;
        const focused = list.contains(active) ? { ...active.dataset } : waiting;
        list.replaceChildren(...models.map(row));
        if (focused) {
          // 누른 버튼이 없어졌으면 같은 모델의 다음 버튼, 그것도 없으면 닫기로 초점을 옮긴다.
          const buttons = Array.from(list.querySelectorAll('button:not(:disabled)')).filter(
            (b) => b.dataset.model === focused.model
          );
          returnFocus = busy ? focused : null; // 처리가 끝나면 누르던 줄로 돌아온다.
          (buttons.find((b) => b.dataset.action === focused.action) || buttons[0] || $('btn-models-close')).focus();
        }
      }
      renderProgress();
    }

    function apply(next, selected) {
      if (Array.isArray(next)) {
        ready = true;
        models = next.map((m) => ({ ...m, id: String(m.id) }));
      }
      if (typeof selected === 'string' && selected) current = selected;
      if (confirming && !(find(confirming) && find(confirming).deletable)) confirming = null;
      render();
    }

    function onProgress(ev) {
      const id = String(ev.id);
      if (ev.state === 'downloading') {
        const started = !progress || progress.id !== id;
        progress = {
          id,
          received: Number(ev.received) || 0,
          total: Number(ev.total) || 0,
          cancelling: Boolean(!started && progress.cancelling),
        };
        if (started) {
          errors.delete(id);
          render();
        } else renderProgress();
        return;
      }
      progress = null;
      if (ev.state === 'error') errors.set(id, ev.message || '모델을 받지 못했습니다.');
      else errors.delete(id);
      if (!dialog.open && ev.message && ev.state !== 'cancelled') {
        toast(ev.state === 'error' ? name(id) + ': ' + ev.message : ev.message, ev.state === 'error');
      }
      // 바로 뒤따르는 models 이벤트가 설치 상태를 다시 알려 준다.
      const model = find(id);
      if (model) model.downloading = false;
      render();
    }

    async function run(id, task) {
      busy = id;
      errors.delete(id);
      render();
      try {
        await task();
      } catch (err) {
        errors.set(id, errorText(err));
      } finally {
        busy = null;
        render();
      }
    }

    function handleClick(e) {
      const target = e.target.closest('button[data-action]');
      if (!target || target.disabled) return;
      const id = target.dataset.model;
      switch (target.dataset.action) {
        case 'use':
          run(id, () => choose(id));
          break;
        case 'download':
          run(id, () => call('modelDownload', { model: id }));
          break;
        case 'cancel':
          if (progress) progress.cancelling = true;
          render();
          call('modelDownloadCancel').catch((err) => {
            if (progress) progress.cancelling = false;
            errors.set(id, errorText(err));
            render();
          });
          break;
        case 'ask':
          confirming = id;
          render();
          break;
        case 'keep':
          confirming = null;
          render();
          break;
        case 'remove':
          confirming = null;
          run(id, () => call('modelDelete', { model: id }));
          break;
        default:
          break;
      }
    }

    function open() {
      if (!ready || dialog.open) return;
      confirming = null;
      dialog.showModal();
      render();
      $('btn-models-close').focus();
    }

    openButton.addEventListener('click', open);
    list.addEventListener('click', handleClick);
    $('btn-models-close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) dialog.close();
    });
    dialog.addEventListener('cancel', (e) => {
      // 삭제 확인 중에 Esc를 누르면 창을 닫지 않고 확인만 거둔다.
      if (!confirming) return;
      e.preventDefault();
      confirming = null;
      render();
    });
    dialog.addEventListener('close', () => openButton.focus());

    return { apply, onProgress, fill, name, label, isInstalled, isOpen: () => dialog.open };
  }

  return { create, size, percent };
})();
