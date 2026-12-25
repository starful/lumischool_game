/* 학교 지도: 장소를 고르고 숨바꼭질이나 조사로 보상을 받는다. 규칙과 저장은 logic.js, 장소 목록과 임시 수치는 data.js의 SCHOOL */
window.School = (() => {
  const U = window.UI, $ = s => document.querySelector(s), view = $('#schoolView'), modal = $('#schoolModal');
  const ICON = {
    classroom: '<rect x="8" y="12" width="48" height="28" rx="3" fill="#3f7a5c" stroke="#8a5a30" stroke-width="4"/><path d="M16 22h18M16 30h26" stroke="#fffbea" stroke-width="3" stroke-linecap="round"/><path d="M14 50h36" stroke="#8a5a30" stroke-width="5" stroke-linecap="round"/>',
    corridor: '<path d="M8 8h48v48H8z" fill="#f0d9a8"/><path d="M8 56 24 38V22L8 8M56 56 40 38V22L56 8" fill="#d9b478"/><path d="M24 22h16v16H24z" fill="#fff6da"/><path d="M29 26h6v12h-6z" fill="#8a5a30"/>',
    library: '<path d="M8 50h48" stroke="#8a5a30" stroke-width="5" stroke-linecap="round"/><path d="M12 16h9v31h-9z" fill="#c8553d"/><path d="M23 10h9v37h-9z" fill="#3f6fa8"/><path d="M34 19h8v28h-8z" fill="#e0a93b"/><path d="m44 20 8-2 6 28-8 2z" fill="#4d8f63"/>',
    stairs: '<path d="M6 54V44h12V34h12V24h12V14h16v40z" fill="#d9b478" stroke="#8a5a30" stroke-width="3" stroke-linejoin="round"/><path d="M6 22q8-8 16 0t14-6M8 32q5-5 10 0" fill="none" stroke="#5d9fc4" stroke-width="3" stroke-linecap="round"/>',
    forest: '<path d="M20 8 34 34H6z" fill="#4d8f63"/><path d="M18 34h5v14h-5z" fill="#8a5a30"/><path d="M44 14 58 40H30z" fill="#3b7350"/><path d="M42 40h5v10h-5z" fill="#8a5a30"/><path d="M4 46q9-6 18 0t18 0 20 0M10 55q8-5 16 0t16 0 12 0" fill="none" stroke="#e8f1ee" stroke-width="4" stroke-linecap="round"/>',
    hall: '<path d="M6 26 32 8l26 18z" fill="#c8553d"/><path d="M10 28h44v24H10z" fill="#fff1cf"/><path d="M15 28h6v24h-6zM43 28h6v24h-6z" fill="#d9b478"/><path d="M26 34q6-7 12 0v18H26z" fill="#8a5a30"/><path d="M6 54h52" stroke="#8a5a30" stroke-width="4" stroke-linecap="round"/>',
  };
  const LOCK = '<svg class="lk" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V8a5 5 0 0 1 10 0v3" fill="none" stroke="#fffbea" stroke-width="2.6"/><rect x="5" y="11" width="14" height="10" rx="2" fill="#fffbea"/></svg>';
  // 보상 세 가지(rewards 순서)의 그림. 아직 못 받은 것도 보여 주어 잠긴 장소에서 무엇을 얻는지 알 수 있게 한다
  const FIND = [
    '<circle cx="12" cy="12" r="9" fill="#f2c75c" stroke="#a8741f" stroke-width="2"/><circle cx="12" cy="12" r="4.5" fill="none" stroke="#a8741f" stroke-width="1.6"/>',
    '<circle cx="8" cy="14" r="5" fill="#5d93d8"/><circle cx="16" cy="9" r="4" fill="#7fb2f0"/><circle cx="17" cy="17" r="3" fill="#3f74b8"/>',
    '<rect x="5" y="3" width="14" height="18" rx="2" fill="#e5584a" stroke="#93301f" stroke-width="1.6"/><path d="M5 7h14" stroke="#fff3cf" stroke-width="1.6"/><path d="m12 9.5 1.3 2.7 3 .4-2.2 2 .6 2.9-2.7-1.5-2.7 1.5.6-2.9-2.2-2 3-.4z" fill="#ffd166"/>',
  ];
  const finds = p => `<span class="finds" role="img" aria-label="${`발견 ${p.found} / ${FIND.length}`}">${FIND.map((_, i) => `<svg viewBox="0 0 24 24" class="${i < p.found ? 'got' : ''}">${FIND[i]}${i < p.found ? '<path d="m5 13 5 5 10-12" fill="none" stroke="#fffbea" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="m5 13 5 5 10-12" fill="none" stroke="#2f6f4c" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' : ''}</svg>`).join('')}</span>`;
  const prize = r => [r.gold && `골드 ${r.gold}`, r.dust && `정령 가루 ${r.dust}`, r.pack && '카드팩 1개'].filter(Boolean).map(t => `<b class="prize">${t}</b>`).join('');
  let got = null, note = '', from = null, showNew = [];

  function draw(focus) {
    const s = Logic.schoolInfo(U.st), here = s.places.find(p => p.here), allDone = s.places.every(p => !p.open || p.done);
    const msg = note || (allDone ? (s.next ? '열린 장소의 보상을 모두 받았어요. 바인더 칸을 채우면 새 장소가 열려요.' : '모든 장소의 보상을 받았어요!')
      : here.done ? '여기 보상은 모두 받았어요. 다른 장소로 가 봐요.'
      : here.hide ? `숨은 정령 ${here.hide.length}명을 찾으면 보상을 받아요.` : '조사하면 보상을 찾을 수 있어요.');
    const spot = p => `<button type="button" class="spot ${p.open ? '' : 'locked'} ${p.here ? 'here' : ''}" data-place="${p.id}" style="left:${p.at[0]}%;top:${p.at[1]}%" ${p.here ? 'aria-current="location"' : ''} ${p.open ? '' : 'aria-disabled="true"'}>
      <span class="pic"><svg viewBox="0 0 64 64" aria-hidden="true">${ICON[p.id] || ''}</svg>${p.open ? '' : LOCK}</span><b>${U.esc(p.name)}</b>${finds(p)}${p.here ? '<small>지금 여기</small>' : !p.open ? `<small>${p.left}칸 남음</small>` : showNew.includes(p.id) ? '<small class="new">새로 열림</small>' : ''}</button>`;
    view.innerHTML = `<header class="shd"><h2>학교 지도</h2></header>
      <div class="snext"><span>${`바인더 ${s.count} / ${GD.SCHOOL.slots}칸`}</span><span class="bar" aria-hidden="true"><i style="width:${s.next ? Math.min(100, s.count / s.next.need * 100) : 100}%"></i></span>
        ${s.next ? `<span>다음 장소</span><b>${U.esc(s.next.name)}</b><span>${s.next.left}칸 더 모으면 열려요</span>` : '<b>모든 장소가 열렸어요</b>'}</div>
      <div class="field"><svg class="road" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M50 74Q38 80 25 70Q12 52 14 25M25 70Q36 48 40 24M50 74Q62 78 74 68Q86 52 85 28"/></svg>${s.places.map(spot).join('')}<span class="me" hidden aria-hidden="true"></span></div>
      <footer class="sft"><p role="status">${got ? `${prize(got.reward)}<span>${U.esc(got.text)}</span>${got.reward.pack ? '<span>책상에서 뜯어 봐요!</span>' : ''}` : `${note ? '' : `<b>${U.esc(here.name)}</b><span>${U.esc(here.text)}</span>`}<span>${msg}</span>`}</p>
        <button type="button" class="ego" data-act ${here.hide || !here.done ? '' : 'disabled'}>${here.hide ? '숨바꼭질' : '조사하기'}</button></footer>`;
    walk(here);
    if (focus) (view.querySelector(focus + ':not(:disabled)') || view.querySelector('.spot.here')).focus({ preventScroll: true });
  }
  // 나를 나타내는 표시가 앞 장소에서 새 장소로 걸어간다. 저장은 이미 끝났으므로 도중에 닫아도 된다
  function walk(here) {
    const me = view.querySelector('.me');
    const put = p => { me.style.left = p.at[0] + '%'; me.style.top = p.at[1] + '%'; };
    me.hidden = false; put(from || here);
    if (from && from.id !== here.id) { me.getBoundingClientRect(); put(here); }
    from = here;
  }
  function open() {
    if (U.phase !== 'idle') { U.chalk('카드를 다 정리한 뒤에 학교 지도를 펼 수 있어요'); return; }
    document.querySelectorAll('.modal').forEach(m => m.classList.remove('on'));
    const s = Logic.schoolOf(U.st); showNew = s.news.slice(); s.news = [];
    note = ''; got = null; from = null; U.tags();   // tags()가 열린 지도를 다시 그리면 포커스가 풀리므로 창을 열기 전에 부른다
    modal.classList.add('on'); draw('[data-act]'); Sfx.play('pick');
  }
  // 숨바꼭질은 별도 화면(iframe)에서 하고, 이 창에서 보낸 결과만 받는다. 보상은 Logic.finishPlace가 장소마다 한 번만 준다
  function playHide(place) {
    if (document.querySelector('.raidOverlay')) return;
    const token = Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'), box = document.createElement('div');
    box.className = 'raidOverlay hideOverlay';
    box.innerHTML = '<div class="raidBar"><span role="status">숨바꼭질</span><button type="button" class="sbk">지도로 돌아가기</button></div><iframe title="숨바꼭질"></iframe>';
    const frame = box.querySelector('iframe'), label = box.querySelector('.raidBar span'); let won = null;
    function close() {
      window.removeEventListener('message', receive); box.remove(); modal.inert = false;
      got = won; draw('[data-act]');
    }
    function receive(e) {
      if (e.source !== frame.contentWindow || e.data?.session !== token) return;
      if (e.data.type === 'lumina-hide-close') return close();
      if (e.data.type !== 'lumina-hide-result') return;
      const r = Logic.finishPlace(U.st, place); if (!r) return;
      won = r; U.tags(); Sfx.play('coin'); label.textContent = '첫 완료 보상을 받았어요!';   // tags()가 저장하고 받은 카드팩을 책상에 놓는다
    }
    box.addEventListener('keydown', e => e.stopPropagation());   // Esc가 뒤의 지도를 닫지 않게 한다
    box.querySelector('button').onclick = close;
    window.addEventListener('message', receive);
    frame.onload = () => frame.focus();
    frame.src = 'hide-and-seek/index.html?v=map8&place=' + encodeURIComponent(place) + '&session=' + encodeURIComponent(token);
    modal.inert = true; document.body.appendChild(box); Sfx.play('flip');
  }
  view.addEventListener('click', e => {
    const st = U.st, place = e.target.closest('[data-place]'); if (!place && !e.target.closest('button')) return; note = ''; got = null;
    if (e.target.closest('[data-act]')) {
      const here = Logic.schoolInfo(st).places.find(p => p.here); if (here.hide) return playHide(here.id);
      got = Logic.finishPlace(st, here.id); if (got) { U.tags(); Sfx.play('coin'); } draw('[data-act]'); return;
    }
    if (!place) return;
    const id = place.dataset.place, why = Logic.visitPlace(st, id);
    if (why === 'locked') note = '아직 잠긴 장소예요. 바인더 칸을 더 채워 봐요.';
    if (!why) { showNew = showNew.filter(x => x !== id); U.save(); }
    Sfx.play(why ? 'no' : 'pick'); draw(`[data-place="${id}"]`);
  });
  function onTags(opened) {
    const n = Logic.schoolOf(U.st).news.length;
    for (const btn of [$('#bSchool'), $('[data-open="#bSchool"]')]) {   // 책상 버튼과 작은 화면의 메뉴 버튼
      btn.querySelector('.badge')?.remove();
      if (n) btn.insertAdjacentHTML('beforeend', `<span class="badge">${n}</span>`);
    }
    if (opened.length) U.banner('새 장소가 열렸어요!', '#3f7a5c');
    if (modal.classList.contains('on')) draw();
  }
  $('#bSchool').onclick = open;
  onTags([]);
  return { open, onTags };
})();
