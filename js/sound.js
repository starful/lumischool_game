/* 효과음: 파일 없이 Web Audio로 만든다. Steam판에서 진짜 효과음 파일로 바꿀 때는 play()만 고치면 된다. */
window.Sfx = (() => {
  const SFX_VOLUME = .52;
  let ac = null, on = true;
  try { on = localStorage.getItem('lumina-sound') !== 'off'; } catch (e) {}
  const ctx = () => { if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } } if (ac.state === 'suspended') ac.resume(); return ac; };
  function tone(freq, t0, dur, type = 'sine', vol = .15, slide = 0) {
    const a = ctx(); if (!a) return;
    const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + t0;
    o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * SFX_VOLUME, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + .05);
  }
  function noise(t0, dur, vol = .2, from = 3000, to = 800, q = .8) {
    const a = ctx(); if (!a) return;
    const len = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(), t = a.currentTime + t0;
    f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(vol * SFX_VOLUME, t); s.buffer = buf; s.connect(f).connect(g).connect(a.destination); s.start(t);
  }
  const S = {
    pick: () => { noise(0, .12, .12, 2000, 1200); tone(520, 0, .1, 'triangle', .08); },
    scratch: () => noise(0, .05, .05, 2500, 2000, 2),
    rip: () => { for (let i = 0; i < 7; i++) noise(i * .045, .07, .22, 4200 - i * 300, 1500, 1.5); },
    deal: () => noise(0, .08, .1, 1500, 900),
    flip: () => { noise(0, .09, .12, 2600, 1200); },
    thud: () => { tone(140, 0, .25, 'sine', .25, .5); noise(0, .1, .08, 400, 200); },
    rare: () => [880, 1175, 1568].forEach((f, i) => tone(f, i * .07, .35, 'sine', .1)),
    hero: () => { [660, 880, 1100, 1320, 1760].forEach((f, i) => tone(f, i * .06, .5, 'triangle', .09)); },
    legend: () => { [523, 659, 784, 1047].forEach(f => tone(f, 0, 1.4, 'triangle', .08)); [1568, 2093, 2637].forEach((f, i) => tone(f, .25 + i * .1, .6, 'sine', .07)); },
    shiny: () => [1319, 1568, 1760, 2093, 2637].forEach((f, i) => tone(f, i * .05, .3, 'sine', .07)),
    charge: () => tone(220, 0, .9, 'sawtooth', .04, 3),
    coin: () => { tone(1568, 0, .12, 'square', .05); tone(2093, .07, .25, 'square', .05); },
    suck: () => { noise(0, .25, .12, 600, 3000); tone(300, 0, .2, 'sine', .08, 2.5); },
    no: () => { tone(220, 0, .12, 'square', .06); tone(180, .1, .16, 'square', .06); },
    lid: () => { tone(160, 0, .1, 'square', .08); noise(0, .06, .1, 900, 500); },
    box: () => { for (let i = 0; i < 4; i++) noise(i * .12, .08, .15, 700, 400); },
    pop: () => tone(600, 0, .12, 'sine', .12, 1.8),
    boom: () => { tone(120, 0, .7, 'sine', .55, .3); tone(60, 0, .9, 'sine', .45, .5); noise(0, .35, .45, 900, 300, 1); noise(0, .08, .35, 7000, 3000, 2); },
    hammer: () => { noise(0, .05, .3, 5000, 2200, 1.2); tone(1760, 0, .35, 'triangle', .11); tone(2640, 0, .22, 'sine', .06); },
    heart: () => { tone(62, 0, .16, 'sine', .45, .8); tone(56, .2, .16, 'sine', .32, .8); },
    shatter: () => { for (let i = 0; i < 6; i++) noise(i * .03, .1, .18, 6000 - i * 500, 2500, 3); tone(320, 0, .45, 'sine', .08, .4); },
    dust: () => [2637, 3136, 3520, 4186].forEach((f, i) => tone(f, i * .05, .25, 'sine', .04)),
    tick: () => tone(1200, 0, .05, 'square', .035),
  };
  return {
    play: n => { if (on && S[n]) try { S[n](); } catch (e) {} },
    toggle: () => { on = !on; try { localStorage.setItem('lumina-sound', on ? 'on' : 'off'); } catch (e) {} return on; },
    get on() { return on; },
  };
})();
