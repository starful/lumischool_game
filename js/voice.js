/* Short game reactions. Story videos intentionally have no voiceover. */
window.GameVoice = (() => {
  const base = new URL('../audio/voices/', document.currentScript.src);
  const files = {
    hwiri: ['whiri_ro-ro', 'whiri_ro-ro'],
    mungge: ['mungae_seohee', 'mungae_seohee'],
    system: ['system_gaeul', 'system_gaeul'],
    pongStory: ['pong_story_juwan', 'pong_story_juwan'],
    hwiriStory: ['hwiri_story_roro', 'hwiri_story_roro'],
    munggeStory: ['mungge_story_seohee', 'mungge_story_seohee']
  };
  const events = {
    hwiri: { enter: 1, skill: 2, help: 3, hurt: 4, win: 5 },
    mungge: { enter: 3, skill: 1, help: 2, hurt: 4, win: 5 },
    system: { select: 1, new: 2, enhance: 3, start: 4, win: 5 }
  };
  let playing = null, last = -Infinity;
  const recent = new Map();
  function enabled() {
    if (window.Sfx) return Sfx.on;
    try { return localStorage.getItem('lumina-sound') !== 'off'; } catch { return true; }
  }
  function stop() {
    if (playing) { playing.pause(); playing = null; }
  }
  function start(who, n) {
    const [dir, stem] = files[who];
    const audio = new Audio(new URL(dir + '/' + stem + '_' + String(n).padStart(2, '0') + '.wav', base).href);
    audio.volume = .42;
    stop(); playing = audio;
    audio.onended = () => { if (playing === audio) playing = null; };
    return audio.play().then(() => true, error => {
      if (playing === audio) playing = null;
      console.warn('Voice playback failed', error);
      return false;
    });
  }
  function preview(who) {
    if (!files[who] || !enabled()) return Promise.resolve(false);
    return start(who, 1);
  }
  function play(who, event) {
    const n = events[who]?.[event];
    if (!n || !enabled()) return;
    if (window.parent !== window) {
      window.parent.postMessage({ type: 'lumina-voice', who, event }, '*');
      return;
    }
    const now = performance.now(), key = who + ':' + event;
    if (now - last < 2400 || now - (recent.get(key) ?? -Infinity) < 12000) return;
    last = now; recent.set(key, now);
    return start(who, n);
  }
  function chapter(n, sid = 'pong') {
    const voice = { pong: 'pongStory', hwiri: 'hwiriStory', mungge: 'munggeStory' }[sid];
    if (!voice || !Number.isInteger(n) || n < 1 || n > 12 || !enabled()) return;
    const key = voice + ':' + n, now = performance.now();
    if (now - (recent.get(key) ?? -Infinity) < 10000) return;
    recent.set(key, now);
    return start(voice, n);
  }
  return { play, stop, preview, chapter };
})();
