/* ==========================================================================
   NOVA DENTAL CARE — Interactions (vanilla JS, no dependencies)
   Modules: scroll state → nav → reveals → counters/gauge → parallax →
   pointer depth (hero tilt, card tilt, magnetic buttons, booking light) →
   testimonials → lightbox → forms → FAQ → cursor → misc
   Everything pointer-driven is skipped on touch devices and when the user
   prefers reduced motion.
   ========================================================================== */
(() => {
  'use strict';

  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* ---------- One shared, rAF-throttled scroll loop ---------- */
  const header = $('.header');
  const progressBar = $('.scroll-progress');
  const backToTop = $('.back-to-top');
  const parallaxItems = new Set(); // elements currently on screen that want parallax
  let scrollQueued = false;

  function onScrollFrame() {
    scrollQueued = false;
    const y = window.scrollY;
    const max = document.documentElement.scrollHeight - innerHeight;
    header.classList.toggle('scrolled', y > 40);
    backToTop.classList.toggle('visible', y > 700);
    progressBar.style.transform = `scaleX(${max > 0 ? clamp(y / max, 0, 1) : 0})`;

    if (!reduceMotion) {
      parallaxItems.forEach((el) => {
        if (el.dataset.parallax !== undefined) {
          el.style.transform = `translate3d(0, ${(y * parseFloat(el.dataset.parallax)).toFixed(1)}px, 0)`;
        } else {
          // image drifting inside its frame
          const frame = el.parentElement.getBoundingClientRect();
          const p = clamp((frame.top + frame.height / 2 - innerHeight / 2) / (innerHeight / 2 + frame.height / 2), -1, 1);
          el.style.translate = `0 ${(-frame.height * 0.15 * ((1 - p) / 2)).toFixed(1)}px`;
        }
      });
    }
  }
  const requestScrollFrame = () => { if (!scrollQueued) { scrollQueued = true; requestAnimationFrame(onScrollFrame); } };
  addEventListener('scroll', requestScrollFrame, { passive: true });
  addEventListener('resize', requestScrollFrame, { passive: true });
  onScrollFrame();

  if (!reduceMotion) {
    const pxObserver = new IntersectionObserver((entries) => {
      entries.forEach((e) => (e.isIntersecting ? parallaxItems.add(e.target) : parallaxItems.delete(e.target)));
      requestScrollFrame();
    }, { rootMargin: '120px 0px' });
    $$('[data-parallax], [data-parallax-img]').forEach((el) => pxObserver.observe(el));
  }

  backToTop.addEventListener('click', () => scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' }));

  /* ---------- Mobile nav ---------- */
  const hamburger = $('.hamburger');
  const mobileNav = $('.mobile-nav');
  const setNav = (open) => {
    hamburger.classList.toggle('active', open);
    mobileNav.classList.toggle('active', open);
    hamburger.setAttribute('aria-expanded', open);
    document.body.style.overflow = open ? 'hidden' : '';
  };
  hamburger.addEventListener('click', () => setNav(!mobileNav.classList.contains('active')));
  $$('a', mobileNav).forEach((a) => a.addEventListener('click', () => setNav(false)));
  addEventListener('keydown', (e) => { if (e.key === 'Escape') setNav(false); });
  matchMedia('(min-width: 1025px)').addEventListener('change', (e) => e.matches && setNav(false));

  /* ---------- Current-section highlight in the nav ---------- */
  const navLinks = $$('.nav .nav-link');
  const sections = navLinks.map((a) => $(a.getAttribute('href'))).filter(Boolean);
  const sectionObserver = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) navLinks.forEach((a) => a.classList.toggle('current', a.getAttribute('href') === '#' + e.target.id));
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  sections.forEach((s) => sectionObserver.observe(s));

  /* ---------- Reveal on scroll ---------- */
  const revealObserver = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add('in-view'); revealObserver.unobserve(e.target); }
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
  $$('.reveal, [data-reveal-img]').forEach((el) => revealObserver.observe(el));

  /* ---------- Counters + gauge ---------- */
  const easeOut = (p) => 1 - Math.pow(1 - p, 3);
  const tween = (duration, fn) => {
    const t0 = performance.now();
    const step = (now) => { const p = Math.min((now - t0) / duration, 1); fn(easeOut(p)); if (p < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  };

  const counterObserver = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      counterObserver.unobserve(e.target);
      if (reduceMotion) return; // markup already holds the final value
      const el = e.target;
      const target = parseFloat(el.dataset.count);
      const suffix = el.dataset.suffix || '';
      const decimals = el.dataset.count.includes('.') ? 1 : 0;
      tween(1800, (p) => {
        const v = target * p;
        el.textContent = (decimals ? v.toFixed(1) : Math.round(v).toLocaleString('en-US')) + suffix;
      });
    });
  }, { threshold: 0.6 });
  $$('[data-count]').forEach((el) => counterObserver.observe(el));

  const gaugeProgress = $('.gauge-ring .progress');
  const gaugeNum = $('.gauge-num');
  const gaugeCard = $('.gauge-card');
  if (gaugeProgress && gaugeCard) {
    const target = 98, circumference = 176;
    const setGauge = (pct) => { gaugeNum.textContent = Math.round(pct) + '%'; };
    new IntersectionObserver((entries, obs) => {
      if (!entries[0].isIntersecting) return;
      obs.disconnect();
      gaugeProgress.style.strokeDashoffset = circumference - (circumference * target) / 100;
      if (reduceMotion) setGauge(target); else tween(1600, (p) => setGauge(target * p));
    }, { threshold: 0.3 }).observe(gaugeCard);
  }

  /* ---------- Depth: hero stage tilt ---------- */
  if (finePointer && !reduceMotion) {
    const hero = $('.hero');
    const stage = $('[data-tilt-stage]');
    let hx = 0, hy = 0, heroQueued = false;
    const paintStage = () => {
      heroQueued = false;
      stage.style.setProperty('--rx', (-hy * 9).toFixed(2) + 'deg');
      stage.style.setProperty('--ry', (hx * 13).toFixed(2) + 'deg');
    };
    hero.addEventListener('pointermove', (e) => {
      const r = hero.getBoundingClientRect();
      hx = (e.clientX - r.left) / r.width - 0.5;
      hy = (e.clientY - r.top) / r.height - 0.5;
      if (!heroQueued) { heroQueued = true; requestAnimationFrame(paintStage); }
    });
    hero.addEventListener('pointerleave', () => { hx = hy = 0; paintStage(); });

    /* Doctor cards: tilt + moving glare */
    $$('[data-tilt]').forEach((card) => {
      let queued = false, px = 0.5, py = 0.5;
      const paint = () => {
        queued = false;
        card.style.setProperty('--rx', ((0.5 - py) * 9).toFixed(2) + 'deg');
        card.style.setProperty('--ry', ((px - 0.5) * 11).toFixed(2) + 'deg');
        card.style.setProperty('--gx', (px * 100).toFixed(0) + '%');
        card.style.setProperty('--gy', (py * 100).toFixed(0) + '%');
      };
      card.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        px = (e.clientX - r.left) / r.width; py = (e.clientY - r.top) / r.height;
        if (!queued) { queued = true; requestAnimationFrame(paint); }
      });
      card.addEventListener('pointerleave', () => { px = py = 0.5; paint(); });
    });

    /* Magnetic buttons */
    $$('[data-magnetic]').forEach((btn) => {
      btn.addEventListener('pointermove', (e) => {
        const r = btn.getBoundingClientRect();
        btn.style.setProperty('--mx', ((e.clientX - r.left - r.width / 2) * 0.22).toFixed(1) + 'px');
        btn.style.setProperty('--my', ((e.clientY - r.top - r.height / 2) * 0.32).toFixed(1) + 'px');
      });
      btn.addEventListener('pointerleave', () => { btn.style.removeProperty('--mx'); btn.style.removeProperty('--my'); });
    });

    /* Booking card: a light that follows the pointer */
    const booking = $('.booking');
    if (booking) {
      let queued = false, lx = 0, ly = 0;
      booking.addEventListener('pointermove', (e) => {
        const r = booking.getBoundingClientRect();
        lx = e.clientX - r.left; ly = e.clientY - r.top;
        if (!queued) {
          queued = true;
          requestAnimationFrame(() => { queued = false; booking.style.setProperty('--lx', lx + 'px'); booking.style.setProperty('--ly', ly + 'px'); });
        }
      });
    }
  }

  /* ---------- Testimonials (crossfade) ---------- */
  const slides = $$('.testimonial-slide');
  const dotsWrap = $('.testimonial-dots');
  const tWrap = $('.testimonials-wrap');
  if (slides.length && dotsWrap) {
    let current = 0, timer = null, inView = false;
    const dots = slides.map((_, i) => {
      const d = document.createElement('button');
      d.type = 'button';
      d.setAttribute('aria-label', `Show testimonial ${i + 1}`);
      d.addEventListener('click', () => go(i, true));
      dotsWrap.appendChild(d);
      return d;
    });
    function go(i, user) {
      current = (i + slides.length) % slides.length;
      slides.forEach((s, n) => { s.classList.toggle('active', n === current); s.setAttribute('aria-hidden', n !== current); });
      dots.forEach((d, n) => { d.classList.toggle('active', n === current); d.setAttribute('aria-current', n === current); });
      if (user) restart();
    }
    const stop = () => { clearInterval(timer); timer = null; };
    const restart = () => { stop(); if (inView && !reduceMotion) timer = setInterval(() => go(current + 1), 6500); };
    $('.testimonial-arrow.next').addEventListener('click', () => go(current + 1, true));
    $('.testimonial-arrow.prev').addEventListener('click', () => go(current - 1, true));
    tWrap.addEventListener('mouseenter', stop);
    tWrap.addEventListener('mouseleave', restart);
    tWrap.addEventListener('focusin', stop);
    tWrap.addEventListener('focusout', restart);
    let x0 = 0;
    tWrap.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
    tWrap.addEventListener('touchend', (e) => {
      const dx = e.changedTouches[0].clientX - x0;
      if (Math.abs(dx) > 40) go(current + (dx < 0 ? 1 : -1), true);
    }, { passive: true });
    // Only auto-advance while the section is actually on screen
    new IntersectionObserver((e) => { inView = e[0].isIntersecting; restart(); }, { threshold: 0.3 }).observe(tWrap);
    go(0);
  }

  /* ---------- Gallery lightbox ---------- */
  const lightbox = $('.lightbox');
  const lbImg = $('img', lightbox);
  const lbClose = $('.lightbox-close', lightbox);
  let lastFocus = null;
  const openLightbox = (img) => {
    lastFocus = document.activeElement;
    lbImg.src = img.src.replace(/w=\d+/, 'w=1400');
    lbImg.alt = img.alt;
    lightbox.classList.add('active');
    document.body.style.overflow = 'hidden';
    lbClose.focus();
  };
  const closeLightbox = () => {
    if (!lightbox.classList.contains('active')) return;
    lightbox.classList.remove('active');
    document.body.style.overflow = '';
    lastFocus && lastFocus.focus();
  };
  $$('.gallery-item').forEach((item) => {
    const img = $('img', item);
    item.tabIndex = 0;
    item.setAttribute('role', 'button');
    item.setAttribute('aria-label', 'Enlarge photo: ' + img.alt);
    item.addEventListener('click', () => openLightbox(img));
    item.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openLightbox(img); } });
  });
  lbClose.addEventListener('click', closeLightbox);
  lightbox.addEventListener('click', (e) => { if (e.target === lightbox) closeLightbox(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') closeLightbox(); });

  /* ---------- Booking form ---------- */
  const serviceSelect = $('#service');
  const syncSelect = () => serviceSelect.classList.toggle('filled', serviceSelect.value !== '');
  serviceSelect.addEventListener('change', syncSelect);
  syncSelect();

  // "Learn more" on a service pre-selects it in the booking form
  $$('[data-service]').forEach((link) => link.addEventListener('click', () => {
    serviceSelect.value = link.dataset.service;
    syncSelect();
  }));

  const dateInput = $('#date');
  if (dateInput) dateInput.min = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

  const bookingForm = $('#booking-form');
  bookingForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!bookingForm.checkValidity()) { bookingForm.reportValidity(); return; }
    const msg = $('.form-success');
    const btn = $('button[type="submit"]', bookingForm);
    const label = $('span', btn);
    const original = label.textContent;
    label.textContent = 'Sending…';
    btn.disabled = true;
    // No backend in this project — swap this timeout for a real request.
    setTimeout(() => {
      msg.classList.add('show');
      label.textContent = original;
      btn.disabled = false;
      bookingForm.reset();
      syncSelect();
      msg.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'nearest' });
      setTimeout(() => msg.classList.remove('show'), 6000);
    }, 900);
  });

  /* ---------- FAQ accordion ---------- */
  const faqItems = $$('.faq-item');
  faqItems.forEach((item) => {
    const q = $('.faq-question', item);
    q.addEventListener('click', () => {
      const open = item.classList.contains('active');
      faqItems.forEach((o) => { o.classList.remove('active'); $('.faq-question', o).setAttribute('aria-expanded', 'false'); });
      if (!open) { item.classList.add('active'); q.setAttribute('aria-expanded', 'true'); }
    });
  });

  /* ---------- Newsletter (simulated) ---------- */
  const news = $('.newsletter-form');
  if (news) {
    news.addEventListener('submit', (e) => {
      e.preventDefault();
      const btn = $('button', news);
      const html = btn.innerHTML;
      btn.textContent = '✓';
      $('input', news).value = '';
      setTimeout(() => { btn.innerHTML = html; }, 2200);
    });
  }

  /* ---------- Custom cursor (fine pointers only; the loop sleeps when idle) ---------- */
  if (finePointer && innerWidth > 1024) {
    const cursor = $('.custom-cursor');
    const label = $('span', cursor);
    let tx = 0, ty = 0, cx = 0, cy = 0, running = false;
    const render = () => {
      cx += (tx - cx) * 0.22; cy += (ty - cy) * 0.22;
      cursor.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0)`;
      if (Math.abs(tx - cx) > 0.3 || Math.abs(ty - cy) > 0.3) requestAnimationFrame(render); else running = false;
    };
    document.addEventListener('pointermove', (e) => {
      tx = e.clientX; ty = e.clientY;
      cursor.classList.add('active');
      if (!running) { running = true; requestAnimationFrame(render); }
    }, { passive: true });
    document.documentElement.addEventListener('mouseleave', () => cursor.classList.remove('active'));
    const hoverSel = 'a, button, .svc, .doctor-card, input, select, textarea, .faq-question';
    document.addEventListener('mouseover', (e) => {
      const g = e.target.closest('.gallery-item');
      cursor.classList.toggle('view', !!g);
      if (g) label.textContent = 'View';
      cursor.classList.toggle('hovering', !g && !!e.target.closest(hoverSel));
    });
  }

  /* ---------- Footer year ---------- */
  const year = $('#current-year');
  if (year) year.textContent = new Date().getFullYear();
})();
