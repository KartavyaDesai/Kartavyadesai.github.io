// Footer portal: a tiny magic doorway with swirling light. Hover/approach shows a hint; a click opens a
// random article from the reading list in a new tab. It is a real <a target="_blank">,
// so popup blockers, keyboard (Enter) and touch all behave like a normal link.
// Independent of the page renderer: needs the footer element, a function returning
// the reading entries, and one returning the UI strings.

const CONFIG = { proximity: 56, warpMs: 700 }; // px at which the cursor "wakes" the portal

export function initPortal({ footer, getEntries, getStrings }) {
    const row = footer.querySelector('.footer-row') || footer;

    const a = document.createElement('a');
    a.className = 'portal';
    a.target = '_blank';
    a.rel = 'noopener';
    a.innerHTML =
        '<span class="portal-door"><span class="portal-swirl"></span><span class="portal-swirl portal-swirl--b"></span>' +
        '<i class="portal-spark"></i><i class="portal-spark"></i><i class="portal-spark"></i></span>';
    const hint = document.createElement('span');
    hint.className = 'portal-hint';
    hint.setAttribute('aria-hidden', 'true');
    row.append(a, hint);

    let current = null;
    const pool = () => getEntries().filter((e) => e && e.title && e.url);

    function pickEntry() {
        const p = pool();
        if (!p.length) return null;
        const choices = p.length > 1 ? p.filter((e) => e.url !== current?.url) : p;
        return choices[Math.floor(Math.random() * choices.length)];
    }

    function fill() {
        const s = getStrings();
        const p = pool();
        a.hidden = hint.hidden = !p.length;
        a.setAttribute('aria-label', s.label || 'Portal');
        hint.textContent = s.hint || '';
        if (!current || !p.some((e) => e.url === current.url)) current = pickEntry();
        if (current) a.href = current.url;
    }

    // The new href is set during the click, before the browser follows the link.
    a.addEventListener('click', () => {
        current = pickEntry() || current;
        if (current) a.href = current.url;
        a.classList.add('is-warp');
        setTimeout(() => {
            a.classList.remove('is-warp');
            current = pickEntry() || current;
            if (current) a.href = current.url;
        }, CONFIG.warpMs);
    });

    const near = (on) => a.classList.toggle('is-near', on);
    a.addEventListener('mouseenter', () => near(true));
    a.addEventListener('mouseleave', () => near(false));
    a.addEventListener('focus', () => near(true));
    a.addEventListener('blur', () => near(false));

    let queued = false;
    document.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'touch' || queued || a.hidden) return;
        queued = true;
        requestAnimationFrame(() => {
            queued = false;
            const r = a.getBoundingClientRect();
            const d = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2));
            near(d < CONFIG.proximity || a.matches(':focus-visible'));
        });
    });

    // No hover on touch devices: reveal the hint when the footer scrolls into view.
    if (matchMedia('(hover: none)').matches && 'IntersectionObserver' in window) {
        new IntersectionObserver((entries, obs) => {
            if (entries.some((e) => e.isIntersecting)) {
                setTimeout(() => near(true), 600);
                obs.disconnect();
            }
        }, { threshold: 1 }).observe(a);
    }

    return { refresh: fill };
}
