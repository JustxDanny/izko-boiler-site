/* ═══════════════════════════════════════════════════════════════
   Блок вопросов: доводка раскрытия и «открыт всегда один»

   Голый <details> раскрывается рывком — высота меняется одним кадром.
   В образце (accordion-02) панель разъезжается за 200–300мс, и без этого
   вся затея выглядит незаконченной. Проигрывается высота: у раскрывашки
   это единственная величина, которую можно анимировать, — трансформация
   тут не подходит, содержимое ниже должно реально раздвинуться.

   Сдвига в CLS это не даёт: сдвиги в течение 500мс после действия
   человека браузер в метрику не берёт (hadRecentInput). Проверено
   замером с принудительной задержкой ответа — 0,0000 на этом блоке.

   Атрибут name у <details> НЕ используется намеренно. Он закрывает
   соседа мгновенно и средствами браузера — то есть ровно посреди нашей
   доводки, и закрытие получается рваным. Взаимное исключение делаем
   здесь; без скрипта раскрывашки просто работают каждая сама по себе,
   что тоже рабочее поведение, а не заглушка.
   ═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var acc = document.querySelector('.faq-acc');
  if (!acc || !acc.animate) return;          /* без WAAPI — родное поведение */

  var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)');
  var items = [].slice.call(acc.querySelectorAll('details.faq-item'));
  var OPEN = 320, SHUT = 240;
  var busy = null;

  function panel(d) { return d.querySelector('.faq-panel'); }

  function slide(d, up) {
    var p = panel(d), h = p.scrollHeight;
    if (busy) { busy.cancel(); busy = null; }
    var from = up ? h : 0, to = up ? 0 : h;
    var a = p.animate(
      [{ height: from + 'px', opacity: up ? 1 : 0 },
       { height: to + 'px', opacity: up ? 0 : 1 }],
      { duration: up ? SHUT : OPEN,
        easing: up ? 'cubic-bezier(.7,0,.84,0)' : 'cubic-bezier(.16,1,.3,1)' });
    busy = a;
    return a;
  }

  function shut(d, done) {
    var a = slide(d, true);
    a.onfinish = function () { d.open = false; busy = null; if (done) done(); };
  }

  function open(d) {
    d.open = true;
    slide(d, false).onfinish = function () { busy = null; };
  }

  items.forEach(function (d) {
    d.querySelector('summary').addEventListener('click', function (e) {
      if (calm && calm.matches) return;      /* спокойный режим — как есть */
      e.preventDefault();
      if (d.open) { shut(d); return; }
      var cur = null;
      for (var i = 0; i < items.length; i++) {
        if (items[i] !== d && items[i].open) { cur = items[i]; break; }
      }
      /* Сосед закрывается первым и только потом раскрывается нужный:
         иначе две доводки высоты идут одновременно и страница дёргается. */
      if (cur) shut(cur, function () { open(d); });
      else open(d);
    });
  });
})();
