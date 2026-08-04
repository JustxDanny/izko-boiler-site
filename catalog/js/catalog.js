/* catalog.js — фильтры, сравнение, вкладки, мобильное меню */
(function () {
  'use strict';

  /* ── Фильтры ──────────────────────────────────────────────────
     Хабы «Буран» и «Промышленные котлы» пользуются той же левой
     рейкой, что и витрина /catalog/: те же классы .chip / .on /
     .shop-count. Раньше здесь была своя верхняя полоса .filter-pill
     со своим активным классом — фильтры выглядели и вели себя
     по-разному в зависимости от того, на какой ты странице. */
  function initFilters() {
    const pills = document.querySelectorAll('.chip[data-filter-type]');
    if (!pills.length) return;

    // Состояние активных фильтров по типу
    const active = {};

    pills.forEach(function (pill) {
      pill.addEventListener('click', function () {
        const type  = pill.dataset.filterType;
        const value = pill.dataset.filterValue;

        // Снять активность с остальных пунктов того же типа
        document.querySelectorAll('.chip[data-filter-type="' + type + '"]')
          .forEach(function (p) { p.classList.remove('on'); });

        pill.classList.add('on');

        if (value === 'all') {
          delete active[type];
        } else {
          active[type] = value;
        }

        applyFilters();
        syncUrl(true);
      });
    });

    const cards = [].slice.call(document.querySelectorAll('.prod-card'));
    const grid  = document.querySelector('.prod-grid');

    /* Состояние фильтра в адресе — «Назад» отменяет выбор, ссылкой на
       отфильтрованную выдачу можно поделиться. Ключ параметра совпадает
       с data-filter-type, поэтому новые фасеты подхватятся сами. */
    function known(type, value) {
      return !!document.querySelector('.chip[data-filter-type="' + type + '"][data-filter-value="' + CSS.escape(value) + '"]');
    }
    (function readUrl() {
      const qs = new URLSearchParams(location.search);
      pills.forEach(function (p) {
        const t = p.dataset.filterType;
        const v = qs.get(t);
        if (v && v !== 'all' && known(t, v)) active[t] = v;
      });
      pills.forEach(function (p) {
        const t = p.dataset.filterType;
        p.classList.toggle('on', (active[t] || 'all') === p.dataset.filterValue);
      });
    }());

    function syncUrl(push) {
      if (!history.replaceState) return;
      const qs = new URLSearchParams(location.search);
      const types = new Set([].map.call(pills, function (p) { return p.dataset.filterType; }));
      types.forEach(function (t) { if (active[t]) qs.set(t, active[t]); else qs.delete(t); });
      const url = location.pathname + (qs.toString() ? '?' + qs : '') + location.hash;
      if (url === location.pathname + location.search + location.hash) return;
      history[push ? 'pushState' : 'replaceState'](Object.assign({}, active), '', url);
    }

    window.addEventListener('popstate', function () {
      Object.keys(active).forEach(function (k) { delete active[k]; });
      const qs = new URLSearchParams(location.search);
      pills.forEach(function (p) {
        const t = p.dataset.filterType, v = qs.get(t);
        if (v && v !== 'all' && known(t, v)) active[t] = v;
      });
      pills.forEach(function (p) {
        const t = p.dataset.filterType;
        p.classList.toggle('on', (active[t] || 'all') === p.dataset.filterValue);
      });
      applyFilters();
    });

    function matches(card, state) {
      return Object.keys(state).every(function (type) {
        const v = card.dataset[type];
        if (!v) return false;
        // Поддержка множественных значений через запятую (напр. "газ,мазут")
        return v.split(',').map(function (x) { return x.trim().toLowerCase(); })
                .indexOf(state[type].toLowerCase()) !== -1;
      });
    }

    function applyFilters() {
      cards.forEach(function (card) {
        card.classList.toggle('is-hidden', !matches(card, active));
      });
      const visible = cards.filter(function (c) { return !c.classList.contains('is-hidden'); }).length;

      /* Счётчики у пунктов пересчитываются от ОСТАЛЬНЫХ активных
         фасетов: при выбранном «Газ / Мазут» строка «Загрузка» раньше
         продолжала обещать «Ручная 3», а клик по ней давал ноль. */
      pills.forEach(function (pill) {
        const small = pill.querySelector('small');
        if (!small) return;
        const type = pill.dataset.filterType, value = pill.dataset.filterValue;
        const probe = {};
        Object.keys(active).forEach(function (k) { if (k !== type) probe[k] = active[k]; });
        if (value !== 'all') probe[type] = value;
        small.textContent = cards.filter(function (c) { return matches(c, probe); }).length;
      });

      /* «Показано: N» — та же формулировка, что в витрине. Прежний код
         клеил «серий» к любому числу и на хабе котлов выдавал
         «7 серий» вместо «7 семейств». */
      const countEl = document.querySelector('.shop-count');
      if (countEl) {
        countEl.textContent = 'Показано: ' + visible +
          (visible === cards.length ? '' : ' из ' + cards.length);
      }

      pills.forEach(function (p) {
        p.setAttribute('aria-pressed', String(p.classList.contains('on')));
      });

      /* «Сбросить фильтры» видна только когда есть что сбрасывать */
      var reset = document.querySelector('.shop-reset');
      if (reset) reset.classList.toggle('on', Object.keys(active).length > 0);

      if (grid) showEmpty(grid, visible === 0, clearAll);
    }

    function clearAll() {
      Object.keys(active).forEach(function (k) { delete active[k]; });
      pills.forEach(function (p) { p.classList.toggle('on', p.dataset.filterValue === 'all'); });
      applyFilters();
      syncUrl(true);
    }

    var reset = document.querySelector('.shop-reset');
    if (reset) reset.addEventListener('click', clearAll);

    applyFilters();
  }

  /* Пустая выдача — общий блок для витрины и хабов */
  function showEmpty(grid, on, reset) {
    let box = grid.querySelector('.shop-empty');
    if (!on) { if (box) box.remove(); return; }
    if (box) return;
    box = document.createElement('div');
    box.className = 'shop-empty';
    box.innerHTML = '<b>Под эти условия ничего не нашлось</b>' +
      'Снимите один из фильтров или позвоните — подберём по вашим параметрам: ' +
      '<a href="tel:+78007078114">+7 (800) 707-81-14</a>' +
      '<button type="button">Сбросить фильтры</button>';
    box.querySelector('button').addEventListener('click', reset);
    grid.appendChild(box);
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

  /* ── Мобильное меню ─────────────────────────────────────────
     Раскрывает отдельную панель #navMobileMenu под шапкой — тот же
     механизм, что на главной. Раньше здесь разворачивался сам
     .nav-links в полноэкранный оверлей, и меню открывалось
     по-разному в зависимости от того, на какой ты странице. */
  function initMobileNav() {
    const toggle = document.querySelector('.nav-toggle');
    const menu   = document.getElementById('navMobileMenu');
    if (!toggle || !menu) return;

    toggle.addEventListener('click', function () {
      const expanded = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', String(!expanded));
      menu.classList.toggle('open', !expanded);
    });

    // Закрыть при клике по ссылке
    menu.querySelectorAll('a').forEach(function (a) {
      a.addEventListener('click', function () {
        toggle.setAttribute('aria-expanded', 'false');
        menu.classList.remove('open');
      });
    });

    // Esc закрывает мега-меню при клавиатурной навигации:
    // blur снимает :focus-within → панель прячется
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      const a = document.activeElement;
      if (a && a.closest && a.closest('.mm-host')) a.blur();
      toggle.setAttribute('aria-expanded', 'false');
      menu.classList.remove('open');
    });
  }

  /* ── Клавиатура на горизонтальной полосе фильтров ────────────
     ≤1024px ряд чипов прокручивается вбок и большая часть пунктов
     за краем. Chrome доскроллит только полностью невидимый элемент,
     поэтому при Tab каждый второй чип оставался полуобрезанным. */
  function initChipFocusScroll() {
    document.querySelectorAll('.chip-row').forEach(function (row) {
      row.addEventListener('focusin', function (e) {
        if (row.scrollWidth <= row.clientWidth + 1) return;
        if (!e.target.classList.contains('chip')) return;
        e.target.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
      });
    });
  }

  /* ── Инициализация ────────────────────────────────────────── */
  document.addEventListener('DOMContentLoaded', function () {
    initChipFocusScroll();
    initFilters();
    initCompare();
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
  /* ВНИМАНИЕ: класс reveal вешает ЭТОТ список, а не разметка. Написать
     class="reveal" руками и не попасть в список — значит получить из CSS
     opacity:0 навсегда: наблюдатель такой элемент не видит и .in-view ему
     не поставит. Ровно так пропало описание металлоконструкций — блок
     стоял в разметке, занимал 192px и не показывался никому. Добавляя
     новый раскрывающийся блок, добавляйте селектор СЮДА. */
  var targets = document.querySelectorAll(
    '.cat-hub__card, .trust-stat, .cat-head h1, .cat-head p, .cta-band h2, .cta-band p, .sec__head, .sec__lede, .srow__media, .srow__body, .scard, .sec-band, .izko-brief'
  );
  targets.forEach(function(el) { el.classList.add('reveal'); });

  /* Тело ряда раскрываем ТОЛЬКО прозрачностью. Любой transform на
     .srow__body делает его содержащим блоком для растянутой ссылки
     .srow__link::after{inset:0}; когда .in-view снимает transform,
     псевдоэлемент скачком меняет размер с 672×249 на 1200×273 — это
     0,166 CLS на каждый ряд и до 0,72 при прокрутке страницы.
     Направленный сдвиг остаётся на .srow__media — она ссылке не предок. */
  document.querySelectorAll('.srow__body').forEach(function (el) {
    el.classList.add('reveal--fade');
  });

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
  /* Иконку больше не подменяем из JS: в кнопке лежат обе (солнце и месяц),
     нужную показывает CSS по data-theme. Эмодзи ушли — они рисуются
     шрифтом системы и на каждой ОС выглядят по-своему. */
  function apply(t){
    root.setAttribute('data-theme',t);
    var lbl = btn.querySelector('.theme-toggle-lbl');
    if(lbl) lbl.textContent = (t === 'light') ? 'Тёмная' : 'Светлая';
    btn.setAttribute('aria-pressed', String(t === 'light'));
    btn.setAttribute('title', (t === 'light') ? 'Включить тёмную тему' : 'Включить светлую тему');
    try{ localStorage.setItem(KEY,t); }catch(e){}
  }
  var saved='dark';
  try{ saved=localStorage.getItem(KEY)||'dark'; }catch(e){}
  apply(saved);
  btn.addEventListener('click',function(){
    apply((root.getAttribute('data-theme')||'dark')==='dark'?'light':'dark');
  });
})();

/* Счётчик полосы доверия удалён вместе с самой полосой (29.07.2026):
   анимированные цифры остались только на главной, у неё свой блок. */

/* ── Одна кнопка внизу страницы вместо двух ───────────────────
   «Позвонить» и «Написать на email» решали одну задачу и делили
   внимание пополам, причём вторая на большинстве устройств не работала.
   Осталась одна, и она подстраивается: с телефона набирает номер, за
   компьютером открывает контактное окно (звонить с ноутбука некуда).
   Второй путь никуда не делся — он строкой ниже, обычной ссылкой. */
(function () {
  'use strict';
  var duo = document.querySelectorAll('.cta-duo:not(.cta-duo--price)');
  var alt = document.querySelector('.cta-band__alt');
  if (!duo.length) return;

  var touch = window.matchMedia
    && !matchMedia('(hover: hover) and (pointer: fine)').matches;

  /* За компьютером кнопка ведёт в форму, а не набирает номер: звонить
     с ноутбука некуда. С телефона наоборот — тап по номеру короче любой
     формы, и ломать это ради единообразия глупо. Разметка по умолчанию
     несёт tel:, поэтому без JS остаётся рабочий вариант. */
  duo.forEach(function (b) {
    if (touch) return;
    b.setAttribute('href', '/?m=order#contact');
    b.classList.add('cta-order');
    b.textContent = 'Оставить заявку';
  });

  if (!alt) return;
  /* Собираем узлами, а не innerHTML: строка тут своя и подставлять в неё
     нечего, но привычка вставлять разметку текстом однажды доводит до
     дырки. Дешевле её не заводить. */
  var a = document.createElement('a');
  var tail = document.createElement('span');
  if (touch) {
    alt.appendChild(document.createTextNode('или '));
    a.href = '/?m=order#contact';
    a.className = 'cta-order';
    a.textContent = 'оставьте заявку';
    tail.textContent = ' — ответим в рабочее время';
  } else {
    /* За компьютером номер уже стоит в этой же полосе крупно, и под ним
       написано «звонок по России бесплатный». Строка «или позвоните…»
       повторяла и то, и другое: номер встречался трижды на полутора
       экранах. Оставляем её только на телефоне, где кнопка звонит и
       заявка — действительно другой путь. */
    return;
  }
  alt.appendChild(a);
  alt.appendChild(tail);
  alt.hidden = false;
})();

/* ── «Заказать» ведёт в форму, а не в почтовый клиент ─────────
   Раньше кнопка открывала mailto:. За компьютером почтовый клиент чаще
   всего не настроен, а на телефоне открывается то приложение, в которое
   человек может быть и не залогинен: кнопка выглядела нажатой и не
   делала НИЧЕГО. При этом заявка с формы попадает и в базу, и письмом —
   то есть единственный канал, который правда ловит обращения, жил ровно
   на одной странице сайта.

   Теперь «Заказать» ведёт на эту форму и приносит с собой контекст:
   товар и раздел уезжают в адрес, а форма на главной подставляет их
   сама. Человеку не нужно вспоминать, что он смотрел. */
(function () {
  'use strict';
  var links = document.querySelectorAll('a.cta-order, a[href*="m=order"]');
  if (!links.length) return;

  /* Раздел каталога → пункт списка «Интересующая продукция».
     Ключи ищем в адресе страницы: он честнее заголовка, который
     копирайт может переписать в любой момент. */
  var MAP = [
    ['/kotelnye/', 'Теплоснабжение (котлы)'],
    ['/kotly/', 'Теплоснабжение (котлы)'],
    ['/bogatyr/', 'Теплоснабжение (котлы)'],
    ['vodosnabzhenie', 'Водоснабжение'],
    ['vodootvedenie', 'Водоотведение'],
    ['energosberezhenie', 'Энергосбережение'],
    ['metallokonstrukcii', 'Металлоконструкции'],
    ['blagoustrojstvo', 'Благоустройство'],
    ['dop-oborudovanie', 'Доп. оборудование']
  ];

  function catFor(path) {
    for (var i = 0; i < MAP.length; i++) {
      if (path.indexOf(MAP[i][0]) > -1) return MAP[i][1];
    }
    return '';
  }

  function txt(el) { return el ? (el.textContent || '').trim() : ''; }

  /* Раздел одностраничника ИЗКО. У каждого свой section[id], и id
     совпадает с ключами MAP — это надёжнее ссылок внутри карточки:
     первой ссылкой там идёт «Уточнить цену» с tel:, в котором пути нет
     вовсе, и категория выходила пустой. */
  function catAround(el) {
    /* В витрине раздел висит на самой карточке (data-g) — там нет ни
       section[id], ни ссылки с путём: у товаров ИЗКО отдельной страницы
       нет вовсе, и категория уезжала в заявку пустой. */
    var card = el.closest && el.closest('[data-g]');
    if (card) {
      var G = { kotelnye: 'Теплоснабжение (котлы)', kotly: 'Теплоснабжение (котлы)',
                voda: 'Водоснабжение', stoki: 'Водоотведение',
                metall: 'Металлоконструкции', blago: 'Благоустройство',
                energo: 'Энергосбережение' };
      var g = G[card.getAttribute('data-g')];
      if (g) return g;
    }
    var sec = el.closest && el.closest('section[id]');
    return sec ? catFor('/' + sec.id + '/') : '';
  }

  /* Товар берём из карточки, внутри которой стоит кнопка. Если кнопка
     общая для страницы — из заголовка страницы. */
  function productFor(a) {
    var card = a.closest && (a.closest('.p-card') || a.closest('.prod-card')
                          || a.closest('.srow') || a.closest('.scard'));
    if (card) {
      /* `.srow__title` / `.scard__title` не существует в разметке: на
         одностраничнике ИЗКО название лежит просто в <h3> внутри
         `__body`. Селектор не находил ничего, имя выходило пустым, и
         дальше подставлялся h1 всей страницы — «ИЗКО». Отсюда и письма
         «...условия поставки — ИЗКО» вместо названия товара: одиннадцать
         кнопок «Заказать» на странице приносили в заявку пустоту. */
      var nm = txt(card.querySelector('.p-name, .prod-card__name, ' +
                                      '.srow__body h3, .scard__body h3, h3'));
      if (nm) {
        return { name: nm,
                 cat: catFor((card.querySelector('a[href]:not([href^="tel:"])') || a).href || '')
                      || catAround(card) };
      }
    }
    /* На одностраничнике ИЗКО заголовок всей страницы — «ИЗКО», и в
       сообщении получалось «...условия поставки — ИЗКО», что человеку
       ничего не говорит. Старые адреса /catalog/izko/<раздел>/ отвечают
       301 на якорь, так что раздел надо брать из якоря, а не из h1. */
    var anchored = location.hash && document.querySelector(location.hash);
    var own = a.closest && a.closest('section[id]');       /* свой раздел страницы */
    var leaf = txt(document.querySelector('.pdp-hero__name'))
            || (own ? txt(own.querySelector('h2')) : '')
            || (anchored ? txt(anchored.querySelector('h2')) : '')
            || txt(document.querySelector('.breadcrumb__current'))
            || txt(document.querySelector('.cat-head h1'))
            || txt(document.querySelector('h1'));
    return { name: leaf,
             cat: catFor(location.pathname + location.hash) || catAround(a) };
  }

  /* Название самой страницы или марки товаром не считается: «интересует
     ИЗКО» в заявке — это то же самое, что не написать ничего. Пусть
     сообщение останется общим, оно хотя бы не выглядит ошибкой. */
  var NOT_A_PRODUCT = /^(изко|каталог изко|богатырь|каталог)$/i;

  function orderHref(a) {
    var p = productFor(a);
    var qs = '/?m=order';
    if (p.name && !NOT_A_PRODUCT.test(p.name)) qs += '&p=' + encodeURIComponent(p.name);
    if (p.cat) qs += '&c=' + encodeURIComponent(p.cat);
    return qs + '&from=' + encodeURIComponent(location.pathname) + '#contact';
  }

  links.forEach(function (a) { a.setAttribute('href', orderHref(a)); });

  /* Контактное окно собирается позже и своей карточки не знает — отдаём
     ему ту же логику, чтобы «Оставить заявку» из окна тоже приносило
     товар. Без этого человек открывал «Уточнить цену» у конкретной
     колонки, жал заявку и уходил в форму с пустыми руками. */
  window.izkoOrderHref = orderHref;
})();

/* scroll-spy рейки разделов удалён вместе с самой рейкой (2026-07-29) */

/* ── Карточка-лайтбокс для блоков без собственной страницы ─────────────
   На /catalog/izko/ у рядов .srow и карточек .scard есть фотография,
   заголовок и описание — но кликать было не по чему: отдельных страниц
   у этой линейки нет (шесть старых подстраниц отдают 301 на якоря этой
   же страницы, ссылаться туда — петля). Блок открывает лайтбокс с
   крупным фото, описанием и теми же двумя действиями, что в карточке.
   Разметка окна повторяет #prodView витрины, чтобы стили .pv__* были
   общими. На /catalog/ не включается — там свой обработчик. */
(function () {
  if (document.getElementById('prodView')) return;          /* витрина: свой лайтбокс */
  var blocks = [].filter.call(
    document.querySelectorAll('.srow, .scard'),
    function (b) { return !b.querySelector('.srow__link') && b.querySelector('h3'); });
  if (!blocks.length) return;

  var pv = document.createElement('div');
  pv.className = 'pv'; pv.id = 'blockView'; pv.hidden = true;
  pv.innerHTML =
    '<div class="pv__backdrop" data-close></div>' +
    '<div class="pv__panel" role="dialog" aria-modal="true" aria-label="Карточка товара">' +
      '<button class="pv__x" type="button" data-close aria-label="Закрыть">&times;</button>' +
      '<div class="pv__media"></div>' +
      '<div class="pv__info">' +
        '<span class="pv__brand">ИЗКО</span>' +
        '<h3 class="pv__name"></h3>' +
        '<div class="pv__meta"></div>' +
        '<p class="pv__desc"></p>' +
        '<div class="pv__cta"></div>' +
      '</div>' +
    '</div>';
  document.body.appendChild(pv);

  var media = pv.querySelector('.pv__media'),
      name  = pv.querySelector('.pv__name'),
      meta  = pv.querySelector('.pv__meta'),
      desc  = pv.querySelector('.pv__desc'),
      cta   = pv.querySelector('.pv__cta');
  var opener = null;

  function open(block) {
    var img = block.querySelector('img');
    media.innerHTML = '';
    if (img) {
      var m = document.createElement('img');
      m.src = img.currentSrc || img.src;
      m.alt = img.getAttribute('alt') || '';
      media.appendChild(m);
    } else {
      var tile = block.querySelector('.p-tile');
      media.innerHTML = '<div class="pv__ph"><span class="pv__ph-sub"></span>' +
        '<span class="pv__ph-note">Фото добавляется</span></div>';
      media.querySelector('.pv__ph-sub').textContent =
        tile ? tile.textContent.trim() : '';
    }
    name.textContent = block.querySelector('h3').textContent.trim();
    var m2 = block.querySelector('.p-meta');
    meta.innerHTML = m2 ? m2.innerHTML : '';
    var p = block.querySelector('.srow__body > p, .scard__body > p');
    desc.textContent = p ? p.textContent.trim() : '';
    cta.innerHTML = '';
    [].forEach.call(block.querySelectorAll('.srow__cta a'), function (a) {
      var c = a.cloneNode(true);
      c.className = /p-call/.test(a.className) ? 'pv__call' : 'pv__page';
      cta.appendChild(c);
    });
    opener = block;
    pv.hidden = false;
    document.body.style.overflow = 'hidden';
    pv.querySelector('.pv__x').focus();
  }

  function close() {
    pv.hidden = true;
    document.body.style.overflow = '';
    if (opener) { opener.focus(); opener = null; }
  }

  blocks.forEach(function (b) {
    b.tabIndex = 0;
    b.setAttribute('role', 'button');
    var h = b.querySelector('h3');
    b.setAttribute('aria-label', h.textContent.trim() + ' — подробнее');
    b.addEventListener('click', function (e) {
      if (e.target.closest('a, button')) return;            /* «Запросить цену» остаётся собой */
      open(b);
    });
    b.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      if (e.target !== b) return;
      e.preventDefault();
      open(b);
    });
  });

  pv.addEventListener('click', function (e) { if (e.target.closest('[data-close]')) close(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !pv.hidden) close(); });
})();

/* ── Чертёж прорисовывается ────────────────────────────────────────────
   На страницах котлов в героя вложена настоящая инженерная схема. Это
   часть описания товара, а не украшение, поэтому её и стоит показать
   как чертёж: линии затягиваются одна за другой при появлении блока.

   Длину каждой фигуры берём у самого браузера (getTotalLength), затем
   заводим её в stroke-dasharray/dashoffset. Порт идеи draw-svg с
   21st.dev на голый CSS/JS.

   Осторожно: у элементов без обводки затяжка не видна, а текст трогать
   нельзя вовсе — поэтому фильтруем по наличию stroke. */
(function () {
  var host = document.querySelector('.pdp-hero__visual svg');
  if (!host) return;

  var shapes = [].filter.call(
    host.querySelectorAll('path, line, rect, circle, ellipse, polyline, polygon'),
    function (el) {
      var s = getComputedStyle(el).stroke;
      return s && s !== 'none' && typeof el.getTotalLength === 'function';
    });
  if (!shapes.length) return;

  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var prepared = [];
  shapes.forEach(function (el) {
    var len = 0;
    try { len = el.getTotalLength(); } catch (e) { return; }
    if (!len || len > 6000) return;              /* защита от вырожденных фигур */
    el.setAttribute('data-draw', '');
    el.style.strokeDasharray = len;
    el.style.strokeDashoffset = reduce ? 0 : len;
    prepared.push(el);
  });
  if (!prepared.length || reduce) return;

  function draw() {
    prepared.forEach(function (el, i) {
      el.style.transitionDelay = Math.min(i * 55, 900) + 'ms';
      el.style.strokeDashoffset = 0;
    });
  }

  if (!('IntersectionObserver' in window)) { draw(); return; }
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      draw();
      io.disconnect();
    });
  }, { threshold: 0.25 });
  io.observe(host);
})();

/* ── «Запросить цену» одинаково на всех страницах ──────────────────────
   Кнопка на карточках — обычная ссылка tel:. На телефоне это правильно:
   тап набирает номер. На десктопе tel: чаще всего не делает НИЧЕГО —
   и главный призыв к действию на /catalog/izko/ и /catalog/bogatyr/
   молча не срабатывал. В витрине /catalog/ это уже было решено
   контактным окном, но окно жило только там.

   Здесь окно собирается в разметке и вешается на все .p-call и
   .cta-band__actions на любой странице каталога. На сенсорном экране
   не вмешиваемся — там набор номера работает и он быстрее. */
(function () {
  if (document.getElementById('contactModal')) return;   /* витрина: своё окно */
  var calls = document.querySelectorAll('.p-call, .cta-band__actions a[href^="tel:"]');
  if (!calls.length) return;

  var coarse = window.matchMedia && matchMedia('(pointer: coarse)').matches;
  if (coarse) return;                                    /* телефон — пусть звонит */

  var cm = document.createElement('div');
  cm.className = 'cmodal'; cm.id = 'contactModal'; cm.hidden = true;
  cm.innerHTML =
    '<div class="cmodal__backdrop" data-close></div>' +
    '<div class="cmodal__panel" role="dialog" aria-modal="true" aria-labelledby="cmTitle2">' +
      '<button class="cmodal__x" type="button" data-close aria-label="Закрыть">&times;</button>' +
      '<h3 id="cmTitle2">Свяжитесь с нами</h3>' +
      '<p class="cmodal__lede">Позвоните или оставьте заявку — подберём оборудование и посчитаем стоимость. Бесплатно.</p>' +
      /* Заявка первой строкой: это единственный путь, который работает
         одинаково у всех. Телефон и адрес ниже — их копируют в свою
         почту или в телефон, и для этого рядом стоят кнопки копирования. */
      '<a class="btn-primary cmodal__cta cta-order" href="/?m=order#contact">Оставить заявку</a>' +
      '<div class="cmodal__row"><span class="cmodal__lbl">Телефон</span>' +
        '<a class="cmodal__val" href="tel:+78007078114">+7 (800) 707-81-14</a>' +
        '<button class="cmodal__copy" type="button" data-copy="+78007078114">Копировать</button></div>' +
      '<div class="cmodal__row"><span class="cmodal__lbl">E-mail</span>' +
        '<a class="cmodal__val" href="mailto:info@izko18.ru">info@izko18.ru</a>' +
        '<button class="cmodal__copy" type="button" data-copy="info@izko18.ru">Копировать</button></div>' +
      '<p class="cmodal__addr">г. Ижевск, Воткинское шоссе, 284/4</p>' +
    '</div>';
  document.body.appendChild(cm);

  var opener = null;
  function open(from) {
    opener = from || null;
    /* Заявка из окна должна знать, у какого товара его открыли. */
    var cta = cm.querySelector('.cmodal__cta');
    if (cta && from && typeof window.izkoOrderHref === 'function') {
      cta.setAttribute('href', window.izkoOrderHref(from));
    }
    cm.hidden = false;
    document.body.style.overflow = 'hidden';
    cm.querySelector('.cmodal__x').focus();
  }
  function close() {
    cm.hidden = true;
    document.body.style.overflow = '';
    if (opener) { opener.focus(); opener = null; }
  }

  document.addEventListener('click', function (e) {
    var a = e.target.closest('.p-call, .cta-band__actions a[href^="tel:"]');
    if (a) { e.preventDefault(); open(a); return; }
    if (e.target.closest('#contactModal [data-close]')) close();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !cm.hidden) close(); });

  /* копирование номера/почты — на десктопе это чаще нужнее, чем клик */
  cm.addEventListener('click', function (e) {
    var b = e.target.closest('.cmodal__copy'); if (!b) return;
    var val = b.getAttribute('data-copy'), old = b.textContent;
    function done() { b.textContent = 'Скопировано ✓'; setTimeout(function () { b.textContent = old; }, 1600); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(val).then(done, function () {});
    }
  });
})();


/* ── Липкая полоса появляется, когда основная кнопка ушла ──────────────
   Она повторяет действие из шапки товара. Пока обе на экране, человек
   видит один и тот же призыв дважды — это и создаёт ощущение, что сайт
   назойливо просит. Полоса нужна ровно тогда, когда кнопку уже
   пролистали. */
(function () {
  'use strict';
  var bar = document.querySelector('.pdp-mobile-cta');
  var hero = document.querySelector('.pdp-cta');
  if (!bar || !hero || !('IntersectionObserver' in window)) return;
  bar.classList.add('is-away');
  new IntersectionObserver(function (es) {
    bar.classList.toggle('is-away', es[0].isIntersecting);
  }, { threshold: 0 }).observe(hero);
})();
