// Keep game identifiers and save data in their original form. Translate only display text.
window.LuminaI18n = (() => {
  const languages = ['en', 'ja', 'zh-CN', 'ko'];
  const key = 'lumina-language';
  const messages = window.LuminaMessages;
  function initialLanguage() {
    try {
      if (window.parent !== window && window.parent.LuminaI18n) return window.parent.LuminaI18n.language;
      const saved = localStorage.getItem(key);
      if (languages.includes(saved)) return saved;
    } catch {}
    const base = navigator.language.split('-')[0];
    return base === 'zh' ? 'zh-CN' : languages.includes(base) ? base : 'en';
  }
  let language = initialLanguage();
  const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const phrases = Object.keys(messages).sort((a,b) => b.length - a.length);
  // Match the longest phrase first, including numeric placeholders. This keeps
  // counters inside a longer sentence from being translated in isolation.
  const templates = new Map();
  const terms = new RegExp(phrases.map(k => {
    const pattern = k.split(/\{\d\}/).map(escape).join('[0-9]+');
    if (k.includes('{')) templates.set(k, new RegExp('^' + pattern.replaceAll('[0-9]+', '([0-9]+)') + '$'));
    return pattern;
  }).join('|'), 'g');
  const korean = /[가-힣]/;
  function t(source) {
    if (language === 'ko' || !korean.test(source)) return source;
    const index = languages.indexOf(language);
    if (Object.hasOwn(messages, source)) return messages[source][index];
    const result = source.replace(terms, phrase => {
      if (Object.hasOwn(messages, phrase)) return messages[phrase][index];
      for (const [k, pattern] of templates) {
        const match = phrase.match(pattern);
        if (!match) continue;
        return messages[k][index].replace(/\{(\d)\}/g, (_, n) => match[Number(n) + 1]);
      }
      return phrase;
    });
    // Leave unknown sentences intact instead of translating individual syllables.
    return korean.test(result) ? source : result;
  }

  // Retain source strings for live language changes without rebuilding the board.
  const originals = new WeakMap();
  const attrs = ['aria-label', 'title', 'alt', 'data-collection-label'];
  function update(node, attr) {
    const value = attr ? node.getAttribute(attr) : node.data;
    if (!value) return;
    const record = originals.get(node) || {};
    const old = record[attr];
    const source = old && old.display === value ? old.source : value;
    if (!korean.test(source)) return;
    const display = t(source);
    record[attr] = {source, display};
    originals.set(node, record);
    if (display === value) return;
    if (attr) node.setAttribute(attr, display);
    else node.data = display;
  }
  function visit(node) {
    if (node.nodeType === Node.TEXT_NODE) return update(node);
    if (node.nodeType !== Node.ELEMENT_NODE || node.matches('script,style,#storyView,[data-language]')) return;
    for (const attr of attrs) if (node.hasAttribute(attr)) update(node, attr);
    for (const child of node.childNodes) visit(child);
  }
  const observer = new MutationObserver(changes => {
    for (const change of changes) {
      const el = change.target.parentElement;
      if (!el || el.closest('#storyView,script,style,[data-language]')) continue;
      if (change.type === 'attributes') update(change.target, change.attributeName);
      else if (change.type === 'characterData') update(change.target);
      else if (!change.target.matches('#storyView,script,style,[data-language]')) {
        for (const child of change.addedNodes) visit(child);
      }
    }
  });
  function apply(next) {
    if (!languages.includes(next)) return;
    observer.disconnect();
    if (language !== next) window.GameVoice?.resetLanguage?.();
    language = next;
    document.documentElement.lang = next;
    document.querySelectorAll('[data-language]').forEach(select => select.value = next);
    visit(document.documentElement);
    if (language !== 'ko') observer.observe(document.documentElement, {
      subtree:true, childList:true, characterData:true, attributeFilter:attrs
    });
  }
  document.documentElement.lang = language;
  document.addEventListener('DOMContentLoaded', () => {
    const picker = document.querySelector('[data-language]');
    if (picker) {
      const header = document.querySelector('#compactHome header');
      if (header) header.append(picker.parentElement.cloneNode(true));
      document.querySelectorAll('[data-language]').forEach(select => {
        select.addEventListener('change', () => {
          try { localStorage.setItem(key, select.value); } catch {}
          apply(select.value);
        });
      });
    }
    apply(language);
  });
  return {t, get language() { return language; }};
})();
