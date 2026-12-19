/* Shared PC / touch workspace. The original controller, LCD and keyboard
   stay mounted across drags, orientation changes and panel zoom. */
const PendantLayout = (() => {
  'use strict';
  const id = key => document.getElementById(key);
  const app = id('app'), ws = id('workspace'), dock = id('tp-dock');
  const viewport = id('viewport-wrap'), slider = id('tp-splitter'), lcdSlider = id('lcd-splitter');
  const scroll = id('tp-scroll'), size = id('tp-size'), stage = id('ipendant-stage');
  const big = id('big-lcd-host'), lcd = id('lcd-inner'), jump = id('tp-jump');
  const pref = 'fanuc_rg_split_v1';
  const ratios = Object.create(null);
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const px = n => Math.round(n) + 'px';
  const separate = () => lcd.parentElement === id('big-lcd-size');
  const only = () => app.classList.contains('tp-only');
  let zoom = 1, bound = false, frame = 0, drag = null, keyTop = 0;
  let primary, secondary;
  function readSizes() {
    try {
      const values = JSON.parse(localStorage.getItem(pref));
      for (const [key, value] of Object.entries(values || {})) {
        if (Number.isFinite(value) && value > 0 && value < 1) ratios[key] = value;
      }
    } catch (_) { /* storage is optional */ }
  }
  function remember() {
    try { localStorage.setItem(pref, JSON.stringify(ratios)); } catch (_) {}
  }

  // Reserve real CSS pixels for the scaled content. Transforms alone do
  // not change layout size and can orphan the last keys on Safari.
  function paintScaler(host, child, width, height, scale) {
    host.style.width = Math.ceil(width * scale) + 'px';
    host.style.height = Math.ceil(height * scale) + 'px';
    child.style.transform = 'scale(' + scale + ')';
  }
  function fitLcd() {
    if (!bound) return;
    const expanded = separate();
    const host = expanded ? big : id('tp-lcd');
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || (expanded && !h)) return;
    let width = 640, height = 480;
    let scale = w / width;
    if (expanded) {
      scale = Math.min(w / width, h / height);
      if (only()) {
        width = Math.max(width, Math.floor(w / scale));
        height = Math.max(height, Math.floor(h / scale));
      }
      paintScaler(id('big-lcd-size'), lcd, width, height, scale * zoom);
    } else {
      host.style.height = Math.ceil(height * scale + 2) + 'px'; // LCD border
      lcd.style.transform = 'scale(' + scale + ')';
    }
    lcd.style.width = width + 'px';
    lcd.style.height = height + 'px';
  }
  function scrollsFirst(e) {
    if (!bound) return false;
    const port = separate() ? big : scroll;
    if (port.scrollHeight <= port.clientHeight + 1) return false;
    const rows = e.target.closest('.pn-s');
    if (zoom <= 1 && rows && rows.scrollHeight > rows.clientHeight + 1) return false;
    return true;
  }
  function updateJump() {
    // A phone can show less than half the keyboard, even in landscape.
    // Offer immediate access to its last row without requiring a precision pan.
    const max = scroll.scrollHeight - scroll.clientHeight;
    jump.hidden = max <= 2;
    const back = scroll.scrollTop >= max - 2;
    const keypad = !back && keyTop > 0 && scroll.scrollTop < keyTop - 2;
    const label = back ? (separate() ? '위로' : 'LCD') : keypad ? '키패드' : '하단';
    if (jump.textContent !== label) jump.textContent = label;
    jump.dataset.to = back ? '0' : String(keypad ? keyTop : max);
  }
  // In native fullscreen Chromium can deliver a wheel event to the right
  // panel without actually scrolling it. Route vertical wheel deltas to
  // the physical keypad in this mode only; leave LCD lists and pinch alone.
  function fullscreenWheel(e) {
    if (!only() || !(document.fullscreenElement || document.webkitFullscreenElement) ||
        !scroll.contains(e.target)) return;
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || !e.deltaY ||
        Math.abs(e.deltaX) > Math.abs(e.deltaY) || scroll.scrollHeight <= scroll.clientHeight) return;
    const unit = e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? scroll.clientHeight : 1;
    e.preventDefault();
    scroll.scrollTop += e.deltaY * unit;
  }
  function position(port) {
    const maxY = port.scrollHeight - port.clientHeight;
    return {x: port.scrollLeft + port.clientWidth / 2, w: port.scrollWidth,
      y: port.scrollTop, h: port.scrollHeight, end: maxY > 1 && port.scrollTop >= maxY - 2};
  }
  function restore(port, old) {
    if (old.w && old.w !== port.scrollWidth)
      port.scrollLeft = old.x * port.scrollWidth / old.w - port.clientWidth / 2;
    if (old.end) port.scrollTop = port.scrollHeight;
    else if (old.h && old.h !== port.scrollHeight) port.scrollTop = old.y * port.scrollHeight / old.h;
  }
  function setGrip(grip, cfg) {
    grip.hidden = !cfg;
    if (!cfg) return;
    grip.setAttribute('aria-orientation', cfg.vertical ? 'horizontal' : 'vertical');
    for (const [name, value] of [['min',cfg.min],['max',cfg.max],['now',cfg.ratio]]) {
      grip.setAttribute('aria-value' + name, String(Math.round(100 * value)));
    }
    grip.setAttribute('aria-valuetext', '앞 영역 ' + Math.round(cfg.ratio * 100) + '%');
  }
  function limits(name, space, minStart, minEnd, initial, vertical = false) {
    const min = Math.min(.4, minStart / space);
    const max = 1 - Math.min(.47, minEnd / space);
    return {name, space, vertical, min, max, ratio:clamp(ratios[name] ?? initial, min, max)};
  }
  function arrange() {
    const mobile = document.body.classList.contains('ui-mobile');
    const stacked = document.body.classList.contains('ui-portrait') &&
      (mobile || document.body.classList.contains('ui-tablet') && ws.clientWidth < 950);
    const floating = dock.classList.contains('floating');
    const visible = !floating && getComputedStyle(dock).display !== 'none' && getComputedStyle(viewport).display !== 'none' &&
      (!mobile || only() || document.body.dataset.mtab === 'split');
    ws.classList.toggle('stacked', !!visible && stacked);
    primary = secondary = null;
    if (visible) {
      slider.hidden = false;
      const tree = id('left-panel');
      const offset = getComputedStyle(tree).position === 'absolute' ? 0 : tree.offsetWidth;
      const space = Math.max(1, stacked ? ws.clientHeight - slider.offsetHeight :
        ws.clientWidth - offset - slider.offsetWidth);
      const key = only() ? 'only' : separate() ? 'zoom' : 'split';
      if (stacked) {
        primary = limits('tall-' + key, space, 110, 160, only() ? .46 : .39, true);
        ws.style.setProperty('--upper-size', px(primary.ratio * space));
        dock.style.width = '';
      } else {
        const compact = ws.clientHeight < 490 || space < 760;
        const available = Math.max(0, scroll.clientHeight - 4);
        const autoWidth = Math.min(available / stage.offsetHeight, separate() ? 1.85 : 1.12) * stage.offsetWidth + 2;
        const initial = compact ? (separate() ? .61 : .53) : 1 - Math.max(320,autoWidth) / space;
        primary = limits((compact ? 'small-' : 'wide-') + key, space,
          separate() && !only() ? 260 : 148, compact ? 233 : 270, initial);
        dock.style.width = px(space * (1 - primary.ratio));
      }
    } else if (floating) {
      dock.style.width = px(Math.min(430, ws.clientWidth - 18));
    } else {
      dock.style.width = '';
    }
    setGrip(slider, primary);
    if (app.classList.contains('tp-zoom')) {
      lcdSlider.hidden = false;
      const space = Math.max(1, viewport.clientWidth - lcdSlider.offsetWidth);
      secondary = limits('lcd-' + (stacked ? 'tall' : 'wide'), space, 94, 155, space < 510 ? .24 : .31);
      viewport.style.setProperty('--camera-size', px(space * secondary.ratio));
    }
    setGrip(lcdSlider, secondary);
  }
  function update() {
    if (!bound || !ws.clientWidth || !ws.clientHeight) return;
    const old = position(scroll), oldLcd = position(big);
    fitLcd();
    arrange();
    fitLcd();
    if (scroll.clientWidth && stage.offsetWidth) {
      const scale = Math.min(2.4, (scroll.clientWidth - 2) / stage.offsetWidth) * zoom;
      paintScaler(size, stage, stage.offsetWidth, stage.offsetHeight, scale);
      keyTop = (stage.querySelector('.tp-lower-body').getBoundingClientRect().top -
        stage.getBoundingClientRect().top) - 4;
      restore(scroll,old);
      updateJump();
    }
    if (separate()) restore(big,oldLcd);
    const zoomBtn = id('tp-zoom-shortcut');
    zoomBtn.classList.toggle('active', separate());
    zoomBtn.setAttribute('aria-pressed', String(separate()));
    id('tp-fit').textContent = Math.round(100 * zoom) + '%';
    id('tp-smaller').disabled = zoom <= .52;
    id('tp-larger').disabled = zoom >= 2.44;
  }
  function queue() {
    if (!frame) frame = requestAnimationFrame(() => { frame = 0; update(); });
  }
  function resetZoom() {
    zoom = 1;
    for (const port of [scroll,big]) port.scrollTop = port.scrollLeft = 0;
  }
  function scale(delta) {
    if (!delta) resetZoom();
    else zoom = clamp(Math.round(100 * (zoom + delta)) / 100, .52, 2.44);
    update();
  }
  function apply(cfg, value) {
    if (value == null) delete ratios[cfg.name];
    else ratios[cfg.name] = clamp(value, cfg.min, cfg.max);
    update();
    remember();
  }
  function picker(grip, cfg) {
    const popup = id('split-choices');
    popup.querySelector('strong').textContent = only() ? 'LCD · 키패드' :
      grip === slider ? '로봇 · 펜던트' : '로봇 · LCD';
    popup.querySelectorAll('[data-ratio]').forEach(btn => {
      const v = Number(btn.dataset.ratio);
      const n = Math.round(100 * clamp(v, cfg.min, cfg.max));
      if (v) btn.textContent = n + ' : ' + (100 - n);
      btn.onclick = () => { popup.close(); apply(cfg, v || null); };
    });
    if (!popup.open) popup.showModal();
  }
  function stopDrag(cancel) {
    if (!drag) return;
    const {el, pointer, cfg, before, moved} = drag;
    drag = null;
    el.classList.remove('dragging');
    if (el.hasPointerCapture(pointer)) el.releasePointerCapture(pointer);
    if (cancel && moved) apply(cfg,before);
    else if (moved) { update(); remember(); }
  }
  function bindGrip(el) {
    let didDrag = false;
    const config = () => el === slider ? primary : secondary;
    const point = (e,cfg) => cfg.vertical ? e.clientY : e.clientX;
    el.addEventListener('pointerdown', e => {
      const cfg = config();
      if (e.button !== 0 || !cfg || drag) return;
      didDrag = false;
      el.setPointerCapture(e.pointerId);
      drag = {el, pointer:e.pointerId, cfg, start:point(e,cfg), before:ratios[cfg.name], moved:false};
      el.classList.add('dragging');
    });
    el.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.pointer) return;
      const {cfg, start} = drag;
      const delta = point(e,cfg) - start;
      if (!drag.moved && Math.abs(delta) < 4) return;
      didDrag = drag.moved = true;
      ratios[cfg.name] = clamp(cfg.ratio + delta / cfg.space, cfg.min, cfg.max);
      queue();
    });
    for (const ev of ['pointerup','pointercancel','lostpointercapture']) {
      el.addEventListener(ev, e => { if (drag && drag.pointer === e.pointerId) stopDrag(ev !== 'pointerup'); });
    }
    // Wait for click rather than pointerup. Otherwise the same touch can
    // also tap a button in the dialog that just appeared underneath it.
    el.addEventListener('click', () => {
      if (!didDrag && !drag && config()) picker(el,config());
    });
    el.addEventListener('keydown', e => {
      const cfg = config();
      if (!cfg) return;
      const step = e.shiftKey ? .1 : .025;
      const choices = {ArrowUp:cfg.ratio-step, ArrowLeft:cfg.ratio-step, ArrowRight:cfg.ratio+step,
        ArrowDown:cfg.ratio+step, Home:cfg.min, End:cfg.max, Enter:null};
      if (e.key === ' ') picker(el,cfg);
      else if (Object.hasOwn(choices,e.key)) apply(cfg,choices[e.key]);
      else return;
      e.preventDefault();
      e.stopPropagation();
    });
  }
  function bind() {
    if (bound) return;
    bound = true;
    readSizes();
    bindGrip(slider); bindGrip(lcdSlider);
    const dialog = document.createElement('dialog');
    dialog.id = 'split-choices';
    dialog.setAttribute('aria-labelledby','split-heading');
    dialog.innerHTML = '<form method="dialog"><strong id="split-heading"></strong><button aria-label="닫기">×</button></form>' +
      '<div><button data-ratio=".32"></button><button data-ratio=".5"></button><button data-ratio=".68"></button></div>' +
      '<button data-ratio="">기본 비율로 복귀</button>';
    document.body.append(dialog);
    dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
    jump.addEventListener('click', () => {
      scroll.scrollTop = Number(jump.dataset.to);
      updateJump();
    });
    scroll.addEventListener('scroll', updateJump, {passive:true});
    // Register before the fullscreen transition, while the original surface
    // is still mounted. The handler ignores input outside the detached keypad.
    window.addEventListener('wheel', fullscreenWheel, {capture:true, passive:false});
    window.addEventListener('blur', () => stopDrag(true));
    window.addEventListener('resize', () => { stopDrag(true); if (dialog.open) dialog.close(); queue(); });
    const ro = new ResizeObserver(queue);
    for (const node of [ws,scroll,big,stage,id('left-panel')]) ro.observe(node);
  }
  return {bind, update, fitLcd, scale, resetZoom, scrollsFirst};
})();
