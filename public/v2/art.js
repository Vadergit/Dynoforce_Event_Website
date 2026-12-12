export const arrow =
  '<svg viewBox="0 0 24 24"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>';
export const tap =
  '<svg viewBox="0 0 26 26"><path d="M8 12V5a2 2 0 0 1 4 0v7-3a2 2 0 0 1 4 0v4-2a2 2 0 0 1 4 0v3-1a2 2 0 0 1 4 0v3q0 5-4 8H10L2 14q1-3 4-1l2 2zM3 8Q1 1 8 1M16 2l1 2"/></svg>';
const pad = `<g transform="rotate(-12 200 115)">
  <path d="M200 90C190 20 253 56 247 23Q243 3 213 9" fill="none" stroke-width="7"/>
  <path id="shell" d="M145 59Q112 57 99 94L78 164C69 209 111 220 132 193L158 160H242L269 193C291 221 333 205 322 164L301 94Q289 57 255 59Z" transform="translate(0 9)"/>
  <use href="#shell" y="-9" style="fill:#fffaf0"/>
  <path d="M125 69q-12 7-17 25l-18 63" stroke="white" fill="none"/>
  <path d="M132 82h20v18h18v20h-18v18h-20v-18h-18v-20h18Z" fill="#45454b"/>
  <path d="M186 136h9m11 0h9" stroke-width="7"/>
  <g fill="#a399ff"><circle cx="256" cy="85" r="10"/><circle cx="256" cy="133" r="10"/></g>
  <g fill="#ff935b"><circle cx="232" cy="109" r="10"/><circle cx="280" cy="109" r="10"/></g>
  <path d="M193 80h14" stroke="#ffb844"/>
</g>`;
const meter = `<path d="M97 186a110 110 0 1 1 206 0Z" fill="#19191c" transform="translate(0 8)"/>
<path d="M97 186a110 110 0 1 1 206 0Z" fill="#fffaf0"/>
<path d="M115 159a87 87 0 0 1 23-83l14 14a67 67 0 0 0-17 69Z" fill="#9edbb8"/>
<path d="M146 69q54-40 108 0l-14 15q-40-29-80 0Z" fill="#ffcc46"/>
<path d="M262 76a87 87 0 0 1 23 83h-20a67 67 0 0 0-17-69Z" fill="#ff845e"/>
<g class="needle"><path d="M189 146l74-59-51 72Z" fill="#19191c"/><circle cx="200" cy="151" r="18" fill="#fffaf0"/><circle cx="200" cy="151" r="6"/></g>`;
export function artwork(game) {
  return `<svg class="art" viewBox="0 0 400 230" aria-hidden="true" fill="#19191c" stroke="#19191c" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">
  <ellipse cx="200" cy="213" rx="117" ry="9" opacity=".11" stroke="none"/>
  <path d="M55 78q2 18 18 20-16 2-18 20-2-18-18-20 16-2 18-20Zm273 67q2 15 16 17-14 2-16 17-2-15-16-17 14-2 16-17Z" fill="white" stroke-width="4"/>
  <path d="M79 44l13 15M65 61l15 7m17-37 6 16M340 53l-15 17m30 3-19 9"/>
  <g class="float">${game ? pad : meter}</g></svg>`;
}
