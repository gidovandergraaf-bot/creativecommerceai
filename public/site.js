/* Creative Commerce AI – static-site runtime (replaces the Framer runtime). No dependencies. */
(() => {
  'use strict';
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const EASE = 'cubic-bezier(0.35, 0, 0, 1)';
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  /* ---------- 1. entrance ("appear") animations, data taken from the page ---------- */
  function appear() {
    const node = document.getElementById('__framer__appearAnimationsContent');
    if (!node) return;
    let data;
    try { data = JSON.parse(node.textContent); } catch { return; }
    const toTransform = (s) => {
      const t = [];
      if (s.x || s.y) t.push(`translate(${s.x || 0}px, ${s.y || 0}px)`);
      if (s.scale != null && s.scale !== 1) t.push(`scale(${s.scale})`);
      if (s.rotate) t.push(`rotate(${s.rotate}deg)`);
      return t.join(' ') || 'none';
    };
    for (const [id, variants] of Object.entries(data)) {
      const el = document.querySelector(`[data-framer-appear-id="${id}"]`);
      const v = variants.default || Object.values(variants)[0];
      if (!el || !v) continue;
      const done = () => { el.style.opacity = ''; el.style.transform = ''; };
      if (reduce) { done(); continue; }
      const tr = v.animate.transition || {};
      const anim = el.animate(
        [{ opacity: v.initial.opacity, transform: toTransform(v.initial) },
         { opacity: v.animate.opacity, transform: toTransform(v.animate) }],
        { delay: (tr.delay || 0) * 1000, duration: (tr.duration || 0.5) * 1000,
          easing: Array.isArray(tr.ease) ? `cubic-bezier(${tr.ease.join(',')})` : 'ease', fill: 'both' });
      anim.onfinish = () => { done(); anim.cancel(); };
    }
  }

  /* ---------- 2. scroll reveals (elements shipped as opacity:0 + translateY(30px)) ---------- */
  function reveals() {
    const els = $$('[style*="translateY(30px)"]').filter((e) => /opacity:\s*0(;|$)/.test(e.getAttribute('style')));
    const show = (el) => {
      if (reduce) { el.style.opacity = '1'; el.style.transform = 'none'; return; }
      const a = el.animate([{ opacity: 0, transform: 'translateY(30px)' }, { opacity: 1, transform: 'none' }],
        { duration: 800, easing: EASE, fill: 'both' });
      a.onfinish = () => { el.style.opacity = '1'; el.style.transform = 'none'; a.cancel(); };
    };
    if (!('IntersectionObserver' in window)) { els.forEach(show); return; }
    const io = new IntersectionObserver((entries) => {
      for (const en of entries) if (en.isIntersecting) { io.unobserve(en.target); show(en.target); }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.01 });
    els.forEach((e) => io.observe(e));
  }

  /* ---------- 3. "text roll" hover on links/buttons ---------- */
  function textRoll() {
    $$('[data-framer-name="Text Hover"]').forEach((hov) => {
      const trigger = hov.closest('a, button');
      if (!trigger || trigger.__roll) return;
      trigger.__roll = true;
      const set = () => trigger.style.setProperty('--roll', hov.offsetTop + 'px');
      trigger.addEventListener('mouseenter', () => { set(); trigger.classList.add('is-rolling'); });
      trigger.addEventListener('mouseleave', () => trigger.classList.remove('is-rolling'));
      trigger.addEventListener('focus', () => { set(); trigger.classList.add('is-rolling'); });
      trigger.addEventListener('blur', () => trigger.classList.remove('is-rolling'));
    });
  }

  /* ---------- 4. accordions (FAQ + Services): swap between the page's own Open/Closed variants ---------- */
  function accordions() {
    const partner = (name) => (name === 'Open' ? 'Close' : name === 'Close' ? 'Open'
      : / Open$/.test(name) ? name.replace(/ Open$/, '') : name + ' Open');
    const isOpenName = (name) => name === 'Open' || / Open$/.test(name);
    const comp = (el) => el.classList[0];
    const vcls = (el) => Array.from(el.classList).find((c) => /^framer-v-/.test(c));
    const cands = $$('[data-framer-name]').filter((e) => vcls(e) && e.querySelector(':scope svg') && /^(framer-8h4GU|framer-IbP1r)$/.test(comp(e)));
    // learn, per component + variant name: its variant class and icon
    const known = {};
    cands.forEach((e) => {
      const svg = e.querySelector('svg');
      known[comp(e) + '|' + e.dataset.framerName] = {
        v: vcls(e), svgClass: Array.from(svg.classList).find((c) => c !== 'framer-rmrrbj'), use: svg.querySelector('use')?.getAttribute('href'),
      };
    });
    const apply = (el, animate) => {
      const from = el.dataset.framerName, to = partner(from);
      const a = known[comp(el) + '|' + from], b = known[comp(el) + '|' + to];
      if (!a || !b) return;
      const h0 = el.getBoundingClientRect().height;
      el.classList.remove(a.v); el.classList.add(b.v); el.dataset.framerName = to;
      const svg = el.querySelector('svg');
      if (a.svgClass !== b.svgClass) { svg.classList.remove(a.svgClass); svg.classList.add(b.svgClass); }
      if (b.use) svg.querySelector('use').setAttribute('href', b.use);
      const open = isOpenName(to);
      el.setAttribute('aria-expanded', open);
      // FAQ answers fade via an inline opacity
      const t = el.querySelector(':scope [data-framer-name="Text"][style*="opacity"]');
      if (t) t.style.opacity = open ? '1' : '0';
      if (!animate || reduce) return;
      const h1 = el.getBoundingClientRect().height;
      const ov = el.style.overflow; el.style.overflow = 'hidden';
      const an = el.animate([{ height: h0 + 'px' }, { height: h1 + 'px' }], { duration: 400, easing: EASE });
      an.onfinish = an.oncancel = () => { el.style.overflow = ov; };
      if (t) t.animate([{ opacity: open ? 0 : 1 }, { opacity: open ? 1 : 0 }], { duration: 400, easing: EASE });
    };
    cands.filter((e) => known[comp(e) + '|' + partner(e.dataset.framerName)]).forEach((el) => {
      el.setAttribute('role', 'button');
      el.setAttribute('aria-expanded', isOpenName(el.dataset.framerName));
      el.addEventListener('click', (ev) => { if (ev.target.closest('a')) return; apply(el, true); });
      el.addEventListener('keydown', (ev) => { if (ev.target === el && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); apply(el, true); } });
    });
  }

  /* ---------- 4b. stat counters: placeholder <p> holds the final value, sibling <p> counts up ---------- */
  function counters() {
    $$('p[style*="pointer-events:none"]').forEach((ph) => {
      const vis = ph.nextElementSibling;
      const m = /^(\d+(?:\.\d+)?)(\D*)$/.exec(ph.textContent.trim());
      if (!vis || !m || vis.tagName !== 'P') return;
      const end = parseFloat(m[1]), suffix = m[2];
      const set = (v) => { vis.textContent = Math.round(v) + suffix; };
      set(reduce ? end : 0);
      if (reduce) return;
      const run = () => {
        const t0 = performance.now(), dur = 2000;
        const tick = (now) => { const k = Math.min(1, (now - t0) / dur); set(end * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(tick); };
        requestAnimationFrame(tick);
      };
      new IntersectionObserver((es, io) => { if (es[0].isIntersecting) { io.disconnect(); run(); } }, { threshold: 0.3 }).observe(ph);
    });
  }

  /* ---------- 4c. project cards: page CSS already defines a `.hover` variant; toggle it ---------- */
  function cardHover() {
    $$('.framer-uxMuV').forEach((card) => {
      const t = card.closest('a') || card;
      t.addEventListener('mouseenter', () => card.classList.add('hover'));
      t.addEventListener('mouseleave', () => card.classList.remove('hover'));
      t.addEventListener('focus', () => card.classList.add('hover'));
      t.addEventListener('blur', () => card.classList.remove('hover'));
    });
  }

  /* ---------- 4d. mobile menu: swap header between its "Phone - Close" / "Phone - Open" variants ---------- */
  function mobileMenu() {
    const OPEN = { v: 'framer-v-jbezwi', name: 'Phone - Open', svg: ['framer-RiU4T', 'framer-1tx8yvr'], use: '#2710857035' };
    $$('header[data-framer-name="Phone - Close"]').forEach((hd) => {
      const hb = hd.querySelector('[data-framer-name="Mobile Hamburger"]');
      const links = hd.querySelector('[data-framer-name="Mobile links"]');
      const svg = hb && hb.querySelector('svg');
      if (!hb || !links || !svg) return;
      const CLOSED = { v: Array.from(hd.classList).find((c) => /^framer-v-/.test(c)), name: 'Phone - Close',
        svg: Array.from(svg.classList), use: svg.querySelector('use').getAttribute('href') };
      links.style.transition = 'opacity .3s ease';
      let open = false;
      const set = (on) => {
        open = on;
        hd.classList.remove(on ? CLOSED.v : OPEN.v); hd.classList.add(on ? OPEN.v : CLOSED.v);
        hd.dataset.framerName = on ? OPEN.name : CLOSED.name;
        links.style.opacity = on ? '1' : '0';
        svg.setAttribute('class', (on ? OPEN.svg : CLOSED.svg).join(' '));
        svg.querySelector('use').setAttribute('href', on ? OPEN.use : CLOSED.use);
        document.documentElement.classList.toggle('menu-open', on);
        hb.setAttribute('aria-expanded', on);
      };
      hb.setAttribute('role', 'button'); hb.setAttribute('aria-label', 'Menu'); hb.setAttribute('aria-expanded', 'false');
      hb.addEventListener('click', () => set(!open));
      hb.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); set(!open); } });
      hd.querySelector('[data-framer-name="Mobile Background"]')?.addEventListener('click', () => open && set(false));
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) set(false); });
      window.matchMedia('(min-width: 810px)').addEventListener('change', (e) => { if (e.matches && open) set(false); });
    });
  }

  /* ---------- 4e. contact form (Framer's form backend is gone → POST to the configured endpoint) ---------- */
  function contactForm() {
    const form = document.querySelector('form.framer-zb8lor') || document.querySelector('main form, #main form');
    if (!form) return;
    const btn = form.querySelector('button[type="submit"]');
    const labels = btn ? $$('[data-framer-name="Text Default"] p, [data-framer-name="Text Hover"] p', btn) : [];
    const original = labels.map((p) => p.textContent);
    const say = (text) => labels.forEach((p, i) => { p.textContent = text == null ? original[i] : text; });
    form.setAttribute('novalidate', '');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!form.reportValidity()) return;
      const fd = new FormData(form);
      // honeypot fields (hidden inputs bots fill in): pretend success, send nothing
      const trap = $$('input[tabindex="-1"]', form).some((i) => i.value);
      if (trap) { say('Thank you!'); return; }
      // Netlify Forms by default (form-encoded POST to the site itself); a custom JSON endpoint can override it in /config.js
      const custom = (window.CC_CONFIG && window.CC_CONFIG.formEndpoint) || '';
      btn.disabled = true; say('Sending…');
      try {
        const res = custom
          ? await fetch(custom, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
              body: JSON.stringify({ Name: fd.get('Name'), Email: fd.get('Email'), Message: fd.get('Message') }) })
          : await fetch(form.getAttribute('action') || '/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
              body: new URLSearchParams(fd).toString() });
        if (!res.ok) throw new Error(res.status);
        form.reset(); say('Thank you!');
      } catch (err) { console.error(err); say('Try again'); }
      setTimeout(() => { btn.disabled = false; say(null); }, 3500);
    });
  }

  /* ---------- 5. infinite autoplay slideshow (hero image strip) ---------- */
  function slideshows() {
    $$('.framer-slideshow').forEach((root) => {
      const ul = root.querySelector('ul');
      if (!ul || ul.children.length < 2) return;
      const real = Array.from(ul.children);
      const n = real.length;
      real.forEach((li) => ul.appendChild(li.cloneNode(true))); // second copy → seamless loop
      const left = (i) => ul.children[i].firstElementChild.getBoundingClientRect().left;
      let idx = 0, timer = null; // eslint-disable-line no-unused-vars
      const go = (i, animated) => {
        const step = left(1) - left(0);
        if (!step) return; // hidden breakpoint variant
        ul.style.transition = animated && !reduce ? 'transform 1s cubic-bezier(0.16, 1, 0.3, 1)' : 'none';
        ul.style.transform = `translateX(${-i * step}px)`;
      };
      const next = () => {
        if (!root.offsetParent || document.hidden) return;
        idx += 1; go(idx, true);
        if (idx >= n) setTimeout(() => { idx -= n; go(idx, false); }, 1050);
      };
      const start = () => { timer = setInterval(next, 3000); };
      window.addEventListener('resize', () => go(idx, false));
      if (!reduce) start();
    });
  }

  /* ---------- boot ---------- */
  const boot = () => { appear(); reveals(); textRoll(); accordions(); counters(); cardHover(); mobileMenu(); contactForm(); slideshows(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
