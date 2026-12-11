/**
 * Translation lookup. Keys are flat dotted strings in i18n/<lang>.json.
 * WordPress equivalent: __( 'Text', 'proanima' ) / _n() / esc_html__(); a key maps to the English source string,
 * or keep the keys and use a small wrapper such as pa_t( 'nav.animals' ) backed by the same JSON files.
 */
export function createTranslator({ lang, dictionaries, defaultLang, fallbackLang, locale, issues }) {
  const plural = new Intl.PluralRules(locale);
  const chain = [lang, fallbackLang, defaultLang].filter((l, i, a) => l && dictionaries[l] && a.indexOf(l) === i);

  function raw(key) {
    for (const l of chain) {
      if (Object.hasOwn(dictionaries[l], key)) {
        if (l !== lang) issues.push(`[i18n] "${key}" missing in ${lang}, using ${l}`);
        return dictionaries[l][key];
      }
    }
    return undefined;
  }

  function has(key) {
    return chain.some((l) => Object.hasOwn(dictionaries[l], key));
  }

  function t(key, vars = {}) {
    let resolvedKey = key;
    if (vars.count !== undefined) {
      const category = plural.select(vars.count);
      resolvedKey = [`${key}_${category}`, `${key}_other`, key].find(has);
    }
    const value = resolvedKey === undefined ? undefined : raw(resolvedKey);
    if (value === undefined) {
      issues.push(`[i18n] missing key "${key}" for ${lang}`);
      return `[[${key}]]`;
    }
    return value.replace(/\{(\w+)\}/g, (match, name) => (vars[name] !== undefined ? String(vars[name]) : match));
  }

  /** Returns { one: "...", few: "...", other: "..." } for all plural forms that exist for a key. */
  t.forms = (key) => {
    const forms = {};
    for (const cat of ['zero', 'one', 'two', 'few', 'many', 'other']) {
      if (has(`${key}_${cat}`)) forms[cat] = raw(`${key}_${cat}`);
    }
    return forms;
  };
  t.has = has;
  t.lang = lang;
  return t;
}
