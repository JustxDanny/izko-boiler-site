/* ═══════════════════════════════════════════════════════════════
   Прокрутка блоками — по границам, а не по пикселям

   Один поворот колеса = переход к следующей единице `.snap-unit`.
   Единица сделана ростом в экран (CSS в index.html), поэтому шаг сам
   собой выходит в один экран — и при этом всегда упирается в границу
   блока, а не в произвольную точку внутри него.

   ЧЕМ ЭТО ОТЛИЧАЕТСЯ ОТ ДВУХ ПРЕДЫДУЩИХ ПОПЫТОК

   Первая шагала на высоту БЛОКА по неизменённой странице. Блоки были
   871, 456, 239 — ритма не собрать, и Daniel это сразу почувствовал.

   Вторая шагала ровно на экран. Замер показывал «отклонение 0%» и не
   врал, но мерил не то: ни один раздел не был высотой в экран (от 1.04
   до 2.99), поэтому шаг НИКОГДА не совпадал с границей и каждая
   остановка резала раздел поперёк. Daniel: «голова кружится,
   приходится крутить ещё раз, чтобы прочитать две строки».

   Разница здесь не в скрипте, а в странице. Сначала блоки СДЕЛАНЫ
   ростом в экран, и только потом скрипт идёт по их границам. Так это
   и устроено в Tilda: блок равен экрану не потому, что так листает
   скрипт, а потому что таким его нарисовали.

   Поэтому скрипт молчит там, где `.snap-unit` нет: на страницах
   каталога и моделей блоки в экран не уложены (там справочный текст,
   и таблицу характеристик незачем разбивать на страницы). Включается
   атрибутом data-blockscroll на <html> плюс наличие единиц.
   ═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  if (!document.documentElement.hasAttribute('data-blockscroll')) return;

  var fine = window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)');
  var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)');
  if (!fine || !fine.matches || (calm && calm.matches)) return;

  var units = document.querySelectorAll('.snap-unit');
  if (units.length < 2) return;          /* нечего листать */

  /* Тот же порог, что у CSS, слово в слово. Ниже него единицы НЕ
     растянуты в экран, и листать по ним значит снова резать содержимое
     поперёк — ровно та ошибка, из-за которой всё переделывалось.
     На низком окне отдаём обычную прокрутку: уложить герой с двумя
     кнопками и роликом в 640px можно только ужав текст до нечитаемого.
     Проверяется на лету, потому что окно меняют размером. */
  var wide = matchMedia('(min-width: 1025px) and (min-height: 800px)');
  function on() { return wide.matches; }

  var DUR = 0.62;                        /* секунды на переход */
  var stops = [], lock = 0;

  function navH() {
    var n = document.querySelector('nav, .site-nav');
    return n ? Math.round(n.getBoundingClientRect().height) : 0;
  }
  function maxY() {
    return Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  }

  /* Верх каждой единицы, приведённый к позиции прокрутки: шапка висит
     поверх страницы, поэтому «привести блок под шапку» — это доехать
     до верха блока МИНУС высота шапки, иначе первая строка блока
     оказывается под ней. */
  /* Высота подвала уезжает в CSS: последняя единица должна быть ровно
     на неё ниже экрана, чтобы карта и подвал уместились в один кадр.
     Мерить приходится здесь — подвал переносит строку копирайта в
     зависимости от ширины окна. */
  function foot() {
    var f = document.querySelector('footer');
    document.documentElement.style.setProperty('--snap-foot',
      (f ? Math.round(f.getBoundingClientRect().height) : 0) + 'px');
  }

  function build() {
    foot();
    var h = navH(), top = maxY(), seen = [];
    for (var i = 0; i < units.length; i++) {
      var y = Math.round(units[i].getBoundingClientRect().top + window.pageYOffset - h);
      y = Math.max(0, Math.min(top, y));
      if (!seen.length || Math.abs(y - seen[seen.length - 1]) > 8) seen.push(y);
    }
    if (!seen.length || top - seen[seen.length - 1] > 8) seen.push(top);
    stops = seen;
  }

  function nearest(y) {
    var best = 0;
    for (var i = 1; i < stops.length; i++) {
      if (Math.abs(stops[i] - y) < Math.abs(stops[best] - y)) best = i;
    }
    return best;
  }

  function tween(to) {
    var from = window.pageYOffset, t0 = null, ms = DUR * 1000;
    function frame(t) {
      if (t0 === null) t0 = t;
      var k = Math.min(1, (t - t0) / ms);
      /* behavior:'auto' обязателен: при html { scroll-behavior: smooth }
         каждый кадр иначе запускает свою плавную прокрутку поверх нашей,
         они гасят друг друга и шаг недобирает до пятой части. */
      window.scrollTo({ top: from + (to - from) * (1 - Math.pow(1 - k, 3)),
                        behavior: 'auto' });   /* easeOutCubic */
      if (k < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  function glide(y) {
    if (Math.abs(y - window.pageYOffset) < 2) return false;
    lock = Date.now() + DUR * 1000 + 80;
    var l = window.lenis;
    if (l && typeof l.scrollTo === 'function') l.scrollTo(y, { duration: DUR });
    else tween(y);
    return true;
  }

  function busy() {
    if (document.body.classList.contains('modal-open')) return true;
    if (document.body.classList.contains('hv-open')) return true;
    var a = document.activeElement;
    return !!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
  }

  /* Слушаем в фазе ПЕРЕХВАТА и глушим событие, когда шаг наш: у Lenis
     свой обработчик на том же window, и без stopPropagation он успевает
     прокрутить страницу по-своему — шаг выходил 285px вместо 840. */
  window.addEventListener('wheel', function (e) {
    if (!on() || e.ctrlKey || busy()) return;
    if (Math.abs(e.deltaY) < 4) return;
    if (Date.now() < lock) { e.preventDefault(); e.stopPropagation(); return; }

    if (!stops.length) build();
    var y = window.pageYOffset;
    var i = nearest(y);
    var dir = e.deltaY > 0 ? 1 : -1;

    /* Если стоим не на остановке (мышью за полосу, якорь, #hash) —
       сначала доводим до ближайшей в сторону движения. */
    if (Math.abs(stops[i] - y) > 4) {
      var t = dir > 0 ? (stops[i] > y ? stops[i] : stops[i + 1])
                      : (stops[i] < y ? stops[i] : stops[i - 1]);
      if (t == null) return;
      if (glide(t)) { e.preventDefault(); e.stopPropagation(); }
      return;
    }

    var next = i + dir;
    if (next < 0 || next >= stops.length) return;   /* края — отдаём браузеру */
    if (glide(stops[next])) { e.preventDefault(); e.stopPropagation(); }
  }, { passive: false, capture: true });

  var re;
  window.addEventListener('resize', function () {
    clearTimeout(re);
    re = setTimeout(build, 180);
  });
  window.addEventListener('load', build);
  build();
})();
