const AtlasLocale = (() => {
  const key = 'virtual-cell-atlas.language';
  const valid = value => value === 'en' || value === 'zh-CN';
  const preference = () => {
    try { return localStorage.getItem(key); } catch { return null; }
  };
  const browser = (navigator.language || '').startsWith('zh') ? 'zh-CN' : 'en';
  const saved = preference();
  let language = valid(saved) ? saved : browser;

  function set(value) {
    if (!valid(value)) return;
    language = value;
    try { localStorage.setItem(key, value); } catch { /* The current page can still switch. */ }
  }

  function text(value, variables) {
    if (value === null || value === undefined) return '';
    const phrase = language === 'zh-CN' && Object.hasOwn(ZH, value) ? ZH[value] : String(value);
    return variables ? phrase.replace(/\{([a-z]+)\}/g, (_, name) => variables[name] ?? '') : phrase;
  }

  return {get language() { return language; }, set, text};
})();
