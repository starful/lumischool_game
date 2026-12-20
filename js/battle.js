/* 대결 화면: 손패 고르기 → 5라운드 대결 → 결과. 규칙은 battle-core.js */
{
const B = window.Battle, U = window.UI, { SPIRITS, FRAMES } = GD;
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const TCOL = { '물': '#3f7fc4', '불': '#e5584a', '자연': '#3f8a4d' };
const FOES = {
  easy:   { name: '새내기 정령반', who: '1학년 친구', reward: 200, pack: 0, col: '#7cc98a', img: 'img/foes/easy.png' },
  normal: { name: '옆 반 반장',    who: '2학년 반장', reward: 400, pack: 1, col: '#f2b84a', img: 'img/foes/normal.png' },
  hard:   { name: '학생회장',      who: '오로라의 라이벌', reward: 800, pack: 2, col: '#e5584a', img: GD.SPIRITS.find(s => s.id === 'aurora').img[0] },   // 학생회장 초상화는 오로라 카드 그림
};
const DRAW_REWARD = 100, LOSE_REWARD = 50;   // 임시값 (시트에 없음). 승리하면 골드와 함께 상대별 카드팩 1개 (pack: GD.SERIES 번호)
let level = 'easy', pick = [], bs = null, busy = false, sel = null;

// 대결 카드 → 카드 앞면 그림
const faceOf = c => U.face(c.kind === 'awake' ? { kind: 'awake', sid: c.sid } : { kind: 'char', sid: c.sid, frame: c.kind === 'base' ? c.star : 0, shiny: c.kind === 'shiny' });
const typeChip = c => c.type !== c.baseType ? `<span class="tchip" style="background:${TCOL[c.type]}">${c.type}</span>` : '';
const cardHTML = (c, cls = '') => `<div class="bc ${cls}" data-uid="${c.uid}"><div class="bf">${faceOf(c)}</div>${c.kind === 'shiny' ? '<div class="holo"></div>' : ''}${typeChip(c)}${c.rental ? '<span class="rent">빌림</span>' : ''}</div>`;

/* ---------- 내가 가진 대결 카드 (정령마다 가장 좋은 기본 카드, 반짝이, 각성) + 없는 정령은 빌린 일반 카드 ---------- */
function myCards() {
  const st = U.st, out = [];
  for (const s of SPIRITS) {
    const b = st.binder[s.id], rc = (b && b.rc) || [];
    const stars = b ? b.f.map((n, i) => n ? i : -1).filter(i => i >= 0) : [];
    rc.filter(r => !r.shiny).forEach(r => stars.push(r.frame));
    const list = [];
    if (stars.length) list.push(B.makeCard(s.id, 'base', Math.max(...stars)));
    if (b && (b.shiny || rc.some(r => r.shiny))) list.push(B.makeCard(s.id, 'shiny'));
    if (b && b.awake) list.push(B.makeCard(s.id, 'awake'));
    if (!list.length) list.push(B.makeCard(s.id, 'base', 0, { rental: true }));
    out.push(...list);
  }
  return out;
}
let pool = [];

/* ---------- 화면 뼈대 ---------- */
const root = document.createElement('div'); root.id = 'battle'; root.hidden = true; U.stage.appendChild(root); U.mountPanel(root);
function open() {
  if (U.phase !== 'idle') { U.chalk('카드를 다 정리한 뒤에 대결할 수 있어요'); return; }
  U.phase = 'battle'; root.hidden = false; pool = myCards(); pick = []; drawPrep(); Sfx.play('pick');
}
function close() { root.hidden = true; root.innerHTML = ''; bs = null; U.phase = 'idle'; U.tags(); U.idleChalk(); }
$('#bBattle').onclick = open;
// 이야기책 6편 "친선 대결 해 보기"에서 쓴다: 상대를 정해서 연다
window.BattleUI = { open: lv => { if (lv && FOES[lv]) level = lv; open(); } };

/* ---------- 1) 손패 고르기 ---------- */
function drawPrep() {
  const cost = B.handCost(pick), why = B.handOk(pick);
  root.innerHTML = `<div class="bprep">
    <button type="button" class="close" data-x aria-label="닫기">×</button>
    <div class="foes">${Object.entries(FOES).map(([k, f]) => `<button type="button" class="foe ${k === level ? 'on' : ''}" data-lv="${k}" style="--fc:${f.col}"><img class="fimg" src="${f.img}" alt=""><b>${f.name}</b><small>${f.who}</small><span>${U.STAR('#ffd166')}${f.reward} + ${GD.SERIES[f.pack].name.replace(' 시리즈', '')} 팩</span></button>`).join('')}</div>
    <div class="pool">${pool.map(c => { const inHand = pick.some(x => x.uid === c.uid), other = pick.some(x => x.sid === c.sid && x.uid !== c.uid), over = !inHand && cost + c.rank > B.COST_CAP;
      return `<button type="button" class="pc ${inHand ? 'in' : ''} ${(other || over || (!inHand && pick.length >= 5)) ? 'off' : ''}" data-p="${c.uid}">${cardHTML(c)}<i>${c.rank}</i></button>`; }).join('')}</div>
    <div class="hand5">${[0, 1, 2, 3, 4].map(i => pick[i] ? `<button type="button" class="slot full" data-un="${pick[i].uid}">${cardHTML(pick[i])}</button>` : '<div class="slot"></div>').join('')}
      <div class="costm"><div class="cbar"><i style="width:${Math.min(100, cost / B.COST_CAP * 100)}%;background:${cost > B.COST_CAP ? '#e5584a' : '#ffd166'}"></i></div><b>${cost}</b><small>/ ${B.COST_CAP}</small></div>
      <div class="pbtns"><button type="button" class="sbk" data-auto>자동</button><button type="button" class="ego" data-go ${why ? 'disabled' : ''}>대결 시작!</button></div></div>
  </div>`;
}
root.addEventListener('click', e => {
  if (!root.querySelector('.bprep')) return;
  const t = e.target;
  if (t.closest('[data-x]')) return close();
  const lv = t.closest('[data-lv]'); if (lv) { level = lv.dataset.lv; Sfx.play('tick'); return drawPrep(); }
  const p = t.closest('[data-p]'); if (p) {
    const c = pool.find(x => x.uid === p.dataset.p), i = pick.findIndex(x => x.uid === c.uid);
    if (i >= 0) pick.splice(i, 1); else if (!p.classList.contains('off')) pick.push(c); else return Sfx.play('no');
    Sfx.play('flip'); return drawPrep();
  }
  const un = t.closest('[data-un]'); if (un) { pick = pick.filter(x => x.uid !== un.dataset.un); Sfx.play('flip'); return drawPrep(); }
  if (t.closest('[data-auto]')) { pick = autoPick(); Sfx.play('deal'); return drawPrep(); }
  if (t.closest('[data-go]') && !B.handOk(pick)) return startBattle();
});
// 자동: 서열 합 30 안에서 서열 합이 가장 큰 5장 (같은 정령은 가장 좋은 카드 1장)
function autoPick() {
  const best = {}; const score = c => (c.kind === 'awake' ? 3 : c.kind === 'shiny' ? 2 : 0) + c.star * .5 - (c.rental ? 1 : 0);
  pool.forEach(c => { if (!best[c.sid] || score(c) > score(best[c.sid])) best[c.sid] = c; });
  const cs = Object.values(best); let top = null, tv = -1;
  const rec = (i, chosen, sum) => {
    if (chosen.length === 5) { const v = sum * 10 + chosen.reduce((a, c) => a + score(c), 0); if (v > tv) { tv = v; top = chosen.slice(); } return; }
    for (let j = i; j < cs.length; j++) if (sum + cs[j].rank <= B.COST_CAP) { chosen.push(cs[j]); rec(j + 1, chosen, sum + cs[j].rank); chosen.pop(); }
  };
  rec(0, [], 0); return top || [];
}

/* ---------- 2) 대결 ---------- */
const habitKey = 'lumina-habit';
const loadHabit = () => { try { return JSON.parse(localStorage.getItem(habitKey)) || {}; } catch { return {}; } };
function saveHabit(st) { try { const h = loadHabit(); st.history.forEach(x => { const o = h[x.round] || 0; h[x.round] = o ? o * .7 + x.p.rank * .3 : x.p.rank; }); localStorage.setItem(habitKey, JSON.stringify(h)); } catch {} }

async function startBattle() {
  const mine = pick.map(c => B.makeCard(c.sid, c.kind, c.star, { rental: c.rental }));
  bs = B.newBattle(mine, B.aiHand(level)); sel = null;
  root.innerHTML = `<div class="bfield">
    <div class="who foe"><b>${FOES[level].name}</b><div class="pips" id="pipO"></div></div>
    <div class="who me"><b>나</b><div class="pips" id="pipP"></div></div>
    <div class="rounds" id="rounds"></div>
    <div class="ohand" id="ohand"></div>
    <div class="slotbox o" id="slotO"></div><div class="vs">VS</div><div class="slotbox p" id="slotP"></div>
    <div class="dis o" id="disO"></div><div class="dis p" id="disP"></div>
    <div class="phand" id="phand"></div>
    <div class="btip" id="btip"></div>
    <button type="button" class="close" data-quit aria-label="그만두기">×</button>
  </div>`;
  drawField(); Sfx.play('box'); GameVoice.play('system', 'start');
  await U.wait(500);
  // 대결 시작 효과: 오로라 환영사는 플레이어가 계열을 고른다
  const pre = [];
  for (const c of bs.hands[0]) if (B.abilities(c).some(a => a.key === 'aurora:s')) pre.push(await askType('환영사: 손패 일부를 어느 계열로?', null));
  let k = 0;
  const ev = B.startEffects(bs, (side) => side === 0 ? pre[k++] || B.bestWelcome(bs.hands[0]) : B.bestWelcome(bs.hands[1]));
  await showEvents(ev); drawField();
  nextRound();
}
function drawField() {
  const st = bs;
  const pip = s => Array.from({ length: B.WIN_PTS }, (_, i) => `<i class="${i < st.score[s] ? 'on' : ''}">${U.STAR(i < st.score[s] ? '#ffd166' : 'rgba(255,255,255,.18)')}</i>`).join('') + (st.score[s] > B.WIN_PTS ? `<em>+${st.score[s] - B.WIN_PTS}</em>` : '');
  $('#pipP').innerHTML = pip(0); $('#pipO').innerHTML = pip(1);
  $('#rounds').innerHTML = Array.from({ length: B.ROUNDS }, (_, i) => { const h = st.history[i]; return `<i class="${h ? (h.r > 0 ? 'w' : h.r < 0 ? 'l' : 'd') : i + 1 === st.round ? 'now' : ''}">${i + 1}</i>`; }).join('');
  // 상대 손패: 뒷면. 계열을 알면 색 띠, 다 알면 앞면
  $('#ohand').innerHTML = st.hands[1].map(c => { const k = st.known[0][c.uid];
    return k === 'full' ? `<div class="oc known">${cardHTML(c)}</div>` : `<div class="oc"><div class="bc"><div class="bf">${U.BACK}</div></div>${k === 'type' ? `<span class="tband" style="background:${TCOL[c.type]}">${c.type}</span>` : ''}</div>`; }).join('');
  $('#phand').innerHTML = st.hands[0].map(c => `<button type="button" class="hc ${sel === c.uid ? 'sel' : ''}" data-h="${c.uid}">${cardHTML(c)}</button>`).join('');
  const dis = s => st.discard[s].map((c, i) => `<div class="dc" style="transform:translate(${i * 6}px,${i * 4}px) rotate(${(i % 3 - 1) * 4}deg)">${cardHTML(c)}</div>`).join('');
  $('#disP').innerHTML = dis(0); $('#disO').innerHTML = dis(1);
}
const tip = (t, cls = '') => { const d = $('#btip'); if (d) { d.innerHTML = t; d.className = 'btip ' + cls; } };

async function nextRound() {
  if (bs.over) return endBattle();
  busy = true;
  const ev = B.roundStart(bs); await showEvents(ev); drawField();
  busy = false; sel = null;
  tip(`${bs.round}라운드 · 낼 카드를 골라요`);
}
root.addEventListener('click', e => {
  if (!root.querySelector('.bfield')) return;
  if (e.target.closest('[data-quit]')) { if (bs.over || confirmQuit()) close(); return; }
  const h = e.target.closest('[data-h]'); if (!h || busy) return;
  if (sel === h.dataset.h) return play(sel);   // 두 번 누르면 낸다
  sel = h.dataset.h; Sfx.play('pick'); drawField(); tip('한 번 더 누르면 내요');
});
let quitArmed = 0;
function confirmQuit() { if (Date.now() - quitArmed < 2500) return true; quitArmed = Date.now(); tip('그만두려면 × 를 한 번 더 누르세요 (보상 없음)', 'warn'); return false; }

async function play(uid) {
  busy = true; sel = null;
  const st = bs, pc = st.hands[0].find(c => c.uid === uid);
  const oc = B.aiPick(st, 1, level, level === 'hard' ? loadHabit() : null);
  // 내 카드는 앞면으로, 상대 카드는 뒷면으로 가운데에 놓인다
  $('#slotP').innerHTML = cardHTML(pc, 'drop'); $('#slotO').innerHTML = `<div class="bc drop flipper"><div class="bf back">${U.BACK}</div><div class="bf front">${faceOf(oc)}</div>${typeChip(oc)}</div>`;
  st.hands[0] = st.hands[0].filter(c => c.uid !== uid); const oHandBefore = st.hands[1]; st.hands[1] = st.hands[1].filter(c => c.uid !== oc.uid);
  drawField(); st.hands[0].push(pc); st.hands[1] = oHandBefore;   // 판정은 resolve가 손패에서 뺀다
  Sfx.play('deal'); tip('공개!');
  await U.wait(650);
  $('#slotO .flipper').classList.add('open'); Sfx.play('flip');
  await U.wait(500);
  // 바람 수다: 내 카드면 계열을 고른다
  const wind = [null, B.canWind(st, 1, oc) ? B.bestWind(oc, pc) : null];
  if (B.canWind(st, 0, pc)) wind[0] = await askType(`바람 수다: 내 계열을 바꿀까요? (상대: ${oc.type})`, pc.type);
  const res = B.resolve(st, pc, oc, { wind });
  if (wind[0] || wind[1]) { $('#slotP').innerHTML = cardHTML(pc, 'drop'); $('#slotO').innerHTML = cardHTML(oc, 'drop'); }
  await showEvents(res.ev);
  // 판정 연출
  const c = res.r > 0 ? { t: '승리!', cls: 'win', s: 'hero' } : res.r < 0 ? { t: '패배', cls: 'lose', s: 'thud' } : { t: '무승부', cls: 'draw', s: 'tick' };
  const stamp = document.createElement('div'); stamp.className = 'rstamp ' + c.cls; stamp.innerHTML = c.t + (res.pts[0] > 1 ? ` <small>+${res.pts[0]}</small>` : res.pts[1] > 1 ? ` <small>상대 +${res.pts[1]}</small>` : '');
  root.querySelector('.bfield').appendChild(stamp); Sfx.play(c.s);
  if (res.r > 0) { U.sparks(828, 320, ['#ffd166', '#fff'], 24, 200); $('#slotP .bc').classList.add('won'); $('#slotO .bc')?.classList.add('lost'); }
  else if (res.r < 0) { U.sparks(548, 320, ['#ff8a7a', '#fff'], 18, 160); $('#slotO .bc').classList.add('won'); $('#slotP .bc')?.classList.add('lost'); }
  await U.wait(1300); stamp.remove();
  // 만개
  if (res.bloom[0] && st.discard[0].length) { const u2 = await askDiscard(); if (u2) B.bloomBack(st, 0, u2); B.recheck(st); }
  if (res.bloom[1]) { const c2 = B.aiBloom(st, 1); if (c2) B.bloomBack(st, 1, c2.uid); B.recheck(st); }
  $('#slotP').innerHTML = ''; $('#slotO').innerHTML = '';
  drawField(); busy = false;
  nextRound();
}

// 능력 발동: 카드 옆에 이름표가 하나씩 뜬다
async function showEvents(ev) {
  for (const e of ev) {
    const d = document.createElement('div'); d.className = 'abil ' + (e.side === 0 ? 'p' : 'o') + (e.key === 'blocked' ? ' blk' : '');
    d.innerHTML = `<b>${U.esc(e.name)}</b><span>${U.esc(e.text)}</span>`;
    root.querySelector('.bfield')?.appendChild(d); Sfx.play(e.key === 'blocked' ? 'no' : 'rare');
    if (e.uids && e.side === 0) drawField();
    await U.wait(1100); d.classList.add('out'); setTimeout(() => d.remove(), 400);
  }
}
// 계열 고르기 (바람 수다, 환영사)
function askType(q, keep) {
  return new Promise(done => {
    const d = document.createElement('div'); d.className = 'ask';
    d.innerHTML = `<p>${U.esc(q)}</p><div>${B.TYPES.map(t => `<button type="button" data-t="${t}" style="background:${TCOL[t]}">${t}</button>`).join('')}${keep ? `<button type="button" data-t="" class="keep">그대로</button>` : ''}</div>`;
    root.querySelector('.bfield').appendChild(d);
    d.addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (!b) return; d.remove(); Sfx.play('pick'); done(b.dataset.t || null); });
  });
}
function askDiscard() {
  return new Promise(done => {
    const d = document.createElement('div'); d.className = 'ask wide';
    d.innerHTML = `<p>만개: 손패로 되돌릴 카드를 골라요</p><div>${bs.discard[0].map(c => `<button type="button" class="dpick" data-u="${c.uid}">${cardHTML(c)}</button>`).join('')}</div>`;
    root.querySelector('.bfield').appendChild(d);
    d.addEventListener('click', e => { const b = e.target.closest('[data-u]'); if (!b) return; d.remove(); Sfx.play('pick'); done(b.dataset.u); });
  });
}

/* ---------- 3) 결과 ---------- */
async function endBattle() {
  const st = U.st, w = bs.winner, f = FOES[level];
  const gold = w === 0 ? f.reward : w === null ? DRAW_REWARD : LOSE_REWARD;
  const pack = w === 0 ? f.pack : null;
  st.gold += gold; if (pack !== null) st.packs[pack]++;
  st.stats.battles = st.stats.battles || { w: 0, l: 0, d: 0 }; st.stats.battles[w === 0 ? 'w' : w === 1 ? 'l' : 'd']++;
  U.save(); U.tags(); saveHabit(bs); if (w === 0) GameVoice.play('system', 'win');
  const d = document.createElement('div'); d.className = 'bend ' + (w === 0 ? 'win' : w === 1 ? 'lose' : 'draw');
  d.innerHTML = `<div class="erstamp">${w === 0 ? '승리!' : w === 1 ? '패배…' : '무승부'}</div>
    <div class="fs"><span>나</span><b>${bs.score[0]}</b><i>:</i><b>${bs.score[1]}</b><span>${f.name}</span></div>
    <p>${U.STAR('#ffd166')} 보상 ${gold.toLocaleString()}골드${pack !== null ? ` + ${GD.SERIES[pack].name} 카드팩 1개` : ''}</p>
    <div class="erbtns"><button type="button" class="ego" data-again>다시 대결</button><button type="button" class="sbk" data-home>책상으로</button></div>`;
  root.querySelector('.bfield').appendChild(d);
  if (w === 0) { U.flash(); Sfx.play('legend'); U.sparks(688, 300, ['#ffd166', '#fff', '#9affc8'], 50, 320, 22); } else Sfx.play(w === 1 ? 'thud' : 'pop');
  d.addEventListener('click', e => { if (e.target.closest('[data-again]')) { pool = myCards(); pick = pick.map(c => pool.find(x => x.sid === c.sid && x.kind === c.kind) || c).filter(Boolean); drawPrep(); } if (e.target.closest('[data-home]')) close(); });
}
}
