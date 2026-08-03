/* ═══════════════════════════════════════════════════════════════
   Прокрутка экранами — ровным шагом

   Один поворот колеса = ровно одна высота экрана. Всегда одна и та же,
   на любой странице и при любой высоте окна. Ритм задаётся шагом, и
   потому он постоянен по определению — ничего «подгонять» не нужно.

   К этому пришли через две отброшенные версии, и обе стоит помнить.

   Шаг по высоте БЛОКА. На странице модели колесо давало 871px, потом
   456, потом 239 — «то длинно, то коротко». Блоки разной высоты, ритма
   из них не собрать.

   Растянуть блоки до экрана. Померили: добавляет 2300–3500px пустоты на
   страницу, и не держится — на окне 900px герою нужно два экрана, на
   1080 один. Сетка, которая перестраивается от высоты окна, симметричной
   не бывает по определению.

   Был ещё «магнит» — притягивание к верху ближайшего блока. Он ровнял
   границы разделов, но сбивал шаг на 6–12% почти всегда, а ради этого
   всё и делалось. Убран: ровный шаг важнее заигрывания с границами.

   Единственное место, где шаг короче, — самый низ страницы: там
   физически меньше экрана до конца. Это не сбой ритма, а край.
   ═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  /* ── ВЫКЛЮЧЕНО 03.08.2026 ──────────────────────────────────────────
     Daniel: «непоследовательно, блоки длиннее шага; голова кружится,
     приходится крутить ещё раз, чтобы прочитать две строки».

     Замер это подтвердил, и он же объясняет причину. Ни на одной
     странице нет ни одного раздела высотой в экран:

       главная         герой 1.06–1.17 экрана, «о компании» 1.09–1.24,
                       семейства 1.35–1.86, контакты 1.31–1.81
       ИЗКО            от 1.24 до 2.99 экрана
       страница модели шапка 1.04–1.18 экрана

     Шаг в один экран поэтому НИКОГДА не совпадает с границей раздела —
     совпадение было бы случайностью. Причём величины плывут от высоты
     окна: герой это 1.17 экрана на 800px и 1.06 на 1080px. Ритм,
     которого нет в самой странице, скриптом не создаётся.

     Прежний замер показывал «отклонение шага 0%» и был при этом верен.
     Он мерил РОВНОСТЬ шага, а мешала не она. Ровная нарезка поперёк
     смысла — это ровно нарезанная бессмыслица.

     Файл оставлен: чтобы включить обратно, добавить на <html> атрибут
     data-blockscroll. Никакой правки 31 страницы для этого не нужно.
     ────────────────────────────────────────────────────────────────── */
  if (!document.documentElement.hasAttribute('data-blockscroll')) return;

  var fine = window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)');
  var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)');
  if (!fine || !fine.matches || (calm && calm.matches)) return;

  var DUR = 0.62;                 /* секунды на переход */
  var pos = 0, lock = 0;

  function navH() {
    var n = document.querySelector('nav, .site-nav');
    return n ? Math.round(n.getBoundingClientRect().height) : 0;
  }
  function stepPx() { return Math.max(240, window.innerHeight - navH()); }
  function maxY() {
    return Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  }

  function tween(to) {
    var from = window.pageYOffset, t0 = null, ms = DUR * 1000;
    function frame(t) {
      if (t0 === null) t0 = t;
      var k = Math.min(1, (t - t0) / ms);
      /* behavior:'auto' обязателен: в каталоге html { scroll-behavior:
         smooth }, и без него каждый кадр запускал бы свою плавную
         прокрутку поверх нашей — шаг недобирал до пятой части. */
      window.scrollTo({ top: from + (to - from) * (1 - Math.pow(1 - k, 3)),
                        behavior: 'auto' });   /* easeOutCubic */
      if (k < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  function glide(y) {
    y = Math.max(0, Math.min(maxY(), Math.round(y)));
    if (Math.abs(y - window.pageYOffset) < 2) return false;
    pos = y;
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

  /* Слушаем в фазе ПЕРЕХВАТА на window и глушим событие, когда шаг наш.
     Иначе Lenis, у которого свой обработчик на том же window, успевает
     прокрутить страницу по-своему: на главной шаг выходил 285px вместо
     840 — то есть весь этот файл там просто не работал.
     preventDefault для этого мало: он отменяет действие браузера, но не
     отменяет чужие обработчики. */
  window.addEventListener('wheel', function (e) {
    if (e.ctrlKey || busy()) return;                 /* масштабирование — не наше */
    if (Math.abs(e.deltaY) < 4) return;

    if (Date.now() < lock) {                          /* переход идёт — гасим лишнее */
      e.preventDefault(); e.stopPropagation(); return;
    }
    /* Утащили полосой прокрутки, пришли по якорю, нажали ссылку —
       точка отсчёта устарела, берём фактическую. */
    if (Math.abs(window.pageYOffset - pos) > 4) pos = window.pageYOffset;

    var dir = e.deltaY > 0 ? 1 : -1, top = maxY();
    if (dir > 0 && pos >= top - 2) return;            /* дальше некуда */
    if (dir < 0 && pos <= 2) return;

    if (glide(pos + dir * stepPx())) { e.preventDefault(); e.stopPropagation(); }
  }, { passive: false, capture: true });

  window.addEventListener('keydown', function (e) {
    if (busy() || Date.now() < lock) return;
    if (Math.abs(window.pageYOffset - pos) > 4) pos = window.pageYOffset;
    var used = true;
    if (e.key === 'PageDown') glide(pos + stepPx());
    else if (e.key === 'PageUp') glide(pos - stepPx());
    else if (e.key === 'Home' && !e.ctrlKey) glide(0);
    else if (e.key === 'End' && !e.ctrlKey) glide(maxY());
    else used = false;
    if (used) e.preventDefault();
  });

  window.addEventListener('load', function () { pos = window.pageYOffset; });
  pos = window.pageYOffset;
}());
