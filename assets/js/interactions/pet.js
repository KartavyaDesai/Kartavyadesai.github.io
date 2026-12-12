// Pixel-art fox companion. Self-contained: sprite sheet (assets/images/fox.png, 15 frames
// of 32×32), a small state machine, speech bubbles and a name saved in localStorage.
// Tweak behaviour in CONFIG; messages live in the UI JSON (ui.pet).
//
// Frames: 0 stand · 1 tail-wag · 2 blink · 3 ear-flick · 4-7 walk · 8 sit · 9 head-tilt
//         10-11 notebook · 12-13 sleep · 14 jump

const CONFIG = {
    startDelay: 2500,
    zoneWidth: 180, // px: the fox only ever roams this far, counted from the bottom-right corner
    speed: 14, // px/s
    messageMs: 3800,
    messageGapMs: 9000, // minimum pause between unprompted messages
    duration: { idle: [3000, 6000], walk: [5000, 10000], think: [4500, 7000], work: [8000, 13000], sleep: [10000, 16000] },
    next: {
        idle: { walk: 4, think: 2, work: 2, sleep: 1 },
        walk: { idle: 3, think: 2, work: 1 },
        think: { idle: 2, work: 2, walk: 2 },
        work: { idle: 3, walk: 2 },
        sleep: { idle: 1 },
    },
    // chance of saying something when entering a state ("wake" = after sleep)
    chance: { walk: 0.25, think: 0.7, work: 0.35, sleep: 1, wake: 1, idle: 0 },
};
const KEY = 'portfolio-fox';
const F = { stand: 0, wag: 1, blink: 2, ear: 3, walk: [4, 5, 6, 7], sit: 8, tilt: 9, work: [10, 11], sleep: [12, 13], jump: 14 };

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const any = (list) => (list && list.length ? list[Math.floor(Math.random() * list.length)] : '');
function pick(weights) {
    const e = Object.entries(weights);
    let r = e.reduce((s, [, w]) => s + w, 0) * Math.random();
    for (const [k, w] of e) if ((r -= w) <= 0) return k;
    return e[0][0];
}
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (_) { return {}; } };
const save = (m) => { try { localStorage.setItem(KEY, JSON.stringify(m)); } catch (_) {} };

export function initPet({ getStrings }) {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const mem = load(); // { met: true, name: "…" }
    const text = () => getStrings()?.pet || {};
    const fmt = (s) => String(s || '').replace('{name}', mem.name || '');

    const node = document.createElement('div');
    node.className = 'pet';
    node.innerHTML = `
      <div class="fox-bubble"><span class="fox-text" aria-hidden="true"></span>
        <form class="fox-form"><input type="text" maxlength="16" autocomplete="off" /><button type="submit"></button></form></div>
      <div class="fox-z" aria-hidden="true"></div>
      <div class="fox-flip" aria-hidden="true"><div class="fox-sprite"></div></div>`;
    const sprite = node.querySelector('.fox-sprite');
    const bubble = node.querySelector('.fox-bubble');
    const bubbleText = node.querySelector('.fox-text');
    const form = node.querySelector('.fox-form');
    const input = form.querySelector('input');
    const okBtn = form.querySelector('button');

    let x = 0, z0 = 0, z1 = 0, dir = 1, state = 'idle', prev = 'idle', until = 0, last = 0;
    let busy = false, reactUntil = 0, lastSay = 0, frame = -1, raf = 0;
    let micro = { at: 0, until: 0, kind: '' }, hideT = 0, reactT = 0;

    // ---- placement: a small zone at the bottom edge, outside the text column ----
    function layout() {
        const page = document.querySelector('.page');
        const w = node.offsetWidth || 48;
        const pr = page ? page.getBoundingClientRect() : { right: innerWidth };
        // Wide screens: roam in the margin beside the text, so it never covers anything.
        // Narrow screens: sit at the very end of the page, in space reserved for it.
        const doc = innerWidth - pr.right < w + 28;
        node.classList.toggle('pet--doc', doc);
        document.body.classList.toggle('has-fox-room', doc);
        // anchored to the bottom-right corner: the fox roams the last `zoneWidth` px
        z1 = innerWidth - w - (doc ? 16 : 14);
        z0 = Math.max(doc ? 16 : pr.right + 14, z1 - CONFIG.zoneWidth);
        x = clamp(x, z0, Math.max(z0, z1));
        apply();
    }
    function apply() {
        node.style.transform = `translate3d(${Math.round(x)}px,0,0)`;
        node.style.setProperty('--dir', dir);
    }
    function setFrame(n) {
        if (n !== frame) { frame = n; sprite.style.setProperty('--f', n); }
    }

    // ---- speech ----
    function show(msg, ms, opts = {}) {
        clearTimeout(hideT);
        bubbleText.textContent = msg;
        bubble.classList.toggle('has-form', !!opts.form);
        bubble.classList.toggle('think', !!opts.think);
        bubble.classList.add('is-on');
        // keep the bubble inside the viewport and its notch above the fox
        const r = node.getBoundingClientRect();
        const bw = bubble.offsetWidth;
        const left = clamp((r.width - bw) / 2, 8 - r.left, innerWidth - 8 - bw - r.left);
        bubble.style.left = left + 'px';
        bubble.style.setProperty('--tail', clamp(r.width / 2 - left - 2, 6, bw - 10) + 'px');
        if (ms) hideT = setTimeout(hide, ms);
    }
    function hide() { bubble.classList.remove('is-on', 'has-form', 'think'); }
    function maybeSay(key, force) {
        const now = performance.now();
        if (busy || (!force && (Math.random() > (CONFIG.chance[key] ?? 0) || now - lastSay < CONFIG.messageGapMs))) return;
        const msg = fmt(any(text()[key]));
        if (!msg) return;
        lastSay = now;
        if (key === 'think' && Math.random() < 0.5) {
            show('…', 1400, { think: true });
            setTimeout(() => !busy && show(msg, CONFIG.messageMs), 1500);
        } else show(msg, CONFIG.messageMs);
    }

    // ---- state machine ----
    function enter(s, now = performance.now()) {
        prev = state; state = s;
        node.dataset.state = s;
        const [a, b] = CONFIG.duration[s];
        until = now + rand(a, b);
        if (s === 'walk' && Math.random() < 0.5) dir *= -1;
        maybeSay(prev === 'sleep' ? 'wake' : s);
        schedMicro(now);
    }
    function schedMicro(now) { micro = { at: now + rand(1500, 4000), until: 0, kind: '' }; }

    function frameFor(now) {
        if (now < reactUntil) return now < reactUntil - 1600 + 450 ? F.jump : Math.floor(now / 160) % 2 ? F.wag : F.stand;
        switch (state) {
            case 'walk': return F.walk[Math.floor(now / 140) % 4];
            case 'think': return Math.floor(now / 1700) % 2 ? F.tilt : F.sit;
            case 'work': return F.work[Math.floor(now / 380) % 2];
            case 'sleep': return F.sleep[Math.floor(now / 1000) % 2];
        }
        // idle: occasional blink, ear flick or tail wag
        if (now >= micro.at && !micro.until) {
            const kind = any(['blink', 'blink', 'ear', 'wag']);
            micro = { ...micro, kind, until: now + (kind === 'blink' ? 160 : kind === 'ear' ? 260 : 1000) };
        }
        if (micro.until) {
            if (now > micro.until) schedMicro(now);
            else return micro.kind === 'wag' ? (Math.floor(now / 180) % 2 ? F.wag : F.stand) : F[micro.kind];
        }
        return F.stand;
    }

    function tick(now) {
        const dt = Math.min(now - last, 100) / 1000;
        last = now;
        if (!busy && now >= until) enter(pick(CONFIG.next[state]), now);
        if (state === 'walk' && !busy && now > reactUntil) {
            x += dir * CONFIG.speed * dt;
            if (x <= z0 || x >= z1) { x = clamp(x, z0, z1); dir *= -1; }
            else if (Math.random() < dt * 0.1) dir *= -1;
            apply();
        }
        setFrame(frameFor(now));
        raf = requestAnimationFrame(tick);
    }

    // ---- interaction (the fox ignores pointer events; clicks are matched by position) ----
    function react() {
        if (busy) return;
        if (!mem.met) return meet();
        if (state === 'sleep') enter('idle');
        node.classList.add('react');
        reactUntil = performance.now() + 1600;
        clearTimeout(reactT);
        reactT = setTimeout(() => node.classList.remove('react'), 450);
        show(fmt(any(mem.name ? text().clickNamed : text().click)), CONFIG.messageMs);
        lastSay = performance.now();
    }

    function meet() {
        busy = true;
        enter('idle');
        input.placeholder = text().namePlaceholder || '';
        input.setAttribute('aria-label', text().nameLabel || '');
        okBtn.textContent = text().nameOk || 'OK';
        show(text().intro || '', 0, { form: true });
        setTimeout(() => input.focus({ preventScroll: true }), 50);
    }
    function finishMeet(name) {
        mem.met = true;
        if (name) mem.name = name;
        save(mem);
        busy = false;
        input.blur();
        if (name) show(fmt(text().named), CONFIG.messageMs); else hide();
        lastSay = performance.now();
        reactUntil = performance.now() + 1600;
        if (!reduced) node.classList.add('react'), setTimeout(() => node.classList.remove('react'), 450);
    }
    form.addEventListener('submit', (e) => { e.preventDefault(); finishMeet(input.value.trim().slice(0, 16)); });
    input.addEventListener('keydown', (e) => { if (e.key === 'Escape') finishMeet(''); });

    document.addEventListener('click', (e) => {
        if (!node.isConnected || e.target.closest?.('a, button, input, textarea, select, summary, form')) return;
        const r = sprite.getBoundingClientRect();
        if (e.clientX >= r.left - 4 && e.clientX <= r.right + 4 && e.clientY >= r.top - 4 && e.clientY <= r.bottom + 4) react();
    });
    addEventListener('resize', layout);
    document.addEventListener('visibilitychange', () => { last = performance.now(); });

    function start() {
        document.body.append(node);
        layout();
        x = rand(z0, Math.max(z0, z1));
        dir = Math.random() < 0.5 ? -1 : 1;
        apply();
        requestAnimationFrame(() => node.classList.add('is-on'));
        if (reduced) { setFrame(F.stand); return; } // static fox: one calm pose, no motion, still answers clicks
        enter('idle');
        last = performance.now();
        raf = requestAnimationFrame(tick);
    }
    setTimeout(start, CONFIG.startDelay);
}
