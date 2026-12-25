/* 학교 지도: 등교 → 장소 이동 → 하교. 규칙과 저장은 logic.js, 장소 목록과 임시 수치는 data.js의 SCHOOL */
window.School = (() => {
  const U = window.UI, $ = s => document.querySelector(s), view = $('#schoolView'), modal = $('#schoolModal');
  const CAP = GD.SCHOOL.ap;
  const ICON = {
    classroom: '<rect x="8" y="12" width="48" height="28" rx="3" fill="#3f7a5c" stroke="#8a5a30" stroke-width="4"/><path d="M16 22h18M16 30h26" stroke="#fffbea" stroke-width="3" stroke-linecap="round"/><path d="M14 50h36" stroke="#8a5a30" stroke-width="5" stroke-linecap="round"/>',
    corridor: '<path d="M8 8h48v48H8z" fill="#f0d9a8"/><path d="M8 56 24 38V22L8 8M56 56 40 38V22L56 8" fill="#d9b478"/><path d="M24 22h16v16H24z" fill="#fff6da"/><path d="M29 26h6v12h-6z" fill="#8a5a30"/>',
    library: '<path d="M8 50h48" stroke="#8a5a30" stroke-width="5" stroke-linecap="round"/><path d="M12 16h9v31h-9z" fill="#c8553d"/><path d="M23 10h9v37h-9z" fill="#3f6fa8"/><path d="M34 19h8v28h-8z" fill="#e0a93b"/><path d="m44 20 8-2 6 28-8 2z" fill="#4d8f63"/>',
    stairs: '<path d="M6 54V44h12V34h12V24h12V14h16v40z" fill="#d9b478" stroke="#8a5a30" stroke-width="3" stroke-linejoin="round"/><path d="M6 22q8-8 16 0t14-6M8 32q5-5 10 0" fill="none" stroke="#5d9fc4" stroke-width="3" stroke-linecap="round"/>',
    forest: '<path d="M20 8 34 34H6z" fill="#4d8f63"/><path d="M18 34h5v14h-5z" fill="#8a5a30"/><path d="M44 14 58 40H30z" fill="#3b7350"/><path d="M42 40h5v10h-5z" fill="#8a5a30"/><path d="M4 46q9-6 18 0t18 0 20 0M10 55q8-5 16 0t16 0 12 0" fill="none" stroke="#e8f1ee" stroke-width="4" stroke-linecap="round"/>',
    hall: '<path d="M6 26 32 8l26 18z" fill="#c8553d"/><path d="M10 28h44v24H10z" fill="#fff1cf"/><path d="M15 28h6v24h-6zM43 28h6v24h-6z" fill="#d9b478"/><path d="M26 34q6-7 12 0v18H26z" fill="#8a5a30"/><path d="M6 54h52" stroke="#8a5a30" stroke-width="4" stroke-linecap="round"/>',
  };
  const LOCK = '<svg class="lk" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V8a5 5 0 0 1 10 0v3" fill="none" stroke="#fffbea" stroke-width="2.6"/><rect x="5" y="11" width="14" height="10" rx="2" fill="#fffbea"/></svg>';
  let note = '', from = null, showNew = [];

  function draw(focus) {
    const s = Logic.schoolInfo(U.st), here = s.places.find(p => p.here), tired = s.on && s.ap < GD.SCHOOL.moveCost;
    const msg = note || (!s.on ? '등교하면 열린 장소로 이동할 수 있어요.' : tired ? '오늘 행동력을 다 썼어요. 하교하면 바로 다음 날이 돼요.' : '가고 싶은 장소를 골라요. 이동할 때마다 행동력을 1 써요.');
    const spot = p => `<button type="button" class="spot ${p.open ? '' : 'locked'} ${p.here ? 'here' : ''}" data-place="${p.id}" style="left:${p.at[0]}%;top:${p.at[1]}%" ${p.here ? 'aria-current="location"' : ''} ${p.open && s.on ? '' : 'aria-disabled="true"'}>
      <span class="pic"><svg viewBox="0 0 64 64" aria-hidden="true">${ICON[p.id] || ''}</svg>${p.open ? '' : LOCK}</span><b>${U.esc(p.name)}</b>${p.here ? '<small>지금 여기</small>' : !p.open ? `<small>${p.left}칸 남음</small>` : showNew.includes(p.id) ? '<small class="new">새로 열림</small>' : ''}</button>`;
    view.innerHTML = `<header class="shd"><h2>학교 지도</h2><span class="day">${s.day}일차</span>
        <span class="ap"><span>행동력</span><span class="pips" aria-hidden="true">${Array.from({ length: CAP }, (_, i) => `<i class="${i < s.ap ? 'on' : ''}"></i>`).join('')}</span><b>${s.ap} / ${CAP}</b></span></header>
      <div class="snext"><span>${`바인더 ${s.count} / ${GD.SCHOOL.slots}칸`}</span><span class="bar" aria-hidden="true"><i style="width:${s.next ? Math.min(100, s.count / s.next.need * 100) : 100}%"></i></span>
        ${s.next ? `<span>다음 장소</span><b>${U.esc(s.next.name)}</b><span>${s.next.left}칸 더 모으면 열려요</span>` : '<b>모든 장소가 열렸어요</b>'}</div>
      <div class="field"><svg class="road" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M50 74Q38 78 25 66Q12 52 14 30M25 66Q36 48 40 24M50 74Q62 78 74 68Q86 52 85 28"/></svg>${s.places.map(spot).join('')}<span class="me" hidden aria-hidden="true"></span></div>
      <footer class="sft"><p role="status">${here && !note ? `<b>${U.esc(here.name)}</b><span>${U.esc(here.text)}</span>` : ''}<span>${msg}</span></p>
        <button type="button" class="${s.on ? 'sbk' : 'ego'} ${tired ? 'call' : ''}" data-day>${s.on ? '하교하기' : '등교하기'}</button></footer>`;
    walk(here);
    if (focus) view.querySelector(focus)?.focus({ preventScroll: true });
  }
  // 나를 나타내는 표시가 앞 장소에서 새 장소로 걸어간다. 저장은 이미 끝났으므로 도중에 닫아도 된다
  function walk(here) {
    const me = view.querySelector('.me'); if (!here) { from = null; return; }
    const put = p => { me.style.left = p.at[0] + '%'; me.style.top = p.at[1] + '%'; };
    me.hidden = false; put(from || here);
    if (from && from.id !== here.id) { me.getBoundingClientRect(); put(here); }
    from = here;
  }
  function open() {
    if (U.phase !== 'idle') { U.chalk('카드를 다 정리한 뒤에 학교 지도를 펼 수 있어요'); return; }
    document.querySelectorAll('.modal').forEach(m => m.classList.remove('on'));
    const s = Logic.schoolOf(U.st); showNew = s.news.slice(); s.news = [];
    note = ''; from = null; U.tags();   // tags()가 열린 지도를 다시 그리면 포커스가 풀리므로 창을 열기 전에 부른다
    modal.classList.add('on'); draw('[data-day]'); Sfx.play('pick');
  }
  view.addEventListener('click', e => {
    const st = U.st, place = e.target.closest('[data-place]'); note = '';
    if (e.target.closest('[data-day]')) {
      if (!Logic.goHome(st)) Logic.goSchool(st);
      showNew = []; U.save(); Sfx.play('flip'); draw('[data-day]'); return;
    }
    if (!place) return;
    const id = place.dataset.place, why = Logic.visitPlace(st, id);
    if (why === 'locked' || why === 'home' && !Logic.schoolOf(st).open.includes(id)) note = '아직 잠긴 장소예요. 바인더 칸을 더 채워 봐요.';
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
