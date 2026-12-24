// In-page UI audit for tools/check-ui.mjs — runs inside Chromium via page.evaluate.
// Measures structure (h1, unnamed selects, touch targets), WCAG contrast and real computed styles.
// NOTE: must stay self-contained (no imports, no module-level references): Playwright serialises it.
export function auditPage(touchMin) {
  const doc = document.documentElement;
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    const cs = getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0;
  };
  const describe = (el) => `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : ''} "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 42)}"`;
  const h1s = [...document.querySelectorAll('h1')].filter(visible);
  const unnamedSelects = [...document.querySelectorAll('jip-select')].map((host) => {
    const select = host.querySelector('select.jip-select-field');
    if (select === null) return describe(host);
    const name = select.getAttribute('aria-label') || '';
    const labelledBy = select.getAttribute('aria-labelledby');
    const id = select.getAttribute('id');
    const label = id ? document.querySelector(`label[for="${id}"]`) : null;
    const hasName = name.trim().length > 0 || (labelledBy !== null && labelledBy.trim().length > 0) || (label !== null && label.textContent.trim().length > 0);
    return hasName ? null : describe(host) + ' [select بدون نام دسترس‌پذیر]';
  }).filter((x) => x !== null);
  const touchSelector = [
    'button',
    'a.jip-button',
    'a[class*="jip-button"]',
    '.jip-icon-button',
    '.shell-menu-btn',
    'select.jip-select-field',
    'input:not([type="checkbox"]):not([type="radio"]):not([type="hidden"])',
    'textarea',
    '.jip-sidebar-link',
    '.jip-sidebar-sub-link',
    '.jip-sidebar-group-btn',
  ].join(',');
  const smallTargets = [];
  for (const el of document.querySelectorAll(touchSelector)) {
    if (!visible(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < touchMin - 0.5 || r.height < touchMin - 0.5) {
      smallTargets.push(`${describe(el)} ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
  }
  // ---- Visual quality metrics (D-79): real computed styles + WCAG contrast ----
  const parseColor = (str) => {
    const m = /rgba?\(([^)]+)\)/.exec(str || '');
    if (!m) return null;
    const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  };
  const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const lum = (c) => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
  const blend = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 });
  const hex = (c) => '#' + [c.r, c.g, c.b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
  const effectiveBg = (el) => {
    const layers = [];
    let e = el;
    while (e) {
      const c = parseColor(getComputedStyle(e).backgroundColor);
      if (c && c.a > 0) { layers.push(c); if (c.a >= 0.999) break; }
      e = e.parentElement;
    }
    let base = { r: 255, g: 255, b: 255, a: 1 };
    for (let i = layers.length - 1; i >= 0; i--) base = blend(layers[i], base);
    return base;
  };
  const hasOwnText = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 0);
  const fadedAncestor = (el) => {
    let e = el;
    while (e && e !== document.documentElement) {
      const cs = getComputedStyle(e);
      if (Number(cs.opacity) < 0.99 || cs.visibility === 'hidden' || cs.display === 'none') return true;
      e = e.parentElement;
    }
    return false;
  };
  const contrastFails = [];
  const tinyText = [];
  let contrastChecked = 0;
  let minTextSize = 999;
  for (const el of document.querySelectorAll('body *')) {
    if (!hasOwnText(el)) continue;
    if (el.closest('[aria-hidden="true"], script, style, noscript')) continue;
    if (!visible(el) || fadedAncestor(el)) continue;
    const cs = getComputedStyle(el);
    const size = parseFloat(cs.fontSize);
    if (!size) continue;
    const fgRaw = parseColor(cs.color);
    if (!fgRaw) continue;
    const bg = effectiveBg(el);
    const fg = blend(fgRaw, bg);
    const l1 = lum(fg), l2 = lum(bg);
    const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    const weight = Number(cs.fontWeight) || 400;
    const large = size >= 24 || (size >= 18.66 && weight >= 700);
    contrastChecked++;
    if (size > 2 && size < minTextSize) minTextSize = size;
    if (size < 12 - 0.01) tinyText.push(`${describe(el)} ${size.toFixed(1)}px`);
    if (ratio + 0.05 < (large ? 3 : 4.5)) {
      contrastFails.push(`${describe(el)} ratio=${ratio.toFixed(2)} fg=${hex(fg)} bg=${hex(bg)} size=${size.toFixed(1)}`);
    }
  }
  const h1Size = h1s[0] ? parseFloat(getComputedStyle(h1s[0]).fontSize) : 0;
  return {
    h1Count: h1s.length,
    h1Text: (h1s[0]?.textContent ?? '').trim(),
    h1All: [...document.querySelectorAll('h1')].map((h) => (h.textContent ?? '').trim()),
    scrollWidth: doc.scrollWidth,
    innerWidth: window.innerWidth,
    bodyScrollWidth: document.body.scrollWidth,
    unnamedSelects,
    smallTargets: smallTargets.slice(0, 12),
    selectCount: document.querySelectorAll('jip-select').length,
    visual: {
      bodyBg: hex(effectiveBg(document.body)),
      h1FontSize: +h1Size.toFixed(1),
      cards: document.querySelectorAll('.card, .stat-card, jip-card, jip-stat-card, jip-surface').length,
      tables: document.querySelectorAll('.tbl, jip-table, jip-data-table').length,
      fontsStatus: document.fonts?.status ?? 'unknown',
      contrastChecked,
      contrastFails: contrastFails.slice(0, 8),
      contrastFailCount: contrastFails.length,
      tinyText: tinyText.slice(0, 8),
      minTextSize: +minTextSize.toFixed(1),
    },
  };
}
