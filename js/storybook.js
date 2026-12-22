/* 이야기책: 정령 이야기를 편마다 읽고, 읽으면 보상과 다음 편이 열린다.
   - 1편은 처음부터 열려 있고, 다음 편은 앞 편을 다 읽은 뒤 팩을 1개 더 뜯으면 열린다 (카드 운과 상관없음)
   - 2편: 다음에 뜯는 팩에서 퐁을 꼭 만난다 / 7편: 모은 학교 소품이 단서가 된다 / 9편: 강화실로 준비하러 간다
   - 바인더 완성 보상(테두리 4칸, 6칸 전부)과 정령 카드 크게 보기도 여기서 맡는다
   저장: st.story[정령] = { read: [편 번호…], at: { 편 번호: 읽었을 때 뜯은 팩 수 }, clue: 단서 보상 받음 }, st.gift, st.rewards, st.titles, st.covers, st.cover */
window.Book = (() => {
  const U = window.UI, { SPIRITS, ITEMS, FRAMES } = GD, { INFO, books, BINDER_REWARD, nextUnlockPacks } = STORY;
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const st = () => U.st, sp = U.sp, esc = U.esc;
  // Localize before pagination. Keep IDs, rewards, media and puzzle positions in the original book.
  function chapter(sid, index) {
    const source = books[sid][index];
    const copy = window.LuminaStories?.[LuminaI18n.language]?.[sid]?.[index];
    return copy && copy.p.length === source.p.length ? { ...source, t:copy.t, place:copy.place, p:copy.p } : source;
  }

  // The reader renders whole pages and is excluded from the live desk observer.
  function renderPage(html) {
    const view = $('#storyView');
    view.innerHTML = html;
    if (LuminaI18n.language !== 'ko') {
      const walker = document.createTreeWalker(view, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        if (!node.parentElement.hasAttribute('data-prose')) node.data = LuminaI18n.t(node.data);
      }
      view.querySelectorAll('[alt],[aria-label]').forEach(el => {
        for (const attr of ['alt','aria-label']) {
          if (el.hasAttribute(attr)) el.setAttribute(attr, LuminaI18n.t(el.getAttribute(attr)));
        }
      });
    }
    const book = view.closest('.modal');
    if (book) book.scrollTop = 0;
  }

  const SERIES_OF = s => s.rank <= 4 ? 0 : s.rank <= 7 ? 1 : 2;   // 정령 서열에 맞는 팩 시리즈
  const COVER = { 자연: '#3f8a4d', 물: '#3f7fc4', 불: '#d0573f' }, COVER_IMG = { 자연: 'img/covers/nature.png', 물: 'img/covers/water.png', 불: 'img/covers/fire.png' };

  function ensure(s = st()) {
    s.story = s.story || {}; s.rewards = s.rewards || {}; s.titles = s.titles || []; s.covers = s.covers || [];
    for (const id in books) s.story[id] = s.story[id] || { read: [], at: {}, clue: false };
    return s;
  }
  // 테스트용: 내 컴퓨터에서 주소 끝에 ?stories=all 을 붙이면 모든 편을 연다. 저장된 해금 기록은 바꾸지 않는다.
  const ALL_OPEN = typeof location !== 'undefined' && ['', 'localhost', '127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search).get('stories') === 'all';
  // 편 상태: read(다 읽음) · open(읽을 수 있음) · wait(팩을 더 뜯으면 열림) · lock(앞 편부터)
  function state(sid, n) {
    const s = ensure(), b = s.story[sid];
    if (b.read.includes(n)) return { k: 'read' };
    if (n === 1 || ALL_OPEN) return { k: 'open' };
    if (!b.read.includes(n - 1)) return { k: 'lock' };
    const need = (b.at[n - 1] || 0) + nextUnlockPacks - s.stats.packs;
    return need > 0 ? { k: 'wait', need } : { k: 'open' };
  }
  const openCount = () => Object.keys(books).reduce((a, sid) => a + books[sid].filter((_, i) => state(sid, i + 1).k === 'open').length, 0);

  /* ---------- 장면 그림: img/story/<정령>_<편>.png 가 있으면 쓰고, 없으면 카드 그림 ---------- */
  function sceneImg(sid, n) {
    const s = sp(sid), ch = chapter(sid, n - 1), [img, pos] = ch.fb === 'awake' ? s.awake : ch.fb === 'shiny' ? s.shiny : s.img;
    const file = `img/story/${sid}_${String(n).padStart(2, '0')}.${sid === 'hwiri' || sid === 'mungge' ? 'webp' : 'png'}`;
    return `<img src="${file}" alt="" data-fb="${img}" data-pos="${pos}" onerror="if(this.dataset.fb){this.src=this.dataset.fb;this.style.objectPosition='center '+this.dataset.pos+'%';this.dataset.fb='';this.parentNode.classList.add('fb')}">`;
  }

  /* ---------- 목차 ---------- */
  let cur = { sid: 'pong', n: 0, page: 0, pages: [], view: 'toc' };
  function drawToc(sid = cur.sid) {
    cur.sid = sid; cur.view = 'toc'; ensure(); window.Bgm?.refresh();
    const tabs = ['pong','hwiri','mungge'].map(id => sp(id)).filter(s => s && books[s.id]).map(s => `<button type="button" data-bk="${s.id}" aria-pressed="${s.id === sid}" ${books[s.id] ? '' : 'disabled'}>${esc(s.name)}</button>`).join('');
    const list = books[sid].map((_, i) => {
      const ch = chapter(sid, i);
      const n = i + 1, x = state(sid, n);
      const tag = x.k === 'read' ? '<em class="sk read">다 읽음</em>' : x.k === 'open' ? '<em class="sk new">새 이야기</em>' : x.k === 'wait' ? `<em class="sk wait">팩 ${x.need}개 더 뜯으면 열려요</em>` : '<em class="sk lock">앞 편을 먼저</em>';
      return `<button type="button" class="ch ${x.k}" data-ch="${n}" ${x.k === 'read' || x.k === 'open' ? '' : 'disabled'}><b>${n}</b><span>${esc(ch.t)}<small>${esc(ch.place)}</small></span>${tag}</button>`;
    }).join('');
    const read = st().story[sid].read.length;
    const portrait = sid === 'pong' ? '<img class="stportrait" src="img/extra/pong_portrait.png" alt="퐁 초상화">' : `<img class="stportrait" src="${sp(sid).img[0]}" alt="${esc(sp(sid).name)} 초상화" style="object-position:center ${sp(sid).img[1]}%">`;
    const playIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>';
    const videos = `<div class="storyMedia"><button type="button" data-video="video/school_teaser.mp4">${playIcon}학교 티저</button>
      <button type="button" data-video="${sid === 'pong' ? 'video/pong_tree_hollow_breeze.mp4' : 'video/'+sid+(['hwiri','mungge'].includes(sid) ? '_storybook.mp4' : '_intro.mp4')}">${playIcon}이야기 영상</button></div>`;
    renderPage(`<div class="sbtabs">${tabs}</div><div class="sbtoc"><div class="storyhead">${portrait}<h2>${esc(sp(sid).name)}의 이야기 <small>${read} / ${books[sid].length}${LuminaI18n.language === 'ko' ? '편' : ''}</small></h2>${videos}</div><div class="chs">${list}</div><p class="sbnote">다음 편은 앞 편을 읽고 카드팩을 ${nextUnlockPacks}개 더 뜯으면 열려요. 카드 운과는 상관없어요.</p></div>`);
  }
  /* ---------- 읽기: 문단을 한 쪽에 들어갈 만큼 묶는다 ---------- */
  function paginate(ps, max = LuminaI18n.language === 'en' ? 390 : 230) {
    const pages = []; let pg = [], len = 0;
    ps.forEach(p => { if (pg.length && len + p.length > max) { pages.push(pg); pg = []; len = 0; } pg.push(p); len += p.length; });
    if (pg.length) pages.push(pg); return pages;
  }
  function openChapter(sid, n) {
    const ch = chapter(sid, n - 1);
    if (['pong', 'hwiri', 'mungge'].includes(sid)) GameVoice.chapter(n, sid);
    // 사건의 해결 장면을 읽기 전에 조사한다.
    const split = sid === 'pong' && ({ 6: 4, 7: 2, 8: 1, 9: 3 })[n];
    const pages = split
      ? [...paginate(ch.p.slice(0, split)), null, ...paginate(ch.p.slice(split))]
      : paginate(ch.p);
    cur = { sid, n, page: 0, pages, view: 'read' }; drawPage(); Sfx.play('flip'); window.Bgm?.refresh();
  }
  const SEARCH7 = [
    { id: 'window', name: '창문 틈', x: 76, y: 22, text: '창문 아래에 종이 섬유가 걸려 있어요. 밤사이 바람이 들어왔나 봐요.' },
    { id: 'desk', name: '책상 주변', x: 80, y: 67, text: '책상 아래 먼지가 가느다란 자국을 만들며 화분 쪽으로 이어져요.' },
    { id: 'board', name: '게시판', x: 91, y: 37, text: '축제 쪽지를 붙였던 자리에 빈 압정만 남았어요.' },
    { id: 'pot', name: '큰 화분', x: 39, y: 62, text: '화분 뒤에 돌돌 말린 축제 쪽지가 있어요! 퐁이 친구들을 불러요.' },
  ];
  function searchState() {
    const s = ensure(), b = s.story.pong;
    return b.search7 || (b.search7 = { found: [], solved: false });
  }
  function drawSearch() {
    const q = searchState(), found = q.found, solved = q.solved;
    const marks = SEARCH7.map(p => `<button type="button" class="searchmark ${found.includes(p.id) ? 'found' : ''}" data-search="${p.id}" style="left:${p.x}%;top:${p.y}%" aria-label="${p.name} 조사">${found.includes(p.id) ? '✓ ' : ''}${p.name}</button>`).join('');
    const notes = SEARCH7.filter(p => found.includes(p.id) && p.id !== 'pot').map(p => `<li>${esc(p.text)}</li>`).join('');
    renderPage(`<div class="sbread searchread"><div class="scene searchscene">${sceneImg('pong', 7)}${marks}<span class="cap">7편 · 교실 조사</span></div>
      <div class="text"><h2><small>퐁의 이야기 7편</small>사라진 쪽지 찾기</h2>
      <p>${solved ? '퐁 “찾았다! 바람이 쪽지를 화분 뒤로 날려 보냈구나.”' : '퐁 “쪽지가 어디로 갔을까? 교실을 함께 살펴봐 줘.”'}</p>
      <div class="searchinfo" aria-live="polite">${esc(cur.searchMessage || (solved ? '쪽지를 찾았어요.' : '그림의 표시를 눌러 흔적을 찾아보세요.'))}</div>
      ${notes ? `<div class="searchnotes"><b>찾은 단서</b><ul>${notes}</ul></div>` : ''}
      <div class="pgnav"><button type="button" class="sbk" data-pg="-1">‹ 앞 쪽</button><span>${solved ? '조사 완료' : '교실 조사'}</span><button type="button" class="ego" data-pg="1" ${solved ? '' : 'disabled'}>이야기 계속 ›</button></div>
      <button type="button" class="totoc" data-toc>목차</button></div></div>`);
  }
  function inspectSearch(id) {
    const p = SEARCH7.find(x => x.id === id); if (!p) return;
    const q = searchState();
    if (id === 'pot' && !(q.found.includes('window') && q.found.includes('desk'))) {
      cur.searchMessage = '화분 주변을 더 살펴볼 수 있어요. 창문 틈과 책상 아래의 흔적을 먼저 확인해 봐요.';
    } else {
      if (!q.found.includes(id)) q.found.push(id);
      if (id === 'pot') q.solved = true;
      cur.searchMessage = p.text; Logic.save(ensure());
    }
    drawSearch(); $(`[data-search="${id}"]`)?.focus();
  }
  const CASES = {
    8: {
      title: '발자국의 방향', level: '중', prompt: '퐁 “발자국이 어디서 시작됐는지 알아보자.”',
      marks: [
        { id: 'trail', name: '복도 발자국', x: 32, y: 78, text: '회색 발자국이 준비실 문 앞까지 이어져요.' },
        { id: 'door', name: '문 아래', x: 22, y: 60, text: '문틈에 낡은 종이가 끼어 있고 안쪽에서 바람이 나와요.' },
        { id: 'dust', name: '문 앞 먼지', x: 40, y: 65, text: '문 바로 앞에 먼지가 가장 두껍게 쌓여 있어요.' }
      ],
      tasks: [{ question: '흔적을 종합하면 발자국은 어디에서 시작됐을까요?',
        options: [['hall', '복도 입구'], ['room', '준비실 안'], ['yard', '운동장']], answer: 'room',
        hint: '먼지가 가장 많이 쌓인 곳과 바람이 나오는 곳을 함께 떠올려 봐요.' }]
    },
    9: {
      title: '바람이 지날 길', level: '상', prompt: '퐁 “먼지가 빠져나가려면 어디부터 살펴봐야 할까?”',
      marks: [
        { id: 'cloud', name: '먼지구름', x: 30, y: 36, text: '먼지구름이 닫힌 복도 안에서 빙글빙글 돌아요.' },
        { id: 'vine', name: '창문 걸쇠', x: 77, y: 30, text: '한쪽 창문의 걸쇠에 오래된 덩굴이 걸려 있어요.' },
        { id: 'boxes', name: '상자 주변', x: 73, y: 66, text: '다른 쪽 창문 앞은 상자가 가리고 있어요.' },
        { id: 'path', name: '복도 통로', x: 52, y: 84, text: '창문 사이로 바람이 지나갈 통로를 확보해야 해요.' }
      ],
      tasks: [
        { question: '덩굴에 걸린 창문은 어떻게 할까요?', options: [['box', '상자를 옮긴다'], ['vine', '덩굴을 걷어낸다'], ['wait', '그대로 둔다']], answer: 'vine', hint: '걸쇠를 막고 있는 물체를 확인해 봐요.' },
        { question: '다른 쪽 창문을 열려면 무엇부터 할까요?', options: [['vine', '덩굴을 걷어낸다'], ['box', '상자를 옮긴다'], ['wait', '기다린다']], answer: 'box', hint: '두 번째 창문 앞에 놓인 물건을 떠올려 봐요.' },
        { question: '퐁의 바람이 지나갈 길은 어떻게 준비할까요?', options: [['one', '한쪽 창문만 연다'], ['both', '양쪽 창문을 열고 통로를 비운다'], ['close', '창문을 모두 닫는다']], answer: 'both', hint: '바람이 들어오고 나갈 길을 모두 생각해 봐요.' }
      ]
    }
  };
  function caseState() {
    const b = ensure().story.pong, key = 'search' + cur.n;
    return b[key] || (b[key] = { found: [], step: 0, solved: false });
  }
  function drawCase() {
    const c = CASES[cur.n], q = caseState(), ready = c.marks.every(p => q.found.includes(p.id));
    const marks = c.marks.map(p => `<button type="button" class="searchmark ${q.found.includes(p.id) ? 'found' : ''}" data-case-mark="${p.id}" style="left:${p.x}%;top:${p.y}%">${q.found.includes(p.id) ? '✓ ' : ''}${p.name}</button>`).join('');
    const notes = c.marks.filter(p => q.found.includes(p.id)).map(p => `<li>${esc(p.text)}</li>`).join('');
    const task = ready && !q.solved ? c.tasks[q.step] : null;
    renderPage(`<div class="sbread searchread"><div class="scene searchscene">${sceneImg('pong', cur.n)}${marks}<span class="cap">${cur.n}편 · 조사 난이도 ${c.level}</span></div>
      <div class="text"><h2><small>퐁의 이야기 ${cur.n}편 · 조사 ${c.level}</small>${c.title}</h2><p>${c.prompt}</p>
      <div class="searchinfo" aria-live="polite">${esc(cur.caseMessage || (q.solved ? '조사를 마쳤어요.' : ready ? '찾은 단서를 바탕으로 판단해 봐요.' : '그림의 표시를 눌러 단서를 살펴보세요.'))}</div>
      ${notes ? `<div class="searchnotes"><b>찾은 단서 ${q.found.length} / ${c.marks.length}</b><ul>${notes}</ul></div>` : ''}
      ${task ? `<div class="casetask"><b>${q.step + 1} / ${c.tasks.length} · ${task.question}</b><div class="casechoices">${task.options.map(([id, label]) => `<button type="button" class="sbk" data-case-answer="${id}">${label}</button>`).join('')}</div></div>` : ''}
      <div class="pgnav"><button type="button" class="sbk" data-pg="-1">‹ 앞 쪽</button><span>${q.solved ? '조사 완료' : '조사 ' + c.level}</span><button type="button" class="ego" data-pg="1" ${q.solved ? '' : 'disabled'}>이야기 계속 ›</button></div>
      <button type="button" class="totoc" data-toc>목차</button></div></div>`);
  }
  function inspectCase(id) {
    const p = CASES[cur.n].marks.find(x => x.id === id); if (!p) return;
    const q = caseState();
    if (!q.found.includes(id)) q.found.push(id);
    cur.caseMessage = p.text; Logic.save(ensure()); drawCase();
    $(`[data-case-mark="${id}"]`)?.focus();
  }
  function answerCase(id) {
    const q = caseState(), c = CASES[cur.n];
    if (q.solved || !c.marks.every(p => q.found.includes(p.id))) return;
    const task = c.tasks[q.step]; if (!task) return;
    if (id !== task.answer) cur.caseMessage = task.hint;
    else {
      q.step++; q.solved = q.step >= c.tasks.length;
      cur.caseMessage = q.solved ? '퐁 “알겠어! 친구들에게 알려주자.”' : '좋아요. 다음 판단을 이어가요.';
      Logic.save(ensure());
    }
    drawCase(); $('#storyView [data-case-answer], #storyView [data-pg="1"]:not(:disabled)')?.focus();
  }
  const TALK6 = [
    { id: 'help', label: '“같이 종이를 주워도 될까?”', reply: '앞자리 친구가 종이 한 장을 건넸어요. “물론이지! 저쪽은 내가 주울게.”' },
    { id: 'honest', label: '“나도 재채기를 멈추고 싶었어.”', reply: '창가 친구가 고개를 끄덕였어요. “갑자기 나오는 건 어쩔 수 없잖아. 천천히 해도 돼.”' },
    { id: 'window', label: '“다음엔 창문부터 열어 둘까?”', reply: '창가 친구가 웃었어요. “좋아! 다음엔 내가 창문 옆에 있을게.”' }
  ];
  function talkChoice() { return ensure().story.pong.talk6 || ''; }
  function drawTalk() {
    const choice = talkChoice(), reply = TALK6.find(x => x.id === choice);
    renderPage(`<div class="sbread"><div class="scene">${sceneImg('pong', 6)}<span class="cap">6편 · 교실</span></div>
      <div class="text"><h2><small>퐁의 이야기 6편</small>친구에게 건네는 말</h2>
      <p>퐁은 손수건을 꼭 쥐었어요. 퐁에게 어떤 말을 건네도록 도와줄까요?</p>
      <div class="talkchoices">${TALK6.map(x => `<button type="button" class="sbk ${x.id === choice ? 'selected' : ''}" data-talk="${x.id}" aria-pressed="${x.id === choice}">${x.label}</button>`).join('')}</div>
      <div class="searchinfo talkreply" aria-live="polite">${reply ? esc(reply.reply) : '마음에 드는 말을 골라보세요.'}</div>
      <div class="pgnav"><button type="button" class="sbk" data-pg="-1">‹ 앞 쪽</button><span>대화 선택</span><button type="button" class="ego" data-pg="1" ${reply ? '' : 'disabled'}>이야기 계속 ›</button></div>
      <button type="button" class="totoc" data-toc>목차</button></div></div>`);
  }
  function chooseTalk(id) {
    if (!TALK6.some(x => x.id === id)) return;
    const s = ensure(); s.story.pong.talk6 = id; Logic.save(s);
    drawTalk(); $(`[data-talk="${id}"]`)?.focus();
  }
  function drawPage() {
    const { sid, n, page, pages } = cur, ch = chapter(sid, n - 1), last = page === pages.length - 1;
    if (pages[page] === null) { if (n === 6) drawTalk(); else if (n === 7) drawSearch(); else drawCase(); return; }
    renderPage(`<div class="sbread"><div class="scene">${sceneImg(sid, n)}<span class="cap">${n}편 · ${esc(ch.place)}</span></div>
      <div class="text"><h2><small>${esc(sp(sid).name)}의 이야기 ${n}편</small>${esc(ch.t)}</h2>${pages[page].map(p => `<p data-prose>${esc(p)}</p>`).join('')}
      <div class="pgnav"><button type="button" class="sbk" data-pg="-1" ${page ? '' : 'disabled'}>‹ 앞 쪽</button><span>${page + 1} / ${pages.length}</span>${last ? `<button type="button" class="ego" data-done>다 읽었어요</button>` : `<button type="button" class="ego" data-pg="1">다음 쪽 ›</button>`}</div>
      <button type="button" class="totoc" data-toc>목차</button></div></div>`);
  }
  /* ---------- 다 읽음: 보상, 특별 동작, 다음 편 안내 ---------- */
  function finish() {
    const s = ensure(), { sid, n } = cur, ch = chapter(sid, n - 1), b = s.story[sid], first = !b.read.includes(n), lines = [];
    if (first) {
      b.read.push(n); b.at[n] = s.stats.packs;
      const r = ch.reward || {};
      if (r.gold) { s.gold += r.gold; lines.push(`골드 +${r.gold.toLocaleString()}`); }
      if (r.dust) { s.dust += r.dust; lines.push(`정령 가루 +${r.dust}`); }
      if (r.pack !== undefined) { s.packs[r.pack]++; lines.push(`${GD.SERIES[r.pack].name} 카드팩 1개`); }
      if (ch.hook === 'gift') { s.gift = sid; lines.push(`다음에 뜯는 팩에서 ${sp(sid).name}을(를) 꼭 만나요`); }
    }
    let extra = '';
    if (ch.hook === 'clue') {
      const found = ITEMS.filter(it => s.lost[it.id]), pick = found.find(it => it.who === sp(sid).name) || found[0];
      if (pick && !b.clue) { b.clue = true; s.gold += 100; lines.push('단서 보상 골드 +100'); }
      extra = pick ? `<div class="clue"><b>단서 발견!</b> 분실물 보관함의 <b>${esc(pick.name)}</b>에 남은 흔적이 쪽지를 찾는 데 도움이 됐어요.</div>`
        : '<div class="clue no"><b>단서 찾기</b> 카드팩에서 나오는 학교 소품 카드를 모으면, 이 이야기에서 단서로 쓸 수 있어요.</div>';
    }
    if (ch.hook === 'duel') extra += '<div class="clue forge"><b>친선 대결</b> 퐁처럼 반 친구들과 카드로 놀아 봐요. 이기든 지든 이야기는 이어져요.</div>';
    if (ch.hook === 'forge') extra += '<div class="clue forge"><b>레이드 준비</b> 친구들처럼 각자 할 일을 준비해 봐요. 강화실에서 카드를 강화할 수 있어요. 강화하지 않아도 이야기는 이어져요.</div>';
    const next = chapter(sid, n), nx = next ? state(sid, n + 1) : null;
    const nextLine = !next ? `${sp(sid).name}의 이야기를 끝까지 읽었어요! 바인더에서 언제든 다시 볼 수 있어요.` : nx.k === 'open' ? `다음 편 「${esc(next.t)}」을 바로 읽을 수 있어요.` : `다음 편 「${esc(next.t)}」은 카드팩을 ${nx.need}개 더 뜯으면 열려요.`;
    renderPage(`<div class="sbdone"><div class="sdstamp">${first ? '읽기 완료!' : '다시 읽기 완료'}</div><h2>${n}편 「${esc(ch.t)}」</h2>
      ${lines.length ? `<ul class="rw">${lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}${extra}<p>${nextLine}</p>
      <div class="erbtns">${hasStoryRaid(sid, n) ? '<button type="button" class="ego" data-raid="'+n+'">'+RAID_INFO[n].name+' 참가</button>' : ''}${ch.hook === 'forge' ? '<button type="button" class="ego" data-forge>강화실로 가기</button>' : ''}${ch.hook === 'duel' ? '<button type="button" class="ego" data-duel>친선 대결 해 보기</button>' : ''}${ch.video && s.seen && s.seen[ch.video] ? `<button type="button" class="sbk" data-video="${ch.video}">영상 다시 보기</button>` : ''}${next && nx.k === 'open' ? `<button type="button" class="ego" data-ch="${n + 1}">다음 편 읽기</button>` : ''}<button type="button" class="sbk" data-toc>목차</button><button type="button" class="sbk" data-shut>책상으로</button></div></div>`);
    cur.view = 'done';
    if (first) { Sfx.play('rare'); U.sparks(688, 260, ['#ffd166', '#fff', '#9affc8'], 30, 260, 20); }
    U.tags(); U.idleChalk();
    if (ch.video && !(s.seen && s.seen[ch.video])) playVideo(ch.video, true);
  }
  /* ---------- 15초 영상: 처음 한 번 틀고, 건너뛰기와 다시 보기를 둔다. 파일이 없으면 아무것도 하지 않는다 ---------- */
  const RAID_INFO = {
    3: { name: '안개 속의 새', file: 'fog-bird.html', gold: 100, dust: 15 },
    8: { name: '작은 먼지구름', file: 'dust-cloud.html', gold: 200, dust: 30 },
    10: { name: '지우개 대정령 달래기', file: 'eraser-boss.html', gold: 300, dust: 40 }
  };
  function hasStoryRaid(sid, n) {
    return sid === 'pong' ? !!RAID_INFO[n] : n === 10 && (sid === 'hwiri' || sid === 'mungge');
  }
  // 책상에서도 바로 열 수 있는 레이드 선택 화면
  function openRaidLobby() {
    GameVoice.play('system', 'select');
    let dialog = $('#raidLobby');
    if (!dialog) {
      dialog = document.createElement('dialog');
      dialog.id = 'raidLobby';
      dialog.className = 'raidLobby';
      dialog.innerHTML = '<div class="raidLobbyHead"><h2>레이드 선택</h2><button type="button" class="sbk" data-close-lobby>닫기</button></div><p>정령을 골라 세 가지 레이드에 도전하세요. 최초 승리 보상은 각 레이드당 한 번 지급됩니다.</p><div class="raidLobbyList"></div>';
      const details = {3:'정령 1명 · 미로 탐험과 새 구출',8:'정령 3명 · 턴제 전투',10:'정령 1명 · 실시간 보스전'};
      dialog.querySelector('.raidLobbyList').innerHTML = Object.entries(RAID_INFO).map(([n, r]) =>
        '<button type="button" class="raidLobbyCard" data-lobby-raid="'+n+'"><strong>'+r.name+'</strong><span>'+details[n]+'</span><small>이야기 '+n+'편 · 골드 '+r.gold+' / 가루 '+r.dust+'</small></button>').join('');
      dialog.addEventListener('click', e => {
        const b = e.target.closest('button');
        if (!b) return;
        if ('closeLobby' in b.dataset) dialog.close();
        else if (b.dataset.lobbyRaid) { dialog.close(); openRaid(Number(b.dataset.lobbyRaid), true); }
      });
      document.body.appendChild(dialog);
    }
    if (!dialog.open) dialog.showModal();
  }
  $('#bRaid').onclick = openRaidLobby;
  function openRaid(chapter, fromLobby = false) {
    const info = RAID_INFO[chapter];
    if (!info || document.querySelector('.raidOverlay')) return;
    const token = Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
    const box = document.createElement('div');
    box.className = 'raidOverlay';
    box.innerHTML = '<div class="raidBar"><span></span><button type="button" class="sbk">카드게임으로 돌아가기</button></div><iframe allow="autoplay; fullscreen"></iframe>';
    box.querySelector('.raidBar span').textContent = info.name;
    const frame = box.querySelector('iframe');
    frame.title = info.name;
    const owned = Object.entries(ensure().binder || {}).filter(([, b]) =>
      (b.f || []).some(Boolean) || b.shiny || b.awake || (b.rc || []).length
    ).map(([id]) => id).filter(id => ['pong','hwiri','mungge','kongbul'].includes(id));
    frame.src = 'raids/' + encodeURIComponent(info.file) + '?session=' + encodeURIComponent(token) +
      '&chapter=' + chapter + '&owned=' + encodeURIComponent(owned.join(','));
    function receive(e) {
      const d = e.data;
      if (e.source === frame.contentWindow && d?.type === 'lumina-voice') { GameVoice.play(d.who, d.event); return; }
      if (e.source !== frame.contentWindow || !d || d.type !== 'lumina-raid-result' ||
          d.session !== token || Number(d.chapter) !== chapter || d.win !== true) return;
      // 세 이야기와 로비가 같은 최초 승리 기록을 쓴다. 기존 저장 위치를 유지한다.
      const s = ensure(), book = s.story.pong;
      book.raidRewards = book.raidRewards || {};
      if (chapter === 10 && book.raidReward) return;
      if (book.raidRewards[chapter]) return;
      book.raidRewards[chapter] = true;
      if (chapter === 10) book.raidReward = true;
      s.gold += info.gold; s.dust += info.dust;
      Logic.save(s); U.tags();
      box.querySelector('.raidBar span').textContent = info.name + ' · 최초 보상 골드 ' + info.gold + ' / 정령 가루 ' + info.dust + ' 지급';
    }
    box.querySelector('button').onclick = () => {
      window.removeEventListener('message', receive); box.remove(); window.Bgm?.force(null); window.Bgm?.hold(false);
      if (fromLobby) openRaidLobby();
    };
    window.addEventListener('message', receive);
    document.body.appendChild(box); window.Bgm?.force('raid'); window.Bgm?.hold(false);
  }
  // Use the original path as the shared save key for all language variants.
  const storyFilms = new Set(Object.values(books).flat().map(ch => ch.video).filter(Boolean));
  storyFilms.add('video/school_teaser.mp4');
  function playVideo(src, firstTime) {
    const lang = LuminaI18n.language;
    const localized = lang !== 'ko' && storyFilms.has(src);
    const media = localized ? src.replace('video/', 'video/' + lang + '/') : src;
    GameVoice.stop();
    const box = document.createElement('div'); box.className = 'vplay';
    box.innerHTML = `<video src="${media}" playsinline controls></video><button type="button" class="vskip"><span>영상 건너뛰기</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5v14l11-7L5 5zm13 0h2v14h-2z"/></svg></button>`;
    const v = box.querySelector('video'), done = () => {
      v.pause(); box.remove(); window.Bgm?.hold(false);
      const seen = ensure().seen || {}, bar = $('#storyView .sbdone .erbtns');   // 완료 화면이면 다시 보기 버튼을 붙인다
      if (seen[src] && bar && !bar.querySelector('[data-video]')) bar.insertAdjacentHTML('afterbegin', `<button type="button" class="sbk" data-video="${src}">영상 다시 보기</button>`);
    };
    v.addEventListener('error', () => {
      if (!box.isConnected) return;
      if (v.getAttribute('src') !== src) {
        v.src = src;
        v.play().catch(() => {});
        return;
      }
      done();
      if (!firstTime) U.chalk('아직 영상 파일이 없어요');
    });
    v.addEventListener('playing', () => { const s = ensure(); s.seen = s.seen || {}; if (!s.seen[src]) { s.seen[src] = true; Logic.save(s); } }, { once: true });
    v.addEventListener('ended', done); box.querySelector('.vskip').onclick = done;
    $('#storyModal .sbook').appendChild(box); window.Bgm?.hold(true);
    const p = v.play(); if (p && p.catch) p.catch(() => {});
  }
  // 지금 이야기책에서 틀 곡: 목차는 이야기 곡, 읽는 중·완료 화면은 그 편의 곡
  const music = () => cur.view === 'toc' || !cur.n ? 'story' : (books[cur.sid][cur.n - 1].m || 'story');

  function open(sid) {
    if (U.phase !== 'idle') { U.chalk('카드를 다 정리한 뒤에 이야기책을 펼 수 있어요'); return; }
    $$('.modal').forEach(m => m.classList.remove('on'));
    drawToc(sid && books[sid] ? sid : cur.sid); $('#storyModal').classList.add('on');
  }
  $('#bStory').onclick = () => open();
  $('#o-story').onclick = () => open();
  $('#storyView').addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t || t.disabled) return;
    if (t.dataset.bk) { GameVoice.stop(); drawToc(t.dataset.bk); }
    else if (t.dataset.ch) openChapter(cur.sid, +t.dataset.ch);
    else if (t.dataset.search) inspectSearch(t.dataset.search);
    else if (t.dataset.talk) chooseTalk(t.dataset.talk);
    else if (t.dataset.caseMark) inspectCase(t.dataset.caseMark);
    else if (t.dataset.caseAnswer) answerCase(t.dataset.caseAnswer);
    else if (t.dataset.pg) { cur.page += +t.dataset.pg; drawPage(); }
    else if ('done' in t.dataset) finish();
    else if ('toc' in t.dataset) drawToc();
    else if ('shut' in t.dataset) { GameVoice.stop(); $('#storyModal').classList.remove('on'); }
    else if (t.dataset.video) playVideo(t.dataset.video, false);
    else if ('duel' in t.dataset) { $('#storyModal').classList.remove('on'); if (window.BattleUI) { BattleUI.open('easy'); setTimeout(() => U.chalk('반 친구와 친선 대결! 이기든 지든 이야기는 이어져요'), 50); } }
    else if ('raid' in t.dataset) openRaid(Number(t.dataset.raid));
    else if ('forge' in t.dataset) { $('#storyModal').classList.remove('on'); if (!U.openEnhance(st().binder[cur.sid] && st().binder[cur.sid].f.some(n => n) ? cur.sid : undefined)) U.chalk('바인더에 정령 카드를 모으면 강화실에서 강화할 수 있어요'); }
  });

  /* ---------- 2편 선물: 다음 팩에서 그 정령을 꼭 만난다 ---------- */
  function takeGift(s) { const g = s.gift; if (g) delete s.gift; return g || null; }

  /* ---------- 바인더 완성 보상 ---------- */
  function checkBinder(s) {
    SPIRITS.forEach(sp1 => {
      const b = s.binder[sp1.id]; if (!b) return;
      const f = Logic.slotFlags(b), got = s.rewards[sp1.id] = s.rewards[sp1.id] || {};
      const give = (key, R) => {
        got[key] = true; const ser = SERIES_OF(sp1); s.packs[ser] += R.pack; const title = R.title(sp1);
        if (!s.titles.includes(title)) s.titles.push(title);
        if (R.cover && !s.covers.includes(sp1.id)) s.covers.push(sp1.id);
        setTimeout(() => U.banner(`${sp1.name} ${key === 'full' ? '6칸 완성' : '테두리 4칸 완성'}! 칭호 「${title}」 · ${GD.SERIES[ser].name} 팩 ${R.pack}개${R.cover ? ' · 바인더 표지' : ''}`, '#3f8a4d'), 400);
      };
      if (!got.frames && f.slice(0, 4).every(Boolean)) give('frames', BINDER_REWARD.frames);
      if (!got.full && f.every(Boolean)) give('full', BINDER_REWARD.full);
    });
  }
  // 바인더 위쪽: 칭호, 표지 바꾸기
  function decorBinder() {
    const s = ensure(), book = $('#binderModal .book');
    book.style.setProperty('--cover', s.cover ? COVER[sp(s.cover).type] : '');
    book.style.setProperty('--coverimg', s.cover ? `url(${COVER_IMG[sp(s.cover).type]})` : 'none');
    book.classList.toggle('covered', !!s.cover);
    let bar = $('#bdeco'); if (!bar) { bar = document.createElement('div'); bar.id = 'bdeco'; book.appendChild(bar); }   // 책 아래 테두리에 둔다
    bar.innerHTML = (s.titles.length ? `<span class="ttl">칭호 <b>${esc(s.title || s.titles[s.titles.length - 1])}</b></span>` : '') +
      (s.covers.length ? `<button type="button" id="bCover">${s.cover ? `<img src="${COVER_IMG[sp(s.cover).type]}" alt="">` : ''}표지: ${s.cover ? esc(sp(s.cover).name) : '기본'}</button>` : '');
  }
  document.addEventListener('click', e => {
    if (e.target.id === 'bCover') { const s = ensure(), list = [null, ...s.covers], i = list.indexOf(s.cover || null); s.cover = list[(i + 1) % list.length]; Logic.save(s); decorBinder(); }
  });

  /* ---------- 정령 카드 크게 보기 ---------- */
  function binderBtns(sid) {
    return `<button type="button" class="sbtn" data-big="${sid}">크게 보기</button>${books[sid] ? `<button type="button" class="sbtn story" data-book="${sid}">이야기</button>` : ''}`;
  }
  function openBig(sid) {
    const s = ensure(), x = sp(sid), b = s.binder[sid] || { f: [0, 0, 0, 0, 0], shiny: 0, awake: 0, rc: [] }, info = INFO[sid], f = Logic.slotFlags(b);
    const best = b.awake ? { kind: 'awake', sid } : (() => { const k = [4, 3, 2, 1, 0].find(i => b.f[i]); return k !== undefined ? { kind: 'char', sid, frame: k } : b.shiny ? { kind: 'char', sid, frame: 0, shiny: true } : { kind: 'char', sid, frame: 0 }; })();
    const owned = !!(b.awake || b.f.some(n => n) || b.shiny);
    const counts = [['일반', b.f[0]], ['희귀', b.f[1]], ['영웅', b.f[2]], ['전설', b.f[3] + (b.f[4] || 0)], ['반짝이', b.shiny], ['각성', b.awake]];
    const got = s.rewards[sid] || {}, read = books[sid] ? s.story[sid].read.length : 0;
    $('#bigView').innerHTML = `<div class="bigc ${owned ? '' : 'ghost'}">${U.face(best)}${best.shiny ? '<div class="holo"></div>' : ''}</div>
      <div class="bigi"><h2>No.${String(x.rank).padStart(3, '0')} ${esc(x.name)}</h2><p class="tr">${esc(x.type)} (${esc(info.elem)}) · ${esc(info.rarity)} · ${esc(info.trait)}</p>
      <table>${counts.map(([k, n], i) => `<tr><td>${k}</td><td>${n ? `${n}장` : f[i] ? '강화로 채움' : '-'}</td></tr>`).join('')}</table>
      <p class="rwst">테두리 4칸 완성 보상 ${got.frames ? '받음' : '아직'} · 6칸 완성 보상 ${got.full ? '받음' : '아직'}</p>
      ${books[sid] ? `<p class="rwst">이야기 ${read} / ${books[sid].length}편 읽음</p>` : ''}
      ${books[sid] && s.seen ? `<div class="vids">${books[sid].map((c, i) => c.video && s.seen[c.video] ? `<button type="button" class="sbk" data-vbig="${c.video}">영상 ${i + 1}편</button>` : '').join('')}</div>` : ''}
      <div class="erbtns">${books[sid] ? `<button type="button" class="ego" data-book="${sid}">이야기 보기</button>` : ''}<button type="button" class="sbk" data-close>닫기</button></div></div>`;
    $('#bigView [data-close]').onclick = () => $('#bigModal').classList.remove('on');
    $$('#bigView [data-vbig]').forEach(b => b.onclick = () => { $('#bigModal').classList.remove('on'); open(sid); playVideo(b.dataset.vbig, false); });
    $('#bigModal').classList.add('on');
  }
  document.addEventListener('click', e => {
    const big = e.target.closest('[data-big]'); if (big) { e.stopPropagation(); openBig(big.dataset.big); return; }
    const bk = e.target.closest('[data-book]'); if (bk) { e.stopPropagation(); open(bk.dataset.book); }
  }, true);

  /* ---------- 책상 숫자와 함께: 새 이야기 표시, 바인더 보상 ---------- */
  function onTags(s) {
    ensure(s); checkBinder(s);
    const n = openCount(), btn = $('#bStory'); btn.querySelector('.badge')?.remove();
    if (n) btn.insertAdjacentHTML('beforeend', `<span class="badge">${n}</span>`);
    btn.classList.toggle('glow', n > 0);
    const v = $('#v-story'); if (v) v.textContent = n ? `새 이야기 ${n}편` : '';
    $('#o-story')?.classList.toggle('newstory', n > 0);
  }
  onTags(st()); Logic.save(st());
  return { open, takeGift, onTags, decorBinder, binderBtns, openBig, state, ensure, music, playVideo };
})();
