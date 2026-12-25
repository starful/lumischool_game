/* 배경 음악: 화면에 맞춰 곡을 바꾼다. 소리 버튼(♪)으로 효과음과 함께 꺼진다.
   곡 파일은 audio/bgm/ 안에 있다. 곡을 바꾸려면 같은 이름으로 파일만 바꿔 넣으면 된다.
   desk 책상·팩 개봉 / school 학교 일상(매점·바인더·강화실) / story 이야기 / battle 카드 대결 / raid 보스 레이드 / theme_<정령> 정령 주제곡 */
window.Bgm = (() => {
  const FILES = { desk: 'audio/bgm/desk.mp3', school: 'audio/bgm/school.mp3', story: 'audio/bgm/story.mp3', battle: 'audio/bgm/battle.mp3', raid: 'audio/bgm/raid.mp3', theme_pong: 'audio/bgm/theme_pong.mp3' };
  const VOL = .32, $ = s => document.querySelector(s);
  const a = new Audio(); a.loop = true; a.preload = 'auto'; a.volume = VOL;
  let cur = null, want = 'desk', blocked = false, held = false, fadeT = 0, override = null;
  const broken = new Set();
  a.addEventListener('error', () => { if (cur) broken.add(cur); });

  function fadeTo(v, ms, then) {
    clearInterval(fadeT); const from = a.volume, t0 = performance.now();
    fadeT = setInterval(() => { const k = Math.min(1, (performance.now() - t0) / ms); a.volume = from + (v - from) * k; if (k >= 1) { clearInterval(fadeT); then && then(); } }, 30);
  }
  // 부를 때마다 번호(gen)를 올려, 늦게 끝난 예전 페이드가 새 곡을 멈추지 못하게 한다
  let gen = 0;
  function apply() {
    const g = ++gen, name = override || want;
    if (!Sfx.on || held || !FILES[name] || broken.has(name)) { if (!a.paused) fadeTo(0, 300, () => { if (g === gen) a.pause(); }); return; }
    const start = () => {
      if (g !== gen) return;
      if (cur !== name) { cur = name; a.volume = 0; a.src = FILES[name]; }
      const p = a.play();
      if (p && p.then) p.then(() => { blocked = false; if (g === gen) fadeTo(VOL, 600); }).catch(() => { blocked = true; });
    };
    if (cur === name || a.paused) start(); else fadeTo(0, 350, start);
  }
  // 화면을 보고 지금 틀 곡을 정한다
  function scene() {
    const on = id => $(id)?.classList.contains('on');
    if ($('#battle') && !$('#battle').hidden) return 'battle';
    if (on('#storyModal')) return (window.Book && Book.music()) || 'story';
    if (on('#binderModal') || on('#shopModal') || on('#enhModal') || on('#bigModal') || on('#schoolModal')) return 'school';
    return 'desk';
  }
  let raf = 0;
  const check = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { const s = scene(); if (s !== want) { want = s; apply(); } }); };
  new MutationObserver(check).observe(document.getElementById('stage'), { subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] });
  // 브라우저는 사람이 누르기 전에는 소리를 막는다: 처음 누를 때 다시 튼다
  addEventListener('pointerdown', () => { if (blocked || (a.paused && Sfx.on && !held)) apply(); }, true);
  // 소리 버튼: 효과음이 바뀐 뒤에 따라간다
  document.getElementById('bSound')?.addEventListener('click', () => setTimeout(apply, 0));

  return {
    hold(v) { held = v; apply(); },                      // 영상 볼 때 잠시 멈춤
    force(name) { override = name; apply(); },           // 특정 곡 (없애려면 null)
    refresh: check, get current() { return cur; }, get want() { return override || want; }, get playing() { return !a.paused; }, FILES,
  };
})();
