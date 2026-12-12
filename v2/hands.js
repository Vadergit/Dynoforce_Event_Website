// Frontal view. Mirror the left forearm and the matching half of the DynoGrip.
export function hands(pull) {
  const half = `<path d="M105 148V130Q105 123 114 118L177 83Q182 80 188 80H218V155H112Q105 155 105 148Z" fill="#f9fafb"/>
  <path d="M114 134L182 95H209V145H114Z" fill="#e3e6e8" stroke="#b8bec2" stroke-width="2"/>
  <path d="M162 92L179 83L198 83L181 92Z" fill="#28292b"/>
  <path d="M135 108l14-8m-30 18 8-5" stroke="#787e83" stroke-width="5"/>`;
  const hand = pull
    ? `
    <path d="M4 86L94 68Q108 65 124 52L144 40Q155 33 168 37L197 50Q208 55 208 68V85H193L188 68L165 65Q157 83 135 89L106 94L4 129" fill="#fff"/>
    <path d="M128 53Q152 38 164 45L187 55Q196 58 196 70V85H184L180 69L158 62M113 67L142 54Q152 50 166 57L178 63Q184 66 184 75V86H173L168 74L154 70" fill="#fafafa"/>
    <path d="M109 77L142 65Q154 62 168 74L173 87Q165 94 157 81L147 79Q131 96 105 95" fill="white"/>`
    : `
    <path d="M6 132L66 121Q80 117 89 98L104 70Q108 64 119 60L166 40Q177 35 181 44L180 50Q193 51 189 61Q202 63 195 75L186 81L117 120Q114 128 112 141Q105 161 78 159L6 174" fill="white"/>
    <path d="M119 78L142 65L180 50M129 90L151 76L189 61M117 120L107 118M85 130Q98 94 119 78" fill="none"/>`;
  const arrow = `<g class="force-arrow"><path d="M${pull ? "190 193H96m17-16-17 16 17 16" : "96 193H190m-17-16 17 16-17 16"}" fill="none" stroke-width="9"/></g>`;
  const side = `${half}<g class="hand">${hand}</g>${arrow}`;
  return `<svg class="art grip ${pull ? "tug" : "press"}" viewBox="0 0 440 230" aria-hidden="true" stroke="#202225" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">
    <ellipse cx="220" cy="162" rx="107" ry="5" stroke="none" fill="#17191b" opacity=".09"/>
    ${side}<g transform="translate(440 0) scale(-1 1)">${side}</g>
    <text x="241" y="137" font-size="12" letter-spacing="-.4" stroke="none" fill="#53575c">DynoGrip</text>
    <circle cx="196" cy="131" r="5" fill="#ffcb27" stroke-width="2"/>
  </svg>`;
}
