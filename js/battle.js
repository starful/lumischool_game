/* 대결 화면: 손패 고르기 → 5라운드 대결 → 결과. 규칙은 battle-core.js */
{
const B = window.Battle, U = window.UI, { SPIRITS, FRAMES } = GD;
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const TCOL = { '물': '#3f7fc4', '불': '#e5584a', '자연': '#3f8a4d' };
const art = id => 'hide-and-seek/' + id + '_f.webp';   // 정령 상대의 얼굴은 숨바꼭질 그림
const FOES = {
  easy:   { lv: '1단계 · 쉬움',   name: '새내기 정령반', reward: 200, pack: 0, col: '#7cc98a', img: 'img/foes/easy.png' },
  normal: { lv: '2단계 · 일반',   name: '찌릿',          reward: 300, pack: 0, col: '#5fb4e0', img: art('jjirit') },
  hard:   { lv: '3단계 · 어려움', name: '옆 반 반장',    reward: 400, pack: 1, col: '#f2b84a', img: 'img/foes/normal.png' },
  expert: { lv: '4단계 · 전문가', name: '솔라',          reward: 600, pack: 1, col: '#f08a3c', img: art('sola') },
  legend: { lv: '5단계 · 전설',   name: '학생회장',      reward: 800, pack: 2, col: '#e5584a', img: art('aurora') },
};
const DRAW_REWARD = 100, LOSE_REWARD = 50;   // 임시값 (시트에 없음). 승리하면 골드와 함께 상대별 카드팩 1개 (pack: GD.SERIES 번호)
let level = 'easy', pick = [], bs = null, busy = false, sel = null;
let wagerOn = false, stake = null, want = null;   // 쟁탈전: 켜짐, 걸 정령, 받고 싶은 정령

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
  U.phase = 'battle'; root.hidden = false; if (U.st.wager) return resumeWager(); pool = myCards(); pick = []; drawPrep(); Sfx.play('pick');
}
function close() { root.hidden = true; root.innerHTML = ''; bs = null; U.phase = 'idle'; U.tags(); U.idleChalk(); badge(); }
// 끝나지 않은 쟁탈전이 있으면 대결 버튼에 표시한다
function badge() { const b = $('#bBattle'); b.querySelector('.badge')?.remove(); if (U.st.wager) { b.insertAdjacentHTML('beforeend', '<span class="badge">!</span>'); U.chalk('하던 쟁탈전이 있어요. 정령 대결을 눌러 이어 해요'); } }
$('#bBattle').onclick = open;
// 이야기책 6편 "친선 대결 해 보기"에서 쓴다: 상대를 정해서 연다
window.BattleUI = { open: lv => { if (lv && FOES[lv]) level = lv; open(); } };

/* ---------- 1) 손패 고르기 ---------- */
function drawPrep() {
  const cost = B.handCost(pick), why = B.handOk(pick), star = GD.WAGER[level];
  root.innerHTML = `<div class="bprep ${wagerOn ? 'wager' : ''}">
    <button type="button" class="close" data-x aria-label="닫기">×</button>
    <div class="foes">${Object.entries(FOES).map(([k, f]) => `<button type="button" class="foe ${k === level ? 'on' : ''}" data-lv="${k}" style="--fc:${f.col}"><img class="fimg" src="${f.img}" alt=""><small>${f.lv}</small><b>${f.name}</b><span>${U.STAR('#ffd166')}${wagerOn ? `★${GD.WAGER[k]} 카드 걸기` : `${f.reward} + ${GD.SERIES[f.pack].name.replace(' 시리즈', '')} 팩`}</span></button>`).join('')}</div>
    <div class="pool">${pool.map(c => { const inHand = pick.some(x => x.uid === c.uid), other = pick.some(x => x.sid === c.sid && x.uid !== c.uid), over = !inHand && cost + c.rank > B.COST_CAP;
      return `<button type="button" class="pc ${inHand ? 'in' : ''} ${(other || over || (!inHand && pick.length >= 5)) ? 'off' : ''}" data-p="${c.uid}">${cardHTML(c)}<i>${c.rank}</i></button>`; }).join('')}</div>
    <div class="bmode"><button type="button" class="${wagerOn ? '' : 'on'}" data-mode="" aria-pressed="${!wagerOn}">친선 대결</button><button type="button" class="${wagerOn ? 'on' : ''}" data-mode="1" aria-pressed="${wagerOn}">쟁탈전</button></div>
    <div class="hand5">${[0, 1, 2, 3, 4].map(i => pick[i] ? `<button type="button" class="slot full" data-un="${pick[i].uid}">${cardHTML(pick[i])}</button>` : '<div class="slot"></div>').join('')}
      <div class="costm"><div class="cbar"><i style="width:${Math.min(100, cost / B.COST_CAP * 100)}%;background:${cost > B.COST_CAP ? '#e5584a' : '#ffd166'}"></i></div><b>${cost}</b><small>/ ${B.COST_CAP}</small></div>
      <div class="pbtns"><button type="button" class="sbk" data-auto>자동</button><button type="button" class="ego" data-go ${why ? 'disabled' : ''}>${wagerOn ? '걸 카드 고르기' : '대결 시작!'}</button></div></div>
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
  const m = t.closest('[data-mode]'); if (m) { wagerOn = !!m.dataset.mode; Sfx.play('tick'); return drawPrep(); }
  if (t.closest('[data-go]') && !B.handOk(pick)) { if (wagerOn) { Sfx.play('pick'); return drawWager(); } return startBattle(); }
});

/* ---------- 1-2) 쟁탈전: 걸 카드와 받고 싶은 카드 고르기 ---------- */
const starCard = (sid, star) => `<div class="bc"><div class="bf">${U.face({ kind: 'char', sid, frame: star, shiny: false })}</div></div>`;
function drawWager() {
  const { frame, stakes } = Logic.wagerInfo(U.st, level), have = id => (U.st.binder[id] ? U.st.binder[id].f[frame] : 0);
  if (!stakes.includes(stake)) stake = null; if (want === stake) want = null;
  const card = (id, key, on, off, n) => `<button type="button" class="wc ${on ? 'on' : ''}" data-${key}="${id}" aria-pressed="${on}" aria-label="${U.sp(id).name}" ${off ? 'disabled' : ''}>${starCard(id, frame)}<i>${n}장</i></button>`;
  root.innerHTML = `<div class="bwager">
    <button type="button" class="close" data-back aria-label="뒤로">×</button>
    <h2><span>쟁탈전</span> <small>${FOES[level].name}</small></h2>
    <section><h3>걸 카드</h3><p>지면 잃어요. 같은 카드가 2장 이상일 때만 걸 수 있어요</p>
      <div class="wlist">${stakes.length ? stakes.map(id => card(id, 'stake', id === stake, false, have(id))).join('') : `<div class="wnone">걸 수 있는 ★${frame} 카드가 없어요</div>`}</div></section>
    <section><h3>받고 싶은 카드</h3><p>이기면 받아요</p>
      <div class="wlist">${SPIRITS.map(s => card(s.id, 'want', s.id === want, s.id === stake, have(s.id))).join('')}</div></section>
    <div class="wsum"><div><small>지면 잃는 카드</small><b>${stake ? U.sp(stake).name : '—'}</b></div><div><small>이기면 받는 카드</small><b>${want ? U.sp(want).name : '—'}</b></div>
      <p>이겨도 건 카드는 돌아오지 않아요. 비기면 돌려받고, 기권하면 잃어요</p>
      <button type="button" class="ego" data-bet ${stake && want ? '' : 'disabled'}>쟁탈전 시작!</button></div>
  </div>`;
}
root.addEventListener('click', e => {
  if (!root.querySelector('.bwager')) return;
  const t = e.target; if (t.closest('[data-back]')) { Sfx.play('tick'); return drawPrep(); }
  const s = t.closest('[data-stake]'), w = t.closest('[data-want]'), top = [...root.querySelectorAll('.wlist')].map(x => x.scrollTop), page = root.scrollTop;
  if (s) stake = s.dataset.stake; else if (w) want = w.dataset.want; else { if (t.closest('[data-bet]') && stake && want) startBattle(true); return; }
  Sfx.play('flip'); drawWager(); root.querySelectorAll('.wlist').forEach((x, i) => { x.scrollTop = top[i]; }); root.scrollTop = page;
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

// 쟁탈전은 진행을 단계마다 저장한다. start 시작 효과 전, begin 라운드 시작 전, pick 카드 고르는 중, play 낸 카드가 정해짐
function keep(stage, play = null) { const w = U.st.wager; if (!w) return; Object.assign(w, { stage, play, battle: B.clone(bs) }); U.save(); }

async function startBattle(bet = false) {
  if (U.st.wager) return resumeWager();
  const mine = pick.map(c => B.makeCard(c.sid, c.kind, c.star, { rental: c.rental }));
  const next = B.newBattle(mine, B.aiHand(level));
  if (bet) { if (!Logic.startWager(U.st, level, stake, want, B.clone(next))) return drawWager(); U.save(); U.tags(); }
  bs = next; drawBoard(); Sfx.play('box'); GameVoice.play('system', 'start');
  await U.wait(500); if (bs !== next) return;
  await opening();
}
// 저장된 쟁탈전을 멈춘 곳에서 이어 한다. 이미 낸 카드는 바꿀 수 없다
async function resumeWager() {
  const w = U.st.wager, st = B.clone(w.battle); level = w.level; wagerOn = true; bs = st; drawBoard(); U.chalk(''); Sfx.play('box');
  tip('하던 쟁탈전을 이어서 해요'); await U.wait(900); if (bs !== st) return;
  if (w.stage === 'start') return opening();
  if (w.stage === 'begin') return nextRound();
  if (w.stage === 'play') return play(w.play[0], w.play[1]);
  askCard();
}
function drawBoard() {
  sel = null; busy = true; const w = U.st.wager;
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
    ${w ? `<div class="wtag"><div><small>건 카드</small>${starCard(w.sid, w.frame)}</div><div><small>받을 카드</small>${starCard(w.want, w.frame)}</div></div>` : ''}
  </div>`;
  drawField();
}
async function opening() {
  const st = bs;
  // 대결 시작 효과: 오로라 환영사는 플레이어가 계열을 고른다
  const pre = [];
  for (const c of bs.hands[0]) if (B.abilities(c).some(a => a.key === 'aurora:s')) pre.push(await askType('환영사: 손패 일부를 어느 계열로?', null));
  let k = 0;
  const ev = B.startEffects(bs, (side) => side === 0 ? pre[k++] || B.bestWelcome(bs.hands[0]) : B.bestWelcome(bs.hands[1]));
  keep('begin');
  await showEvents(ev); if (bs !== st) return; drawField();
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
  busy = true; const st = bs;
  const ev = B.roundStart(bs); keep('pick'); await showEvents(ev); if (bs !== st) return; drawField();
  askCard();
}
function askCard() {
  busy = false; sel = null;
  tip(`${bs.round}라운드 · 낼 카드를 골라요`);
}
root.addEventListener('click', e => {
  if (!root.querySelector('.bfield')) return;
  if (e.target.closest('[data-quit]')) { if (U.st.wager) return askForfeit(); if (bs.over || confirmQuit()) close(); return; }
  if (root.querySelector('.ask.quit')) return;
  const h = e.target.closest('[data-h]'); if (!h || busy) return;
  if (sel === h.dataset.h) return play(sel);   // 두 번 누르면 낸다
  sel = h.dataset.h; Sfx.play('pick'); drawField(); tip('한 번 더 누르면 내요');
});
// 쟁탈전 기권: 카드를 고르는 차례에만 할 수 있고, 한 번 더 묻는다
function askForfeit() {
  if (busy || root.querySelector('.ask.quit')) return busy && Sfx.play('no');
  const d = document.createElement('div'); d.className = 'ask quit';
  d.innerHTML = `<p>기권하면 건 카드를 잃어요</p><div><button type="button" class="keep" data-stay>계속하기</button><button type="button" class="give" data-give>기권하기</button></div>`;
  root.querySelector('.bfield').appendChild(d); d.querySelector('[data-stay]').focus();
  d.addEventListener('click', e => { e.stopPropagation(); if (e.target.closest('[data-stay]')) d.remove(); else if (e.target.closest('[data-give]')) { d.remove(); busy = true; bs.over = true; bs.winner = 1; endBattle(); } });
}
let quitArmed = 0;
function confirmQuit() { if (Date.now() - quitArmed < 2500) return true; quitArmed = Date.now(); tip('그만두려면 × 를 한 번 더 누르세요 (보상 없음)', 'warn'); return false; }

async function play(uid, foeUid) {
  busy = true; sel = null;
  const st = bs, pc = st.hands[0].find(c => c.uid === uid);
  const oc = foeUid ? st.hands[1].find(c => c.uid === foeUid) : B.aiPick(st, 1, level, B.LEVELS[level].peek ? loadHabit() : null);
  keep('play', [pc.uid, oc.uid]);   // 공개하기 전에 저장해 새로고침으로 무를 수 없게 한다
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
  if (bs !== st) return;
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
  const st = U.st, w = bs.winner, f = FOES[level], bet = Logic.settleWager(st, w);
  const gold = bet ? 0 : w === 0 ? f.reward : w === null ? DRAW_REWARD : LOSE_REWARD;
  const pack = w === 0 && !bet ? f.pack : null;
  st.gold += gold; if (pack !== null) st.packs[pack]++;
  st.stats.battles = st.stats.battles || { w: 0, l: 0, d: 0 }; st.stats.battles[w === 0 ? 'w' : w === 1 ? 'l' : 'd']++;
  U.save(); U.tags(); saveHabit(bs); if (w === 0) GameVoice.play('system', 'win');
  const d = document.createElement('div'); d.className = 'bend ' + (w === 0 ? 'win' : w === 1 ? 'lose' : 'draw');
  d.innerHTML = `<div class="erstamp">${w === 0 ? '승리!' : w === 1 ? '패배…' : '무승부'}</div>
    <div class="fs"><span>나</span><b>${bs.score[0]}</b><i>:</i><b>${bs.score[1]}</b><span>${f.name}</span></div>
    ${bet ? `<div class="bprize">${starCard(bet.got || bet.sid, bet.frame)}</div><p><b>${U.sp(bet.got || bet.sid).name}</b><span>${{ win: `★${bet.frame} 카드를 받았어요!`, draw: `★${bet.frame} 카드를 돌려받았어요`, lose: `★${bet.frame} 카드를 잃었어요` }[bet.result]}</span></p>` : `<p>${U.STAR('#ffd166')} 보상 ${gold.toLocaleString()}골드${pack !== null ? ` + ${GD.SERIES[pack].name} 카드팩 1개` : ''}</p>`}
    <div class="erbtns"><button type="button" class="ego" data-again>다시 대결</button><button type="button" class="sbk" data-home>책상으로</button></div>`;
  root.querySelector('.bfield').appendChild(d);
  if (w === 0) { U.flash(); Sfx.play('legend'); U.sparks(688, 300, ['#ffd166', '#fff', '#9affc8'], 50, 320, 22); } else Sfx.play(w === 1 ? 'thud' : 'pop');
  d.addEventListener('click', e => { if (e.target.closest('[data-again]')) { pool = myCards(); pick = pick.map(c => pool.find(x => x.sid === c.sid && x.kind === c.kind) || c).filter(Boolean); drawPrep(); } if (e.target.closest('[data-home]')) close(); });
}
badge();
}
