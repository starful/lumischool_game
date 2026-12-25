/* 게임 규칙과 상태. 화면(ui.js)과 분리해 두어 Electron이나 다른 화면에서도 그대로 쓸 수 있다. */
window.Logic = (() => {
  const { SPIRITS, ITEMS, PACK, ECON, SCHOOL, WAGER } = GD;
  const pick = weights => { let r = Math.random(), i = 0; for (; i < weights.length - 1; i++) { if (r < weights[i]) return i; r -= weights[i]; } return i; };
  const spiritRates = SPIRITS.map(s => s.rate);

  function makeChar(frame) {
    const s = SPIRITS[pick(spiritRates)];
    return { kind:'char', sid:s.id, frame, shiny: Math.random() < PACK.shiny };
  }
  const makeJunk = () => ({ kind:'junk', iid: Math.floor(Math.random() * ITEMS.length) });

  // 팩 구성 시트의 규칙: 1~4번째는 자리별 확률, 5번째는 대박 자리, 1~4번째가 모두 꽝이면 5번째 캐릭터 확정
  // gift: 정령 id를 주면 그 정령의 일반 카드를 꼭 넣는다 (이야기 2편 보상). 꽝 자리 하나를 바꾸고, 꽝이 없으면 첫 자리를 바꾼다
  function openPack(mint, gift) {
    const cards = PACK.slotChance.map(c => Math.random() < c ? makeChar(pick(PACK.frameRate)) : makeJunk());
    if (gift && !cards.some(c => c.kind === 'char' && c.sid === gift)) { const k = cards.findIndex(c => c.kind === 'junk'); cards[k < 0 ? 0 : k] = { kind:'char', sid:gift, frame:0, shiny:false, gift:true }; }
    const allJunk = cards.every(c => c.kind === 'junk');
    const table = allJunk ? PACK.pity : PACK.jackpot;
    const r = Math.random(); let acc = 0, fifth = makeJunk();
    for (let f = 0; f < 4; f++) { acc += table[f]; if (r < acc) { fifth = makeChar(f); break; } }
    cards.push(fifth);
    cards.forEach((c, i) => { c.mint = mint; c.slot = i; c.uid = Math.random().toString(36).slice(2); });
    return cards;
  }

  const sellPrice = c => ECON.sell[c.frame] * (c.shiny ? ECON.shinyMult : 1) * (c.rank ? ECON.rankMult[ECON.ranks.indexOf(c.rank)] : c.mint ? 1 + ECON.mintBonus : 1);
  const dustValue = c => ECON.dust[c.frame] * (c.shiny ? ECON.shinyDust : 1);
  const gradeCost = c => ECON.sell[c.frame] * ECON.gradeCost;
  const rollRank = c => ECON.ranks[pick(ECON.gradeOdds[c.mint ? '최상' : '보통'])];

  // 학교 기록: at 지금 장소, open 열린 장소, news 아직 지도에서 못 본 새 장소, visits 장소별 방문 수, found 장소별로 받은 보상 수(rewards 순서)
  const freshSchool = () => ({ at: SCHOOL.places[0].id, open: SCHOOL.places.filter(p => !p.need).map(p => p.id), news: [], visits: {}, found: {} });
  const KEY = 'lumina-gacha-v1';
  const fresh = () => ({ v: 2, gold: ECON.startGold, dust: 0, pieces: 0, packs: [1, 1, 1], boxes: [0, 0, 0], arrived: [],
    binder: {}, lost: {}, grading: [], ranked: [], cheer: {}, school: freshSchool(),
    stats: { packs:0, chars:0, junk:0, frames:[0,0,0,0], shiny:0, mint:0, sold:0, trashed:0 } });
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && s.stats) {
        if (s.v !== 2) { // 예전 저장을 새 바인더 칸으로 옮긴다
          s.v = 2; s.packs = [s.freePacks || 0, 0, 0]; s.boxes = [0, 0, 0];
          for (const id in s.binder) { const o = s.binder[id]; s.binder[id] = { f: [0, 0, 0, 0], shiny: o.shiny || 0, awake: 0, ranks: o.ranks || [] }; if (o.base) s.binder[id].f[Math.max(o.best, 0)] = o.base; }
        }
        if (s.pieces) { s.dust += s.pieces * ECON.junkDust; s.pieces = 0; }   // 추억 조각은 정령 가루로 합쳤다
        s.arrived = s.arrived || []; s.cheer = s.cheer || {};
        for (const id in s.binder) { const b = s.binder[id]; while (b.f.length < 5) b.f.push(0); b.rc = b.rc || []; }
        checkWager(s); syncPlaces(s);
        return s;
      }
    } catch (e) {}
    return fresh();
  }
  function save(st) { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} }

  // 바인더 칸: 정령마다 일반·희귀·영웅·전설·반짝이·각성 6칸 (정령 10명 × 6 = 60칸)
  const binderOf = (st, sid) => st.binder[sid] || (st.binder[sid] = { f: [0, 0, 0, 0, 0], shiny: 0, awake: 0, ranks: [], rc: [] });
  function addToBinder(st, c, rank) {
    const b = binderOf(st, c.sid);
    if (rank) { b.ranks.push(rank); b.rc.push({ frame: c.frame, shiny: !!c.shiny, rank }); }   // 감정 카드는 케이스째 따로 보관
    else if (c.shiny) b.shiny++; else b.f[c.frame]++;
  }
  // 바인더 칸 6개: 일반·희귀·영웅·전설(★3이나 ★4)·반짝이·각성
  const slotsOf = b => { if (!b) return 0; const rc = b.rc || [], fr = i => b.f[i] + (i === 3 ? b.f[4] || 0 : 0) + rc.filter(r => !r.shiny && (r.frame === i || i === 3 && r.frame === 4)).length;
    return [fr(0) || upFilled(b, 0), fr(1) || upFilled(b, 1), fr(2) || upFilled(b, 2), fr(3) || upFilled(b, 3), b.shiny + rc.filter(r => r.shiny).length, b.awake].filter(n => n).length; };
  // 강화로 채운 칸: 더 높은 별의 기본 카드나 각성 카드가 있으면 아래 테두리 칸도 모은 것으로 친다 (2026-12-17 결정)
  const upFilled = (b, i) => !!b && (b.f.slice(i + 1).some(n => n > 0) || b.awake > 0);

  /* 강화: 별(★0~★4) 카드 1장을 한 단계 올린다. 재료는 같은 정령의 남는 카드(칸마다 1장은 남김) */
  const spareOf = (b, from) => b.f.reduce((a, n, i) => a + Math.max(0, n - (i === from ? 2 : 1)), 0);
  // 이번 강화에 쓰일 재료 카드의 테두리 목록 (남는 카드, 낮은 테두리부터)
  function materialsFor(b, from, n) {
    const out = [];
    for (let i = 0; i < 5 && out.length < n; i++) { const can = Math.max(0, b.f[i] - (i === from ? 2 : 1)); for (let k = 0; k < can && out.length < n; k++) out.push(i); }
    return out;
  }
  function enhanceInfo(st, sid, from, boost = 0) {
    const b = binderOf(st, sid), step = ECON.enhance[from], key = sid + '-' + from;
    const spare = Math.max(0, spareOf(b, from)), awaken = from === 4;
    const useCards = Math.min(spare, step.cards), lack = step.cards - useCards;
    const sub = 0;   // 재료 카드는 가루로 대신할 수 없다 (가루는 확률 올리기에만)
    const dust = boost * ECON.dustBoost.cost[from];
    const cheer = st.cheer[key] || 0, chance = Math.min(1, step.p + cheer + boost * ECON.dustBoost.add);
    const why = !b.f[from] ? '이 별의 카드가 없어요' : lack ? '재료 카드가 모자라요' : st.gold < step.gold ? '골드가 모자라요' : sub + dust > st.dust ? '정령 가루가 모자라요' : '';
    return { step, spare, useCards, lack, sub, dust, cheer, chance, key, ok: !why, why, awaken, mats: materialsFor(b, from, useCards) };
  }
  function enhance(st, sid, from, boost = 0) {
    const b = binderOf(st, sid), info = enhanceInfo(st, sid, from, boost);
    if (!info.ok) return null;
    info.mats.forEach(i => b.f[i]--);
    st.gold -= info.step.gold; st.dust -= info.dust + info.sub;
    const ok = Math.random() < info.chance, great = ok && Math.random() < ECON.great;
    if (ok) { b.f[from]--; if (from < 4) b.f[from + 1]++; else b.awake++; delete st.cheer[info.key]; if (great) st.gold += Math.round(info.step.gold * ECON.greatRefund); }
    else st.cheer[info.key] = Math.round((info.cheer + ECON.cheer) * 100) / 100;
    return { ok, great, info };
  }
  // 바인더 6칸이 채워졌는지 (일반·희귀·영웅·전설·반짝이·각성). 강화로 채운 칸도 채운 것으로 친다
  const slotFlags = b => { if (!b) return [false, false, false, false, false, false]; const rc = b.rc || [], fr = i => b.f[i] + (i === 3 ? b.f[4] || 0 : 0) + rc.filter(r => !r.shiny && (r.frame === i || i === 3 && r.frame === 4)).length;
    return [0, 1, 2, 3].map(i => !!(fr(i) || upFilled(b, i))).concat([!!(b.shiny + rc.filter(r => r.shiny).length), !!b.awake]); };
  const collected = st => Object.values(st.binder).reduce((a, b) => a + slotsOf(b), 0);

  /* 학교 지도: 바인더에서 채운 칸 수로 장소를 연다. 한 번 열린 장소는 카드가 줄어도 닫지 않는다 */
  function schoolOf(st) {   // 학교 기록이 없는 예전 저장과 잘못된 값을 바로잡는다
    const d = freshSchool(), s = st.school && typeof st.school === 'object' ? st.school : (st.school = d);
    const int = (v, lo, hi, or) => Number.isInteger(v) && v >= lo && v <= hi ? v : or, ids = v => Array.isArray(v) ? [...new Set(v.filter(x => typeof x === 'string'))] : [];
    s.open = ids([...d.open, ...ids(s.open)]); s.news = ids(s.news).filter(id => s.open.includes(id));
    s.at = s.open.includes(s.at) ? s.at : d.at;
    if (!s.visits || typeof s.visits !== 'object' || Array.isArray(s.visits)) s.visits = {};
    if (!s.found || typeof s.found !== 'object' || Array.isArray(s.found)) s.found = {};
    for (const p of SCHOOL.places) s.found[p.id] = int(s.found[p.id], 0, SCHOOL.rewards.length, 0);
    if (s.hide === true) s.found.classroom = Math.max(1, s.found.classroom);   // 시험판 숨바꼭질에서 골드를 이미 받은 저장
    for (const k of ['day', 'ap', 'on', 'hide']) delete s[k];   // 없앤 등하교·행동력 기록
    return s;
  }
  function syncPlaces(st) {   // 이번에 새로 열린 장소 id를 돌려준다
    const s = schoolOf(st), n = collected(st), add = SCHOOL.places.filter(p => n >= p.need && !s.open.includes(p.id)).map(p => p.id);
    s.open.push(...add); s.news.push(...add); return add;
  }
  function schoolInfo(st) {
    const s = schoolOf(st), count = collected(st);
    const places = SCHOOL.places.map(p => ({ ...p, open: s.open.includes(p.id), here: s.at === p.id, found: s.found[p.id], done: s.found[p.id] >= SCHOOL.rewards.length, left: Math.max(0, p.need - count) }));
    return { ...s, count, places, next: places.filter(p => !p.open).sort((a, b) => a.need - b.need)[0] || null };
  }
  function visitPlace(st, id) {   // '' = 이동함, 그 밖에는 못 간 까닭
    const s = schoolOf(st);
    if (!s.open.includes(id)) return 'locked'; if (s.at === id) return 'here';
    s.at = id; s.visits[id] = (Number.isInteger(s.visits[id]) ? s.visits[id] : 0) + 1; return '';
  }
  function finishPlace(st, id) {   // 숨바꼭질이나 조사를 끝냈다. 아직 받지 않은 보상을 한꺼번에 주고 { text, reward }를 돌려준다. 받을 것이 없으면 null
    const s = schoolOf(st), p = SCHOOL.places.find(x => x.id === id);
    if (!p || !s.open.includes(id) || s.found[id] >= SCHOOL.rewards.length) return null;
    const reward = Object.assign({}, ...SCHOOL.rewards.slice(s.found[id])); s.found[id] = SCHOOL.rewards.length;
    st.gold += reward.gold || 0; st.dust += reward.dust || 0; st.packs[p.pack] += reward.pack || 0;
    return { text: p.find, reward };
  }

  /* 카드 쟁탈전: 걸 카드는 시작할 때 바인더에서 빼서 st.wager에 맡긴다. 정산하면 st.wager를 지우므로 두 번 정산되지 않는다.
     st.wager = { level, frame, sid 건 정령, want 받고 싶은 정령, stage, battle, play } (stage·battle·play는 battle.js가 이어 하기에 쓴다) */
  function wagerInfo(st, level) {   // stakes: 걸 수 있는 정령. 반짝이·각성·감정 카드는 빼고, 같은 별의 마지막 한 장은 남긴다
    const frame = WAGER[level];
    return { frame, stakes: SPIRITS.filter(s => st.binder[s.id] && st.binder[s.id].f[frame] >= 2).map(s => s.id) };
  }
  function startWager(st, level, sid, want, battle) {
    const info = wagerInfo(st, level);
    if (st.wager || !info.stakes.includes(sid) || sid === want || !SPIRITS.some(s => s.id === want)) return false;
    st.binder[sid].f[info.frame]--;
    st.wager = { level, frame: info.frame, sid, want, stage: 'start', battle, play: null };
    return true;
  }
  function settleWager(st, winner) {   // winner: 0 내가 이김, 1 짐·기권, null 무승부. 정산할 것이 없으면 null
    const w = st.wager; if (!w) return null;
    delete st.wager;
    const got = winner === 0 ? w.want : winner === null ? w.sid : null;
    if (got) binderOf(st, got).f[w.frame]++;
    return { frame: w.frame, sid: w.sid, got, result: winner === 0 ? 'win' : winner === null ? 'draw' : 'lose' };
  }
  function checkWager(st) {   // 맡긴 카드는 알지만 대결 기록이 깨졌으면 카드를 돌려준다
    const w = st.wager; if (!w) return;
    const known = id => SPIRITS.some(s => s.id === id), b = w.battle, cards = h => Array.isArray(h) && h.every(c => c && known(c.sid) && typeof c.uid === 'string');
    if (!(w.level in WAGER) || w.frame !== WAGER[w.level] || !known(w.sid)) { delete st.wager; return; }
    if (!known(w.want) || !['start', 'begin', 'pick', 'play'].includes(w.stage) || !b || ![b.hands, b.discard].every(x => Array.isArray(x) && x.length === 2 && x.every(cards)) || !Array.isArray(b.history) || !Array.isArray(b.known)
      || w.stage === 'play' && !(Array.isArray(w.play) && [0, 1].every(i => b.hands[i].some(c => c.uid === w.play[i])))) settleWager(st, null);
  }
  return { wagerInfo, startWager, settleWager, finishPlace, schoolOf, syncPlaces, schoolInfo, visitPlace, binderOf, enhanceInfo, enhance, openPack, sellPrice, dustValue, gradeCost, rollRank, load, save, fresh, addToBinder, slotsOf, slotFlags, upFilled, collected };
})();
