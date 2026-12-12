// Top navigation: in-page anchors on the homepage, a "back" link elsewhere.

const ANCHORS = ['about', 'experience', 'projects', 'reading', 'connect'];

export function renderNav(container, { ui, page, homeUrl }, el) {
    container.setAttribute('aria-label', ui.navLabel || 'Main navigation');
    if (page === 'home') {
        container.replaceChildren(...ANCHORS.filter((k) => ui.nav?.[k]).map((k) => el('a', { href: `#${k}` }, ui.nav[k])));
    } else {
        container.replaceChildren(el('a', { href: homeUrl }, ui.labels.backHome));
    }
}
