export const arrow =
  '<svg viewBox="0 0 24 24"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>';
const pad = `<g transform="rotate(-12 200 115)">
  <path d="M200 90C190 20 253 56 247 23Q243 3 213 9" fill="none" stroke-width="7"/>
  <path id="shell" d="M145 59Q112 57 99 94L78 164C69 209 111 220 132 193L158 160H242L269 193C291 221 333 205 322 164L301 94Q289 57 255 59Z" transform="translate(0 9)"/>
  <use href="#shell" y="-9" style="fill:#fff"/>
  <path d="M125 69q-12 7-17 25l-18 63" stroke="white" fill="none"/>
  <path d="M132 82h20v18h18v20h-18v18h-20v-18h-18v-20h18Z" fill="#45454b"/>
  <path d="M186 136h9m11 0h9" stroke-width="7"/>
  <g fill="#d9dde0"><circle cx="256" cy="85" r="10"/><circle cx="256" cy="133" r="10"/></g>
  <g fill="#ffcd36"><circle cx="232" cy="109" r="10"/><circle cx="280" cy="109" r="10"/></g>
  <path d="M193 80h14" stroke="#ffb844"/>
</g>`;
const meter = `<path d="M97 186a110 110 0 1 1 206 0Z" fill="#19191c" transform="translate(0 8)"/>
<path d="M97 186a110 110 0 1 1 206 0Z" fill="#fff"/>
<path d="M115 159a87 87 0 0 1 23-83l14 14a67 67 0 0 0-17 69Z" fill="#e5e7e9"/>
<path d="M146 69q54-40 108 0l-14 15q-40-29-80 0Z" fill="#ffcc46"/>
<path d="M262 76a87 87 0 0 1 23 83h-20a67 67 0 0 0-17-69Z" fill="#34363a"/>
<g class="needle"><path d="M189 146l74-59-51 72Z" fill="#19191c"/><circle cx="200" cy="151" r="18" fill="#fff"/><circle cx="200" cy="151" r="6"/></g>`;
export function artwork(game) {
  return `<svg class="art" viewBox="0 0 400 230" aria-hidden="true" fill="#19191c" stroke="#19191c" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">
  <ellipse cx="200" cy="213" rx="117" ry="9" opacity=".11" stroke="none"/>
  <path d="M55 78q2 18 18 20-16 2-18 20-2-18-18-20 16-2 18-20Zm273 67q2 15 16 17-14 2-16 17-2-15-16-17 14-2 16-17Z" fill="white" stroke-width="4"/>
  <path d="M79 44l13 15M65 61l15 7m17-37 6 16M340 53l-15 17m30 3-19 9"/>
  <g class="float">${game ? pad : meter}</g></svg>`;
}

export const cup = `<svg class="trophy art" viewBox="0 0 100 100" aria-hidden="true" fill="white" stroke="#19191c" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">
  <path d="M26 22H10q0 28 24 30m40-30h16q0 28-24 30M45 58v9q0 8-10 10h30q-10-2-10-10v-9"/>
  <path d="M24 13h52q0 48-26 48T24 13Z" fill="#ffcd36"/>
  <path d="m50 24 4 8 9 1-6 6 1 9-8-4-8 4 1-9-6-6 9-1z" stroke-width="3"/>
  <rect x="30" y="78" width="40" height="10" rx="3"/>
</svg>`;
