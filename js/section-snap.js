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

  /* ЗАДЕРЖКА ПОСЛЕ ШАГА (правка 04.08)

     Было: доводка 620мс, и ещё 80мс поверх неё колесо не слушалось —
     всего 700мс глухоты. Человек за это время успевает повернуть колесо
     второй и третий раз, повороты уходят в никуда, и он крутит сильнее.
     Daniel: «чувствуется серьёзная задержка, от неё кружится голова».

     Стало: сама доводка короче (460мс), а следующий поворот принимается
     уже через 290мс — к этой секунде страница прошла 97% пути, глаз
     считает, что приехали. Раньше принимать нельзя: один щелчок колеса
     свободного хода улетал бы через пять экранов.

     Шаг считается от ИНДЕКСА остановки, а не от измеренного положения:
     когда поворот приходит посреди доводки, мы физически между двумя
     границами, и nearest() возвращает то одну, то другую — шаг то
     удваивался, то пропадал. Индекс такой двусмысленности не знает. */
  var DUR = 0.46;                        /* секунды на переход */
  var GAP = 290;                         /* мс до приёма следующего поворота */
  var stops = [], lock = 0, anim = 0, idx = 0, tweenId = 0;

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
    /* После пересчёта (окно меняли размером) прежний индекс указывает
       в никуда — привязываем его к тому, где страница стоит сейчас. */
    idx = nearest(window.pageYOffset);
  }

  function nearest(y) {
    var best = 0;
    for (var i = 1; i < stops.length; i++) {
      if (Math.abs(stops[i] - y) < Math.abs(stops[best] - y)) best = i;
    }
    return best;
  }

  function tween(to) {
    /* Метка отменяет предыдущую доводку. Следующий поворот принимается
       раньше, чем эта закончится, и без отмены два кадра-цикла тянули бы
       страницу в разные стороны одновременно. */
    var id = ++tweenId;
    var from = window.pageYOffset, t0 = null, ms = DUR * 1000;
    function frame(t) {
      if (id !== tweenId) return;
      if (t0 === null) t0 = t;
      var k = Math.min(1, (t - t0) / ms);
      /* 'instant', а НЕ 'auto'. Это разные вещи, и разница здесь стоила
         полсекунды на каждый шаг: 'auto' означает «взять значение из CSS»,
         а в CSS стоит html { scroll-behavior: smooth } — то есть каждый
         наш кадр запускал ещё и БРАУЗЕРНУЮ плавную прокрутку. Они гасили
         друг друга, и страница трогалась с места через 450мс после
         поворота колеса. Это и есть «чувствуется серьёзная задержка».
         Замер до/после на ИЗКО: 449мс → 16мс. */
      window.scrollTo({ top: from + (to - from) * (1 - Math.pow(1 - k, 3)),
                        behavior: 'instant' });   /* easeOutCubic */
      if (k < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  function glide(y) {
    if (Math.abs(y - window.pageYOffset) < 2) return false;
    var t = Date.now();
    anim = t + DUR * 1000;               /* когда доводка кончится */
    lock = t + GAP;                      /* когда снова слушаем колесо */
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
    var now = Date.now();
    if (now < lock) { e.preventDefault(); e.stopPropagation(); return; }

    if (!stops.length) build();
    var dir = e.deltaY > 0 ? 1 : -1, i;

    if (now < anim) {
      /* Доводка ещё идёт, но 97% пути пройдено. Считаем от остановки,
         КУДА едем: измерять положение на лету нельзя — мы физически между
         двумя границами, и nearest() вернёт то одну, то другую. */
      i = idx;
    } else {
      var y = window.pageYOffset;
      i = nearest(y);
      /* Сюда попали не колесом — полосой прокрутки, якорем, #hash.
         Сначала доводим до ближайшей границы в сторону движения. */
      if (Math.abs(stops[i] - y) > 4) {
        var t = dir > 0 ? (stops[i] > y ? i : i + 1)
                        : (stops[i] < y ? i : i - 1);
        if (t < 0 || t >= stops.length) return;
        idx = t;
        if (glide(stops[t])) { e.preventDefault(); e.stopPropagation(); }
        return;
      }
    }

    var next = i + dir;
    if (next < 0 || next >= stops.length) return;   /* края — отдаём браузеру */
    idx = next;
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
