/* 화면과 조작. 1376x768 무대(배경 그림 크기) 하나를 창 크기에 맞춰 늘리고 줄인다 (Electron 창에서도 같다).
   매트 위 물건은 매트 네 귀퉁이에 맞춘 원근 변환(호모그래피)으로 책상 면에 눕힌다. */
{
const { SPIRITS, ITEMS, SERIES, FRAMES, PACK, ECON } = GD;
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const stage = $('#stage'), layer = $('#layer'), fx = $('#fx');
const compactQuery = matchMedia('(max-width: 760px), (max-height: 480px)');
const compact = () => compactQuery.matches;
const portals = new Map();
function mountPanel(el) {
  if (portals.has(el)) return;
  const anchor = document.createComment('panel position');
  el.before(anchor); portals.set(el, anchor);
  syncPanels();
}
function syncPanels() {
  document.body.classList.toggle('compact-ui', compact());
  for (const [el, anchor] of portals) {
    if (compact()) { if (el.parentNode !== document.body) document.body.appendChild(el); }
    else if (anchor.nextSibling !== el) anchor.after(el);
  }
}
let K = 1;
function fit() {
  syncPanels();
  K = Math.min(1, innerWidth / 1376, innerHeight / 768);
  stage.style.setProperty('--fit', `scale(${K})`);
  stage.style.left = (innerWidth - 1376 * K) / 2 + 'px'; stage.style.top = (innerHeight - 768 * K) / 2 + 'px';
}
addEventListener('resize', fit); compactQuery.addEventListener('change', fit); fit();
const pt = e => { const r = stage.getBoundingClientRect(); return { x: (e.clientX - r.left) / K, y: (e.clientY - r.top) / K }; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sp = id => SPIRITS.find(s => s.id === id);

let st = Logic.load(), mode = 'one', pm = 'one', phase = 'idle', cards = [], current = null;
// 개발 미리보기: 저장에 퐁 기본 카드가 없으면 한 번 넣어 새 그림을 확인할 수 있게 한다.
if (!st.previewPongGranted) {
  const pong = st.binder.pong;
  if (!pong || !(pong.f && pong.f[0] > 0)) Logic.addToBinder(st, { sid: 'pong', frame: 0, shiny: false }, null);
  st.previewPongGranted = true;
  Logic.save(st);
}
/* 원근: 매트(1000x650 좌표)를 배경 그림 속 매트 네 귀퉁이에 맞춘다 */
const adj = m => [m[4] * m[8] - m[5] * m[7], m[2] * m[7] - m[1] * m[8], m[1] * m[5] - m[2] * m[4], m[5] * m[6] - m[3] * m[8], m[0] * m[8] - m[2] * m[6], m[2] * m[3] - m[0] * m[5], m[3] * m[7] - m[4] * m[6], m[1] * m[6] - m[0] * m[7], m[0] * m[4] - m[1] * m[3]];
const mm = (a, b) => { const c = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) c[3 * i + j] = a[3 * i] * b[j] + a[3 * i + 1] * b[3 + j] + a[3 * i + 2] * b[6 + j]; return c; };
const mv = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
const basis = p => { const m = [p[0], p[2], p[4], p[1], p[3], p[5], 1, 1, 1], v = mv(adj(m), [p[6], p[7], 1]); return mm(m, [v[0], 0, 0, 0, v[1], 0, 0, 0, v[2]]); };
const homo = (src, dst) => { const h = mm(basis(dst), adj(basis(src))); return h.map(x => x / h[8]); };
const MATC = [431,345,970,346,274,576,1150,594];               // 배경 그림 속 매트: 왼쪽 위, 오른쪽 위, 왼쪽 아래, 오른쪽 아래
const HM = homo([0, 0, 1000, 0, 0, 650, 1000, 650], MATC);
const proj = (x, y) => { const v = mv(HM, [x, y, 1]); return { x: v[0] / v[2], y: v[1] / v[2] }; };
const localScale = (x, y) => { const a = proj(x, y), b = proj(x + 1, y); return Math.hypot(b.x - a.x, b.y - a.y); };
function lie(px, py, pw, ph, rot, bw, bh) {  // 크기 bw x bh인 요소를 매트 위 사각형(px,py,pw,ph, rot도 회전)에 눕힌다
  const cx = px + pw / 2, cy = py + ph / 2, c = Math.cos(rot * Math.PI / 180), s = Math.sin(rot * Math.PI / 180);
  const q = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => proj(cx + a * pw / 2 * c - b * ph / 2 * s, cy + a * pw / 2 * s + b * ph / 2 * c));
  const t = homo([0, 0, bw, 0, 0, bh, bw, bh], q.flatMap(p => [p.x, p.y]));
  return `matrix3d(${t[0]},${t[3]},0,${t[6]},${t[1]},${t[4]},0,${t[7]},0,0,1,0,${t[2]},${t[5]},0,${t[8]})`;
}

/* ---------- 카드 그림 ---------- */
const TIER = [['#c3c7cf', '#6f7581'], ['linear-gradient(160deg,#8fc0ee,#3f7fc4)', '#2f6fb0'], ['linear-gradient(160deg,#c2a8ec,#7a52c2)', '#6a44b0'], ['linear-gradient(160deg,#f7dc85,#c9952a 50%,#f2cf6b)', '#9a6e0a']]; TIER[4] = TIER[3];
const HOLO = 'linear-gradient(120deg,#ff9ad5,#9ad8ff 20%,#fff29a 40%,#9affc8 60%,#c9a2ff 80%,#ff9ad5)';
const STARS = ['☆☆☆☆', '★☆☆☆', '★★☆☆', '★★★☆', '★★★★'];
function abil(s, c) {
  if (c.shiny) return [s.sab[0], s.sab[1].replace('N', s.sab[2])];
  const n = s.ab[2][c.frame];
  return s.id === 'pong' && n === 0 ? [s.ab[0], '같은 계열과 비기면 승리'] : [s.ab[0], s.ab[1].replace('N', n)];
}
function face(c) {
  const head = (badge, num, name, chip, nameSize) => `<div style="display:flex;align-items:center;gap:10px;padding:10px 12px 8px"><div style="width:40px;height:40px;flex:none;border-radius:50%;background:${badge};color:#fff;font-size:24px;display:flex;align-items:center;justify-content:center">${num}</div><div style="flex-grow:1;font-size:${nameSize}px;line-height:1.05">${name}</div><div style="font-family:sans-serif;font-size:12px;padding:3px 9px;border-radius:999px;background:#efe6d6;color:#5b4a35">${chip}</div></div>`;
  const box = (bg, inner, body) => `<div style="width:300px;height:420px;box-sizing:border-box;padding:9px;border-radius:18px;background:${bg}"><div style="height:100%;border-radius:11px;background:${inner};display:flex;flex-direction:column;overflow:hidden">${body}</div></div>`;
  const foot = (l, r, col) => `<div style="margin-top:auto;padding:6px 12px 8px;display:flex;justify-content:space-between;font-family:sans-serif;font-size:11px;color:${col}"><span>${l}</span>${r}</div>`;
  if (c.kind === 'junk') {
    const it = ITEMS[c.iid];
    return box('linear-gradient(160deg,#cdb48a,#a8885c)', '#fbf6ec', head('#a8885c', '?', esc(it.name), '소품', 20) +
      `<img src="${it.img}" alt="" style="display:block;width:282px;height:214px;object-fit:cover;object-position:center ${it.pos}%"><div style="margin:12px 12px 0;padding:8px 10px;border-radius:8px;background:#f0e8da;font-family:sans-serif;font-size:13px;line-height:1.45;color:#6a5a45">능력 없음 · 팔거나 분해해서 정령 가루로</div>` +
      foot(`분실물 No.${String(it.id + 1).padStart(2, '0')}`, '<span>꽝</span>', '#9a8a70'));
  }
  if (c.kind === 'awake') {
    const s = sp(c.sid), [img, pos] = s.awake;
    const a1 = s.id === 'pong' ? '같은 계열에 서열 차이 2 이하면 승리' : s.ab[1].replace('N', s.awakeN[0]), a2 = s.sab[1].replace('N', s.awakeN[1]);
    return `<div style="width:300px;height:420px;box-sizing:border-box;padding:9px;border-radius:18px;background:linear-gradient(160deg,#3a2a14,#d9ab48 50%,#3a2a14)"><div style="height:100%;border-radius:11px;background:#231a10;display:flex;flex-direction:column;overflow:hidden"><div style="display:flex;align-items:center;gap:10px;padding:10px 12px 8px"><div style="width:40px;height:40px;flex:none;border-radius:50%;background:#c9952a;color:#231a10;font-size:24px;display:flex;align-items:center;justify-content:center">${s.rank}</div><div style="flex-grow:1;font-size:24px;line-height:1;color:#fbefd2">${s.name}</div><div style="font-family:sans-serif;font-size:12px;padding:3px 9px;border-radius:999px;background:#4a3a20;color:#f5dc9c">${s.type}</div></div><img src="${img}" alt="" style="display:block;width:100%;height:214px;object-fit:cover;object-position:center ${pos}%"><div style="margin:6px 12px 0;padding:7px 10px;border-radius:8px;background:#3a2c18;font-family:sans-serif;font-size:12px;line-height:1.4;color:#fbefd2"><div><b>${s.ab[0]}</b> · ${esc(a1)}</div><div><b style="color:#f2c75c">${s.sab[0]}</b> · ${esc(a2)}</div></div><div style="margin-top:auto;padding:6px 12px 8px;display:flex;justify-content:space-between;font-family:sans-serif;font-size:11px;color:#c9b48a"><span>No.${String(s.rank).padStart(3, '0')}</span><span>각성</span></div></div></div>`;
  }
  const s = sp(c.sid), [bg, badge] = c.shiny ? [HOLO, '#7a808c'] : TIER[c.frame], [an, ab] = abil(s, c), [img, pos] = c.shiny ? s.shiny : s.img;
  return box(bg, '#fffaf2', head(badge, s.rank, s.name, s.type, 24) +
    `<img src="${img}" alt="" style="display:block;width:100%;height:214px;object-fit:cover;object-position:center ${pos}%">` +
    (c.shiny ? '' : `<div style="padding:6px 12px 0;font-size:16px;line-height:20px;letter-spacing:2px;color:${badge}">${STARS[c.frame]}</div>`) +
    `<div style="margin:6px 12px 0;padding:8px 10px;border-radius:8px;background:#f3ebdd;font-family:sans-serif;font-size:13px;line-height:1.45;color:#3a332a"><b>${an}</b> · ${esc(ab)}</div>` +
    foot(`No.${String(s.rank).padStart(3, '0')}`, c.shiny ? `<span style="padding:1px 8px;border-radius:999px;background:linear-gradient(90deg,#ffc2e6,#c2e8ff,#fff5b8,#c8ffe2);color:#4a3a5a;font-weight:700">${FRAMES[c.frame]} · 반짝이</span>` : `<span>${FRAMES[c.frame]}</span>`, '#7d715f'));
}
const BACK = `<div style="width:300px;height:420px;box-sizing:border-box;padding:9px;border-radius:18px;background:#2d3a6b"><div style="height:100%;box-sizing:border-box;border-radius:11px;border:2px solid #c9a95a;background:radial-gradient(circle at 50% 42%,#45579a,#34437a 70%);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px"><svg width="150" height="150" viewBox="0 0 150 150" fill="none" aria-hidden="true"><circle cx="75" cy="75" r="68" stroke="#c9a95a" stroke-width="2"/><circle cx="75" cy="75" r="56" stroke="#c9a95a" stroke-dasharray="3 5"/><path d="M75 30 L84 64 L118 75 L84 86 L75 120 L66 86 L32 75 L66 64 Z" stroke="#f2d48a" stroke-width="2" fill="#4a5a9a"/><circle cx="75" cy="75" r="8" fill="#f2d48a"/></svg><div style="font-size:28px;color:#f6e7bf">루미나 정령학교</div><div style="font-family:sans-serif;font-size:13px;letter-spacing:3px;color:#c9b88e">정령 대항전</div></div></div>`;
const owned = c => { if (c.kind === 'junk') return st.lost[c.iid] ? 1 : 0; const b = st.binder[c.sid]; return b ? (c.shiny ? b.shiny : b.f[c.frame] + (c.frame === 3 ? b.f[4] || 0 : 0)) : 0; };
const isNew = c => !owned(c);
// 들어 올린 카드 아래: 바인더에 있는지 바로 알려 준다
function cardInfo(c) {
  const box = $('#cinfo'); if (!c) { box.classList.remove('on'); return; }
  const n = c._own ?? owned(c), s = c.kind === 'char' ? sp(c.sid) : null, all = s && st.binder[s.id] ? st.binder[s.id].f.reduce((a, x) => a + x, 0) : 0;
  box.innerHTML = c.rank ? `<b>감정 카드 ${c.rank}</b> 바인더의 감정 카드 칸에 케이스째 보관돼요`
    : c.kind === 'junk' ? (n ? '이미 분실물 보관함에 있는 소품' : '<b class="nw">처음 찾은 소품!</b> 분실물 보관함에 기록됐어요')
    : n ? `바인더에 이미 <b>${n}장</b> · ${s.name} 강화 재료로 쓸 수 있어요` : `<b class="nw">바인더에 없는 카드!</b> ${all ? `${s.name}의 새 칸` : `처음 만난 ${s.name}`}`;
  box.classList.toggle('new', !c.rank && !n); box.classList.add('on');
}
const RANKCOL = { S: '#c9952a', A: '#7a52c2', B: '#3f7fc4', C: '#8a8f99' };
const glowOf = c => c.kind === 'junk' ? null : c.shiny ? '#ff9ad5' : [null, '#6faaf0', '#b48af5', '#ffd166'][c.frame];

/* ---------- 효과 ---------- */
const STAR = col => `<svg viewBox="0 0 20 20"><path d="M10 0 L12.5 7.5 L20 10 L12.5 12.5 L10 20 L7.5 12.5 L0 10 L7.5 7.5 Z" fill="${col}"/></svg>`;
function sparks(x, y, cols, n = 14, spread = 160, size = 20) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, r = spread * (.4 + Math.random() * .6), d = document.createElement('div');
    d.className = 'spk'; d.innerHTML = STAR(cols[i % cols.length]);
    d.style.cssText = `left:${x}px;top:${y}px;--s:${size * (.5 + Math.random())}px;--x:${Math.cos(a) * r}px;--y:${Math.sin(a) * r}px;--rot:${Math.random() * 360}deg;--d:${.6 + Math.random() * .6}s`;
    fx.appendChild(d); setTimeout(() => d.remove(), 1300);
  }
}
function puff(x, y) {
  for (let i = 0; i < 10; i++) {
    const a = Math.PI + Math.random() * Math.PI, d = document.createElement('div');
    d.className = 'spk'; d.innerHTML = '<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="9" fill="rgba(200,190,170,.8)"/></svg>';
    d.style.cssText = `left:${x - 150 + Math.random() * 300}px;top:${y}px;--s:${18 + Math.random() * 22}px;--x:${Math.cos(a) * 60}px;--y:${Math.sin(a) * 50}px;--rot:0deg;--d:.8s`;
    fx.appendChild(d); setTimeout(() => d.remove(), 900);
  }
}
const once = (cls, x, y, c, ms) => { const d = document.createElement('div'); d.className = cls; d.style.cssText = `left:${x}px;top:${y}px;--c:${c}`; fx.appendChild(d); setTimeout(() => d.remove(), ms); };
const rays = (x, y, c) => once('rays', x, y, c, 1700), ring = (x, y, c) => once('ring', x, y, c, 750);
function floatText(x, y, html, color) { const d = document.createElement('div'); d.className = 'float'; d.style.cssText = `left:${x}px;top:${y}px;color:${color}`; d.innerHTML = html; fx.appendChild(d); setTimeout(() => d.remove(), 2500); }
function banner(text, bg) { const d = document.createElement('div'); d.className = 'banner'; d.textContent = text; d.style.background = bg; fx.appendChild(d); setTimeout(() => d.remove(), 2700); }
function shake() { stage.classList.remove('shake'); void stage.offsetWidth; stage.classList.add('shake'); }
function flash() { const f = $('#flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); }
const COIN = '<svg viewBox="0 0 22 22" width="26" height="26"><circle cx="11" cy="11" r="9" fill="#f2c75c" stroke="#b8891f" stroke-width="2"/><circle cx="11" cy="11" r="4.5" fill="none" stroke="#b8891f" stroke-width="1.5"/></svg>';
function coins(from, to, n = 4) {
  for (let i = 0; i < n; i++) setTimeout(() => {
    const d = document.createElement('div'); d.className = 'coinfly'; d.innerHTML = COIN;
    d.style.left = from.x + (Math.random() - .5) * 40 + 'px'; d.style.top = from.y + (Math.random() - .5) * 30 + 'px';
    fx.appendChild(d); requestAnimationFrame(() => requestAnimationFrame(() => { d.style.transform = `translate(${to.x - from.x}px,${to.y - from.y}px) scale(.6)`; d.style.opacity = '.2'; }));
    setTimeout(() => d.remove(), 650); if (i === 0) Sfx.play('coin');
  }, i * 70);
}
const chalk = t => { $('#hint').textContent = t; };
const center = el => { const r = el.getBoundingClientRect(), s = stage.getBoundingClientRect(); return { x: (r.left + r.width / 2 - s.left) / K, y: (r.top + r.height / 2 - s.top) / K }; };
const artCenter = id => center($(`#o-${id} .art`));

/* ---------- 책상 위 숫자 ---------- */
function tags() {
  $('#hGold').textContent = st.gold.toLocaleString(); $('#hDust').textContent = st.dust.toLocaleString();
  $('#v-pig').textContent = st.gold.toLocaleString();
  $('#v-binder').textContent = `${Logic.collected(st)}/60`;
  { const n = SPIRITS.filter(s => canEnh(s.id)).length, fb = $('#bForge'); fb.querySelector('.badge')?.remove(); if (n) fb.insertAdjacentHTML('beforeend', `<span class="badge">${n}</span>`); }
  $('#v-jar').textContent = `정령 가루 ${st.dust}`;
  $('#v-mail').textContent = st.arrived.length ? `결과 봉투 ${st.arrived.length}통 도착!` : st.grading.length ? `감정 중 ${st.grading.length}장 · 팩 ${Math.min(...st.grading.map(g => g.left))}개 뒤 도착` : '';
  const m = $('#o-mail'); m.querySelector('.badge')?.remove();
  m.querySelector('.mpeek')?.remove();
  if (st.arrived.length) m.insertAdjacentHTML('beforeend', `<span class="mpeek"><svg viewBox="0 0 60 40" width="76" height="50"><rect x="2" y="2" width="56" height="36" rx="4" fill="#f7eedb" stroke="#b9a377" stroke-width="2"/><path d="M2 4 L30 24 L58 4" fill="none" stroke="#b9a377" stroke-width="2"/><circle cx="30" cy="24" r="6" fill="#c0392b"/></svg><b>${st.arrived.length}</b></span>`);
  else if (st.grading.length) m.insertAdjacentHTML('beforeend', `<span class="badge">${st.grading.length}</span>`);
  m.classList.toggle('up', st.arrived.length > 0);
  layoutMat();
  compactRefresh();
  window.Book?.onTags(st);
  const newPlaces = Logic.syncPlaces(st);
  window.School?.onTags(newPlaces);
  Logic.save(st);
}

/* ---------- 매점 ---------- */
function drawShop() {
  $('#purse').innerHTML = `${COIN}${st.gold.toLocaleString()}`;
  $('#goods').innerHTML = SERIES.map((s, i) => `<div class="good"><img src="${s.img}" alt=""><span class="nm">${s.name}<br>카드팩</span><span class="own">가진 팩 ${st.packs[i]}</span><button type="button" data-buy="p${i}" ${st.gold < PACK.price ? 'disabled' : ''}>${COIN}${PACK.price}</button></div>`).join('') +
    SERIES.map((s, i) => `<div class="good box"><img src="${s.locker}" alt=""><span class="nm">${s.name}<br>사물함 박스 (팩 ${PACK.boxPacks})</span><span class="own">가진 박스 ${st.boxes[i]}</span><button type="button" data-buy="b${i}" ${st.gold < PACK.boxPrice ? 'disabled' : ''}>${COIN}${PACK.boxPrice.toLocaleString()}</button></div>`).join('');
}
const openShop = () => { if (phase !== 'idle') { chalk('카드를 다 정리한 뒤에 매점에 갈 수 있어요'); return; } drawShop(); Sfx.play('pick'); $('#shopModal').classList.add('on'); };
$('#o-flyer').onclick = openShop; $('#bShop').onclick = openShop;
$('#goods').onclick = e => {
  const b = e.target.closest('[data-buy]'); if (!b || b.disabled) return;
  const box = b.dataset.buy[0] === 'b', i = +b.dataset.buy[1], cost = box ? PACK.boxPrice : PACK.price;
  if (st.gold < cost) return;
  st.gold -= cost; if (box) st.boxes[i]++; else st.packs[i]++;
  Sfx.play('coin'); const r = b.getBoundingClientRect(), s = stage.getBoundingClientRect();
  floatText((r.left + r.width / 2 - s.left) / K, (r.top - s.top) / K, box ? '박스 +1' : '팩 +1', '#2d3a6b');
  tags(); drawShop();
};

/* ---------- 팩 집고 찢기 ---------- */
/* ---------- 책상 물건: 납작한 것은 책상 면에 눕히고, 서 있는 것은 깊이에 맞춰 크기를 줄이고 그림자를 단다 ---------- */
const OBJPOS = {                                        // 배경 그림 속 물건의 영역: 왼쪽, 위, 너비, 높이 (배경을 바꾸면 이 값만 다시 잰다)
  binder:[22,384,316,190], jar:[290,226,108,130], flyer:[78,250,116,154],
  mail:[996,144,184,234], pig:[1146,376,210,194], story:[1004,392,138,97],   // story: 이야기책(그림 img/desk_storybook.png) trash:[1098,572,170,196],
};
function placeObjects() {
  for (const [id, [x, y, w, h]] of Object.entries(OBJPOS)) { const o = $(`#o-${id}`); o.style.width = w + 'px'; o.style.height = h + 'px'; o.style.transform = `translate(${x}px,${y}px)`; }
}
placeObjects();
const ftip = $('#ftip');
stage.addEventListener('pointerover', e => { const o = e.target.closest('.obj'); if (!o || drag) return; const c = center(o.querySelector('.art')), r = o.querySelector('.art').getBoundingClientRect(); ftip.innerHTML = o.querySelector('.tip').innerHTML; ftip.style.left = c.x + 'px'; ftip.style.top = c.y - r.height / K / 2 - 6 + 'px'; ftip.classList.add('on'); });
stage.addEventListener('pointerout', e => { if (e.target.closest('.obj')) ftip.classList.remove('on'); });


/* ---------- 행동 표시: 카드를 들고 있을 때(처음 몇 팩은 항상) 물건마다 무엇을 하는지 보여 준다 ---------- */
const ACTS = {
  binder: ['#3f8a4d', '★', '모으기'], pig: ['#c9952a', '₩', '팔기'], jar: ['#3f7fc4', '✦', '분해'],
  mail: ['#7a52c2', '✉', '감정 보내기'], flyer: ['#e5584a', '◆', '매점'],
};
function actText(t, c) {
  if (!c) return { flyer: { txt: '매점', sub: '카드팩 사기' }, binder: { txt: '바인더', sub: '카드 모으기 · 눌러서 보기' }, pig: { txt: '저금통', sub: '카드·꽝 팔기' }, jar: { txt: '가루 병', sub: '카드 분해' }, mail: { txt: '감정 우편함', sub: '랭크 감정' } }[t];
  if (t === 'flyer') return null;
  const ok = allowed(t, c);
  if (ok !== true) return { no: true, txt: ACTS[t][2], sub: c.kind === 'junk' ? '꽝은 안 돼요' : c.rank ? '감정 카드는 안 돼요' : '안 돼요' };
  if (t === 'binder' && c.rank) return { txt: '보관하기', sub: '감정 카드 칸' };
  if (t === 'binder') return { txt: '모으기', sub: isNew(c) ? 'NEW!' : `${(c.shiny ? st.binder[c.sid]?.shiny : st.binder[c.sid]?.f[c.frame]) + 1}장째` };
  if (t === 'pig') return { txt: '팔기', sub: `+${(c.kind === 'junk' ? ECON.junkGold : Logic.sellPrice(c)).toLocaleString()}골드` };
  if (t === 'jar') return { txt: '분해', sub: `정령 가루 +${c.kind === 'junk' ? ECON.junkDust : Logic.dustValue(c)}` };
  if (t === 'mail') return { txt: '감정 보내기', sub: `-${Logic.gradeCost(c)}골드 · 팩 ${ECON.gradeWait}개 뒤 결과` };
  if (t === 'trash') return { txt: '버리기', sub: `+${ECON.junkGold}골드` };
}
function showActs(c) {
  $('#acts').innerHTML = Object.keys(ACTS).map(t => {
    const r = actText(t, c); if (!r) return '';
    const o = OBJPOS[t], [col, ic] = ACTS[t], d = typeof r === 'string' ? { txt: ACTS[t][2], sub: r } : r;
    return `<div class="act ${d.no ? 'no' : ''}" data-t="${t}" style="left:${o[0] + o[2] / 2}px;top:${o[1] + 6}px"><i style="background:${col}">${ic}</i>${d.txt}${d.sub ? ` <small>${esc(d.sub)}</small>` : ''}</div>`;
  }).join('');
}
const hideActs = () => { $('#acts').innerHTML = ''; };
const learning = () => st.stats.packs <= 3;   // 처음 세 팩까지는 들고 있지 않아도 보여 준다
/* ---------- 매트 위 물건: 원근에 맞춰 눕힌다 ---------- */
const matEls = new Map(); let spawnFrom = null;
function idleChalk() {
  if (st.stats.packs === 0 && phase === 'idle') showActs(null); else if (phase === 'idle') hideActs();
  chalk(st.arrived.length ? '감정 결과가 도착했어요! 우편함을 눌러 보세요' : st.boxes.some(n => n) ? '사물함 박스를 눌러 팩으로 바꿔요' : st.packs.some(n => n) ? '매트 위의 카드팩을 집어 들어요' : '팩을 다 뜯었어요. 왼쪽 위 매점 쪽지나 매점 버튼을 눌러 보세요');
}
const PACKW = 130, PACKH = 195;
function layoutMat() {
  const L = [];
  st.boxes.forEach((n, i) => { for (let k = 0; k < n; k++) L.push({ key: `b${i}-${k}`, box: true, i }); });
  st.packs.forEach((n, i) => { for (let k = 0; k < n; k++) L.push({ key: `p${i}-${k}`, box: false, i }); });
  const keep = new Set(L.map(x => x.key)), idle = phase === 'idle';
  for (const [k, el] of matEls) if (!keep.has(k)) { el.remove(); matEls.delete(k); }
  L.forEach((it, n) => {
    let px, py, pw = PACKW, ph = PACKH, rot;
    if (idle) { // 매트 가운데로 모아 놓는다: 한 줄에 5개, 줄 수에 맞춰 가운데 정렬
      const slot = n % 10, lay = Math.floor(n / 10), rows = Math.min(2, Math.ceil(L.length / 5)), inRow = Math.min(5, L.length - Math.floor(slot / 5) * 5);
      pw = 165; ph = 248; const col = slot % 5, row = Math.floor(slot / 5);
      px = 500 - (inRow * 190 - 25) / 2 + col * 190 + lay * 14; py = (rows === 1 ? 190 : 50 + row * 300) + lay * 12; rot = ((n * 37) % 11) - 5; }
    else { px = 14 + Math.min(n, 20) * 5; py = 14 + Math.min(n, 20) * 4; pw = 86; ph = 129; rot = -10 + (n % 3) * 3; }
    let el = matEls.get(it.key);
    const S = SERIES[it.i];
    if (!el) {
      el = document.createElement('button'); el.type = 'button'; el.className = it.box ? 'sb' : 'pi';
      el.dataset.key = it.key; el.dataset.i = it.i; if (it.box) el.dataset.box = '1';
      el.setAttribute('aria-label', `${S.name} ${it.box ? '사물함 박스 열기' : '카드팩 집기'}`);
      el.innerHTML = `<img src="${it.box ? S.locker : S.img}" alt="">`;
      const bw = it.box ? 100 : Math.round(420 * S.aspect), bh = it.box ? 138 : 420;
      el.style.width = bw + 'px'; el.style.height = bh + 'px'; el._b = [bw, bh];
      const f = spawnFrom || { x: 318, y: 360 };
      el.style.transition = 'none'; el.style.transform = `translate(${f.x - bw * .1}px,${f.y - bh * .1}px) scale(.2)`;
      (it.box ? $('#standing') : $('#plane')).appendChild(el); void el.offsetWidth; el.style.transition = '';
      el.style.transitionDelay = (n % 10) * 45 + 'ms'; setTimeout(() => { el.style.transitionDelay = ''; }, 900);
      matEls.set(it.key, el);
    }
    if (it.box) { // 사물함은 매트 위에 서 있다: 바닥 가운데를 원근에 맞추고 깊이에 따라 크기를 줄인다
      const foot = proj(px + pw / 2, py + ph), ls = localScale(px + pw / 2, py + ph), w = pw * ls * 1.05, s = w / el._b[0];
      el.style.transform = `translate(${foot.x - w / 2}px,${foot.y - el._b[1] * s}px) scale(${s})`; el.style.zIndex = Math.round(foot.y);
    } else { el.style.transform = lie(px, py, pw, ph, rot, el._b[0], el._b[1]); el.style.zIndex = n; }
    el.classList.toggle('off', !idle);
  });
}
async function matClick(e) {
  const el = e.target.closest('.pi,.sb'); if (!el || phase !== 'idle') return;
  hideActs();
  const i = +el.dataset.i, box = !!el.dataset.box, pre = box ? 'b' : 'p', from = center(el);
  matEls.delete(el.dataset.key);
  const rest = [...matEls.entries()].filter(([k]) => k.startsWith(`${pre}${i}-`)).sort((a, b) => a[0].split('-')[1] - b[0].split('-')[1]);
  rest.forEach(([k]) => matEls.delete(k)); rest.forEach(([, e2], j) => { e2.dataset.key = `${pre}${i}-${j}`; matEls.set(e2.dataset.key, e2); });
  if (!box) { st.packs[i]--; Sfx.play('pick'); phase = 'tear'; tags(); return pickUp(el, SERIES[i]); }
  st.boxes[i]--; phase = 'box'; Sfx.play('box'); el.classList.add('off', 'go'); el.style.zIndex = 900;
  chalk('사물함이 열려요…');
  await wait(800); flash(); Sfx.play('hero'); sparks(from.x, from.y, ['#fff', '#ffd166', '#9affc8'], 26, 220);
  await wait(400); el.remove();
  spawnFrom = from; st.packs[i] += PACK.boxPacks; phase = 'idle'; tags(); spawnFrom = null;
  banner(`${SERIES[i].name} 카드팩 ${PACK.boxPacks}개!`, '#2d3a6b'); idleChalk();
}
$('#plane').addEventListener('click', matClick); $('#standing').addEventListener('click', matClick);

/* ---------- 팩 집어 들고 찢기 ---------- */
const HELD_H = 420;
async function pickUp(el, s) {
  const h = HELD_H, w = Math.round(h * s.aspect), x = 684 - w / 2, y = 44;
  // 누운 팩은 그 자리에서 살짝 들리며 사라지고, 손에 든 팩이 아래에서 올라온다 (원근 변환끼리 섞이며 꼬이지 않게)
  el.classList.add('off'); el.style.transition = 'opacity .2s'; el.style.opacity = '0';
  showPack(s, x, y, w, h);
  await wait(220); el.remove();
}
/* 찢기: 찢는 선 위를 빛나는 별이 오간다. 별이 가운데 금색 칸에 왔을 때 팩을 누르면 깔끔하게(최상) 찢어진다 */
function showPack(s, x, y, w, h) {
  const ty = h * s.tear / 100;
  const p = document.createElement('div'); p.className = 'pack enter';
  p.style.cssText = `width:${w}px;height:${h}px;left:0;top:0;transform:translate(${x}px,${y}px)`;
  p.innerHTML = `<div class="pc body" style="background-image:url(${s.img});clip-path:${clip(s.tear, 0)}"></div><div class="pc strip" style="background-image:url(${s.img});clip-path:${clip(s.tear, 1)}"></div><div class="tline" style="top:${ty}px"><i class="zone"></i><i class="star">${STAR('#fff8c8')}</i></div>`;
  stage.appendChild(p); p.style.cursor = 'pointer';
  chalk('별이 가운데 금색 칸에 올 때 팩을 눌러요! 맞추면 최상 상태');
  const star = p.querySelector('.star'), t0 = performance.now(), period = 1000, span = w - 36;
  const posAt = t => { const ph = ((t - t0) / period) % 2; return ph < 1 ? ph : 2 - ph; };   // 0 → 1 → 0 …
  let raf = 0, lastTick = 0;
  const loop = t => { const q = posAt(t); star.style.transform = `translateX(${q * span}px)`; if (Math.abs(q - .5) < .02 && t - lastTick > 300) { Sfx.play('tick'); lastTick = t; } raf = requestAnimationFrame(loop); };
  raf = requestAnimationFrame(loop);
  p.onclick = () => {
    if (p.classList.contains('enter')) return;
    cancelAnimationFrame(raf); p.onclick = null;
    const q = posAt(performance.now()), off = Math.abs(q - .5), mint = off < .09;
    star.style.transform = `translateX(${q * span}px)`;
    if (!mint) floatText(x + w / 2, y + ty - 20, off < .2 ? '아깝다!' : '찢었다!', '#fff');
    rip(p, s, { x, y, w, h, ty }, mint);
  };
  p.addEventListener('animationend', () => p.classList.remove('enter'), { once: true });
}
function clip(t, top) {
  const n = 26, pts = Array.from({ length: n + 1 }, (_, i) => `${(i * 100 / n).toFixed(2)}% ${(t + (i % 2 ? .9 : -.9)).toFixed(2)}%`);
  return top ? `polygon(0 0,100% 0,${pts.reverse().join(',')})` : `polygon(${pts.join(',')},100% 100%,0 100%)`;
}
async function rip(p, s, g, mint) {
  p.querySelector('.tline').classList.add('done'); setTimeout(() => p.querySelector('.tline')?.remove(), 400); p.style.cursor = 'default';
  Sfx.play('rip'); p.querySelector('.strip').classList.add('fly');
  sparks(g.x + g.w / 2, g.y + g.ty, ['#fff', '#fff3a8'], 18, 180, 16);
  if (mint) { banner('깔끔하게 찢었다! 최상 상태', '#3f8a4d'); Sfx.play('rare'); }
  const gift = window.Book ? Book.takeGift(st) : null, pack = Logic.openPack(mint, gift); pm = mode;
  if (gift) setTimeout(() => banner(`이야기 선물: ${sp(gift).name}을(를) 만났어요!`, '#3f8a4d'), 900);
  st.stats.packs++; if (mint) st.stats.mint++;
  pack.forEach(c => { if (c.kind === 'char') { st.stats.chars++; st.stats.frames[c.frame]++; if (c.shiny) st.stats.shiny++; } else st.stats.junk++; });
  tickGrading();
  await pullOut(p, g, pack);
  cards = pack.map(c => makeCard(c, g));
  await wait(120);
  cards.forEach((el, i) => setTimeout(() => { Sfx.play('deal'); place(el, i); }, 160 + i * 110));
  await wait(500);
  p.querySelector('.body').classList.add('away');
  await wait(700); p.remove();
  phase = 'reveal'; tags();
  if (pm === 'all') revealAll(); else armNext();
}
/* 찢은 뒤: 팩 안의 카드 묶음을 위로 쭉 뽑는다. 좋은 카드가 들었으면 틈으로 빛이 샌다 */
function pullOut(p, g, pack) {
  const rank = c => c.kind === 'junk' ? -1 : c.shiny ? 4 : c.frame, top = pack.reduce((a, c) => rank(c) > rank(a) ? c : a), tr = rank(top);
  const col = tr < 1 ? 'rgba(255,255,255,.35)' : glowOf(top);
  const cw = g.w * .82, sc = cw / 300, ch = 420 * sc, maxUp = ch * .85;
  const pk = document.createElement('div'); pk.className = 'peek';
  pk.style.cssText = `left:${(g.w - cw) / 2}px;top:${g.ty - ch * .18}px;width:${cw}px;height:${ch}px`;
  pk.innerHTML = `<div class="leak" style="--c:${col}"></div>` + [2, 1, 0].map(k => `<div class="bk" style="transform:translate(${k * 3}px,${-k * 3}px) scale(${sc})">${BACK}</div>`).join('');
  p.insertBefore(pk, p.querySelector('.body'));
  g.y += 250; p.style.transform = `translate(${g.x}px,${g.y}px)`;   // 팩을 아래로 내려 위로 뽑을 자리를 만든다
  const arrow = document.createElement('div'); arrow.className = 'arrow'; arrow.style.top = g.ty - 70 + 'px';
  arrow.innerHTML = '<svg viewBox="0 0 54 54"><path d="M27 6 L46 28 H34 V48 H20 V28 H8 Z" fill="rgba(255,255,255,.95)" stroke="#2d3a6b" stroke-width="3" stroke-linejoin="round"/></svg>';
  p.appendChild(arrow); p.style.cursor = 'pointer';
  const leak = pk.querySelector('.leak');
  chalk(tr >= 2 ? '…빛이 새어 나와요! 팩을 꾹 누르고 있으면 카드가 올라와요' : '팩을 꾹 누르고 있으면 카드가 올라와요');
  if (tr >= 2) { leak.style.opacity = .35; Sfx.play('charge'); }
  return new Promise(done => {
    let held = null, dy = 0, lastSnd = 0, thrill = false, raf = 0, over = false;
    const set = v => { dy = v; pk.style.transform = `translateY(${-v}px)`; leak.style.opacity = Math.max(tr >= 2 ? .35 : 0, v / maxUp * (tr >= 1 ? 1 : .5)); };
    const finish = async () => {
      if (over) return; over = true; cancelAnimationFrame(raf);
      p.onpointerdown = p.onpointerup = p.onpointercancel = p.onlostpointercapture = null; arrow.remove(); p.classList.remove('pulling');
      Sfx.play('flip'); pk.classList.add('out'); pk.style.transform = `translateY(${-ch * 1.2}px)`;
      if (tr >= 1) sparks(g.x + g.w / 2, g.y + g.ty - 40, [col, '#fff'], tr >= 3 ? 28 : 14, tr >= 3 ? 240 : 150);
      await wait(260); done();
    };
    // 누르고 있는 동안 점점 빨라지며 올라온다. 좋은 카드면 반쯤에서 두근!
    const rise = t => {
      if (held === null || over) return;
      const s = (t - held) / 1000, v = Math.min(maxUp, 70 * s + 160 * s * s);
      set(v);
      if (dy - lastSnd > 22) { Sfx.play('scratch'); lastSnd = dy; }
      if (!thrill && tr >= 2 && dy > maxUp * .45) { thrill = true; shake(); Sfx.play(tr >= 3 ? 'hero' : 'rare'); sparks(g.x + g.w / 2, g.y + g.ty - dy, [col, '#fff'], 10, 120, 14); }
      if (dy >= maxUp * .97) return finish();
      raf = requestAnimationFrame(rise);
    };
    p.onpointerdown = e => { if (over) return; p.setPointerCapture(e.pointerId); held = performance.now() - (dy ? 0 : 0); lastSnd = dy; p.classList.add('pulling'); pk.classList.remove('spring'); arrow.style.display = 'none'; raf = requestAnimationFrame(rise); };
    p.onlostpointercapture = () => p.onpointerup && p.onpointerup();
    p.onpointerup = p.onpointercancel = () => {
      if (held === null || over) return; const quick = performance.now() - held < 220; held = null; cancelAnimationFrame(raf); p.classList.remove('pulling');
      if (dy > maxUp * .5) return finish();
      if (quick) { pk.style.transition = 'transform .5s cubic-bezier(.3,.7,.3,1)'; set(maxUp); setTimeout(() => { pk.style.transition = ''; finish(); }, 520); return; }   // 톡 누르면 바로 뽑힌다
      pk.classList.add('spring'); set(0); arrow.style.display = ''; chalk('조금 더 꾹 눌러요!');
    };
  });
}
function makeCard(c, g) {
  const el = document.createElement('div'); el.className = 'cd'; el._c = c;
  const gl = glowOf(c);
  el.innerHTML = `${gl ? `<div class="aura" style="background:${gl};box-shadow:0 0 60px 30px ${gl}"></div>` : ''}<div class="in"><div class="f back">${BACK}</div><div class="f front">${face(c)}${c.shiny ? '<div class="holo"></div>' : ''}</div></div>`;
  el.style.transition = 'none';
  const s = .4; el._t = { x: g.x + g.w / 2 - 150 * s, y: g.y + 30, s, r: 0 };
  setT(el); layer.appendChild(el); void el.offsetWidth; el.style.transition = '';
  return el;
}
// 화면에 선 카드 {x,y,s,r} 또는 매트에 누운 카드 {lie:[px,py,rot]} (매트 좌표, 카드는 매트에서 150x210)
function setT(el, t = el._t) {
  const was = el.classList.contains('lying');
  if (!!t.lie !== was) { const inn = el.querySelector('.in'); if (inn) { inn.style.transition = 'none'; el.classList.toggle('lying', !!t.lie); void inn.offsetWidth; inn.style.transition = ''; } }
  el._t = t;
  el.style.transform = t.lie ? lie(t.lie[0], t.lie[1], 150, 210, t.lie[2] || 0, 300, 420) : `translate(${t.x}px,${t.y}px) rotate(${t.r || 0}deg) scale(${t.s})`;
}
const BIG = { x: 684 - 135, y: 54, s: .9, r: 0 };
function place(el, i) {
  if (pm === 'all') setT(el, { x: 67 + i * 250, y: 96 + Math.abs(i - 2) * 12, s: .78, r: (i - 2) * 1.5 });   // 다섯 장을 눈앞에 세워 놓는다
  else setT(el, { lie: [810 - i * 3, 390 - i * 4, 4 - i] });
  el.style.zIndex = pm === 'all' ? 10 + i : 20 - i;
}

/* ---------- 한 장씩: 더미에서 들어 올려 뒤집기 ---------- */
function armNext() {
  const el = cards.find(c => !c._seen && !c._lifted);
  if (!el) return;
  el.classList.add('next');
  chalk(cards.filter(c => !c._seen).length === 1 ? '마지막 장! 대박 자리예요' : '카드 더미를 눌러 한 장씩 들어 올려요');
}
async function lift(el) {
  if (current && current !== el) autoStore(current);
  cardInfo(null);
  current = el; el._lifted = true; el.style.zIndex = 60; setT(el, BIG);
  await wait(480);
}
layer.addEventListener('click', async e => {
  const el = e.target.closest('.cd.next,.cd.pick'); if (!el || phase !== 'reveal' || el._busy || el._dragged) { if (el) el._dragged = false; return; }
  if (el.classList.contains('pick')) { await wait(260); if (el._busy || !el.isConnected) return; }   // 더블클릭(바로 넣기)일 수 있으니 잠깐 기다린다
  el._busy = true; el.classList.remove('next', 'pick');
  await lift(el);
  if (!el._seen) await revealCard(el, el._c.slot === 4);
  el.classList.add('grab'); el._busy = false;
  if (current === el) cardInfo(el._c);
  if (learning()) showActs(el._c);
  if (pm === 'one') armNext();
  if (!cards.some(c => !c._seen)) chalk('카드를 물건 쪽으로 휙 던지거나 끌어다 놓아요 · 더블클릭은 바인더로');
});
async function revealCard(el, last) {
  const c = el._c, g = glowOf(c), big = c.kind === 'char' && (c.frame >= 2 || c.shiny);
  el._seen = true;
  if (last) { el.classList.add('charge'); Sfx.play('charge'); await wait(700); if (!g) el.classList.remove('charge'); }
  if (g) { el.classList.add('charge'); Sfx.play('charge'); await wait(big ? 1100 : 550); el.classList.remove('charge'); }
  if (el.classList.contains('lying')) { el.classList.add('flat'); await wait(160); el.classList.add('up'); await wait(170); el.classList.remove('flat'); } else el.classList.add('up');
  Sfx.play('flip');
  await wait(300);
  const p = center(el), sm = el._t.lie ? .45 : 1;
  if (c.kind === 'junk') { Sfx.play('thud'); puff(p.x, p.y + 120 * sm); }
  else if (c.shiny) { Sfx.play('shiny'); rays(p.x, p.y, 'rgba(255,170,230,.55)'); sparks(p.x, p.y, ['#ff9ad5', '#9ad8ff', '#fff29a', '#9affc8', '#c9a2ff'], 30, 260 * sm); banner('반짝이!', 'linear-gradient(90deg,#ff7fc4,#6fb8ff,#ffd166)'); }
  else if (c.frame === 3) { flash(); shake(); Sfx.play('legend'); rays(p.x, p.y, 'rgba(255,215,110,.7)'); sparks(p.x, p.y, ['#ffd166', '#fff', '#f2c75c'], 40, 320 * sm, 26); banner('전설!!', '#c9952a'); }
  else if (c.frame === 2) { shake(); Sfx.play('hero'); rays(p.x, p.y, 'rgba(190,150,250,.55)'); sparks(p.x, p.y, ['#b48af5', '#fff'], 24, 240 * sm); banner('영웅!', '#7a52c2'); }
  else if (c.frame === 1) { Sfx.play('rare'); ring(p.x, p.y, '#6faaf0'); sparks(p.x, p.y, ['#6faaf0', '#fff'], 16, 190 * sm); }
  else { Sfx.play('pop'); sparks(p.x, p.y, ['#fff'], 8, 140 * sm, 14); }
  const n = owned(c); c._own = n; if (c.kind === 'char' && !n) GameVoice.play('system', 'new');
  el.querySelector('.front').insertAdjacentHTML('beforeend', n ? `<div class="stamp own">보유 ${n}</div>` : '<div class="stamp">NEW</div>');
  if (c.kind === 'junk') st.lost[c.iid] = true;
}

/* ---------- 한 번에: 매트 위에서 한꺼번에 뒤집기 ---------- */
async function revealAll() {
  chalk('한꺼번에 뒤집어요!');
  await wait(300);
  for (const el of cards) { revealCard(el, false).then(() => { el.classList.add('pick', 'grab'); }); await wait(el._c.kind === 'char' && (el._c.frame >= 2 || el._c.shiny) ? 1000 : 300); }
  await wait(900);
  chalk('카드를 바로 물건 쪽으로 휙 던지거나, 눌러서 크게 봐요');
}

/* ---------- 끌어다 넣기 (자석처럼 가까운 물건에 붙음) ---------- */
const OBJ = ['binder', 'mail', 'pig', 'jar'];   // 쓰레기통은 저금통과 합쳤다 (그림 속 장식)
function allowed(t, c) {
  if (c.rank) return t === 'binder' || t === 'pig' ? true : '감정 카드는 바인더나 저금통에!';
  if (c.kind === 'junk') return t === 'pig' || t === 'jar' ? true : '꽝은 저금통이나 가루 병에!';
  if (t === 'trash') return '정령 카드는 버릴 수 없어요';
  if (t === 'mail' && st.gold < Logic.gradeCost(c)) return `감정 비용 ${Logic.gradeCost(c)}골드가 모자라요`;
  return true;
}
function nearest(q, c) {
  let best = null;
  for (const t of OBJ) { const o = artCenter(t), d = Math.hypot(o.x - q.x, o.y - q.y); if (d < 170 && (!best || d < best.d)) best = { t, d, o }; }
  return best && { ...best, ok: allowed(best.t, c) };
}
let drag = null;
// 휙 던지기: 놓는 순간 빠르게 움직이고 있으면, 움직이던 방향에 있는 물건으로 날아간다
function flickTarget(q, hist, c) {
  const now = hist[hist.length - 1], old = hist.find(h => now.t - h.t < 110) || hist[0], dt = now.t - old.t;
  if (dt < 8) return null;
  const vx = (now.x - old.x) / dt, vy = (now.y - old.y) / dt, sp = Math.hypot(vx, vy);
  if (sp < .45) return null;
  let best = null;
  for (const t of OBJ) {
    const o = artCenter(t), dx = o.x - q.x, dy = o.y - q.y, d = Math.hypot(dx, dy);
    const ang = Math.acos(Math.max(-1, Math.min(1, (dx * vx + dy * vy) / (d * sp))));
    if (ang < .45 && (!best || ang < best.ang)) best = { t, d, o, ang };
  }
  return best && { ...best, ok: allowed(best.t, c), flick: true };
}
layer.addEventListener('pointerdown', e => {
  const el = e.target.closest('.cd.grab'); if (!el || el._busy) return;
  el.setPointerCapture(e.pointerId);
  const st0 = pt(e), h0 = el._t;
  cardInfo(null);
  drag = { hist: [{ ...st0, t: performance.now() }], el, home: { ...h0 }, moved: false, start: st0, fx: (st0.x - h0.x) / (300 * h0.s), fy: (st0.y - h0.y) / (420 * h0.s) };
  el.classList.add('drag'); el.style.zIndex = 40;
  $$('.obj').forEach(o => { const a = allowed(o.dataset.t, el._c); o.classList.toggle('ok', a === true); });
  showActs(el._c);
});
layer.addEventListener('pointermove', e => {
  if (!drag) return; const q = pt(e);
  drag.hist.push({ ...q, t: performance.now() }); if (drag.hist.length > 8) drag.hist.shift();
  if (!drag.moved && Math.hypot(q.x - drag.start.x, q.y - drag.start.y) < 6) return;
  drag.moved = true;
  const s = Math.min(drag.home.s, .62); setT(drag.el, { x: q.x - drag.fx * 300 * s, y: q.y - drag.fy * 420 * s, s, r: -3 });
  const n = nearest(q, drag.el._c) || flickTarget(q, drag.hist, drag.el._c);
  $$('.obj').forEach(o => { o.classList.toggle('hot', !!n && n.t === o.dataset.t && n.ok === true); o.classList.toggle('no', !!n && n.t === o.dataset.t && n.ok !== true); });
  $('#o-trash').classList.toggle('open', !!n && n.t === 'trash' && n.ok === true);
  $$('.act').forEach(a => a.classList.toggle('hot', !!n && n.t === a.dataset.t));
});
layer.addEventListener('pointerup', e => {
  if (!drag) return; if (!(learning() && current)) hideActs(); const { el, home, moved, hist } = drag; hist.push({ ...pt(e), t: performance.now() }); drag = null; el.classList.remove('drag');
  $$('.obj').forEach(o => o.classList.remove('hot', 'no', 'ok')); $('#o-trash').classList.remove('open');
  if (!moved) { setT(el, home); if (current === el) cardInfo(el._c); return; }
  el._dragged = true;
  const q = pt(e); const n = nearest(q, el._c) || flickTarget(q, hist, el._c);
  if (n && n.ok === true) return store(el, n.t);
  if (n) { Sfx.play('no'); floatText(n.o.x, n.o.y - 60, esc(n.ok), '#c0392b'); }
  el.style.zIndex = 30; setT(el, home); if (current === el) cardInfo(el._c);
});
function cancelDrag() {
  if (!drag) return; if (!(learning() && current)) hideActs(); const { el, home } = drag; drag = null; el.classList.remove('drag');
  $$('.obj').forEach(o => o.classList.remove('hot', 'no', 'ok')); $('#o-trash').classList.remove('open');
  el.style.zIndex = 30; setT(el, home); if (current === el) cardInfo(el._c);
}
layer.addEventListener('pointercancel', cancelDrag);
layer.addEventListener('lostpointercapture', () => setTimeout(cancelDrag, 0));
stage.addEventListener('dragstart', e => e.preventDefault());
layer.addEventListener('dblclick', e => { const el = e.target.closest('.cd.grab'); if (el && !el._busy) autoStore(el); });
const autoStore = el => store(el, el._c.kind === 'junk' ? 'pig' : 'binder');
function store(el, t) {
  hideActs(); if (current === el) cardInfo(null);
  const c = el._c, o = $(`#o-${t}`), oc = artCenter(t);
  el._busy = true; el.classList.remove('grab'); if (current === el) current = null;
  if (t === 'trash') { o.classList.add('open'); Sfx.play('lid'); }
  el.classList.add('suck'); setT(el, { x: oc.x - 150 * .06, y: oc.y - 210 * .06, s: .06, r: 20 });
  setTimeout(() => el.remove(), 340);
  setTimeout(() => {
    o.classList.remove('bump'); void o.offsetWidth; o.classList.add('bump'); Sfx.play('suck');
    let txt, col;
    if (t === 'binder') { Logic.addToBinder(st, c, c.rank); txt = `${STAR('#3f8a4d').replace('<svg', '<svg width="24" height="24"')}+1`; col = '#3f8a4d'; sparks(oc.x, oc.y, ['#7cc98a', '#fff'], 10, 90, 14); }
    else if (t === 'pig') { const g = c.kind === 'junk' ? ECON.junkGold : Logic.sellPrice(c); st.gold += g; if (c.kind === 'junk') st.stats.trashed++; else st.stats.sold++; txt = `${COIN}+${g}`; col = '#9a6e0a'; Sfx.play('coin'); }
    else if (t === 'jar') { { const d = c.kind === 'junk' ? ECON.junkDust : Logic.dustValue(c); st.dust += d; txt = `가루 +${d}`; } col = '#2f6fb0'; sparks(oc.x, oc.y - 20, ['#7fb2f0', '#fff'], 10, 80, 12); }
    else if (t === 'trash') { st.gold += ECON.junkGold; st.stats.trashed++; txt = `${COIN}+${ECON.junkGold}`; col = '#5e7566'; setTimeout(() => { o.classList.remove('open'); Sfx.play('lid'); }, 300); }
    else if (t === 'mail') { const cost = Logic.gradeCost(c); st.gold -= cost; st.grading.push({ c, left: ECON.gradeWait }); o.classList.add('up'); setTimeout(() => o.classList.remove('up'), 1600); txt = `감정 보냄 · ${COIN}-${cost} · 팩 ${ECON.gradeWait}개 뒤 도착`; col = '#7a52c2'; }
    floatText(oc.x, oc.y - 70, txt, col);
    cards = cards.filter(x => x !== el); tags();
    if (!cards.length) { phase = 'idle'; tags(); idleChalk(); }
  }, 300);
}

/* ---------- 감정: 팩을 뜯을 때마다 기다림이 줄고, 끝나면 우편함에 도착한다 ---------- */
function tickGrading() {
  st.grading.forEach(g => g.left--);
  const done = st.grading.filter(g => g.left <= 0); st.grading = st.grading.filter(g => g.left > 0);
  if (!done.length) return;
  done.forEach(g => st.arrived.push(g.c));
  setTimeout(() => mailArrive(done.length), 1500);
}
// 우편함이 덜컹거리고, 깃발이 서고, 봉투가 투입구에서 튀어나와 꽂혀 있는다
function mailArrive(n) {
  const m = artCenter('mail'), o = $('#o-mail');
  o.classList.remove('arrive'); void o.offsetWidth; o.classList.add('arrive');
  Sfx.play('lid'); setTimeout(() => Sfx.play('hero'), 250);
  sparks(m.x, m.y - 40, ['#c9a2ff', '#fff', '#ffd166'], 22, 160);
  floatText(m.x, m.y - 120, `감정 결과 ${n}통 도착!`, '#7a52c2');
  banner('감정 결과 도착!', '#7a52c2'); tags();
  if (phase === 'idle') idleChalk();
}
async function openMail() {
  const c = st.arrived.shift(); c.rank = Logic.rollRank(c);
  phase = 'mail'; tags(); Sfx.play('lid'); hideActs();
  const m = artCenter('mail'), s = sp(c.sid);
  // 우편함에서 봉투가 날아와 책상 위에 놓인다
  const env = document.createElement('div'); env.className = 'env';
  env.innerHTML = `<div class="eback"></div><div class="ecard">${face(c)}</div><div class="efront"><span class="seal">L</span><b>루미나 감정원</b><small>${esc(s.name)} · ${FRAMES[c.frame]}${c.shiny ? ' 반짝이' : ''} · 결과 안내</small></div><div class="eflap"></div>`;
  env.style.transition = 'none'; env.style.transform = `translate(${m.x - 190}px,${m.y - 120}px) scale(.2) rotate(20deg)`; stage.appendChild(env); void env.offsetWidth; env.style.transition = '';
  env.style.transform = 'translate(494px,230px) scale(1) rotate(-3deg)';
  await wait(600); Sfx.play('deal');
  chalk('감정 결과 봉투가 왔어요! 봉투를 눌러 열어 보세요');
  env.classList.add('ready');
  await new Promise(r => env.addEventListener('click', r, { once: true }));
  env.classList.remove('ready'); Sfx.play('rip'); env.classList.add('open');
  await wait(450); env.classList.add('out'); Sfx.play('deal');
  await wait(650);
  // 카드가 케이스에 담겨 나온다
  const el = document.createElement('div'); el.className = 'cd up'; el._c = c; el._seen = true;
  el.innerHTML = `<div class="in"><div class="f back">${BACK}</div><div class="f front">${face(c)}${c.shiny ? '<div class="holo"></div>' : ''}</div></div><div class="case"><div class="clabel"><b>루미나 감정원</b><span>${esc(s.name)} · ${FRAMES[c.frame]}${c.shiny ? ' 반짝이' : ''}<br>No.${String(Math.floor(Math.random() * 900000) + 100000)}</span><em>?</em></div><i class="shine"></i></div>`;
  el.style.transition = 'none'; el._t = { x: 684 - 150 * .62, y: 150, s: .62, r: -3 }; setT(el); layer.appendChild(el); void el.offsetWidth; el.style.transition = '';
  env.classList.add('gone'); setTimeout(() => env.remove(), 500);
  cards = [el]; current = el; el.style.zIndex = 30;
  setT(el, { x: 684 - 150 * .8, y: 100, s: .8, r: 0 });
  chalk('랭크는…');
  await wait(500); el.classList.add('charge'); Sfx.play('charge'); await wait(900); el.classList.remove('charge');
  const p = center(el), col = RANKCOL[c.rank];
  el.insertAdjacentHTML('beforeend', `<div class="slab" style="background:${col};top:auto;bottom:-40px;right:-40px">${c.rank}</div>`);
  const em = el.querySelector('.clabel em'); em.textContent = c.rank; em.style.background = col; el.querySelector('.case').style.setProperty('--rc', col);
  if (c.rank === 'S') { flash(); shake(); Sfx.play('legend'); rays(p.x, p.y, 'rgba(255,215,110,.7)'); sparks(p.x, p.y, ['#ffd166', '#fff'], 36, 300, 24); }
  else if (c.rank === 'A') { Sfx.play('hero'); sparks(p.x, p.y, ['#c9a2ff', '#fff'], 22, 220); }
  else { Sfx.play(c.rank === 'B' ? 'rare' : 'thud'); }
  banner(`${s.name} ${c.rank} 랭크!`, col);
  el.classList.add('grab'); tags(); cardInfo(c); showActs(c);
  chalk(`바인더에 넣어 보관하거나 저금통에 팔아요 (지금 팔면 ${Logic.sellPrice(c).toLocaleString()}골드)`);
}

/* ---------- 바인더 책: 정령 하나가 한 쪽, 6칸 (일반·희귀·영웅·전설·반짝이·각성) ---------- */
let spread = 0;
const SPREADS = 6;   // 정령 5펼침 + 분실물
const pocket = (inner, label, cls = '', n = 0, attr = '') => `<div class="pocket ${cls}" ${attr}>${n > 1 ? `<span class="n">×${n}</span>` : ''}<div class="cv"><div>${inner}</div></div>${label}</div>`;
const canEnh = sid => [0, 1, 2, 3, 4].some(f => Logic.enhanceInfo(st, sid, f, 0).ok);
function spiritPage(s) {
  const b = st.binder[s.id] || { f: [0, 0, 0, 0, 0], shiny: 0, awake: 0, ranks: [], rc: [] }, rc = b.rc || [];
  const rk = (pred) => rc.filter(pred).map(r => r.rank).sort((a, b) => 'SABC'.indexOf(a) - 'SABC'.indexOf(b)), tag = l => l.length ? `<span class="rtag">감정 ${l.join('')}</span>` : '';
  const cells = FRAMES.slice(0, 4).map((f, i) => {
    const n = b.f[i] + (i === 3 ? b.f[4] : 0), r = rk(x => !x.shiny && (x.frame === i || i === 3 && x.frame === 4)), byUp = !n && !r.length && Logic.upFilled(b, i), has = n || r.length || byUp;
    const fr = i === 3 && b.f[4] ? 4 : i;
    const up = b.f[fr] && Logic.enhanceInfo(st, s.id, fr, 0).ok;
    return pocket(face({ kind: 'char', sid: s.id, frame: fr }) + tag(r) + (up ? '<span class="upmark">▲</span>' : ''), i === 3 && b.f[4] ? `전설 · ★4 ${b.f[4]}장${b.f[3] ? ` / ★3 ${b.f[3]}장` : ''}` : byUp ? `${f} 테두리 · 강화로 채움` : `${f} 테두리`, (has ? '' : 'ghost') + (byUp ? ' byup' : '') + (b.f[fr] ? ' canpick' : ''), n, b.f[fr] ? `data-ecard="${s.id}:${fr}"` : '');
  });
  const rs = rk(x => x.shiny);
  cells.push(b.shiny || rs.length ? pocket(face({ kind: 'char', sid: s.id, frame: 0, shiny: true }) + '<div class="holo"></div>' + tag(rs), '반짝이', '', b.shiny) : pocket(face({ kind: 'char', sid: s.id, frame: 0, shiny: true }), '반짝이 · 장마다 5%', 'ghost'));
  cells.push(pocket(face({ kind: 'awake', sid: s.id }), b.awake ? '각성' : '각성 · 강화로만', b.awake ? '' : 'ghost'));
  const has = b.f.some(n => n), ready = canEnh(s.id);
  const strip = `<div class="rstrip"><span class="rt">감정 카드</span>${rc.length ? rc.map((r, k) => `<button type="button" class="rmini" data-slab="${s.id}:${k}" style="--rc:${RANKCOL[r.rank]}" aria-label="${s.name} ${FRAMES[r.frame]} ${r.rank} 랭크"><div>${face({ kind: 'char', sid: s.id, frame: r.frame, shiny: r.shiny })}</div><em>${r.rank}</em></button>`).join('') : '<small>우편함에서 감정을 받으면 여기 모여요</small>'}</div>`;
  return `<h3>No.${String(s.rank).padStart(3, '0')} ${s.name} <small>${s.type} · ${Logic.slotsOf(st.binder[s.id])}/6</small>${window.Book ? Book.binderBtns(s.id) : ''}<button type="button" class="enh ${ready ? 'ready' : ''}" data-enh="${s.id}" ${has ? '' : 'disabled'}>${ready ? '강화 가능!' : '강화'}</button></h3>${cells.join('')}${strip}`;
}
function lostPage(list, title) {
  return `<h3>${title}</h3>` + list.map(it => pocket(face({ kind: 'junk', iid: it.id }), st.lost[it.id] ? `${esc(it.who)}의 흔적` : `분실물 No.${String(it.id + 1).padStart(2, '0')}`, st.lost[it.id] ? '' : 'ghost')).join('');
}
/* 바인더 안의 감정 카드: 크게 보고, 팔 수 있다 */
let slabSel = null;
function openSlab(sid, k) {
  const r = st.binder[sid].rc[k], c = { kind: 'char', sid, frame: r.frame, shiny: r.shiny, rank: r.rank }, s = sp(sid); slabSel = { sid, k };
  $('#slabView').innerHTML = `<div class="sv" style="--rc:${RANKCOL[r.rank]}"><div class="svc">${face(c)}${r.shiny ? '<div class="holo"></div>' : ''}</div><div class="case"><div class="clabel"><b>루미나 감정원</b><span>${esc(s.name)} · ${FRAMES[r.frame]}${r.shiny ? ' 반짝이' : ''}</span><em style="background:${RANKCOL[r.rank]}">${r.rank}</em></div><i class="shine"></i></div></div>
    <div class="svs"><h2>${esc(s.name)} ${r.rank} 랭크</h2><p>감정 카드는 바인더에 정령별로 모이고, 나중에 대전에서 쓸 수 있어요. 랭크가 높을수록 비싸게 팔려요.</p>
    <button type="button" class="ego" id="slabSell">팔기 +${Logic.sellPrice(c).toLocaleString()}골드</button><button type="button" class="sbk" data-close>그냥 두기</button></div>`;
  $('#slabView [data-close]').onclick = () => $('#slabModal').classList.remove('on');
  $('#slabSell').onclick = () => {
    const b = st.binder[sid], [x] = b.rc.splice(k, 1), i = b.ranks.indexOf(x.rank); if (i >= 0) b.ranks.splice(i, 1);
    const price = Logic.sellPrice(c); st.gold += price; st.stats.sold++; Logic.save(st);
    $('#slabModal').classList.remove('on'); Sfx.play('coin'); banner(`${s.name} ${r.rank} 판매 · +${price.toLocaleString()}골드`, '#c9952a'); tags(); drawBinder();
  };
  Sfx.play('pick'); $('#slabModal').classList.add('on');
}
$('#binderModal').addEventListener('click', e => { const b = e.target.closest('[data-slab]'); if (b) { const [sid, k] = b.dataset.slab.split(':'); openSlab(sid, +k); } });
function drawBinder() {
  $('#tabs').innerHTML = SPIRITS.map((s, i) => `<button type="button" data-sp="${Math.floor(i / 2)}" aria-pressed="${Math.floor(i / 2) === spread}" class="${Logic.slotsOf(st.binder[s.id]) === 6 ? 'done' : ''} ${canEnh(s.id) ? 'up' : ''}">${s.name}</button>`).join('') + `<button type="button" data-sp="5" aria-pressed="${spread === 5}">분실물</button>`;
  $('#total').textContent = `모은 칸 ${Logic.collected(st)} / 60 · 분실물 ${Object.keys(st.lost).length} / 12`;
  if (spread < 5) { $('#pgL').innerHTML = spiritPage(SPIRITS[spread * 2]); $('#pgR').innerHTML = spiritPage(SPIRITS[spread * 2 + 1]); }
  else { $('#pgL').innerHTML = lostPage(ITEMS.slice(0, 6), '분실물 보관함'); $('#pgR').innerHTML = lostPage(ITEMS.slice(6), '분실물 보관함 (2)'); }
  $('#prev').disabled = spread === 0; $('#next').disabled = spread === SPREADS - 1;
  window.Book?.decorBinder();
}
const turn = d => { const n = Math.max(0, Math.min(SPREADS - 1, spread + d)); if (n !== spread) { spread = n; Sfx.play('flip'); drawBinder(); } };
$('#prev').onclick = () => turn(-1); $('#next').onclick = () => turn(1);
$('#tabs').onclick = e => { const b = e.target.closest('[data-sp]'); if (b) { spread = +b.dataset.sp; Sfx.play('flip'); drawBinder(); } };
addEventListener('keydown', e => { if (!$('#binderModal').classList.contains('on')) return; if (e.key === 'ArrowLeft') turn(-1); if (e.key === 'ArrowRight') turn(1); });
$('#o-binder').onclick = () => { if (drag) return; spread = 0; drawBinder(); Sfx.play('flip'); $('#binderModal').classList.add('on'); };
$('#o-pig').onclick = () => { const c = artCenter('pig'); floatText(c.x, c.y - 70, `${COIN}${st.gold.toLocaleString()}`, '#9a6e0a'); Sfx.play('coin'); };
$('#o-mail').onclick = () => {
  if (drag) return;
  if (st.arrived.length && phase === 'idle') return openMail();
  const c = artCenter('mail'), next = st.grading.length ? Math.min(...st.grading.map(g => g.left)) : 0;
  floatText(c.x, c.y - 70, st.arrived.length ? '카드를 다 정리하면 봉투를 열 수 있어요' : st.grading.length ? `감정 중 ${st.grading.length}장 · 팩 ${next}개 더 뜯으면 도착` : '카드를 끌어다 넣으면 랭크를 감정해 줘요', '#7a52c2');
};
$$('[data-close]').forEach(b => b.onclick = () => b.closest('.modal').classList.remove('on'));
$$('.modal').forEach(m => m.onclick = e => { if (e.target === m) m.classList.remove('on'); });
addEventListener('keydown', e => { if (e.key === 'Escape') $$('.modal').forEach(m => m.classList.remove('on')); });


/* ---------- 강화실: 카드 한 장에 집중한다 ----------
   가운데 제단 위에 강화할 카드, 뒤에 다음 모습이 비쳐 보이고, 둘레에 재료 카드.
   아래에는 골드·가루·확률 버튼만. 글은 진행 안내 한 줄뿐. */
let eSid = null, eFrom = 0, eBoost = 0, eBusy = false;
const starCard = (sid, f) => ({ kind: 'char', sid, frame: f });
const CUR = { x: 568, y: 150 }, TC = { x: 688, y: 318 };          // 카드 240×336
const MSLOT = [[330, 160], [946, 160], [300, 400], [976, 400], [150, 280]];
const PIECE = '<svg viewBox="0 0 22 22" width="40" height="40"><path d="M11 2 L19 9 L14 20 L5 18 L3 8 Z" fill="#f0c9a8" stroke="#b07a48" stroke-width="2"/></svg>';
const BOTTLE = '<svg viewBox="0 0 40 48" width="34" height="40"><rect x="14" y="2" width="12" height="7" rx="2" fill="#c98d4f"/><path d="M12 10 H28 V14 Q36 20 36 32 Q36 46 20 46 Q4 46 4 32 Q4 20 12 14 Z" fill="rgba(200,230,255,.35)" stroke="#cfe3ff" stroke-width="2"/><path d="M6 30 Q20 26 34 30 Q34 44 20 44 Q6 44 6 30 Z" fill="#7fb2f0"/><circle cx="14" cy="36" r="1.6" fill="#fff"/><circle cx="24" cy="33" r="1.2" fill="#fff"/></svg>';
const WANDI = '<svg viewBox="0 0 64 64" width="44" height="44"><path d="M10 54 L40 24" stroke="#fff" stroke-width="6" stroke-linecap="round"/><path d="M46 4 L50 14 L61 15 L53 22 L56 33 L46 27 L36 33 L39 22 L31 15 L42 14 Z" fill="#ffd166" stroke="#c9952a" stroke-width="2.5" stroke-linejoin="round"/></svg>';
const eTip = (t, big) => { const d = $('#eTip'); d.innerHTML = t; d.classList.toggle('big', !!big); };
const frameName = f => f === 5 ? '각성' : f === 4 ? '전설★4' : `${FRAMES[f]}★${f}`;
// 고를 수 있는 카드: 가진 카드 전부, 강화 가능한 것부터
function eCards() {
  const out = [];
  SPIRITS.forEach(s => { const b = st.binder[s.id]; if (b) [0, 1, 2, 3, 4].forEach(f => { if (b.f[f]) out.push({ sid: s.id, f, ok: Logic.enhanceInfo(st, s.id, f, 0).ok }); }); });
  return out.sort((a, b) => b.ok - a.ok);
}
function openEnhance(sid, f) {
  if (sid && f === undefined) { const b = Logic.binderOf(st, sid); f = [4, 3, 2, 1, 0].find(i => Logic.enhanceInfo(st, sid, i, 0).ok) ?? [4, 3, 2, 1, 0].find(i => b.f[i]); }
  if (!sid) { const c = eCards()[0]; if (!c) return; sid = c.sid; f = c.f; }
  if (compact()) return compactForge(sid, f);
  eSid = sid; eFrom = f; eBoost = 0; drawEnhance(); Sfx.play('pick'); $('#enhModal').classList.add('on');
}
function compactDialog(title) {
  const d = document.createElement('dialog');
  d.className = 'compact-dialog';
  d.innerHTML = `<div class="compact-head"><h2>${esc(title)}</h2><button type="button" data-dismiss aria-label="닫기">×</button></div><div class="compact-content"></div>`;
  document.body.appendChild(d);
  d.querySelector('[data-dismiss]').onclick = () => d.close();
  d.addEventListener('close', () => d.remove(), { once: true });
  d.showModal();
  return d;
}
function compactForge(sid, f) {
  const d = compactDialog('정령 강화실'), body = d.querySelector('.compact-content');
  let boost = 0;
  function render(message = '') {
    const list = eCards(), I = Logic.enhanceInfo(st, sid, f, boost);
    body.innerHTML = `<label>강화할 카드<select data-card>${list.map(c => `<option value="${c.sid}:${c.f}" ${c.sid === sid && c.f === f ? 'selected' : ''}>${esc(sp(c.sid).name)} · ${esc(frameName(c.f))}</option>`).join('')}</select></label>
      <div class="compact-summary"><b>${esc(sp(sid).name)} · ${esc(frameName(f))}</b><p>성공 확률 ${Math.round(I.chance * 100)}% · 골드 ${I.step.gold.toLocaleString()} · 재료 ${I.step.cards}장</p></div>
      <label>추가 가루<select data-boost>${Array.from({length: ECON.dustBoost.max + 1}, (_, n) => `<option value="${n}" ${n === boost ? 'selected' : ''}>${n}단계</option>`).join('')}</select></label>
      <p>보유 골드 ${st.gold.toLocaleString()} · 가루 ${st.dust.toLocaleString()}</p>
      <button class="compact-primary" data-enhance ${I.ok ? '' : 'disabled'}>강화하기</button>
      <p role="status">${esc(message || I.why || '')}</p>`;
  }
  body.onchange = e => {
    if (e.target.matches('[data-card]')) { [sid, f] = e.target.value.split(':'); f = +f; boost = 0; }
    if (e.target.matches('[data-boost]')) boost = +e.target.value;
    render();
  };
  body.onclick = e => {
    if (!e.target.closest('[data-enhance]')) return;
    const result = Logic.enhance(st, sid, f, boost); if (!result) return;
    tags(); drawBinder(); Sfx.play(result.ok ? 'rare' : 'no'); if (result.ok) GameVoice.play('system', 'enhance');
    const msg = result.great ? '대성공! 골드를 일부 돌려받았어요.' : result.ok ? '강화 성공!' : '강화 실패. 다음 성공 확률이 올라가요.';
    const list = eCards();
    if (!list.length) { body.innerHTML = `<p role="status">${msg}</p><button data-done>닫기</button>`; body.querySelector('[data-done]').onclick = () => d.close(); return; }
    if (!Logic.binderOf(st, sid).f[f]) { sid = list[0].sid; f = list[0].f; }
    boost = 0; render(msg);
  };
  render(); Sfx.play('pick');
}
function drawEnhance() {
  const s = sp(eSid), I = Logic.enhanceInfo(st, eSid, eFrom, eBoost), after = eFrom === 4 ? 5 : eFrom + 1, list = eCards();
  const okTag = `<i class="oktag ${I.ok || Logic.enhanceInfo(st, eSid, eFrom, 0).ok ? 'yes' : 'no'}">${Logic.enhanceInfo(st, eSid, eFrom, 0).ok ? '강화 가능' : '아직 안 돼요'}</i>`;
  $('#ePick').innerHTML = list.length > 1 ? `<button type="button" data-step="-1" aria-label="이전 카드">◀</button><span>${s.name} <b>${frameName(eFrom)}</b></span>${okTag}<button type="button" data-step="1" aria-label="다음 카드">▶</button>` : `<span>${s.name} <b>${frameName(eFrom)}</b></span>${okTag}`;
  // 재료 칸: 실제로 사라질 카드, 모자라면 빈 칸(점선)
  const mats = I.mats.map(f => ({ k: 'card', f }));
  for (let k = mats.length; k < I.step.cards; k++) mats.push({ k: 'empty' });
  // 별 길: 지나온 단계(금색) · 지금(빛나는 고리) · 지금 가진 것만으로 이어서 갈 수 있는 단계(초록) · 아직 못 가는 단계(회색)
  const go = reachable(eSid, eFrom);
  const track = `<div class="track">${[0, 1, 2, 3, 4, 5].map(i => { const cls = i < eFrom ? 'past' : i === eFrom ? 'now' : i <= eFrom + go ? 'can' : 'far';
    return (i ? `<i class="ln ${i <= eFrom ? 'past' : i <= eFrom + go ? 'can' : 'far'}"></i>` : '') + `<span class="nd ${cls}">${i === 5 ? '✦' : '★'}<small>${i === 5 ? '' : i}</small></span>`; }).join('')}</div>`;
  $('#eStage').innerHTML = track +
    `<div class="ghostnext" style="left:${CUR.x + 70}px;top:${CUR.y - 14}px"><div>${after === 5 ? face({ kind: 'awake', sid: eSid }) : face(starCard(eSid, after))}</div></div>` +
    `<div class="tcard" id="eCard" style="left:${CUR.x}px;top:${CUR.y}px"><div class="glow"></div><div class="face">${face(starCard(eSid, eFrom))}</div></div>` +
    mats.map((m, k) => { const [x, y] = MSLOT[k];
      return m.k === 'card' ? `<div class="mat" style="left:${x}px;top:${y}px"><div class="mf"><div>${face(starCard(eSid, m.f))}</div></div></div>`
        : m.k === 'empty' ? `<div class="mat empty" style="left:${x}px;top:${y}px"><div class="mf">+</div></div>`
        : `<div class="mat piece ${m.k === 'nopiece' ? 'no' : ''}" style="left:${x}px;top:${y}px"><div class="mf">${bottle(eFrom, true)}<span>가루 ${ECON.dustPerCard}</span></div></div>`; }).join('');
  // 아래 행동 줄: 골드, 조각, 가루 병(누를 때마다 0→1→2), 큰 강화 버튼(둘레가 성공 확률)
  const p = I.step.p, ch = Math.min(I.cheer, 1 - p), du = Math.min(eBoost * ECON.dustBoost.add, 1 - p - ch);
  const ring = `conic-gradient(#7cc98a 0 ${p * 360}deg,#ffd166 0 ${(p + ch) * 360}deg,#7fb2f0 0 ${(p + ch + du) * 360}deg,rgba(255,255,255,.12) 0)`;
  const lackCards = I.lack > 0;
  $('#eBar').innerHTML = `
    <div class="chipc ${st.gold < I.step.gold ? 'bad' : ''}">${COIN.replace(/26/g, '30')}<b>${I.step.gold.toLocaleString()}</b><span class="mini">${Math.floor(st.gold / I.step.gold) > 9 ? '9+' : Math.floor(st.gold / I.step.gold)}</span></div>
    <div class="ego2"><button type="button" class="ebig ${I.ok ? 'can' : ''}" id="eGo" style="--ring:${ring}" ${I.ok && !eBusy ? '' : 'disabled'} aria-label="강화하기">${I.ok ? WANDI : LOCK}<b>${Math.round(I.chance * 100)}%</b></button><span class="${I.ok ? 'yes' : 'no'}">${I.ok ? '눌러서 강화!' : whyShort(I, s)}</span></div>
    <div class="chipc dustb lv${eBoost} ${I.dust > st.dust ? 'bad' : ''}"><button type="button" data-dust="-1" ${eBusy || !eBoost ? 'disabled' : ''} aria-label="가루 덜 뿌리기">−</button>${bottle(eFrom)}${[1, 2].map(k => `<i class="${st.dust >= I.sub + ECON.dustBoost.cost[eFrom] * k ? 'have' : 'none'} ${eBoost >= k ? 'on' : ''}"></i>`).join('')}<button type="button" data-dust="1" ${eBusy || eBoost >= ECON.dustBoost.max ? 'disabled' : ''} aria-label="가루 더 뿌리기">+</button><small>${eBoost ? `가루 ${I.dust} · +${eBoost * ECON.dustBoost.add * 100}%` : '가루로 확률 업'}</small></div>`;
  $$('#eStage .mat.empty').forEach(m => m.classList.toggle('bad', lackCards));
  eTip('');
}
// 가루 병: 이 단계에서 두 번 뿌릴 만큼을 가득으로 보고 그만큼 차오른다
function bottle(from, small) {
  const I0 = Logic.enhanceInfo(st, eSid, from, 0), full = I0.sub + ECON.dustBoost.cost[from] * ECON.dustBoost.max, lv = Math.max(0, Math.min(1, st.dust / full)), y = 44 - 30 * lv;
  return `<svg viewBox="0 0 40 48" width="${small ? 44 : 34}" height="${small ? 52 : 40}"><defs><clipPath id="bcl"><path d="M12 10 H28 V14 Q36 20 36 32 Q36 46 20 46 Q4 46 4 32 Q4 20 12 14 Z"/></clipPath></defs><rect x="14" y="2" width="12" height="7" rx="2" fill="#c98d4f"/><path d="M12 10 H28 V14 Q36 20 36 32 Q36 46 20 46 Q4 46 4 32 Q4 20 12 14 Z" fill="rgba(200,230,255,.18)"/><rect x="0" y="${y}" width="40" height="${48 - y}" fill="#7fb2f0" clip-path="url(#bcl)"/>${lv ? '<circle cx="14" cy="40" r="1.6" fill="#fff"/><circle cx="24" cy="37" r="1.2" fill="#fff"/>' : ''}<path d="M12 10 H28 V14 Q36 20 36 32 Q36 46 20 46 Q4 46 4 32 Q4 20 12 14 Z" fill="none" stroke="#cfe3ff" stroke-width="2"/></svg>`;
}
const LOCK = '<svg viewBox="0 0 40 40" width="40" height="40"><rect x="8" y="18" width="24" height="18" rx="4" fill="#fff"/><path d="M13 18 V13 a7 7 0 0 1 14 0 V18" fill="none" stroke="#fff" stroke-width="4"/></svg>';
// 지금 가진 카드·골드·가루만으로 (전부 성공한다면) 몇 단계 더 갈 수 있나
function reachable(sid, from) {
  const s2 = JSON.parse(JSON.stringify(st)); let n = 0;
  for (let f = from; f <= 4; f++) {
    const I = Logic.enhanceInfo(s2, sid, f, 0); if (!I.ok) break;
    const b = s2.binder[sid]; I.mats.forEach(i => b.f[i]--); s2.dust -= I.sub; s2.gold -= I.step.gold;
    b.f[f]--; if (f < 4) b.f[f + 1]++; else b.awake++; n++;
  }
  return n;
}
function whyShort(I, s) {
  if (!Logic.binderOf(st, eSid).f[eFrom]) return '카드가 없어요';
  if (I.lack) return `${s.name} 카드 ${I.lack}장 더 필요`;
  if (st.gold < I.step.gold) return `골드 ${(I.step.gold - st.gold).toLocaleString()} 부족`;
  if (I.dust > st.dust) return '정령 가루 부족';
  return I.why;
}
$('#ePick').onclick = e => { const b = e.target.closest('[data-step]'); if (!b || eBusy) return; const L = eCards(), i = L.findIndex(c => c.sid === eSid && c.f === eFrom), n = L[(i + +b.dataset.step + L.length) % L.length]; eSid = n.sid; eFrom = n.f; eBoost = 0; Sfx.play('flip'); drawEnhance(); };
$('#eBar').addEventListener('click', e => {
  if (eBusy) return;
  const d = e.target.closest('[data-dust]'); if (d && !d.disabled) { eBoost = Math.max(0, Math.min(ECON.dustBoost.max, eBoost + +d.dataset.dust)); Sfx.play(+d.dataset.dust > 0 ? 'dust' : 'tick'); drawEnhance(); return; }
  const g = e.target.closest('#eGo'); if (g && !g.disabled) runEnhance();
});
function throwStar(fg, card) {
  const area = document.createElement('div'); area.className = 'taparea'; fg.appendChild(area);
  const home = { x: TC.x, y: 640 };
  const star = document.createElement('div'); star.className = 'tstar'; star.innerHTML = STAR('#ffd166'); fg.appendChild(star);
  const put = (x, y, s = 1) => { star.style.transform = `translate(${x - 40}px,${y - 40}px) scale(${s})`; };
  put(home.x, home.y);
  const hand = document.createElement('div'); hand.className = 'swipehint'; hand.style.left = home.x + 'px'; hand.style.top = home.y + 'px'; fg.appendChild(hand);
  eTip('별을 위로 휙 던져요!', true);
  const P = e => { const r = stage.getBoundingClientRect(); return { x: (e.clientX - r.left) / K, y: (e.clientY - r.top) / K, t: performance.now() }; };
  return new Promise(done => {
    let hist = null, over = false;
    area.onpointerdown = e => { if (over) return; area.setPointerCapture(e.pointerId); hist = [P(e)]; star.classList.add('held'); hand.remove(); };
    area.onpointermove = e => {
      if (!hist || over) return; const q = P(e); hist.push(q); if (hist.length > 8) hist.shift();
      const d = hist[0], dx = q.x - d.x, dy = q.y - d.y;
      put(home.x + dx * .6, home.y + Math.min(40, dy) * (dy > 0 ? .3 : .9), 1 + Math.min(.3, Math.max(0, -dy) / 400));
      if (Math.random() < .5) sparks(home.x + dx * .6, home.y + dy * .9, ['#ffd166', '#fff'], 1, 20, 8);
    };
    area.onpointerup = area.onpointercancel = area.onlostpointercapture = async () => {
      if (!hist || over) return; star.classList.remove('held');
      const now = hist[hist.length - 1], old = hist.find(h => now.t - h.t < 120) || hist[0], dt = Math.max(1, now.t - old.t), vy = (now.y - old.y) / dt, up = hist[0].y - now.y;
      hist = null;
      if (vy < -.5 && up > 40) {
        over = true; area.remove(); eTip(''); Sfx.play('flip');
        // 날아가는 동안: 별이 커지며 불꽃 꼬리를 남긴다
        star.classList.add('fly'); put(TC.x, TC.y, 1.7);
        const t0 = performance.now(), trail = setInterval(() => { const k = Math.min(1, (performance.now() - t0) / 320); sparks(home.x + (TC.x - home.x) * k, home.y + (TC.y - home.y) * k, ['#ffd166', '#fff'], 4, 50, 10); }, 30);
        await wait(320); clearInterval(trail);
        // 꽂히는 순간: 잠깐 멈춤(히트스톱) → 하얗게 번쩍, 충격파 두 겹, 화면이 크게 흔들리며 앞으로 튀어나옴
        star.classList.add('stuck'); card.style.setProperty('--lv', 3.5); await wait(110);
        star.remove(); impact(fg, card);
        await wait(700);
        return done();
      }
      star.classList.add('back'); put(home.x, home.y); setTimeout(() => star.classList.remove('back'), 350);
      eTip(up > 10 ? '더 세게, 위로 휙!' : '별을 잡고 위로 휙 던져요!', true); Sfx.play('tick');
    };
  });
}
function impact(fg, card) {
  Sfx.play('boom'); Sfx.play('hammer'); setTimeout(() => Sfx.play('legend'), 120);
  const fl = document.createElement('div'); fl.className = 'fflash'; fg.appendChild(fl); setTimeout(() => fl.remove(), 700);
  for (const [d, c] of [[0, '#fff3c0'], [120, '#c9a2ff']]) setTimeout(() => { const w = document.createElement('div'); w.className = 'shock'; w.style.left = TC.x + 'px'; w.style.top = TC.y + 'px'; w.style.borderColor = c; fg.appendChild(w); setTimeout(() => w.remove(), 800); }, d);
  fg.classList.remove('punch'); void fg.offsetWidth; fg.classList.add('punch');
  card.classList.remove('hit'); void card.offsetWidth; card.classList.add('hit');
  rays(TC.x, TC.y, 'rgba(255,230,140,.9)'); setTimeout(() => rays(TC.x, TC.y, 'rgba(201,162,255,.7)'), 150);
  sparks(TC.x, TC.y, ['#ffd166', '#fff', '#c9a2ff', '#9affc8'], 90, 420, 22);
  setTimeout(() => sparks(TC.x, TC.y, ['#fff', '#ffd166'], 40, 300, 30), 160);
}
function holdCharge(fg, card) {
  const area = document.createElement('div'); area.className = 'taparea'; fg.appendChild(area);
  const ring = document.createElement('div'); ring.className = 'chargering'; ring.style.left = TC.x + 'px'; ring.style.top = TC.y + 'px'; fg.appendChild(ring);
  eTip('화면을 꾹 누르고 있으면 마력이 모여요', true);
  return new Promise(done => {
    let p = 0, held = false, last = performance.now(), snd = 0, sp = 0;
    const tick = t => {
      const dt = (t - last) / 1000; last = t;
      p = Math.max(0, Math.min(1, p + (held ? dt / 1.3 : -dt / 2.5)));
      ring.style.setProperty('--p', p); card.style.setProperty('--lv', p * 2.4);
      if (held) {
        if (t - snd > 110 - p * 60) { Sfx.play('tick'); snd = t; }
        if (t - sp > 140) { sp = t; const a = Math.random() * 6.28, r = 230; sparks(TC.x + Math.cos(a) * r, TC.y + Math.sin(a) * r, ['#c9a2ff', '#fff', '#ffd166'], 3, 40, 10); }
        card.style.transform = `scale(.8) translate(${(Math.random() - .5) * p * 6}px,${(Math.random() - .5) * p * 6}px)`;
      } else card.style.transform = '';
      if (p >= 1) {
        card.style.transform = ''; area.remove(); ring.classList.add('burst'); setTimeout(() => ring.remove(), 500);
        Sfx.play('hammer'); flash(); shake(); sparks(TC.x, TC.y, ['#ffd166', '#fff', '#c9a2ff'], 36, 240, 18); return done();
      }
      requestAnimationFrame(tick);
    };
    area.onpointerdown = e => { held = true; area.setPointerCapture(e.pointerId); eTip('조금만 더…!', true); };
    area.onpointerup = area.onpointercancel = area.onlostpointercapture = () => { if (!held) return; held = false; if (p < 1) eTip('화면을 꾹 누르고 있으면 마력이 모여요', true); };
    requestAnimationFrame(tick);
  });
}
const waitClick = el => new Promise(r => el.addEventListener('click', r, { once: true }));
function wandSwing(x, y) { const d = document.createElement('div'); d.className = 'wandfx'; d.style.left = x + 'px'; d.style.top = y + 'px'; d.innerHTML = WAND; $('.fg').appendChild(d); setTimeout(() => d.remove(), 450); }
const WAND = '<svg viewBox="0 0 64 64" width="64" height="64"><path d="M10 54 L40 24" stroke="#5b3a1e" stroke-width="7" stroke-linecap="round"/><path d="M10 54 L40 24" stroke="#a86b3a" stroke-width="4" stroke-linecap="round"/><path d="M46 4 L50 14 L61 15 L53 22 L56 33 L46 27 L36 33 L39 22 L31 15 L42 14 Z" fill="#ffd166" stroke="#c9952a" stroke-width="2.5" stroke-linejoin="round"/></svg>';
async function runEnhance() {
  if (eBusy) return; eBusy = true;
  const from = eFrom, boost = eBoost, sid = eSid, I = Logic.enhanceInfo(st, sid, from, boost); if (!I.ok) { eBusy = false; return; }
  const fg = $('.fg'), card = $('#eCard'); fg.classList.add('busy');
  $$('#eBar button,#ePick button').forEach(b => b.disabled = true);
  // 1) 재료가 하나씩 빨려 들어간다
  for (const m of $$('#eStage .mat')) {
    m.style.transform = `translate(${TC.x - m.offsetLeft - 50}px,${TC.y - m.offsetTop - 70}px) scale(.2) rotate(${Math.random() * 60 - 30}deg)`; m.classList.add('gone');
    Sfx.play('suck'); await wait(420); sparks(TC.x, TC.y, ['#fff', '#c9a2ff'], 10, 100, 14); card.style.setProperty('--lv', (+card.style.getPropertyValue('--lv') || 0) + .3);
  }
  coins({ x: 560, y: 690 }, TC, 5); await wait(450);
  if (boost) { Sfx.play('dust'); for (let k = 0; k < 3; k++) { sparks(TC.x, TC.y - 100, ['#7fb2f0', '#cfe3ff', '#fff'], 14, 200, 12); await wait(220); } }
  // 2) 별 던지기: 아래의 별을 잡고 위로 휙 쓸어 올리면 카드로 날아가 꽂힌다
  card.classList.add('tap');
  await throwStar(fg, card);
  card.classList.remove('tap'); eTip('');
  // 3) 어려운 단계는 두근두근
  if (from >= 3 || I.chance < .7) { card.classList.add('pulse'); for (let k = 0; k < 3; k++) { Sfx.play('heart'); await wait(620); } card.classList.remove('pulse'); }
  else { Sfx.play('charge'); await wait(700); }
  const r = Logic.enhance(st, sid, from, boost); tags();
  const big = from >= 3, ghost = $('.ghostnext');
  if (r.ok) {
    GameVoice.play('system', 'enhance');
    // 뒤에 비치던 다음 모습이 앞으로 나와 카드가 된다
    flash(); Sfx.play(big ? 'legend' : 'hero'); if (big) shake();
    ghost.classList.add('gone'); card.querySelector('.face').innerHTML = from === 4 ? face({ kind: 'awake', sid }) : face(starCard(sid, from + 1));
    card.classList.add('reborn'); card.style.setProperty('--lv', 2.5);
    rays(TC.x, TC.y, 'rgba(255,215,110,.65)'); sparks(TC.x, TC.y, ['#ffd166', '#fff', '#9affc8'], big ? 46 : 26, 300, 22);
    if (r.great) { await wait(700); coins(TC, { x: 560, y: 690 }, 8); }
    await wait(1300);
  } else {
    Sfx.play('shatter'); card.classList.add('cracked'); card.style.setProperty('--lv', 0);
    sparks(TC.x, TC.y, ['#8a8f99', '#c7cbd3', '#555'], 24, 220, 16);
    await wait(1100);
  }
  await resultPanel(r.ok, sid, from, r, I);
  fg.classList.remove('busy'); eBoost = 0; eBusy = false;
  if (r.ok && from < 4 && Logic.binderOf(st, sid).f[from + 1]) eFrom = from + 1;
  if (!Logic.binderOf(st, eSid).f[eFrom]) { const c = eCards()[0]; if (c) { eSid = c.sid; eFrom = c.f; } }
  drawEnhance(); drawBinder();
}
// 결과: 도장 + 카드 + 한 줄 + [계속하기] [바인더로]. 고를 때까지 기다린다
function resultPanel(ok, sid, from, r, I) {
  const s = sp(sid), after = from === 4 ? 5 : from + 1, card = ok ? (after === 5 ? { kind: 'awake', sid } : starCard(sid, after)) : starCard(sid, from);
  const nx = ok ? null : Logic.enhanceInfo(st, sid, from, 0);
  const d = document.createElement('div'); d.className = 'eresult ' + (ok ? 'win' : 'lose');
  d.innerHTML = `<div class="erstamp">${ok ? (r.great ? '대성공!' : '성공!') : '실패…'}</div><div class="ercard"><div>${face(card)}</div></div>
    <p>${ok ? `바인더 › ${s.name} › <b>${after === 5 ? '각성' : FRAMES[Math.min(after, 3)]}</b> 칸에 들어갔어요` : `카드는 그대로 · 다음엔 <b>${Math.round(nx.chance * 100)}%</b>`}</p>
    <div class="erbtns"><button type="button" class="ego" data-r="stay">계속하기</button><button type="button" class="sbk" data-r="go">바인더로</button></div>`;
  $('.fg').appendChild(d); Sfx.play(ok ? 'pop' : 'thud');
  return new Promise(done => d.addEventListener('click', e => {
    const b = e.target.closest('[data-r]'); if (!b) return; d.remove(); done();
    if (b.dataset.r === 'go') setTimeout(() => showInBinder(sid, ok ? after : from), 50);
  }));
}
function showInBinder(sid, f) {
  $('#enhModal').classList.remove('on');
  const i = SPIRITS.findIndex(x => x.id === sid); spread = Math.floor(i / 2); drawBinder(); $('#binderModal').classList.add('on'); Sfx.play('flip');
  const pg = i % 2 ? $('#pgR') : $('#pgL'), k = f === 5 ? 5 : Math.min(f, 3), el = pg.querySelectorAll('.pocket')[k];
  if (el) { el.classList.add('hl'); setTimeout(() => el.classList.remove('hl'), 3200); }
}
$('#binderModal').addEventListener('click', e => {
  const b = e.target.closest('[data-enh]'); if (b && !b.disabled) return openEnhance(b.dataset.enh);
  const p = e.target.closest('[data-ecard]'); if (p) { const [sid, f] = p.dataset.ecard.split(':'); openEnhance(sid, +f); }
});
$('#bEnh').onclick = () => openEnhance();
$('#bForge').onclick = () => { if (phase !== 'idle') { chalk('카드를 다 정리한 뒤에 강화실에 갈 수 있어요'); return; } if (!eCards().length) { chalk('바인더에 정령 카드를 모으면 강화할 수 있어요'); return; } openEnhance(); };
$('#enhModal').addEventListener('click', e => { if (eBusy && (e.target === $('#enhModal') || e.target.closest('[data-close]'))) e.stopImmediatePropagation(); }, true);

/* ---------- 구석 버튼 ---------- */
const setMode = m => { if (phase !== 'idle' && m !== mode) { floatText(1180, 80, '다음 팩부터 바뀌어요', '#fffbea'); } mode = m; $('#mOne').setAttribute('aria-pressed', m === 'one'); $('#mAll').setAttribute('aria-pressed', m === 'all'); try { localStorage.setItem('lumina-mode', m); } catch (e) {} };
$('#mOne').onclick = () => setMode('one'); $('#mAll').onclick = () => setMode('all');
try { setMode(localStorage.getItem('lumina-mode') || 'one'); } catch (e) { setMode('one'); }
const snd = () => { $('#bSound').classList.toggle('mute', !Sfx.on); $('#bSound').setAttribute('aria-label', Sfx.on ? '소리 끄기' : '소리 켜기'); };
$('#bSound').onclick = () => { Sfx.toggle(); if (!Sfx.on) GameVoice.stop(); snd(); }; snd();
// Explicit user gesture for checking voice playback in every browser.
const voiceTest = document.createElement('dialog');
voiceTest.className = 'compactDialog';
voiceTest.setAttribute('aria-label', '성우 음성 테스트');
voiceTest.innerHTML = '<h2>성우 음성 테스트</h2><p>버튼을 눌러 목소리를 확인하세요.</p><p>휘리 · 로로</p><div class="voiceTests"><button type="button" data-voice="hwiri" data-event="enter">등장</button><button type="button" data-voice="hwiri" data-event="skill">스킬</button><button type="button" data-voice="hwiri" data-event="help">도움</button><button type="button" data-voice="hwiri" data-event="hurt">피격</button><button type="button" data-voice="hwiri" data-event="win">승리</button></div><p>뭉게 · 서희</p><div class="voiceTests"><button type="button" data-voice="mungge" data-event="enter">등장</button><button type="button" data-voice="mungge" data-event="skill">스킬</button><button type="button" data-voice="mungge" data-event="help">도움</button><button type="button" data-voice="mungge" data-event="hurt">피격</button><button type="button" data-voice="mungge" data-event="win">승리</button></div><p>공통 · 가을</p><div class="voiceTests"><button type="button" data-voice="system" data-event="select">레이드선택</button><button type="button" data-voice="system" data-event="new">신규획득</button><button type="button" data-voice="system" data-event="enhance">강화성공</button><button type="button" data-voice="system" data-event="start">전투시작</button><button type="button" data-voice="system" data-event="win">승리</button></div><p role="status"></p><button type="button" data-close-voice>닫기</button>';
voiceTest.style.cssText = 'max-width:min(420px,90vw);padding:22px;border:1px solid #719584;border-radius:16px;background:#263e37;color:#fff1d6;font:16px/1.5 system-ui';
document.body.appendChild(voiceTest);
$('#bVoiceTest').onclick = () => { $('#menu').hidden = true; voiceTest.showModal(); };
voiceTest.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.hasAttribute('data-close-voice')) { GameVoice.stop(); voiceTest.close(); return; }
  if (!b.dataset.voice) return;
  const status = voiceTest.querySelector('[role="status"]');
  if (!Sfx.on) { status.textContent = '소리가 꺼져 있어요. 게임의 ♪ 버튼으로 소리를 켜 주세요.'; return; }
  status.textContent = await GameVoice.preview(b.dataset.voice, b.dataset.event) ? '재생 중입니다.' : '재생하지 못했습니다. 브라우저 소리 설정을 확인해 주세요.';
});
voiceTest.addEventListener('close', () => GameVoice.stop());

let resetPending = false;
$('#bMenu').onclick = () => { resetPending = false; $('#menu').hidden = !$('#menu').hidden; $('#bReset').textContent = '처음부터 다시'; };
$('#bStats').onclick = () => {
  const s = st.stats, n = s.packs || 1; $('#menu').hidden = true;
  const rows = [['뜯은 팩', s.packs + '개'], ['팩당 캐릭터', (s.chars / n).toFixed(2) + '장 (기대 1.86)'], ['팩당 꽝', (s.junk / n).toFixed(2) + '장 (기대 3.14)'], ...FRAMES.map((f, i) => [`${f} 테두리`, s.frames[i] + '장']), ['반짝이', s.shiny + '장'], ['깔끔하게 찢은 팩', s.mint + '개'], ['판 카드', s.sold + '장'], ['버린 꽝', s.trashed + '장']];
  $('#statsBody').innerHTML = `<table><tbody>${rows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('')}</tbody></table>`;
  $('#statsModal').classList.add('on');
};
// 테스트용 (출시 전에 지우기)
$('#bCheatG').onclick = () => { st.gold += 10000; tags(); Sfx.play('coin'); floatText(140, 110, `${COIN}+10,000`, '#fff3a8'); };
$('#bCheatP').onclick = () => { if (phase !== 'idle') { chalk('카드를 다 정리한 뒤에 받을 수 있어요'); return; } st.packs = st.packs.map(n => n + 3); tags(); Sfx.play('box'); idleChalk(); };
$('#bCheatS').onclick = () => { st.dust += 500; tags(); Sfx.play('coin'); };
$('#bReset').onclick = () => {
  if (phase !== 'idle') { resetPending = false; $('#bReset').textContent = '카드를 다 정리한 뒤에 할 수 있어요'; return; }
  if (!resetPending) { resetPending = true; $('#bReset').textContent = '정말 처음부터? 한 번 더 누르기'; return; }
  resetPending = false; st = Logic.fresh(); $('#menu').hidden = true; tags(); chalk('골드 2,000으로 새로 시작해요');
};

// 작은 화면에서는 대화상자를 무대의 확대 비율에서 분리한다.
['#binderModal','#shopModal','#slabModal','#storyModal','#bigModal','#statsModal','#schoolModal'].forEach(s => mountPanel($(s)));
const home = document.createElement('section'); home.id = 'compactHome';
home.innerHTML = `<header><small>루미나 정령학교</small><h1>정령 카드 교실</h1><p id="compactWallet"></p></header>
  <nav aria-label="게임 메뉴" class="compact-nav">
  ${[['매점','#bShop'],['바인더','#o-binder'],['이야기','#bStory'],['학교 지도','#bSchool'],['강화실','#bForge'],['정령 대결','#bBattle'],['레이드','#bRaid'],['감정 우편','#o-mail'],['소리 설정','#bSound'],['성우 음성 테스트','#bVoiceTest']].map(([n, id]) => `<button type="button" data-open="${id}">${n}</button>`).join('')}
  </nav><h2>카드팩</h2><div id="compactPacks"></div>`;
document.body.appendChild(home);
function compactRefresh() {
  if (!compact()) return;
  $('#compactWallet').textContent = `골드 ${st.gold.toLocaleString()} · 정령 가루 ${st.dust.toLocaleString()}`;
  $('#compactPacks').innerHTML = SERIES.map((s, i) => `<article><img src="${s.img}" alt=""><div><b>${esc(s.name)}</b><p>팩 ${st.packs[i]}개 · 박스 ${st.boxes[i]}개</p><button data-pack="${i}" ${st.packs[i] ? '' : 'disabled'}>팩 뜯기</button> <button data-box="${i}" ${st.boxes[i] ? '' : 'disabled'}>박스 열기</button></div></article>`).join('');
}
home.addEventListener('click', e => {
  const nav = e.target.closest('[data-open]'), pack = e.target.closest('[data-pack]'), box = e.target.closest('[data-box]');
  if (nav) {
    if (phase !== 'idle') return;
    if (nav.dataset.open === '#o-mail') return compactMail();
    $(nav.dataset.open).click(); return;
  }
  if (phase !== 'idle') return;
  if (box) { const i = +box.dataset.box; if (st.boxes[i]) { st.boxes[i]--; st.packs[i] += PACK.boxPacks; tags(); compactRefresh(); } }
  if (pack) startCompactPack(+pack.dataset.pack);
});
function compactMail() {
  const d = compactDialog('감정 우편'), body = d.querySelector('.compact-content');
  if (!st.arrived.length) {
    body.innerHTML = `<p>${st.grading.length ? `감정 중 ${st.grading.length}장 · 가장 빠른 결과까지 팩 ${Math.min(...st.grading.map(g => g.left))}개` : '도착한 감정 결과가 없어요.'}</p>`;
    return;
  }
  const c = st.arrived.shift(); c.rank = Logic.rollRank(c); phase = 'mail'; tags();
  d.addEventListener('cancel', e => e.preventDefault());
  body.innerHTML = `<p>${esc(sp(c.sid).name)} · ${esc(c.rank)} 랭크</p><div class="compact-card-art">${face(c)}</div>
    <div class="compact-actions"><button data-keep>바인더에 보관</button><button data-sell>팔기 +${Logic.sellPrice(c).toLocaleString()}골드</button></div>`;
  body.onclick = e => {
    if (!e.target.closest('[data-keep],[data-sell]')) return;
    if (e.target.closest('[data-keep]')) Logic.addToBinder(st, c, c.rank);
    else { st.gold += Logic.sellPrice(c); st.stats.sold++; }
    phase = 'idle'; tags(); d.close();
  };
}
function startCompactPack(i) {
  if (!st.packs[i]) return;
  st.packs[i]--; phase = 'tear'; tags(); compactRefresh();
  const d = compactDialog(SERIES[i].name), body = d.querySelector('.compact-content');
  d.querySelector('[data-dismiss]').hidden = true;
  const prevent = e => e.preventDefault(); d.addEventListener('cancel', prevent);
  const t0 = performance.now(), reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  body.innerHTML = `<img class="compact-pack-art" src="${SERIES[i].img}" alt="">${reduced ? '<p>팩을 눌러 카드를 열어요.</p>' : '<p>움직이는 별이 가운데 금색 칸에 올 때 눌러요.</p><div class="tear-meter"><i></i></div>'}<button class="compact-primary" data-rip>팩 뜯기</button>`;
  body.querySelector('[data-rip]').onclick = () => {
    const ph = ((performance.now() - t0) / 1000) % 2, q = ph < 1 ? ph : 2 - ph, mint = !reduced && Math.abs(q - .5) < .09;
    const gift = window.Book ? Book.takeGift(st) : null, pack = Logic.openPack(mint, gift);
    st.stats.packs++; if (mint) st.stats.mint++;
    pack.forEach(c => { if (c.kind === 'char') { st.stats.chars++; st.stats.frames[c.frame]++; if (c.shiny) st.stats.shiny++; } else st.stats.junk++; });
    tickGrading(); phase = 'reveal'; tags(); let n = 0;
    function showCard() {
      if (n === pack.length) {
        phase = 'idle'; tags(); compactRefresh(); d.removeEventListener('cancel', prevent); d.querySelector('[data-dismiss]').hidden = false;
        body.innerHTML = '<p role="status">카드 정리가 끝났어요.</p><button class="compact-primary" data-done>완료</button>';
        body.querySelector('[data-done]').onclick = () => d.close(); return;
      }
      const c = pack[n], junk = c.kind === 'junk', cost = junk ? 0 : Logic.gradeCost(c);
      body.innerHTML = `<p>카드 ${n + 1} / ${pack.length}</p><div class="compact-card-art">${face(c)}</div>
        <div class="compact-actions">${junk ? '' : '<button data-act="binder">바인더</button>'}<button data-act="sell">팔기</button><button data-act="dust">분해</button>${junk ? '' : `<button data-act="grade" ${st.gold < cost ? 'disabled' : ''}>감정 ${cost}골드</button>`}</div>`;
      body.querySelector('.compact-actions').onclick = e => {
        const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
        if (b.dataset.act === 'binder') Logic.addToBinder(st, c, c.rank);
        if (b.dataset.act === 'sell') { st.gold += junk ? ECON.junkGold : Logic.sellPrice(c); if (junk) st.stats.trashed++; else st.stats.sold++; }
        if (b.dataset.act === 'dust') st.dust += junk ? ECON.junkDust : Logic.dustValue(c);
        if (b.dataset.act === 'grade') { st.gold -= cost; st.grading.push({ c, left: ECON.gradeWait }); }
        n++; tags(); Sfx.play('suck'); showCard();
      };
    }
    Sfx.play('rip'); showCard();
  };
}
addEventListener('resize', compactRefresh); compactRefresh();
tags();
idleChalk();
// 대결 화면(battle.js)이 쓰는 것들
// openEnhance: 강화할 카드가 없으면 false (이야기책 9편에서 씀)
window.UI = { mountPanel, face, BACK, sp, wait, esc, sparks, banner, floatText, flash, shake, rays, coins, STAR, chalk, tags, idleChalk, stage, drawBinder,
  openEnhance: (sid, f) => { if (phase !== 'idle' || !eCards().length) return false; openEnhance(sid, f); return true; },
  get st() { return st; }, get phase() { return phase; }, set phase(v) { phase = v; }, get K() { return K; }, save: () => Logic.save(st) };
}
