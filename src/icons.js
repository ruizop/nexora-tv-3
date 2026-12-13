const paths = {
  star: 'M12 2.7l2.87 5.84 6.45.94-4.66 4.54 1.1 6.41L12 17.4l-5.76 3.03 1.1-6.41-4.66-4.54 6.45-.94z',
  pin: 'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 0-6 0 3 3 0 0 0 6 0',
  play: 'M7 4.6Q7 3.2 8.3 4l12 7.2q1.3.8 0 1.6L8.3 20Q7 20.8 7 19.4Z',
  stop: 'M5 5h14v14H5z',
  fullscreen: 'M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5',
  shrink: 'M8 4v5H3m18 0h-5V4M8 20v-5H3m18 0h-5v5',
  mute: 'M2 9h4l5-4v14l-5-4H2zM15 8q4 4 0 8m3-11q7 7 0 14',
  unmute: 'M2 9h4l5-4v14l-5-4H2zM16 9l6 6m0-6-6 6',
  wifi: 'M2 8q10-9 20 0M5.5 12q6.5-6 13 0M9 16q3-3 6 0M12 19.5h.01',
  offline: 'M2 8q2-2 4-3m5-1q5-1 11 4M5 12q2-2 5-2M9 16q3-3 6 0M12 19.5h.01M2 2l20 20',
  direction: 'M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3',
  back: 'M9 4l-6 6 6 6M3 10h12a5 5 0 1 1 0 10h-3',
}
export function icon(name) {
  return (
    '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    paths[name] +
    '"/></svg>'
  )
}
// Identificadores tipográficos locales. No requieren peticiones a terceros.
const labels = {
  tvn3: 'TVN<em>3</em>',
  red: '<b>la<br>red</b>',
  ucv: 'UCV<em>TV</em>',
  cdtv: '<b>CD</b>TV',
  tvu: 'TV<em>U</em>',
  c9: '<b>9</b>',
}
export function logo(id, name) {
  const parts = name.toUpperCase().match(/[A-Z0-9ÑÁÉÍÓÚ]+/g) || ['TV']
  const tag =
    parts.length === 1
      ? parts[0].slice(0, 3)
      : parts
          .map((p) => p[0])
          .join('')
          .slice(0, 3)
  return '<span aria-hidden="true" class="logo l-' + id + '">' + (labels[id] || tag) + '</span>'
}
