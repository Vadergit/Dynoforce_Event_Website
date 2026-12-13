// Event game results are separate from maximum-force measurements.
// Primary ranking: total impulse in kN·s, points only break ties.
export const gameTitles = {flappy:"Flappy Bird",squirrel:"Squirrel Rush",pong:"Pong"};
export const gameCategories = [
  {mode:"pull",gender:"male",title:"Ziehen · Mann"},
  {mode:"pull",gender:"female",title:"Ziehen · Frau"},
  {mode:"push",gender:"male",title:"Drücken · Mann"},
  {mode:"push",gender:"female",title:"Drücken · Frau"},
];
export const boardKey = (game,mode,gender) => [game,mode,gender].join("_");
export const impulseFormat = value => Number(value).toFixed(3).replace(".",",")+" kN·s";
export const compareGame = (a,b) => b.value-a.value || b.points-a.points;
export const validGameResult = row => Number.isFinite(row?.value)&&row.value>0&&Number.isSafeInteger(row.points)&&row.points>=0;
export function gameRows(boards,game,mode,gender) {
  const entries=boards?.[boardKey(game,mode,gender)];
  const rows=(Array.isArray(entries)?entries:[]).filter(r=>validGameResult(r)&&typeof r.name==="string").map(r=>({...r})).sort(compareGame);
  rows.forEach((r,i)=>{r.rank=i&&compareGame(r,rows[i-1])===0?rows[i-1].rank:i+1;});
  return rows;
}
export function isGameRecord(boards,game,mode,gender,row) {
  return validGameResult(row)&&gameRows(boards,game,mode,gender).every(r=>compareGame(row,r)<0);
}
const keyOfName = name=>name.normalize("NFKC").trim().replace(/\s+/g," ").toLowerCase();
export function addGameRecord(boards,game,mode,gender,row) {
  if(!Object.hasOwn(gameTitles,game)||!gameCategories.some(c=>c.mode===mode&&c.gender===gender)||!isGameRecord(boards,game,mode,gender,row)||!row.name?.trim()) throw Error("Kein neuer Kategorienrekord");
  const rows=gameRows(boards,game,mode,gender).filter(r=>keyOfName(r.name)!==keyOfName(row.name));
  const clean=[...rows,{name:row.name.trim(),value:row.value,points:row.points}].sort(compareGame).map(({name,value,points})=>({name,value,points}));
  return {...boards,[boardKey(game,mode,gender)]:clean};
}
const escape = value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export function gameRankingsMarkup(boards, onlyGame) {
  return Object.entries(gameTitles).filter(([id])=>!onlyGame||id===onlyGame).map(([id,title])=>`
    <section class="impulse-game"><h3>${title}</h3><div class="impulse-categories">
      ${gameCategories.map(c=>`<div class="impulse-category"><h4>${c.title}</h4><table><thead><tr><th>Platz</th><th>Name</th><th>Gesamtimpuls</th><th>Punkte</th></tr></thead><tbody>${gameRows(boards,id,c.mode,c.gender).map(r=>`<tr><td>${r.rank}</td><td>${escape(r.name)}</td><td>${impulseFormat(r.value)}</td><td>${r.points}</td></tr>`).join("")||'<tr><td colspan="4">Noch keine Einträge.</td></tr>'}</tbody></table></div>`).join("")}
    </div></section>`).join("");
}
