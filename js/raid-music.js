/* Embedded raids use the parent game's BGM. Standalone raids play locally. */
(() => {
  if (window.parent !== window) return;
  const src = new URL('../audio/bgm/raid.mp3', document.currentScript.src).href;
  const music = new Audio(src);
  music.loop = true;
  music.volume = .32;
  let on = true;
  try { on = localStorage.getItem('lumina-sound') !== 'off'; } catch {}
  const button = document.createElement('button');
  button.type = 'button';
  button.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:1000;padding:8px 12px;border:1px solid #729182;border-radius:12px;background:#253d35;color:#fff0cf;font:14px system-ui;cursor:pointer';
  function label() {
    button.textContent = on ? '♪ 음악 켜짐' : '♪ 음악 꺼짐';
    button.setAttribute('aria-pressed', String(on));
  }
  function play() {
    if (on && music.paused) music.play().catch(() => {});
  }
  button.onclick = () => {
    on = !on;
    try { localStorage.setItem('lumina-sound', on ? 'on' : 'off'); } catch {}
    if (on) play(); else music.pause();
    label();
  };
  label();
  document.body.appendChild(button);
  addEventListener('pointerdown', play, true);
  addEventListener('keydown', play, true);
  play();
})();
