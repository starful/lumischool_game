/* 대결 규칙 (화면과 분리: 브라우저와 node 양쪽에서 돈다)
   기획서 "대결 규칙"을 따른다.
   - 5라운드, 먼저 3점이면 승리. 매 라운드 동시에 1장씩 내고 공개 → 능력 → 판정. 낸 카드는 버린다.
   - 계열이 다르면 상성(물 → 불 → 자연 → 물), 같으면 서열이 높은 쪽. 계열·서열이 같으면 무승부.
   - 손패 5장, 서열 합 30 이하, 같은 정령은 1장만.
   능력 수치 N은 data.js(능력 수치 시트)에서 가져온다. */
(function (root) {
  const GD = root.GD;
  const SP = id => GD.SPIRITS.find(s => s.id === id);
  const TYPES = ['물', '불', '자연'];
  const BEATS = { '물': '불', '불': '자연', '자연': '물' };   // 물이 불을, 불이 자연을, 자연이 물을 이긴다
  const COST_CAP = 30, ROUNDS = 5, WIN_PTS = 3;

  let uidSeq = 1;
  // 대결용 카드. kind: base(별 0~4) | shiny | awake
  function makeCard(sid, kind = 'base', star = 0, extra = {}) {
    const s = SP(sid);
    return { uid: 'c' + (uidSeq++), sid, kind, star, rank: s.rank, type: s.type, baseType: s.type, ...extra };
  }
  // 카드가 가진 능력: [{key:'pong:b', N}]
  function abilities(c) {
    const s = SP(c.sid), out = [];
    if (c.kind === 'base') out.push({ key: c.sid + ':b', N: s.ab[2][c.star], name: s.ab[0] });
    if (c.kind === 'shiny') out.push({ key: c.sid + ':s', N: s.sab[2], name: s.sab[0] });
    if (c.kind === 'awake') { out.push({ key: c.sid + ':b', N: s.awakeN[0], name: s.ab[0] }); out.push({ key: c.sid + ':s', N: s.awakeN[1], name: s.sab[0] }); }
    return out;
  }
  const has = (c, key) => abilities(c).find(a => a.key === key);
  const handCost = hand => hand.reduce((a, c) => a + c.rank, 0);
  function handOk(hand) {
    if (hand.length !== 5) return '5장을 골라야 해요';
    if (new Set(hand.map(c => c.sid)).size !== 5) return '같은 정령은 1장만';
    if (handCost(hand) > COST_CAP) return `서열 합 ${COST_CAP} 이하`;
    return '';
  }

  function newBattle(pHand, oHand) {
    return {
      round: 1, score: [0, 0], hands: [pHand.slice(), oHand.slice()], discard: [[], []],
      uses: {}, cheer: [0, 0], blocked: [0, 0], peekNext: [0, 0],
      known: [{}, {}],            // known[i][uid] = 'type' | 'full' : i가 상대 카드에 대해 아는 것
      history: [], over: false, winner: null,
    };
  }
  const clone = s => JSON.parse(JSON.stringify(s));
  const usesLeft = (st, side, key, N) => (st.uses[side + ':' + key] || 0) < N;
  const use = (st, side, key) => { st.uses[side + ':' + key] = (st.uses[side + ':' + key] || 0) + 1; };
  const active = (st, side) => st.blocked[side] < st.round;   // 상대 찌릿 장난에 막히지 않았나

  // 무작위로 모르는 카드 n장을 알아낸다
  function reveal(st, side, n, level, rnd = Math.random) {
    const opp = 1 - side, pool = st.hands[opp].filter(c => (st.known[side][c.uid] || '') !== 'full' && !(level === 'type' && st.known[side][c.uid]));
    const got = [];
    for (let i = 0; i < n && pool.length; i++) { const c = pool.splice(Math.floor(rnd() * pool.length), 1)[0]; if (st.known[side][c.uid] !== 'full') st.known[side][c.uid] = level; got.push(c.uid); }
    return got;
  }

  /* 대결 시작 효과: 휘리 반짝이(생방송), 오로라 반짝이(환영사). choose(side, card) → 바꿀 계열 */
  function startEffects(st, choose) {
    const ev = [];
    for (const side of [0, 1]) for (const c of st.hands[side]) {
      const a = has(c, 'hwiri:s'); if (a) { const got = reveal(st, side, a.N, 'type'); ev.push({ side, key: a.key, name: a.name, text: `상대 손패 ${got.length}장의 계열 공개`, uids: got }); }
    }
    for (const side of [0, 1]) for (const c of st.hands[side]) {
      const a = has(c, 'aurora:s'); if (!a) continue;
      const t = choose(side, c), pool = st.hands[side].slice(), picked = [];
      for (let i = 0; i < a.N && pool.length; i++) picked.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
      picked.forEach(x => { x.type = t; });
      ev.push({ side, key: a.key, name: a.name, text: `내 손패 ${picked.length}장을 ${t} 계열로`, uids: picked.map(x => x.uid), type: t });
    }
    return ev;
  }
  /* 라운드 시작 효과: 뭉게 기본(손패에 있으면 엿보기), 또롱 기본(지난 라운드에 졌으면 계열 보기) */
  function roundStart(st) {
    const ev = [];
    for (const side of [0, 1]) {
      if (st.peekNext[side]) { const got = reveal(st, side, st.peekNext[side], 'type'); ev.push({ side, key: 'torong:b', name: '눈물 반격', text: `상대 손패 ${got.length}장의 계열을 봄`, uids: got }); st.peekNext[side] = 0; }
      for (const c of st.hands[side]) { const a = has(c, 'mungge:b'); if (a) { const got = reveal(st, side, a.N, 'full'); if (got.length) ev.push({ side, key: a.key, name: a.name, text: `상대 손패 ${got.length}장 엿보기`, uids: got }); } }
    }
    return ev;
  }

  // 휘리 기본(바람 수다)을 쓸 수 있나
  const canWind = (st, side, c) => { const a = has(c, 'hwiri:b'); return a && active(st, side) && usesLeft(st, side, a.key, a.N) ? a : null; };

  /* 한 라운드 판정. pc/oc = 낸 카드, choice = {wind:[계열|null, 계열|null]} (휘리 바람 수다로 바꿀 계열)
     결과: {r: 1(플레이어 승) | 0 | -1, pts:[p,o], ev:[...], bloom:[bool,bool]} — 상태를 바꾼다 */
  function resolve(st, pc, oc, choice = {}) {
    const C = [pc, oc], ev = [], R = st.round;
    const act = [active(st, 0), active(st, 1)];
    // 낸 카드를 손패에서 빼고, 서로 공개되었으니 완전히 안다
    for (const s of [0, 1]) { st.hands[s] = st.hands[s].filter(c => c.uid !== C[s].uid); st.known[1 - s][C[s].uid] = 'full'; }
    for (const s of [0, 1]) if (!act[s] && abilities(C[s]).length) ev.push({ side: s, key: 'blocked', name: '능력 막힘', text: '찌릿 장난에 능력이 막혔어요' });
    // 1) 바람 수다: 공개 후 계열 바꾸기
    for (const s of [0, 1]) {
      const a = canWind(st, s, C[s]), t = choice.wind && choice.wind[s];
      if (a && t && t !== C[s].type) { use(st, s, a.key); C[s].type = t; ev.push({ side: s, key: a.key, name: a.name, text: `${t} 계열로 바꿈` }); }
    }
    const ab = s => act[s] ? abilities(C[s]) : [];
    const A = (s, k) => ab(s).find(a => a.key === k);
    const [p, o] = C;
    // 2) 기본 비교
    let ignore = [false, false], bonus = [0, 0];
    for (const s of [0, 1]) {
      const me = C[s], op = C[1 - s];
      const lb = A(s, 'luna:b'); if (lb && R === ROUNDS) { ignore[s] = true; bonus[s] += lb.N; ev.push({ side: s, key: lb.key, name: lb.name, text: `상성 무시 · 서열 +${lb.N}` }); }
      const ls = A(s, 'luna:s'); if (ls && op.rank >= 8) { ignore[s] = true; bonus[s] += ls.N; ev.push({ side: s, key: ls.key, name: ls.name, text: `상성 무시 · 서열 +${ls.N}` }); }
      const kb = A(s, 'kongbul:b'); if (kb && me.type === op.type) { bonus[s] += kb.N; ev.push({ side: s, key: kb.key, name: kb.name, text: `같은 계열 · 서열 +${kb.N}` }); }
    }
    let raw, byType = false;
    const rp = p.rank + bonus[0], ro = o.rank + bonus[1];
    if (ignore[0] || ignore[1] || p.type === o.type) raw = Math.sign(rp - ro);
    else { byType = true; raw = BEATS[p.type] === o.type ? 1 : -1; }
    // 3) 각자 결과를 바꾸는 능력 (내 관점의 결과 x를 받아 바꾼다)
    const mods = s => {
      const me = C[s], op = C[1 - s]; let x = s === 0 ? raw : -raw, why = null;
      const pb = A(s, 'pong:b'); if (pb && me.type === op.type && x <= 0 && Math.abs(me.rank - op.rank) <= pb.N) { x = 1; why = pb; }
      const sb = A(s, 'sola:b'); if (sb && byType && x < 0 && me.rank - op.rank >= sb.N) { x = 1; why = sb; }
      if (x < 0 && byType) {
        if (st.cheer[s] >= R && act[s]) { x = 0; why = { key: 'pong:s', name: '먼지 응원' }; }
        const nb = A(s, 'saesun:b'); if (x < 0 && nb && R <= nb.N) { x = 0; why = nb; }
        const ts = A(s, 'torong:s'); if (x < 0 && ts && st.score[s] < st.score[1 - s] && usesLeft(st, s, ts.key, ts.N)) { x = 0; why = ts; use(st, s, ts.key); }
      }
      const ms = A(s, 'mungge:s'); if (x < 0 && ms && usesLeft(st, s, ms.key, ms.N)) { x = 0; why = ms; use(st, s, ms.key); }
      const js = A(s, 'jjirit:s'); if (x === 0 && js && usesLeft(st, s, js.key, js.N)) { x = 1; why = js; use(st, s, js.key); }
      return { x, why };
    };
    const mp = mods(0), mo = mods(1);
    let r;
    const upP = mp.x > raw, upO = mo.x > -raw;
    if (upP && upO) r = 0;
    else if (upP) r = mp.x; else if (upO) r = -mo.x; else r = raw;
    const tell = { '1': '승리로 바꿈', '0': '무승부로 바꿈' };
    if (upP && mp.why) ev.push({ side: 0, key: mp.why.key, name: mp.why.name, text: tell[mp.x] });
    if (upO && mo.why) ev.push({ side: 1, key: mo.why.key, name: mo.why.name, text: tell[mo.x] });
    // 4) 승점
    const pts = [0, 0];
    if (r !== 0) {
      const w = r === 1 ? 0 : 1, l = 1 - w;
      pts[w] = 1;
      const aw = A(w, 'aurora:b'); if (aw) { pts[w] = 2; ev.push({ side: w, key: aw.key, name: aw.name, text: '이겨서 승점 2' }); }
      const al = A(l, 'aurora:b'); if (al) { pts[w] = Math.max(pts[w], al.N); ev.push({ side: l, key: al.key, name: al.name, text: `져서 상대가 승점 ${al.N}` }); }
      const ks = A(w, 'kongbul:s'); if (ks && C[l].type === '자연' && usesLeft(st, w, ks.key, ks.N)) { pts[w] += 1; use(st, w, ks.key); ev.push({ side: w, key: ks.key, name: ks.name, text: '자연을 이겨 승점 +1' }); }
      const ss = A(w, 'sola:s'); if (ss && R >= 4 && usesLeft(st, w, ss.key, ss.N)) { pts[w] += 1; use(st, w, ss.key); ev.push({ side: w, key: ss.key, name: ss.name, text: '막판 승리 승점 +1' }); }
      // 5) 다음 라운드에 남는 효과
      const ps = A(w, 'pong:s'); if (ps) { st.cheer[w] = R + ps.N; ev.push({ side: w, key: ps.key, name: ps.name, text: `다음 ${ps.N}라운드 상성 보험` }); }
      const jb = A(w, 'jjirit:b'); if (jb) { st.blocked[l] = R + jb.N; ev.push({ side: w, key: jb.key, name: jb.name, text: `상대 능력 ${jb.N}라운드 막기` }); }
      const tb = A(l, 'torong:b'); if (tb) { st.peekNext[l] = tb.N; }
    }
    st.score[0] += pts[0]; st.score[1] += pts[1];
    st.discard[0].push(p); st.discard[1].push(o);
    // 만개: 이기면 버린 카드 1장을 손패로
    const bloom = [false, false];
    if (r !== 0) { const w = r === 1 ? 0 : 1, bs = A(w, 'saesun:s'); if (bs && usesLeft(st, w, bs.key, bs.N)) { use(st, w, bs.key); bloom[w] = true; ev.push({ side: w, key: bs.key, name: bs.name, text: '버린 카드 1장을 되돌림' }); } }
    st.history.push({ round: R, p: { sid: p.sid, rank: p.rank, type: p.type }, o: { sid: o.sid, rank: o.rank, type: o.type }, r, pts });
    st.round++;
    if (st.score[0] >= WIN_PTS || st.score[1] >= WIN_PTS || st.round > ROUNDS || (!st.hands[0].length || !st.hands[1].length)) {
      st.over = true; st.winner = st.score[0] > st.score[1] ? 0 : st.score[1] > st.score[0] ? 1 : null;
    }
    return { r, pts, ev, bloom, byType, raw };
  }
  function bloomBack(st, side, uid) {
    const i = st.discard[side].findIndex(c => c.uid === uid); if (i < 0) return null;
    const [c] = st.discard[side].splice(i, 1); c.type = c.baseType; st.hands[side].push(c); return c;
  }
  // 만개로 되돌리면 대결이 끝났다는 판정이 바뀔 수 있다 (손패가 생김)
  function recheck(st) { if (st.over && st.round <= ROUNDS && st.score[0] < WIN_PTS && st.score[1] < WIN_PTS && st.hands[0].length && st.hands[1].length) { st.over = false; st.winner = null; } }

  /* ---------- 컴퓨터 ---------- */
  // 휘리로 바꿀 계열: 상대 카드를 이기는 계열
  function bestWind(me, op) { const t = TYPES.find(x => BEATS[x] === op.type); return t && t !== me.type ? t : null; }
  // 오로라 환영사로 바꿀 계열: 손패에서 가장 많은 계열 (같은 계열 서열 싸움을 노림)
  function bestWelcome(hand) { const n = {}; hand.forEach(c => n[c.type] = (n[c.type] || 0) + 1); return TYPES.slice().sort((a, b) => (n[b] || 0) - (n[a] || 0))[0]; }
  // 내 카드 mine을 상대 카드 theirs에 냈을 때의 값 (내 승점 - 상대 승점)
  function value(st, side, mine, theirs) {
    const s2 = clone(st); const me = s2.hands[side].find(c => c.uid === mine.uid) || clone(mine), op = clone(theirs);
    if (!s2.hands[1 - side].find(c => c.uid === op.uid)) s2.hands[1 - side].push(op);
    const wind = [null, null]; wind[side] = canWind(s2, side, me) ? bestWind(me, op) : null; wind[1 - side] = canWind(s2, 1 - side, op) ? bestWind(op, me) : null;
    const pc = side === 0 ? me : op, oc = side === 0 ? op : me;
    const res = resolve(s2, pc, oc, { wind });
    return res.pts[side] - res.pts[1 - side];
  }
  // 상대가 낼 수 있는 카드 추정: 아는 카드는 그대로, 모르는 카드는 보이지 않는 정령 중에서 고르게
  function guessPool(st, side, cheat) {
    const opp = 1 - side, hand = st.hands[opp];
    if (cheat) return hand.map(c => ({ c, w: 1 }));
    const seen = new Set([...st.discard[opp], ...hand.filter(c => st.known[side][c.uid] === 'full')].map(c => c.sid));
    const out = [];
    hand.forEach(c => {
      const k = st.known[side][c.uid];
      if (k === 'full') out.push({ c, w: 1 });
      else {
        const cand = GD.SPIRITS.filter(s => !seen.has(s.id) && (k !== 'type' || s.type === c.type));
        const list = cand.length ? cand : GD.SPIRITS;
        list.forEach(s => out.push({ c: makeCard(s.id, 'base', 1, { uid: 'g' + s.id + c.uid, type: k === 'type' ? c.type : s.type }), w: 1 / list.length }));
      }
    });
    return out;
  }
  /* 난이도 5단계. random: 아무 카드나 냄, slip: 가끔 아무 카드나 내는 비율, noise: 판단 흔들림, peek: 내 손패와 습관을 봄
     deck: 고정 덱, min·max: 덱 서열 합 범위, stars: 기본 카드의 별, special: 앞자리 특별 카드 */
  const LEVELS = {
    easy:   { random: true, deck: ['pong', 'torong', 'saesun', 'kongbul', 'mungge'], stars: [0] },
    normal: { slip: .5, noise: .25, min: 17, max: 20, stars: [0, 1] },
    hard:   { noise: .25, min: 22, stars: [1, 2] },
    expert: { noise: .08, min: 28, stars: [3], special: ['shiny', 'shiny'] },
    legend: { noise: .08, min: 28, stars: [3], special: ['awake', 'shiny'], peek: true },
  };
  // level: LEVELS의 이름. habit: 플레이어가 라운드별로 낸 서열 평균 (peek인 상대만)
  function aiPick(st, side, level, habit) {
    const hand = st.hands[side], L = LEVELS[level];
    if (L.random || hand.length === 1 || (L.slip && Math.random() < L.slip)) return hand[Math.floor(Math.random() * hand.length)];
    const pool = guessPool(st, side, !!L.peek);
    if (L.peek && habit && habit[st.round]) {   // 이 라운드에 플레이어가 자주 내는 서열 근처에 무게
      const h = habit[st.round]; pool.forEach(x => { x.w *= 1 + 1.5 * Math.exp(-Math.abs(x.c.rank - h) / 2); });
    }
    const W = pool.reduce((a, x) => a + x.w, 0) || 1;
    const need = 3 - st.score[side], left = 6 - st.round;
    let best = null, bv = -1e9;
    for (const c of hand) {
      let v = 0; for (const x of pool) v += value(st, side, c, x.c) * x.w / W;
      v -= c.rank * (need < left ? .03 : 0);           // 여유가 있으면 큰 카드는 아낀다
      v += (Math.random() - .5) * L.noise;
      if (v > bv) { bv = v; best = c; }
    }
    return best;
  }
  function aiBloom(st, side) { return st.discard[side].slice().sort((a, b) => b.rank - a.rank)[0]; }

  /* ---------- 컴퓨터 덱 ---------- */
  function combos(ids, k, cap) {
    const out = [], rec = (i, pick, sum) => { if (pick.length === k) { out.push(pick.slice()); return; } for (let j = i; j < ids.length; j++) { const r = SP(ids[j]).rank; if (sum + r > cap) continue; pick.push(ids[j]); rec(j + 1, pick, sum + r); pick.pop(); } };
    rec(0, [], 0); return out;
  }
  function aiHand(level) {
    const L = LEVELS[level], ids = GD.SPIRITS.map(s => s.id);
    if (L.deck) return L.deck.map(id => makeCard(id, 'base', L.stars[0]));
    const all = combos(ids, 5, COST_CAP).filter(c => { const sum = c.reduce((a, id) => a + SP(id).rank, 0); return sum >= L.min && sum <= (L.max || COST_CAP); });
    const pick = all[Math.floor(Math.random() * all.length)];
    return pick.map((id, i) => L.special && L.special[i] ? makeCard(id, L.special[i]) : makeCard(id, 'base', L.stars[Math.floor(Math.random() * L.stars.length)]));
  }

  root.Battle = { LEVELS, TYPES, BEATS, COST_CAP, ROUNDS, WIN_PTS, makeCard, abilities, handCost, handOk, newBattle, startEffects, roundStart, canWind, resolve, bloomBack, recheck, aiPick, aiBloom, aiHand, bestWind, bestWelcome, clone };
})(typeof window !== 'undefined' ? window : globalThis);
