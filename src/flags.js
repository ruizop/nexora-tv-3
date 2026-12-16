// Pictogramas locales en una cuadrícula de 30 × 20. Los escudos se simplifican
// para la guía a 18 px. Solo se inserta geometría fija, nunca el código recibido.
const white = '#fff'
const red = '#da1b37'
const blue = '#08489e'
const gold = '#ffd444'
const green = '#008855'
const black = '#10131c'
const navy = '#0c296e'

const path = (color, d) => '<path fill="' + color + '" d="' + d + '"/>'
const field = (color) => path(color, 'M0 0h30v20H0z')
const horizontal = (a, b, c = a) =>
  field(a) + path(b, 'M0 6.67h30v6.67H0z') + (c === a ? '' : path(c, 'M0 13.33h30V20H0z'))
const vertical = (a, b, c = a) =>
  field(a) + path(b, 'M10 0h10v20H10z') + (c === a ? '' : path(c, 'M20 0h10v20H20z'))
const halves = (a, b) => field(a) + path(b, 'M0 10h30v10H0z')
const disk = (color, r, x = 15, y = 10) =>
  '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + color + '"/>'
const star = (color, x, y, scale = 1) =>
  '<path transform="translate(' +
  x +
  ' ' +
  y +
  ') scale(' +
  scale +
  ')" fill="' +
  color +
  '" d="M0-3.5 1-1.1 3.4-1 1.5.6 2.1 2.8 0 1.5-2.1 2.8-1.5.6-3.4-1-1-1.1z"/>'
const manyStars = (color, scale, points) =>
  points.map(([x, y]) => star(color, x, y, scale)).join('')
const sun = (x, y) => star('#e9a01d', x, y, 0.95) + disk(gold, 2, x, y)
const fr = vertical('#18377f', white, '#ee263e')
const uk =
  field(navy) +
  path(white, 'M0 0h3l27 18v2h-3L0 2zm0 20v-2L27 0h3v2L3 20z') +
  path(red, 'M0 0h1l29 19v1h-1L0 1zm0 20v-1L29 0h1v1L1 20z') +
  path(white, 'M0 7h12V0h6v7h12v6H18v7h-6v-7H0z') +
  path('#cf1437', 'M0 8.3h13.3V0h3.4v8.3H30v3.4H16.7V20h-3.4v-8.3H0z')
const ensign = field(navy) + '<g transform="scale(.5)">' + uk + '</g>'
const co = field('#ffd130') + path('#073d8e', 'M0 10h30v5H0z') + path(red, 'M0 15h30v5H0z')
const fiveStripes = (color, triangle) =>
  field(color) +
  path(white, 'M0 4h30v4H0zM0 12h30v4H0z') +
  path(triangle, 'M0 0l16 10L0 20z') +
  star(white, 5.6, 10)
const crest = disk('#168958', 2.55) + disk('#fdd770', 1.65)
const triangle = path('#e7b02c', 'M15 7l3.2 5.2h-6.4z') + path(green, 'M15 9l1.8 2.6h-3.6z')

const shapes = {
  CL: halves(white, '#e72239') + path('#1345b0', 'M0 0h10v10H0z') + star(white, 5, 5),
  AR: horizontal('#77b5eb', white) + sun(15, 10),
  BO: horizontal('#d82a2e', gold, '#087b42'),
  BR:
    field('#00994a') +
    path('#ffdf20', 'M2 10 15 1 28 10 15 19z') +
    disk(navy, 4.9) +
    path(white, 'M10.3 8.2q5.7 0 9.2 3.2l-.45 1.2q-3.2-3-9-3.1z'),
  CO: co,
  CR: field('#062a82') + path(white, 'M0 3.33h30v13.34H0z') + path(red, 'M0 6.67h30v6.67H0z'),
  CU: fiveStripes('#063e97', red),
  DO:
    field(white) +
    path(navy, 'M0 0h13v8H0zm17 12h13v8H17z') +
    path(red, 'M17 0h13v8H17zM0 12h13v8H0z') +
    disk(green, 1.8) +
    disk(red, 1),
  EC:
    co +
    path('#543d2c', 'M10 6q3 0 5 1 2-1 5-1l-4 3h-2z') +
    disk('#b67d21', 2.8) +
    disk('#8bccf1', 1.65),
  GT: vertical('#539bca', white) + crest,
  HN:
    horizontal('#00a9cd', white) +
    manyStars('#009fc3', 0.31, [
      [11.6, 8.4],
      [11.6, 11.6],
      [15, 10],
      [18.4, 8.4],
      [18.4, 11.6],
    ]),
  HT: halves('#063f9d', '#dd123c') + path(white, 'M11 7h8v6h-8z') + triangle,
  MX:
    vertical('#006949', white, '#d52637') +
    disk('#866036', 2.35) +
    path('#2f834a', 'M11.7 10a3.3 3.3 0 0 0 6.6 0Q15 14.1 11.7 10z'),
  NI: horizontal('#0069bc', white) + triangle,
  PA:
    halves(white, blue) +
    path(red, 'M15 0h15v10H15z') +
    path(white, 'M15 10h15v10H15z') +
    star(blue, 7.5, 5, 0.85) +
    star(red, 22.5, 15, 0.85),
  PE: vertical('#d91238', white),
  PR: fiveStripes('#e82042', '#0764b1'),
  PY: horizontal(red, white, blue) + crest,
  SV: horizontal(blue, white) + triangle,
  UY:
    field(white) +
    path(
      '#1454a5',
      'M11 2.2h19v2.23H11zM11 6.65h19v2.23H11zM0 11.1h30v2.23H0zM0 15.55h30v2.23H0z',
    ) +
    sun(5.5, 5.5),
  VE:
    horizontal(gold, '#07378f', red) +
    manyStars(white, 0.24, [
      [7.5, 11.9],
      [9.2, 10.1],
      [11.4, 8.8],
      [13.8, 8.1],
      [16.2, 8.1],
      [18.6, 8.8],
      [20.8, 10.1],
      [22.5, 11.9],
    ]),
  AG:
    field(black) +
    sun(15, 8) +
    path('#0978bc', 'M0 8h30v12H0z') +
    path(white, 'M0 12h30v8H0z') +
    path(red, 'M0 0l15 20L30 0v20H0z'),
  AW:
    field('#4a96d9') +
    path(gold, 'M0 13h30v1.2H0zM0 15.5h30v1.2H0z') +
    '<path fill="#d82938" stroke="white" stroke-width=".6" d="M5 1l1.2 3.2L9.5 5 6.2 6 5 9.3 4 6 .7 5 4 4z"/>',
  CW:
    field('#073b91') +
    path(gold, 'M0 12.6h30v2.3H0z') +
    star(white, 3.3, 3, 0.55) +
    star(white, 7.7, 7.2, 0.8),
  GF: fr,
  GP: fr,
  JM:
    field('#009753') +
    path(black, 'M0 0l15 10L0 20zm30 0L15 10l15 10z') +
    path(gold, 'M0 0h2.5L30 18.3V20h-2.5L0 1.7zm30 0h-2.5L0 18.3V20h2.5L30 1.7z'),
  KN:
    field(green) +
    path(red, 'M0 20 30 0v20z') +
    path(gold, 'M0 14 21 0h9v6L9 20H0z') +
    path(black, 'M0 16 24 0h6v4L6 20H0z') +
    star(white, 9, 14, 0.85) +
    star(white, 21, 6, 0.85),
  LC:
    field('#67c7ea') +
    path(white, 'M15 1 23 18H7z') +
    path(black, 'M15 4 21.5 18h-13z') +
    path(gold, 'M15 10 25 18H5z'),
  MQ: halves('#029447', black) + path(red, 'M0 0l13 10L0 20z'),
  SR:
    field('#367945') +
    path(white, 'M0 4h30v12H0z') +
    path('#c01e40', 'M0 6h30v8H0z') +
    star(gold, 15, 10),
  VG:
    ensign +
    path('#138454', 'M18 7h9v6q0 3-4.5 4.5Q18 16 18 13z') +
    path(white, 'M22.1 8h1l.9 6h-3z') +
    path(gold, 'M17 16q5 2.8 11 0v1.3q-5 3-11 0z'),
  AT: horizontal('#ed253f', white),
  AU:
    ensign +
    star(white, 7, 15, 0.9) +
    manyStars(white, 0.48, [
      [23, 3],
      [18, 8.6],
      [27, 7.2],
      [23, 16.3],
      [25, 11.4],
    ]),
  DE: horizontal(black, '#de1921', '#ffcb05'),
  ES:
    field('#bd1630') +
    path('#ffc329', 'M0 5h30v10H0z') +
    path('#ac2336', 'M6 8h4v4L8 13l-2-1z') +
    path(white, 'M7.8 8h1v4h-1z'),
  FR: fr,
  JP: field(white) + disk('#bb0737', 6),
  PL: halves(white, '#df1b44'),
  QA: field('#8a1538') + path(white, 'M0 0h8' + 'l3 1.11-3 1.11'.repeat(9) + 'H0z'),
  TR:
    field('#e30a17') +
    disk(white, 5.4, 11) +
    disk('#e30a17', 4.35, 12.4) +
    star(white, 18.2, 10, 0.82),
  UK: uk,
  GB: uk,
}

const globe =
  '<g fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="15" cy="10" r="9"/><ellipse cx="15" cy="10" rx="4" ry="9"/><path d="M6 10h18"/></g>'
export function flag(code) {
  const shape = Object.prototype.hasOwnProperty.call(shapes, code) ? shapes[code] : globe
  return '<svg class="country-flag" aria-hidden="true" viewBox="0 0 30 20">' + shape + '</svg>'
}
