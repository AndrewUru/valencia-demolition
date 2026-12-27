const icons = {
  excavator:
    '<rect x="2" y="16" width="13" height="4" rx="2"/><path d="M3 16v-6h4V6h5v10M7 10v3h5m0-4 5-6 4 9-3 3-3-3 3-1M5 18h6"/>',
  crane:
    '<rect x="2" y="17" width="11" height="4" rx="2"/><path d="M3 17v-6h7v6m-2-6 9-9 2 3-8 9M6 11l11-9m2 3v8"/><circle cx="19" cy="16" r="3"/>',
  tank:
    '<rect x="2" y="14" width="19" height="6" rx="3"/><path d="M5 14l1-3h11l2 3M8 11V7h7l1 4M8 9H1"/><path d="M6 17h.1m3.9 0h.1m3.9 0h.1m3.9 0h.1"/>',
  turret: '<path d="M4 21h16M7 21l2-6h6l2 6M8 15V8h9v7M8 10H1m7 3H1M12 8V4m-3-1h6"/>',
  heli: '<path d="M2 4h16M10 4v3M3 13c0-4 3-6 7-6 3 0 4 2 5 4l7-2v3l-7 2c-1 2-3 3-6 3-4 0-6-1-6-4ZM4 20h11M7 17v3m5-3v3M22 6v6"/>',
  jet: '<path d="M2 12l5-2h4l5-7h2l-2 7h3l2-3h1v10h-1l-2-3h-3l2 7h-2l-5-7H7z"/>',
  mech: '<path d="M9 2h6v4H9zM6 7h12v6H6zM9 13l-2 4 1 5H5m10-9 2 4-1 5h3M6 8H2v7m16-7h4v7M11 4h2"/>',
  walker: '<path d="M7 5h13v6H7zM7 7H2v3h5M2 9H1M9 11l-2 5 1 5H6m6-10 1 5-1 5m4-10-1 5 1 5m2-10 2 5-1 5h2"/>',
  ufo: '<path d="M7 9a5 5 0 0 1 10 0"/><ellipse cx="12" cy="11" rx="10" ry="3.4"/><path d="M9 14.5 6 22m9-7.500 3 7.500M12 15v5M6 11h.1m5.900 1h.1m5.900-1h.1"/>',
  star: '<path d="M1 12l9-2h7v4h-7zM12 10l-3-8 7 8m-4 4-3 8 7-8M9 2H4m5 20H4M17 11h4m-4 2h4"/>',
  hangar: '<path d="M2 21V10l10-7 10 7v11M6 21v-9h12v9M6 15h12M6 18h12"/>',
  blast: '<path d="m12 2 2 6 6-3-3 6 6 2-6 2 3 6-6-3-2 5-2-5-6 3 3-6-6-2 6-2-3-6 6 3z"/>',
  camera: '<rect x="2" y="5" width="14" height="14" rx="3"/><path d="m16 10 6-4v12l-6-4"/>',
  bucket:
    '<path d="m15 2-1 6c4 1 7 4 7 8v3l-11 2-6-3-2-4 6 1 3-7-2-6M5 17l-1 2m4 0-1 2m4-1-1 2"/><circle cx="13" cy="8" r="1.5"/>',

  map: '<path d="M3 5l6-3 6 3 6-3v17l-6 3-6-3-6 3zM9 2v17m6-14v17"/>',
  cube: '<path d="M12 2 2 7v10l10 5 10-5V7zM2 7l10 5 10-5M12 12v10"/>',
  back: '<path d="M21 12H3m8-8-8 8 8 8"/>',
  crosshair:
    '<circle cx="12" cy="12" r="7"/><path d="M12 2v5m0 10v5M2 12h5m10 0h5"/><circle cx="12" cy="12" r="1"/>',
  pin: '<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.6"/>',
  signal: '<path stroke-width="3" d="M3 19v-3m6 3v-7m6 7V8m6 11V4"/>',
  volume: '<path d="M3 9h4l5-4v14l-5-4H3zM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  mute: '<path d="M3 9h4l5-4v14l-5-4H3zM16 9l6 6m-6 0 6-6"/>',
  full: '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
  shrink: '<path d="M9 4v5H4m16 0h-5V4m0 16v-5h5M4 15h5v5"/>',
  pause: '<path fill="currentColor" stroke="none" d="M5 4h5v16H5zm9 0h5v16h-5z"/>',
  play: '<path fill="currentColor" d="M7 4v16l12-8z"/>',
  slow: '<path d="M12 2a10 10 0 0 1 0 20M8 3l-1 .5m-3 3L3.4 8M2 12v1m1.6 4 .8 1M8 21l.8.2"/><path d="M10 8v8l6-4z" fill="currentColor"/>',
  reset: '<path d="M3 11a9 9 0 1 1 2.4 7M3 4v7h7"/>',
  ball: '<path d="M14 2l5 8M10 5l2 3M5 9l2 2M2 13l2 1m-2 4h4"/><circle cx="15" cy="16" r="6.8" fill="currentColor"/><path d="M11 16a4 4 0 0 1 3-4" stroke="#ffbf13" stroke-width="1.25"/>',
  mouse: '<rect x="5" y="2" width="14" height="20" rx="7"/><path d="M12 2v8H5m7 0h7"/>',
  wheel: '<rect x="5" y="2" width="14" height="20" rx="7"/><path d="M12 7v4" stroke-width="2.8"/>',
}
export function icon(name: keyof typeof icons) {
  return (
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    icons[name] +
    '</svg>'
  )
}
export function renderIcons() {
  document
    .querySelectorAll<HTMLElement>('[data-icon]')
    .forEach((node) => (node.innerHTML = icon(node.dataset.icon as keyof typeof icons)))
}
