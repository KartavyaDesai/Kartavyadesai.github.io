// Language detection, persistence and the toggle UI.

export const LANGS = ['en', 'de'];
const NAMES = { en: 'English', de: 'Deutsch' }; // button labels are the same in every language
const KEY = 'portfolio-lang';

export function getInitialLang() {
    try {
        const saved = localStorage.getItem(KEY);
        if (LANGS.includes(saved)) return saved;
    } catch (_) {}
    const prefs = navigator.languages?.length ? navigator.languages : [navigator.language];
    const lang = String(prefs[0] || '').toLowerCase().startsWith('de') ? 'de' : 'en';
    saveLang(lang);
    return lang;
}

export function saveLang(lang) {
    try {
        localStorage.setItem(KEY, lang);
    } catch (_) {}
}

export function renderToggle(container, ui, current, onChange, el) {
    container.setAttribute('aria-label', ui.lang?.label || 'Language');
    const btn = (lang) =>
        el('button', { type: 'button', lang, 'aria-pressed': String(lang === current), onclick: () => lang !== current && onChange(lang) }, NAMES[lang]);
    container.replaceChildren(btn('en'), el('span', { 'aria-hidden': 'true' }, '/'), btn('de'));
}
