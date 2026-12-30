// Motion for the profile page. Runs only when the visitor has not asked for reduced motion.
(() => {
  const root = document.documentElement;
  if (!root.classList.contains('motion')) return;
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = t => t * t * (3 - 2 * t);

  // Names and the email address become letters that thicken near the pointer.
  const swells = $$('[data-swell]').map(el => {
    const text = el.textContent;
    const lines = $$('.line', el);
    let i = 0;
    for (const target of lines.length ? lines : [el]) {
      const word = target.textContent;
      target.textContent = '';
      target.setAttribute('aria-hidden', 'true');
      for (const c of word) {
        const s = document.createElement('span');
        s.className = 'char'; s.textContent = c; s.style.setProperty('--i', i++);
        target.append(s);
      }
    }
    const label = Object.assign(document.createElement('span'), { className: 'sr', textContent: text });
    if (lines.length) el.prepend(label);
    else { el.removeAttribute('aria-hidden'); el.setAttribute('aria-label', text); }
    return { el, chars: $$('.char', el).map(node => ({ node, w: 200, to: 200 })), live: false };
  });
  const paint = s => {
    let moving = false;
    for (const c of s.chars) {
      const d = c.to - c.w;
      if (Math.abs(d) < 1) { if (d) { c.w = c.to; c.node.style.setProperty('--w', c.w); } continue; }
      c.w += d * .14; moving = true;
      c.node.style.setProperty('--w', c.w.toFixed(0));
    }
    s.live = moving;
    if (moving) requestAnimationFrame(() => paint(s));
  };
  const wake = s => { if (!s.live) { s.live = true; requestAnimationFrame(() => paint(s)); } };
  const wave = s => s.chars.forEach((c, i) => {
    setTimeout(() => { c.to = 560; wake(s); }, i * 45);
    setTimeout(() => { c.to = 200; wake(s); }, i * 45 + 320);
  });
  if (matchMedia('(hover: hover)').matches) {
    for (const s of swells) {
      const area = s.el.closest('.hero, .contact');
      area.addEventListener('pointermove', e => {
        const reach = parseFloat(getComputedStyle(s.el).fontSize) * 1.5;
        const boxes = s.chars.map(c => c.node.getBoundingClientRect());
        s.chars.forEach((c, i) => {
          const b = boxes[i];
          const d = Math.hypot(e.clientX - b.left - b.width / 2, e.clientY - b.top - b.height / 2);
          c.to = Math.round(200 + 400 * smooth(clamp(1 - d / reach)));
        });
        wake(s);
      }, { passive: true });
      area.addEventListener('pointerleave', () => { s.chars.forEach(c => { c.to = 200; }); wake(s); });
    }
  }

  // Stage names slide inside their own box.
  $$('.stages h3').forEach(h => { const s = document.createElement('span'); s.append(...h.childNodes); h.append(s); });

  // Entrances
  $$('[data-reveal=rows]').forEach(list => [...list.children].forEach((row, i) => row.style.setProperty('--i', i)));
  const reveal = (items, seen) => items.forEach(({ isIntersecting, target }) => {
    if (!isIntersecting) return;
    target.classList.add(target.hasAttribute('data-reveal') ? 'in' : 'shown');
    if (target.classList.contains('mail')) wave(swells[1]);
    seen.unobserve(target);
  });
  // The end of the page cannot scroll any higher, so the footer appears as soon as it is on screen.
  const inPage = new IntersectionObserver(reveal, { rootMargin: '0px 0px -12% 0px' }), inFooter = new IntersectionObserver(reveal);
  $$('[data-reveal], .shot, .cat, .mail').forEach(el => (el.closest('.contact') ? inFooter : inPage).observe(el));
  const start = () => { root.classList.add('ready'); setTimeout(() => wave(swells[0]), 1500); };
  Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1200))]).then(() => requestAnimationFrame(start));

  // Scroll: the bezel, the drifting pictures and the bar
  const work = document.querySelector('.work'), stages = $$('.stages li'), hours = $$('.dial text'), bar = document.querySelector('.bar');
  const drifts = $$('[data-drift]').filter(i => !i.closest('.p-a')), grounds = $$('.pine, .pearl');
  let at = 0, on = -1, lastY = scrollY, busy = false;
  const frame = () => {
    const h = innerHeight, box = work.getBoundingClientRect();
    const goal = clamp(-box.top / (box.height - h)) * stages.length;
    at += (goal - at) * .16;
    if (Math.abs(goal - at) < .002) at = goal;
    // Each stage holds, then the bezel turns to the next one.
    const f = clamp(at, 0, stages.length - .001), n = Math.floor(f), turn = Math.min(n + smooth(clamp((f - n - .62) / .38)), stages.length - 1);
    work.style.setProperty('--turn', turn.toFixed(4));
    work.style.setProperty('--arc', (turn / (stages.length - 1)).toFixed(4));
    const now = Math.round(turn);
    if (now !== on) { on = now; stages.forEach((li, i) => { li.classList.toggle('on', i === on); li.classList.toggle('past', i < on); hours[i].classList.toggle('now', i === on); }); }
    for (const img of drifts) {
      const r = img.parentElement.getBoundingClientRect();
      if (r.bottom > 0 && r.top < h) img.style.setProperty('--drift', (((r.top + r.height / 2) / h - .5) * -7).toFixed(2) + '%');
    }
    busy = at !== goal;
    if (busy) requestAnimationFrame(frame);
  };
  const scroll = () => {
    const y = scrollY;
    if (Math.abs(y - lastY) > 4) { bar.classList.toggle('away', y > lastY && y > 120); lastY = y; }
    const under = grounds.find(g => { const r = g.getBoundingClientRect(); return r.top <= 30 && r.bottom > 30; });
    bar.classList.toggle('on-pearl', !!under?.classList.contains('pearl'));
    bar.classList.toggle('solid', y > 40 && under !== work);
    if (!busy) { busy = true; requestAnimationFrame(frame); }
  };
  addEventListener('scroll', scroll, { passive: true });
  addEventListener('resize', scroll);
  scroll();

  // Pointer label over project pictures
  const cursor = document.querySelector('.cursor'), c = { x: 0, y: 0, s: 0, tx: 0, ty: 0, ts: 0, live: false };
  const follow = () => {
    c.x += (c.tx - c.x) * .18; c.y += (c.ty - c.y) * .18; c.s += (c.ts - c.s) * .16;
    cursor.style.setProperty('--x', c.x.toFixed(1) + 'px'); cursor.style.setProperty('--y', c.y.toFixed(1) + 'px'); cursor.style.setProperty('--s', c.s.toFixed(3));
    c.live = Math.abs(c.tx - c.x) + Math.abs(c.ty - c.y) > .3 || Math.abs(c.ts - c.s) > .002;
    if (c.live) requestAnimationFrame(follow);
  };
  $$('[data-cursor]').forEach(a => {
    const move = e => { c.tx = e.clientX; c.ty = e.clientY; if (!c.live) { c.live = true; requestAnimationFrame(follow); } };
    a.addEventListener('pointerenter', e => { if (e.pointerType !== 'mouse') return; if (c.s < .05) { c.x = e.clientX; c.y = e.clientY; } cursor.textContent = a.dataset.cursor; c.ts = 1; move(e); });
    a.addEventListener('pointermove', move, { passive: true });
    a.addEventListener('pointerleave', e => { c.ts = 0; move(e); });
  });
})();
