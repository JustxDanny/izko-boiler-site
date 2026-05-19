/* catalog.js — фильтры, сравнение, вкладки, мобильное меню */
(function () {
  'use strict';

  /* ── Фильтры ──────────────────────────────────────────────── */
  function initFilters() {
    const pills = document.querySelectorAll('.filter-pill');
    if (!pills.length) return;

    // Состояние активных фильтров по типу
    const active = {};

    pills.forEach(function (pill) {
      pill.addEventListener('click', function () {
        const type  = pill.dataset.filterType;
        const value = pill.dataset.filterValue;

        // Снять активность с остальных пилюль того же типа
        document.querySelectorAll('.filter-pill[data-filter-type="' + type + '"]')
          .forEach(function (p) { p.classList.remove('is-active'); });

        pill.classList.add('is-active');

        if (value === 'all') {
          delete active[type];
        } else {
          active[type] = value;
        }

        applyFilters();
      });
    });

    function applyFilters() {
      const cards = document.querySelectorAll('.prod-card');
      cards.forEach(function (card) {
        let visible = true;
        Object.keys(active).forEach(function (type) {
          const cardValue = card.dataset[type]; // e.g. data-fuel, data-loading
          if (!cardValue) return;
          // Поддержка множественных значений через запятую (напр. "газ,мазут")
          const values = cardValue.split(',').map(function (v) { return v.trim().toLowerCase(); });
          if (!values.includes(active[type].toLowerCase())) {
            visible = false;
          }
        });
        card.classList.toggle('is-hidden', !visible);
      });

      // Обновить счётчик, если есть
      const countEl = document.querySelector('.prod-section__count');
      if (countEl) {
        const total   = document.querySelectorAll('.prod-card').length;
        const visible = document.querySelectorAll('.prod-card:not(.is-hidden)').length;
        countEl.textContent = visible === total
          ? total + ' серий'
          : visible + ' из ' + total;
      }
    }
  }

  /* ── Сравнение ────────────────────────────────────────────── */
  function initCompare() {
    const bar      = document.querySelector('.compare-bar');
    const itemsEl  = document.querySelector('.compare-bar__items');
    const resetBtn = document.querySelector('.compare-bar__reset');
    const compareBtn = document.querySelector('.compare-bar__btn');
    if (!bar) return;

    const selected = {}; // id → name

    function updateBar() {
      const ids = Object.keys(selected);
      if (ids.length >= 2) {
        bar.classList.add('is-visible');
        itemsEl.innerHTML = ids.map(function (id) {
          return '<span class="compare-bar__item">' + selected[id] + '</span>';
        }).join('');
        compareBtn.href = '/catalog/sravnit/?ids=' + ids.join(',');
      } else {
        bar.classList.remove('is-visible');
      }
    }

    document.querySelectorAll('.compare-check input[type="checkbox"]').forEach(function (cb) {
      cb.addEventListener('change', function () {
        const card = cb.closest('.prod-card');
        const id   = card.dataset.id   || card.dataset.slug || '';
        const name = card.querySelector('.prod-card__name')
                       ? card.querySelector('.prod-card__name').textContent.trim()
                       : id;

        if (cb.checked) {
          // Ограничение: максимум 3
          if (Object.keys(selected).length >= 3) {
            cb.checked = false;
            return;
          }
          selected[id] = name;
        } else {
          delete selected[id];
        }
        updateBar();
      });
    });

    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        document.querySelectorAll('.compare-check input[type="checkbox"]').forEach(function (cb) {
          cb.checked = false;
        });
        Object.keys(selected).forEach(function (k) { delete selected[k]; });
        bar.classList.remove('is-visible');
      });
    }
  }

  /* ── Вкладки ──────────────────────────────────────────────── */
  function initTabs() {
    const nav = document.querySelector('.tab-nav');
    if (!nav) return;

    nav.querySelectorAll('a[data-tab]').forEach(function (link) {
      link.addEventListener('click', function (e) {
        e.preventDefault();
        const target = link.dataset.tab;

        // Переключить активную вкладку в nav
        nav.querySelectorAll('a[data-tab]').forEach(function (l) {
          l.classList.remove('is-active');
        });
        link.classList.add('is-active');

        // Показать нужную панель
        document.querySelectorAll('.tab-panel').forEach(function (panel) {
          panel.classList.toggle('is-active', panel.dataset.tab === target);
        });
      });
    });

    // Активировать первую вкладку при загрузке, если ещё нет активных
    const hasActive = nav.querySelector('a[data-tab].is-active');
    if (!hasActive) {
      const first = nav.querySelector('a[data-tab]');
      if (first) first.click();
    }
  }

  /* ── Мобильное меню ───────────────────────────────────────── */
  function initMobileNav() {
    const toggle  = document.querySelector('.nav-toggle');
    const navList = document.querySelector('.nav-links');
    if (!toggle || !navList) return;

    toggle.addEventListener('click', function () {
      const expanded = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', String(!expanded));
      navList.classList.toggle('is-open', !expanded);
    });

    // Закрыть при клике по ссылке
    navList.querySelectorAll('a').forEach(function (a) {
      a.addEventListener('click', function () {
        toggle.setAttribute('aria-expanded', 'false');
        navList.classList.remove('is-open');
      });
    });
  }

  /* ── Инициализация ────────────────────────────────────────── */
  document.addEventListener('DOMContentLoaded', function () {
    initFilters();
    initCompare();
    initTabs();
    initMobileNav();
  });

}());

/* ── Inject ember particles into cat-head sections ── */
(function() {
  var heads = document.querySelectorAll('.cat-head');
  heads.forEach(function(head) {
    var field = document.createElement('div');
    field.className = 'ember-field';
    for (var i = 0; i < 12; i++) {
      var e = document.createElement('div');
      e.className = 'ember';
      field.appendChild(e);
    }
    head.appendChild(field);
  });
})();

/* ── Scroll reveals (IntersectionObserver) ── */
(function() {
  var targets = document.querySelectorAll(
    '.cat-hub__card, .trust-stat, .cat-head h1, .cat-head p, .cta-band h2, .cta-band p'
  );
  targets.forEach(function(el) { el.classList.add('reveal'); });

  if (!('IntersectionObserver' in window)) {
    targets.forEach(function(el) { el.classList.add('in-view'); });
    return;
  }

  var observer = new IntersectionObserver(function(entries) {
    entries.forEach(function(entry) {
      if (entry.isIntersecting) {
        entry.target.classList.add('in-view');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });

  targets.forEach(function(el) { observer.observe(el); });
})();

/* ── Theme toggle ── */
(function(){
  var btn = document.getElementById('themeToggle');
  if(!btn) return;
  var root = document.documentElement;
  var KEY = 'izko-theme';
  function apply(t){
    root.setAttribute('data-theme',t);
    var icon = btn.querySelector('.theme-toggle-icon');
    var lbl = btn.querySelector('.theme-toggle-lbl');
    if(t==='light'){
      if(icon) icon.textContent = '\u{1F319}';
      if(lbl) lbl.textContent = 'Тёмная';
    } else {
      if(icon) icon.innerHTML = '&#9728;&#65039;';
      if(lbl) lbl.textContent = 'Светлая';
    }
    try{ localStorage.setItem(KEY,t); }catch(e){}
  }
  var saved='dark';
  try{ saved=localStorage.getItem(KEY)||'dark'; }catch(e){}
  apply(saved);
  btn.addEventListener('click',function(){
    apply((root.getAttribute('data-theme')||'dark')==='dark'?'light':'dark');
  });
})();

/* ── Number counter for trust stats ── */
(function() {
  var stats = document.querySelectorAll('.trust-stat__num');
  if (!stats.length) return;

  function countUp(el) {
    var raw = el.textContent.trim();
    var suffix = raw.replace(/[\d,.]/g, '');  /* +, лет, etc */
    var num = parseFloat(raw.replace(/[^\d.]/g, ''));
    if (isNaN(num) || num < 2 || num > 99999) return; /* skip "ИЖ", phone strings, and other non-stat text */
    var duration = 1200;
    var start = performance.now();
    function frame(now) {
      var progress = Math.min((now - start) / duration, 1);
      var ease = 1 - Math.pow(1 - progress, 3); /* ease-out cubic */
      var current = Math.round(num * ease);
      el.textContent = current + suffix;
      if (progress < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  if (!('IntersectionObserver' in window)) {
    stats.forEach(countUp); return;
  }

  var observer = new IntersectionObserver(function(entries) {
    entries.forEach(function(entry) {
      if (entry.isIntersecting) {
        countUp(entry.target);
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.5 });

  stats.forEach(function(el) { observer.observe(el); });
})();
