// Node.js 내장 모듈만 사용하는 오프라인 검사. 실제 저장 데이터는 읽거나 쓰지 않는다.
const fs = require('fs'), path = require('path'), vm = require('vm');
const assert = require('assert');
const root = path.resolve(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const exists = f => {
  let dir = root;
  for (const part of f.split('/').filter(Boolean)) {
    assert(fs.readdirSync(dir).includes(part), '파일 없음 또는 대소문자 불일치 ' + f);
    dir = path.join(dir, part);
  }
};
// 정적 HTML 경로는 저장소 하위 경로와 로컬 파일 양쪽에서 확인한다.
for (const f of ['index.html','raids/index.html','raids/eraser-boss.html','raids/fog-bird.html','raids/dust-cloud.html','hide-and-seek/index.html']) {
  const markup = read(f).replace(/(<script\b[^>]*>)[\s\S]*?<\/script>/gi, '$1');
  for (const m of markup.matchAll(/\b(?:src|href)=["']([^"']+)["']/gi)) {
    const ref = m[1];
    if (/^(?:https?:|data:|#|mailto:)/i.test(ref)) continue;
    const url = new URL(ref, 'https://example.test/lumischool_game/' + f);
    assert(url.pathname.startsWith('/lumischool_game/'), '저장소 밖 경로 ' + ref);
    exists(decodeURIComponent(url.pathname.slice('/lumischool_game/'.length)));
  }
}
assert(read('index.html').includes('id="bRaid"'), '레이드 메뉴 없음');
for (const id of ['pong','hwiri','mungge','kongbul']) {
  exists('raids/sprites/' + id + '.png');
  exists('img/spirits/' + id + '.png');
  exists('img/spirits/' + id + '_awake.png');
}
const js = fs.readdirSync(path.join(root, 'js')).filter(f => f.endsWith('.js'));
for (const f of js) new vm.Script(read('js/' + f), { filename:f });
for (const f of ['raids/eraser-boss.html','raids/fog-bird.html','raids/dust-cloud.html','hide-and-seek/index.html']) {
  const html = read(f);
  for (const m of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g))
    new vm.Script(m[1], { filename:f });
}
const memory = new Map();
const ctx = { console, Math, localStorage: {
  getItem:k => memory.get(k) || null, setItem:(k,v) => memory.set(k,v)
}};
ctx.window = ctx; vm.createContext(ctx);
for (const f of ['data.js','logic.js','battle-core.js','story.js','story-locales.js'])
  vm.runInContext(read('js/' + f), ctx, { filename:f });
const assets = new Set();
function walk(x) {
  if (typeof x === 'string' && /^(img|audio|video)\/.*\.(png|jpg|mp3|mp4)$/.test(x)) assets.add(x);
  else if (x && typeof x === 'object') Object.values(x).forEach(walk);
}
walk(ctx.GD); assets.forEach(exists);
for (const f of ['video/school_teaser.mp4','video/pong_intro.mp4',
  ...['desk','school','story','battle','raid','theme_pong'].map(x => 'audio/bgm/' + x + '.mp3'),
  ...['pong','hwiri','mungge'].flatMap(x => ['idle','attack','skill'].map(p => 'raids/sprites/' + x + '-battle-' + p + '.png')),
  'raids/sprites/forest-battle-scene.png']) exists(f);
// Check the localized media and the paragraph boundaries used by the reader.
const films = new Set(['video/school_teaser.mp4']);
for (const [id, chapters] of Object.entries(ctx.STORY.books)) {
  for (const lang of ['en','ja','zh-CN']) {
    const translated = ctx.LuminaStories[lang][id];
    assert.equal(translated.length, chapters.length, lang + '/' + id);
    chapters.forEach((ch, i) => {
      assert.equal(translated[i].p.length, ch.p.length, lang + '/' + id + '/' + (i+1));
      if (ch.video) films.add(ch.video);
    });
  }
}
const voices = new Set(Array.from(read('js/voice.js').matchAll(/"([^"]+?\.wav)"/g), m => m[1]));
assert(voices.size > 0, '음성 경로 없음');
for (const prefix of ['', 'en/', 'ja/', 'zh-CN/']) {
  for (const f of voices) exists('audio/voices/' + prefix + f);
  for (const f of films) exists(f.replace('video/', 'video/' + prefix));
}
console.log('언어별 경로 확인 · 음성 ' + voices.size + '개, 영상 ' + films.size + '개');
const fresh = ctx.Logic.fresh();
const pack = ctx.Logic.openPack(false, 'pong');
assert.equal(pack.length, 5); assert(pack.some(c => c.sid === 'pong'));
ctx.Logic.save(fresh); assert.equal(ctx.Logic.load().gold, fresh.gold); assert(ctx.Battle);
// 카드 대결 5단계: 단계마다 규칙에 맞는 덱을 내고 끝까지 진행되는지
{
  const B = ctx.Battle, ui = read('js/battle.js');
  assert.equal(Object.keys(B.LEVELS).join(), 'easy,normal,hard,expert,legend');
  for (const id of ['jjirit', 'sola', 'aurora']) exists('hide-and-seek/' + id + '_f.webp');
  for (const lv of Object.keys(B.LEVELS)) {
    assert(new RegExp('^  ' + lv + ':\\s+\\{ lv:', 'm').test(ui), lv + ' 상대 정보 없음');
    for (let k = 0; k < 20; k++) {
      const st = B.newBattle(B.aiHand('hard'), B.aiHand(lv));
      assert.equal(B.handOk(st.hands[1]), B.handOk(st.hands[0]), lv + ' 덱 규칙');
      let n = 0;
      while (!st.over && n++ < 9) { B.roundStart(st); B.resolve(st, B.aiPick(st, 0, 'hard'), B.aiPick(st, 1, lv, { 1: 5 }), { wind: [null, null] }); }
      assert(st.over, lv + ' 대결이 끝나지 않음');
    }
  }
}
// 카드 쟁탈전: 거는 조건, 승·패·무 정산, 중복 방지, 재접속, 깨진 기록 복구
{
  const L = ctx.Logic, B = ctx.Battle, W = ctx.GD.WAGER, ids = ctx.GD.SPIRITS.map(s => s.id), reload = s => { L.save(s); return L.load(); };
  assert.deepEqual(Object.keys(W), Object.keys(B.LEVELS)); assert.deepEqual(Object.values(W), [0, 1, 2, 3, 4]);
  const cards = s => ids.map(id => (s.binder[id] ? s.binder[id].f : [0, 0, 0, 0, 0]).join()).join('|'), battle = lv => B.newBattle(B.aiHand('hard'), B.aiHand(lv));
  for (const [lv, f] of Object.entries(W)) {
    const make = n => { const s = L.fresh(), b = L.binderOf(s, 'pong'); b.f[f] = n; b.shiny = 3; b.awake = 3; b.rc = [{ frame: f, shiny: false, rank: 'A' }]; return s; };
    for (const n of [0, 1]) { const s = make(n), was = cards(s); assert(!L.startWager(s, lv, 'pong', 'hwiri', battle(lv))); assert(!s.wager); assert.equal(cards(s), was, '마지막 한 장 보호'); }
    for (const [winner, pong, hwiri] of [[0, 1, 1], [1, 1, 0], [null, 2, 0]]) {
      let s = make(2); const slots = L.collected(s), bad = make(2);
      assert(!L.startWager(bad, lv, 'pong', 'pong', battle(lv)) && !L.startWager(bad, lv, 'pong', 'none', battle(lv)) && !L.startWager(bad, lv, 'hwiri', 'pong', battle(lv)));
      assert(L.startWager(s, lv, 'pong', 'hwiri', battle(lv))); assert.equal(s.binder.pong.f[f], 1); assert.equal(L.collected(s), slots, '걸면 바인더 칸이 줄어듦');
      assert(!L.startWager(s, lv, 'pong', 'hwiri', battle(lv)), '두 판을 동시에 걸 수 있음');
      s = reload(s); assert.equal(s.wager.sid, 'pong'); assert.equal(s.wager.battle.hands[0].length, 5); assert.equal(s.binder.pong.f[f], 1);
      assert(L.settleWager(s, winner)); assert.equal(L.settleWager(s, winner), null); s = reload(s); assert.equal(L.settleWager(s, winner), null);
      assert.equal(s.binder.pong.f[f], pong); assert.equal(s.binder.hwiri ? s.binder.hwiri.f[f] : 0, hwiri); assert.equal(s.binder.pong.shiny, 3); assert.equal(s.binder.pong.awake, 3); assert.equal(s.binder.pong.rc.length, 1);
    }
    for (const hurt of [w => { w.battle = null; }, w => { w.stage = 'x'; }, w => { w.stage = 'play'; w.play = ['no', 'no']; }, w => { w.battle.hands[1] = [{ sid: 'none' }]; }]) {
      let s = make(2); L.startWager(s, lv, 'pong', 'hwiri', battle(lv)); hurt(s.wager); s = reload(s); assert(!s.wager); assert.equal(s.binder.pong.f[f], 2, '깨진 쟁탈전의 카드를 돌려주지 않음');
    }
  }
}
// 학교 지도: 수집률 개방, 카드 감소·재접속 뒤 유지, 행동력, 예전 저장 호환
{
  const L = ctx.Logic, S = ctx.GD.SCHOOL, list = x => JSON.parse(JSON.stringify(x));
  const reload = s => { L.save(s); return L.load(); };
  const fill = (s, n) => { s.binder = {}; for (const { id } of ctx.GD.SPIRITS) for (let f = 0; f < 4 && L.collected(s) < n; f++) L.addToBinder(s, { sid:id, frame:f }); assert.equal(L.collected(s), n); };
  assert.equal(new Set(S.places.map(p => p.id)).size, S.places.length);
  const free = S.places.filter(p => !p.need).map(p => p.id); assert(free.length, '처음부터 열린 장소 없음');
  let s = L.fresh(); assert.deepEqual(list(L.schoolInfo(s).open), free); assert.deepEqual(list(L.syncPlaces(s)), []);
  for (const p of S.places.filter(p => p.need)) {
    fill(s, p.need - 1); assert(!list(L.syncPlaces(s)).includes(p.id), p.id + ' 일찍 열림');
    const next = L.schoolInfo(s).next; assert.equal(next.id, p.id); assert.equal(next.left, 1);
    fill(s, p.need); assert.deepEqual(list(L.syncPlaces(s)), [p.id]); assert.deepEqual(list(L.syncPlaces(s)), []);
  }
  assert.equal(L.schoolInfo(s).next, null);
  s.binder = {}; L.syncPlaces(s); s = reload(s);
  assert(L.schoolInfo(s).places.every(p => p.open), '카드 감소·재접속 뒤 장소가 닫힘');
  const ids = S.places.map(p => p.id), purse = x => [x.gold, x.dust, ...x.packs], minus = (x, y) => x.map((v, i) => v - y[i]);
  const total = Object.assign({}, ...S.rewards), full = S.rewards.length;
  // 이동: 처음부터 교실에 있고, 잠긴 장소에는 가지 못한다
  s = L.fresh(); assert.equal(L.schoolInfo(s).at, ids[0]); assert.equal(L.visitPlace(s, ids[0]), 'here'); assert.equal(L.visitPlace(s, ids.at(-1)), 'locked');
  assert.equal(L.visitPlace(s, free[1]), ''); assert.equal(reload(s).school.at, free[1]); assert.equal(L.finishPlace(s, ids.at(-1)), null); assert.equal(L.finishPlace(s, 'none'), null);
  // 보상: 장소마다 한꺼번에 한 번만. 재접속해도 다시 주지 않는다
  fill(s, S.places.at(-1).need); L.syncPlaces(s);
  for (const p of S.places) {
    const p0 = purse(s), r = L.finishPlace(s, p.id), want = [total.gold, total.dust, 0, 0, 0]; want[2 + p.pack] = total.pack;
    assert.equal(r.text, p.find); assert.deepEqual(minus(purse(s), p0), want); assert(L.schoolInfo(s).places.find(x => x.id === p.id).done);
    s = reload(s); const p1 = purse(s); assert.equal(L.finishPlace(s, p.id), null); assert.deepEqual(purse(s), p1, '보상 중복 ' + p.id);
    assert(ctx.GD.SERIES[p.pack], p.id + ' 카드팩 시리즈');
  }
  // 예전 저장: 받은 보상은 빼고 나머지만 준다. 등하교·행동력 기록은 지운다
  const part = (school) => { const x = L.fresh(); x.school = { ...x.school, day:3, ap:2, on:false, at:null, ...school }; const y = reload(x), p0 = purse(y); L.finishPlace(y, 'classroom');
    for (const k of ['day','ap','on','hide']) assert(!(k in y.school)); assert.equal(y.school.at, 'classroom'); return minus(purse(y), p0); };
  assert.deepEqual(part({}), [50, 10, 1, 0, 0]); assert.deepEqual(part({ found:{ classroom:1 } }), [0, 10, 1, 0, 0]); assert.deepEqual(part({ found:{ classroom:2 } }), [0, 0, 1, 0, 0]);
  assert.deepEqual(part({ found:{ classroom:3 } }), [0, 0, 0, 0, 0]); assert.deepEqual(part({ hide:true }), [0, 10, 1, 0, 0]); assert.deepEqual(part({ hide:true, found:{ classroom:3 } }), [0, 0, 0, 0, 0]);
  const old = L.fresh(); delete old.school; old.gold = 777; old.story = { pong:{ read:[1,2] } }; fill(old, S.places[2].need);
  const moved = reload(old); assert.equal(moved.gold, 777); assert.deepEqual(list(moved.story.pong.read), [1,2]);
  assert(list(moved.school.open).includes(S.places[2].id), '예전 저장의 수집률이 반영되지 않음');
  const bad = L.fresh(); bad.school = { at:'hall', open:'hall', news:null, visits:[], found:{ classroom:99, library:-1 } };
  assert.deepEqual([L.schoolOf(bad).at, list(L.schoolOf(bad).open)], [ids[0], free]); assert(S.places.every(p => bad.school.found[p.id] === 0)); assert(full === 3);
  // 새 화면의 한국어 문구는 모두 번역표에 있어야 한다
  vm.runInContext(read('js/messages.js'), ctx);
  for (const p of S.places) for (const k of [p.name, p.text, p.find]) assert.equal(ctx.LuminaMessages[k]?.length, 3, '번역 없음 ' + k);
  {   // 대결 규칙 안내와 라운드 결과의 까닭
    const src = read('js/battle.js'), part = src.slice(src.indexOf('const BEAT_TEXT'), src.indexOf('const helpBtn')), keys = [...part.matchAll(/\b[tp]: '([^']*[가-힣][^']*)'/g), ...part.matchAll(/: '([^']+이겨요)'/g)].map(m => m[1]);
    assert(keys.length >= 13, '대결 안내 문구'); for (const k of keys) assert.equal(ctx.LuminaMessages[k]?.length, 3, '번역 없음 ' + k);
  }
  // 숨바꼭질: 장소 목록과 화면의 정령·배경이 맞고, 그림과 번역이 있다
  const page = read('hide-and-seek/index.html'), seek = page.slice(page.indexOf('const PLACES='), page.indexOf('// 학교 지도에서 열었을'));
  const hideCtx = {}; vm.createContext(hideCtx); vm.runInContext(seek.slice(0, seek.indexOf('const PLACE=')).replace('const PLACES=', 'PLACES='), hideCtx);
  assert.deepEqual(Object.keys(hideCtx.PLACES).sort(), S.places.filter(p => p.hide).map(p => p.id).sort());
  for (const p of S.places.filter(p => p.hide)) { const h = hideCtx.PLACES[p.id]; assert.deepEqual(Object.keys(h.spots).sort(), list(p.hide).sort()); exists('hide-and-seek/' + h.bg);
    for (const id of p.hide) for (const end of ['','_f','_h']) exists('hide-and-seek/' + id + end + '.webp'); }
  const lines = [...seek.replace(/\bn:'[^']*'/g, '').matchAll(/'([^']*)'/g)].map(x => x[1]).filter(x => /[가-힣]/.test(x)); assert(lines.length >= 20);
  for (const k of [...lines, '숨바꼭질', '힌트 {0}', '지도로 돌아가기', '한 번 더 숨을 준비가 끝났대요.', '첫 완료 보상을 받았어요!', '숨은 정령 {0}명을 찾으면 보상을 받아요.', '조사하면 보상을 찾을 수 있어요.', '여기 보상은 모두 받았어요. 다른 장소로 가 봐요.'])
    assert.equal(ctx.LuminaMessages[k]?.length, 3, '번역 없음 ' + k);
}
const book = read('js/storybook.js');
const code = book.slice(book.indexOf('  const RAID_INFO ='), book.indexOf('  function playVideo('));
for (const [chapter, gold, dust] of [[3,100,15],[8,200,30],[10,300,40]]) {
  let listener, saves = 0;
  const state = { gold:0, dust:0, binder:{pong:{f:[1]}}, story:{pong:{}} };
  const frame = { contentWindow:{} }, label = {}, button = {};
  const document = { querySelector:() => null,
    createElement:() => ({ querySelector:s => s === 'iframe' ? frame : s === '.raidBar span' ? label : button, remove(){} }),
    body:{appendChild(){}} };
  const mock = { books:ctx.STORY.books, $:() => ({}), document, crypto:require('crypto').webcrypto, ensure:() => state,
    U:{tags(){}}, Logic:{save:() => saves++},
    window:{addEventListener:(t,f) => listener=f, removeEventListener(){}} };
  vm.createContext(mock); vm.runInContext(code + '\nopenRaid(' + chapter + ');', mock);
  const route = new URL(frame.src, 'https://example.test/lumischool_game/');
  assert(route.pathname.startsWith('/lumischool_game/raids/'));
  exists(decodeURIComponent(route.pathname.slice('/lumischool_game/'.length)));
  const q = route.searchParams;
  const data = { type:'lumina-raid-result', win:true, session:q.get('session'), chapter };
  listener({source:{},data}); listener({source:frame.contentWindow,data:{...data,win:false}});
  listener({source:frame.contentWindow,data:{...data,session:'invalid'}});
  assert.equal(state.gold,0);
  listener({source:frame.contentWindow,data}); listener({source:frame.contentWindow,data});
  assert.equal(state.gold,gold); assert.equal(state.dust,dust); assert.equal(saves,1);
  if (chapter === 10) {
    // 같은 저장으로 책을 바꿔 다시 들어가도 10편 최초 보상은 공유한다.
    for (const sid of ['hwiri', 'mungge', 'pong']) {
      assert(mock.hasStoryRaid(sid, 10));
      for (const n of [3, 8]) assert.equal(mock.hasStoryRaid(sid, n), sid === 'pong');
      mock.openRaid(10);
      const session = new URL(frame.src, route).searchParams.get('session');
      listener({source:frame.contentWindow, data:{...data, session}});
      assert.deepEqual([state.gold, state.dust, saves], [300, 40, 1]);
    }
    data.session = new URL(frame.src, route).searchParams.get('session');
    state.story.pong = {raidReward:true}; listener({source:frame.contentWindow,data});
    assert.equal(state.gold,gold);
  }
}
console.log('통과 · JS/레이드 문법, 데이터 경로 ' + assets.size + '개, 미디어 경로, 팩·저장, 대결 5단계, 쟁탈전 정산·보호·복구, 대결 안내 번역, 학교 지도 개방·장소 보상·예전 저장, 숨바꼭질 자료, 레이드 3종 보상·중복 방지');
