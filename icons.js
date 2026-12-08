'use strict';
/* Symbol-Icons im Stil von SF Symbols (24er-Raster, Linien mit runden Enden) */
const Icons = (() => {
  const dot = (x, y, r) => '<circle cx="' + x + '" cy="' + y + '" r="' + (r || 1.4) + '" fill="currentColor" stroke="none"/>';
  const DROP = 'M12 3.2s-6.3 6.9-6.3 11.3a6.3 6.3 0 0 0 12.6 0C18.3 10.1 12 3.2 12 3.2z';
  const P = {
    cycle: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 7.4 4.3" stroke-width="3.2"/>' + dot(12, 12, 2.2),
    calendar: '<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    chart: '<path d="M4 20h16M7 16.5v-5M12 16.5V7M17 16.5v-8"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/>',
    drop: '<path d="' + DROP + '"/>',
    dropFill: '<path d="' + DROP + '" fill="currentColor"/>',
    dropSmall: '<path d="M12 8.2s-3.8 4.2-3.8 6.8a3.8 3.8 0 0 0 7.6 0c0-2.6-3.8-6.8-3.8-6.8z"/>',
    dropOff: '<path d="' + DROP + '"/><path d="M4.5 4.5l15 15"/>',
    egg: '<path d="M12 3.5c3.6 0 6.5 5.2 6.5 9.6a6.5 6.5 0 0 1-13 0c0-4.4 2.9-9.6 6.5-9.6z"/>',
    sparkles: '<path d="M10 3.5l1.7 4.8 4.8 1.7-4.8 1.7L10 16.5l-1.7-4.8L3.5 10l4.8-1.7zM18 14l.8 2.2 2.2.8-2.2.8L18 20l-.8-2.2L15 17l2.2-.8z"/>',
    today: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    checkCircle: '<circle cx="12" cy="12" r="9"/><path d="M8 12.3l2.8 2.8L16.2 9.5"/>',
    circle: '<circle cx="12" cy="12" r="9"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    xmark: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    pencil: '<path d="M4 20l1-4.2L15.6 5.2a2 2 0 0 1 2.8 0l.4.4a2 2 0 0 1 0 2.8L8.2 19 4 20zM14 6.8l3.2 3.2"/>',
    trash: '<path d="M4 7h16M9.5 7V4.5h5V7M6 7l1 13h10l1-13M10 11v5.5M14 11v5.5"/>',
    sync: '<path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4.5v4h-4"/>',
    warn: '<path d="M12 4 2.8 19.5h18.4zM12 10v4.5M12 17.2h.01"/>',
    chevRight: '<path d="M9.5 6l6 6-6 6"/>',
    chevLeft: '<path d="M14.5 6l-6 6 6 6"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6h.01"/>',
    book: '<path d="M12 6.5C10.3 5 7.8 4.5 4 4.5v14c3.8 0 6.3.5 8 2 1.7-1.5 4.2-2 8-2v-14c-3.8 0-6.3.5-8 2zM12 6.5v14"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    download: '<path d="M12 3.5v11M7.5 10l4.5 4.5 4.5-4.5M4.5 16v2.5A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5V16"/>',
    upload: '<path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M4.5 16v2.5A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5V16"/>',
    history: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 4.5v3.8h3.8M12 8v4.2l2.8 1.8"/>',
    more: dot(5.5, 12, 1.6) + dot(12, 12, 1.6) + dot(18.5, 12, 1.6)
  };
  function svg(name, cls) {
    return '<svg class="ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (P[name] || P.circle) + '</svg>';
  }
  function hydrate(root) {
    (root || document).querySelectorAll('[data-icon]').forEach(el => {
      if (!el.querySelector('.ic')) el.insertAdjacentHTML('afterbegin', svg(el.dataset.icon));
    });
  }
  return { svg, hydrate };
})();
