/* ═══════════════════════════════════════════════════════════════
   Интерактивный чертёж оборудования — «покрути и посмотри»

   Зачем: на странице модели покупатель видел статичную иконку и не
   понимал, что именно приедет к нему на объект. Здесь он может
   повертеть блок, заглянуть внутрь и ткнуть в узел, чтобы прочитать,
   что это и какие у него цифры.

   Без библиотек: свои матрицы поворота, своя проекция, вывод в SVG.
   SVG, а не canvas — линии остаются острыми на любом экране, узлы
   получают настоящий фокус с клавиатуры, а вес всего этого меньше,
   чем один шрифт.

   Модель описывается точками и рёбрами в метрах — так проще
   держать пропорции честными: блок 12×3×3 м это и есть 12×3×3.
   ═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var host = document.querySelector('[data-blueprint]');
  if (!host || !document.createElementNS) return;

  var SVGNS = 'http://www.w3.org/2000/svg';
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ── Примитивы: всё строится из коробок и цилиндров ───────── */

  function box(x, y, z, w, h, d) {
    var hx = w / 2, hy = h / 2, hz = d / 2;
    var p = [
      [x - hx, y - hy, z - hz], [x + hx, y - hy, z - hz],
      [x + hx, y + hy, z - hz], [x - hx, y + hy, z - hz],
      [x - hx, y - hy, z + hz], [x + hx, y - hy, z + hz],
      [x + hx, y + hy, z + hz], [x - hx, y + hy, z + hz]
    ];
    return {
      pts: p,
      edges: [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]]
    };
  }

  /* axis: 'x' — цилиндр лежит вдоль длины блока, 'y' — стоит */
  function cyl(x, y, z, r, len, axis, seg) {
    seg = seg || 12;
    var pts = [], edges = [], i, a, half = len / 2;
    for (i = 0; i < seg; i++) {
      a = (i / seg) * Math.PI * 2;
      var c = Math.cos(a) * r, s = Math.sin(a) * r;
      if (axis === 'y') {
        pts.push([x + c, y - half, z + s]);
        pts.push([x + c, y + half, z + s]);
      } else {
        pts.push([x - half, y + c, z + s]);
        pts.push([x + half, y + c, z + s]);
      }
    }
    for (i = 0; i < seg; i++) {
      var a0 = i * 2, b0 = ((i + 1) % seg) * 2;
      edges.push([a0, b0]);          /* торец 1 */
      edges.push([a0 + 1, b0 + 1]);  /* торец 2 */
      if (i % 3 === 0) edges.push([a0, a0 + 1]); /* образующие — через одну, чтобы не рябило */
    }
    return { pts: pts, edges: edges };
  }

  /* Дуга в вертикальной плоскости XY, протянутая вдоль оси X —
     из неё собираются шатры безнакипных котлов. */
  function vault(x, y, z, r, len, seg) {
    seg = seg || 8;
    var pts = [], edges = [], i, half = len / 2;
    for (i = 0; i <= seg; i++) {
      var a = Math.PI * (i / seg);
      var dz = Math.cos(a) * r, dy = Math.sin(a) * r;
      pts.push([x - half, y + dy, z + dz]);
      pts.push([x + half, y + dy, z + dz]);
    }
    for (i = 0; i < seg; i++) {
      edges.push([i * 2, (i + 1) * 2]);
      edges.push([i * 2 + 1, (i + 1) * 2 + 1]);
    }
    edges.push([0, 1]);
    edges.push([seg * 2, seg * 2 + 1]);
    return { pts: pts, edges: edges };
  }

  /* Пучок дымогарных труб — рисуем контуры нескольких, а не все сорок:
     чертёж должен читаться, а не превращаться в сетку. */
  function tubes(x, y, z, r, len, rows, cols, gap) {
    var groups = [], i, j;
    for (i = 0; i < rows; i++) {
      for (j = 0; j < cols; j++) {
        groups.push(cyl(x,
          y + (i - (rows - 1) / 2) * gap,
          z + (j - (cols - 1) / 2) * gap,
          r, len, 'x', 6));
      }
    }
    return merge.apply(null, groups);
  }

  /* Наклонная переталкивающая решётка — топливо сползает по уступам
     от загрузки к зольному концу. Разница с плоской решёткой видна
     сразу, и объяснять словами «наклонная подвижная» уже не нужно. */
  function stepGrate(x, y, z, w, d, steps, drop) {
    var pts = [], edges = [], i, hz = d / 2, hx = w / 2;
    for (i = 0; i <= steps; i++) {
      var t = -hx + (w * i) / steps;
      var yy = y + drop * (1 - i / steps);
      pts.push([x + t, yy, z - hz]);
      pts.push([x + t, yy, z + hz]);
      edges.push([i * 2, i * 2 + 1]);
      if (i) { edges.push([(i - 1) * 2, i * 2]); edges.push([(i - 1) * 2 + 1, i * 2 + 1]); }
    }
    return { pts: pts, edges: edges };
  }

  /* Колосниковая решётка — плоскость с прутьями */
  function grate(x, y, z, w, d, bars) {
    var pts = [], edges = [], i;
    var hx = w / 2, hz = d / 2;
    for (i = 0; i <= bars; i++) {
      var t = -hx + (w * i) / bars;
      pts.push([x + t, y, z - hz]);
      pts.push([x + t, y, z + hz]);
      edges.push([i * 2, i * 2 + 1]);
    }
    edges.push([0, bars * 2]);
    edges.push([1, bars * 2 + 1]);
    return { pts: pts, edges: edges };
  }

  /* Конус — горелочный факел, загрузочная воронка */
  function cone(x, y, z, r, len, axis, seg) {
    seg = seg || 8;
    var pts = [], edges = [], i, half = len / 2;
    var tip = axis === 'y' ? [x, y + half, z] : [x - half, y, z];
    pts.push(tip);
    for (i = 0; i < seg; i++) {
      var a = (i / seg) * Math.PI * 2;
      var c = Math.cos(a) * r, s = Math.sin(a) * r;
      pts.push(axis === 'y' ? [x + c, y - half, z + s] : [x + half, y + c, z + s]);
    }
    for (i = 0; i < seg; i++) {
      edges.push([1 + i, 1 + ((i + 1) % seg)]);
      if (i % 2 === 0) edges.push([0, 1 + i]);
    }
    return { pts: pts, edges: edges };
  }

  function merge() {
    var pts = [], edges = [], i, j;
    for (i = 0; i < arguments.length; i++) {
      var off = pts.length, g = arguments[i];
      for (j = 0; j < g.pts.length; j++) pts.push(g.pts[j]);
      for (j = 0; j < g.edges.length; j++) edges.push([g.edges[j][0] + off, g.edges[j][1] + off]);
    }
    return { pts: pts, edges: edges };
  }

  /* Прямоугольная рамка в плоскости — дверь, люк, проём.
     plane: 'z' — рамка смотрит вбок, 'x' — на торец блока. */
  function panel(x, y, z, a, b, plane) {
    var ha = a / 2, hb = b / 2;
    var p = plane === 'x'
      ? [[x, y - hb, z - ha], [x, y - hb, z + ha], [x, y + hb, z + ha], [x, y + hb, z - ha]]
      : [[x - ha, y - hb, z], [x + ha, y - hb, z], [x + ha, y + hb, z], [x - ha, y + hb, z]];
    return { pts: p, edges: [[0, 1], [1, 2], [2, 3], [3, 0]] };
  }

  /* Ломаная по списку точек — трубопровод, шнек под углом, стрелка. */
  function poly() {
    var pts = [], edges = [], i;
    for (i = 0; i < arguments.length; i++) pts.push(arguments[i]);
    for (i = 0; i < pts.length - 1; i++) edges.push([i, i + 1]);
    return { pts: pts, edges: edges };
  }

  /* ── Модель модульной котельной ────────────────────────────
     Блок L × 3 × 3 м, начало координат — центр пола.

     Три модификации намеренно рисуются РАЗНЫМИ, а не одной коробкой с
     подменённой деталью. «К» на ручной загрузке помещается в блок
     девять метров; «КА» тащит за собой бункер и шнек; «Г» — это два
     котла в каскаде с горелками и газовым вводом. Покупатель выбирает
     между ними по площадке и обслуживанию, и чертёж обязан показывать
     именно эту разницу, а не намекать на неё подписью. */

  function boilerHouse(v) {
    var L = v.len, H = 3, D = 3, parts = [];
    function add(id, label, spec, tone, w, geo) {
      parts.push({ id: id, label: label, spec: spec, tone: tone, w: w, geo: geo });
    }

    add('korpus', 'Блок-контейнер',
      v.len + ' × 3 × 3 м, каркас из профиля, утепление 100 мм, профлист', 'gold', 2,
      merge(
        box(0, H / 2, 0, L, H, D),
        /* скат крыши */
        { pts: [[-L / 2, H, 0], [L / 2, H, 0], [-L / 2, H + 0.45, 0], [L / 2, H + 0.45, 0]],
          edges: [[0, 2], [1, 3], [2, 3]] },
        /* рёбра каркаса — блок читается как сварной, а не как коробка */
        poly([-L * 0.17, 0, -D / 2], [-L * 0.17, H, -D / 2]),
        poly([L * 0.17, 0, -D / 2], [L * 0.17, H, -D / 2]),
        poly([-L * 0.17, 0, D / 2], [-L * 0.17, H, D / 2]),
        poly([L * 0.17, 0, D / 2], [L * 0.17, H, D / 2])
      ));

    /* ── Котлы. У «Г» их два: каскад — его главный признак ─── */
    var bx = -L * 0.18, bLen = L * 0.28, front = bx - bLen / 2;

    if (v.cascade) {
      add('kotel', 'Каскад котлов', v.power + ', КПД ' + v.eff +
        '. Два котла в блоке, до четырёх по проекту', 'gold', 1.6,
        merge(
          cyl(bx - 0.22, 1.25, -0.8, 0.55, bLen, 'x', 14),
          cyl(bx + 0.22, 1.25, 0.8, 0.55, bLen, 'x', 14),
          panel(front - 0.2, 1.25, -0.8, 0.75, 0.75, 'x'),
          panel(front + 0.24, 1.25, 0.8, 0.75, 0.75, 'x')
        ));
      add('truba', 'Дымовые трубы',
        'Две трубы H = 9 м по числу котлов, нержавеющая сталь', 'steel', 1.4,
        merge(
          cyl(bx + bLen * 0.30, H + 2.6, -0.8, 0.23, 5.2, 'y', 8),
          cyl(bx + bLen * 0.36, H + 2.6, 0.8, 0.23, 5.2, 'y', 8)
        ));
    } else {
      add('kotel', 'Котёл водогрейный', v.power + ', КПД ' + v.eff, 'gold', 1.6,
        merge(
          cyl(bx, 1.15, 0, 0.82, bLen, 'x', 14),
          /* фронт с топочной дверцей */
          panel(bx + bLen / 2, 1.15, 0, 1.1, 1.2, 'x')
        ));
      add('truba', 'Дымовая труба',
        'H = 9 м, нержавеющая сталь, с искрогасителем', 'steel', 1.4,
        cyl(bx, H + 2.6, 0, 0.32, 5.2, 'y', 10));
    }

    /* ── Узел, который и отличает модификации друг от друга ── */
    if (v.feed === 'bunker') {
      add('bunker', 'Топливный бункер',
        'Объём 3–12 м³, запас на ' + v.hours + ', загрузка раз в смену', 'ember', 1.5,
        merge(
          /* усечённая пирамида */
          { pts: [[front - 1.95, 0.62, -1.15], [front - 0.35, 0.62, -1.15],
                  [front - 0.35, 0.62, 1.15], [front - 1.95, 0.62, 1.15],
                  [front - 1.7, 2.62, -0.8], [front - 0.6, 2.62, -0.8],
                  [front - 0.6, 2.62, 0.8], [front - 1.7, 2.62, 0.8]],
            edges: [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],
                    [0,4],[1,5],[2,6],[3,7]] },
          /* течка вниз к шнеку */
          poly([front - 1.15, 0.62, -0.32], [front - 1.15, 0.3, -0.32]),
          poly([front - 1.15, 0.62, 0.32], [front - 1.15, 0.3, 0.32])
        ));
      add('shnek', 'Шнек подачи',
        'Шнековая или поршневая подача, модуляция мощности 30–100%', 'ember', 1.3,
        merge(
          cyl(front - 0.62, 0.5, 0, 0.16, 1.35, 'x', 8),
          poly([front + 0.05, 0.5, 0], [front + 0.45, 1.0, 0])
        ));
      add('zola', 'Золоудаление',
        'Шнек золоудаления под котлом, выборка без остановки', 'steel', 1.1,
        merge(
          cyl(bx + 0.3, 0.28, 0, 0.13, bLen * 0.9, 'x', 6),
          box(bx + bLen * 0.6, 0.4, 0, 0.5, 0.8, 0.6)
        ));
    } else if (v.feed === 'burner') {
      add('gorelka', 'Горелочные блоки', v.burner, 'ember', 1.5,
        merge(
          box(front - 0.75, 1.25, -0.8, 0.8, 0.7, 0.7),
          cone(front - 0.35, 1.25, -0.8, 0.19, 0.5, 'x', 8),
          box(front - 0.31, 1.25, 0.8, 0.8, 0.7, 0.7),
          cone(front + 0.09, 1.25, 0.8, 0.19, 0.5, 'x', 8)
        ));
      add('gru', 'Газовый ввод',
        'Газорегуляторная установка: фильтр, отсечные клапаны, узел учёта', 'ember', 1.2,
        merge(
          box(front - 1.25, 1.55, -1.12, 0.95, 0.5, 0.32),
          cyl(front - 1.25, 1.55, -1.12, 0.1, 1.9, 'x', 6),
          poly([-L / 2 - 0.35, 1.55, -1.12], [front - 2.2, 1.55, -1.12]),
          poly([front - 1.6, 1.55, -1.12], [front - 1.6, 1.95, -1.12]),
          poly([front - 0.9, 1.55, -1.12], [front - 0.9, 1.95, -1.12])
        ));
    } else {
      add('zagruzka', 'Загрузочный проём',
        'Ручная загрузка через фронтальную дверцу, колосниковая решётка', 'ember', 1.5,
        merge(
          panel(front + 0.02, 1.3, 0, 1.0, 0.8, 'x'),
          poly([front + 0.02, 1.3, 0.5], [front - 0.55, 1.3, 0.72])
        ));
      add('zola', 'Зольный ящик',
        'Выкатной короб под решёткой, ручная выборка золы', 'steel', 1.1,
        merge(
          box(bx - bLen * 0.2, 0.35, 0, 1.3, 0.5, 1.1),
          poly([bx - bLen * 0.2 - 0.65, 0.35, 0.55], [bx - bLen * 0.2 - 1.15, 0.35, 0.55])
        ));
    }

    /* ── Общая машинная часть ───────────────────────────────── */
    add('obvyazka', 'Насосная группа',
      'Сетевые и подпиточные насосы, грязевики, запорная арматура', 'steel', 1.2,
      merge(
        box(L * 0.11, 0.75, -0.85, 1.5, 1.3, 0.7),
        cyl(L * 0.11, 1.65, -0.85, 0.16, 1.4, 'x', 8),
        cyl(L * 0.11 - 0.4, 0.75, -0.85, 0.24, 0.5, 'y', 8),
        cyl(L * 0.11 + 0.4, 0.75, -0.85, 0.24, 0.5, 'y', 8)
      ));

    add('bak', 'Расширительный бак',
      'Мембранный, объём по расчёту системы', 'steel', 1.2,
      cyl(L * 0.27, 1.5, 0.78, 0.55, 1.6, 'y', 10));

    add('shkaf', 'Шкаф автоматики',
      'Собственная сборка, ' + v.control, 'gold', 1.3,
      merge(
        box(L * 0.41, 1.25, -1.05, 0.9, 1.9, 0.42),
        panel(L * 0.41, 1.55, -0.84, 0.5, 0.32, 'z')
      ));

    add('dver', 'Вход в блок',
      'Утеплённая дверь, аварийный выход по нормам', 'steel', 1.2,
      merge(
        panel(L * 0.35, 1.05, 1.5, 1.2, 2.1, 'z'),
        poly([L * 0.35 + 0.48, 1.05, 1.5], [L * 0.35 + 0.48, 1.25, 1.5])
      ));

    /* Трубопроводы — «нить», по которой читается направление потока */
    add('truby', 'Трубопроводы',
      'Подача и обратка, выход на объект через торец блока', 'dim', 1,
      merge(
        poly([bx + bLen / 2, 1.9, -0.3], [L * 0.11, 1.9, -0.3], [L * 0.11, 1.9, -0.85]),
        poly([bx + bLen / 2, 0.6, 0.3], [L * 0.11, 0.6, 0.3],
             [L * 0.27, 0.6, 0.3], [L * 0.27, 0.9, 0.78]),
        poly([L * 0.11, 1.4, -0.85], [L * 0.49, 1.4, -0.85])
      ));

    return parts;
  }

  /* ── Варианты по модификациям ─────────────────────────────── */
  var VARIANTS = {
    'buran-k':  { len: 9, power: '0,4 – 3,15 МВт', eff: 'до 82%',
                  control: 'ручное управление горением', feed: 'manual' },
    'buran-ka': { len: 12, power: '0,5 – 4,8 МВт', eff: 'до 82%',
                  control: 'автоматика подачи и золоудаления',
                  feed: 'bunker', hours: '8–24 часа' },
    'buran-g':  { len: 12, power: '0,5 – 4,0 МВт', eff: 'до 93%', cascade: true,
                  control: 'каскадное управление 2–4 котлами',
                  feed: 'burner', burner: 'ELCO / Weishaupt, газ ↔ дизель без замены горелки' }
  };


  /* ═══ Модели промышленных котлов ═════════════════════════════
     Здесь рисуется само изделие, а не здание. Узлы названы по общему
     словарю: корпус, топка, колосники, зольник, газоход — одинаково у
     всех семи, чтобы страницы линейки читались как семья, а не как
     семь разных чертежей. Отличает модели то, что и должно отличать:
     у одной шатры, у другой коллекторы, у третьей горелка.

     Габариты — сам котёл, без дымовой трубы и без приставного бункера:
     иначе модель на 3 МВт с бункером выглядела бы втрое больше модели
     на 2,2 МВт без него. Труба рисуется обрывом, бункер — рядом. */

  function nozzles(x, yTop, yBot, z, r) {
    return merge(
      cyl(x, yTop, z, r, 0.5, 'x', 6),
      cyl(x, yBot, z, r, 0.5, 'x', 6)
    );
  }

  /* ── Потоки: что и куда течёт ───────────────────────────────
     Чертёж показывал, из чего изделие собрано, но не показывал, зачем
     оно. Бегущий пунктир по ниткам отвечает на второй вопрос без
     единого слова: топливо приходит слева, газы уходят в трубу,
     холодная вода заходит снизу и выходит сверху горячей.

     Нитки намеренно ложатся поверх уже нарисованных трубопроводов —
     это те же трассы, а не отдельная схема рядом. */

  function houseFlow(v) {
    var L = v.len, H = 3;
    var bx = -L * 0.18, bLen = L * 0.28, front = bx - bLen / 2;
    var f = [];

    /* Вода: обратка с объекта → насосная → котёл → подача на объект */
    f.push({ kind: 'water', pts: [
      [L * 0.49, 1.4, -0.85], [L * 0.11, 1.4, -0.85],
      [L * 0.11, 0.6, 0.3], [bx + bLen / 2, 0.6, 0.3]] });
    f.push({ kind: 'hot', pts: [
      [bx + bLen / 2, 1.9, -0.3], [L * 0.11, 1.9, -0.3],
      [L * 0.11, 1.9, -0.85], [L * 0.49, 1.9, -0.85]] });

    /* Дымовые газы: из котла вверх в трубу. У «Г» котлов два — и труб
       тоже две, поэтому и ниток две. */
    if (v.cascade) {
      f.push({ kind: 'flue', pts: [
        [bx - 0.22, 1.85, -0.8], [bx + bLen * 0.30, 2.2, -0.8],
        [bx + bLen * 0.30, H + 5.1, -0.8]] });
      f.push({ kind: 'flue', pts: [
        [bx + 0.22, 1.85, 0.8], [bx + bLen * 0.36, 2.2, 0.8],
        [bx + bLen * 0.36, H + 5.1, 0.8]] });
    } else {
      f.push({ kind: 'flue', pts: [
        [bx, 1.97, 0], [bx, 2.4, 0], [bx, H + 5.1, 0]] });
    }

    /* Топливо — у каждой модификации своё, в этом и разница */
    if (v.feed === 'bunker') {
      f.push({ kind: 'fuel', pts: [
        [front - 1.15, 2.5, 0], [front - 1.15, 0.6, 0],
        [front - 0.62, 0.5, 0], [front + 0.45, 1.0, 0]] });
    } else if (v.feed === 'burner') {
      f.push({ kind: 'fuel', pts: [
        [-L / 2 - 0.3, 1.55, -1.12], [front - 1.25, 1.55, -1.12],
        [front - 1.25, 1.25, -0.8], [front - 0.35, 1.25, -0.8]] });
      f.push({ kind: 'fuel', pts: [
        [front - 1.25, 1.55, -1.12], [front - 1.25, 1.25, 0.8],
        [front + 0.09, 1.25, 0.8]] });
    } else {
      f.push({ kind: 'fuel', pts: [
        [front - 1.0, 1.55, 0], [front - 0.1, 1.35, 0],
        [bx - bLen * 0.2, 0.95, 0]] });
    }
    return f;
  }

  function unitFlow(c) {
    var L = c.len, H = c.h, f = [];

    /* Вода идёт одной ниткой: вошла снизу у газоходного торца, прошла
       корпус и вышла сверху. Две отдельные нитки читались бы как два
       независимых контура, а он один. */
    f.push({ kind: 'water', pts: [
      [L * 0.5 + 0.3, H * 0.2, 0], [L * 0.44, H * 0.2, 0],
      [-L * 0.36, H * 0.26, 0], [-L * 0.36, H * 0.74, 0],
      [L * 0.44, H * 0.8, 0], [L * 0.5 + 0.3, H * 0.8, 0]] });

    /* Газовый тракт. У жаротрубных он трёхходовой — это их главный
       довод, и ломаная показывает его нагляднее любой подписи. */
    if (c.flame === 'tube') {
      f.push({ kind: 'flue', pts: [
        [-L * 0.46, H * 0.42, 0], [L * 0.40, H * 0.42, 0],
        [L * 0.40, H * 0.72, 0], [-L * 0.38, H * 0.72, 0],
        [c.flueX * L, H * 0.95, 0], [c.flueX * L, H * 1.21, 0]] });
    } else {
      f.push({ kind: 'flue', pts: [
        [0, H * 0.45, 0], [c.flueX * L, H * 0.88, 0],
        [c.flueX * L, H * 1.21, 0]] });
    }

    if (c.feed === 'bunker') {
      f.push({ kind: 'fuel', pts: [
        [-L * 0.70, H * 0.85, 0], [-L * 0.70, 0.32, 0],
        [-L * 0.40, 0.3, 0], [-L * 0.16, H * 0.22, 0]] });
    } else if (c.feed === 'burner') {
      f.push({ kind: 'fuel', pts: [
        [-L * 0.80, H * 0.42, 0], [-L * 0.60, H * 0.42, 0],
        [-L * 0.44, H * 0.42, 0]] });
    } else {
      f.push({ kind: 'fuel', pts: [
        [-L * 0.62, H * 0.52, 0], [-L * 0.44, H * 0.48, 0],
        [-L * 0.18, H * 0.24, 0]] });
    }
    return f;
  }

  function boilerUnit(c) {
    var L = c.len, H = c.h, W = c.w, parts = [];
    function add(id, label, spec, tone, w, geo) {
      parts.push({ id: id, label: label, spec: spec, tone: tone, w: w, geo: geo });
    }

    /* ── Корпус ──────────────────────────────────────────────── */
    if (c.shape === 'cyl') {
      /* Барабан плюс обе трубные доски и откидная дымовая крышка:
         без них цилиндр читался как бочка, а не как котёл. */
      add('korpus', 'Корпус котла', c.korpus, 'gold', 2,
        merge(
          cyl(0, H * 0.52, 0, H * 0.42, L * 0.92, 'x', 16),
          cyl(-L * 0.46, H * 0.52, 0, H * 0.42, 0.04, 'x', 16),
          cyl(L * 0.46, H * 0.52, 0, H * 0.42, 0.04, 'x', 16),
          cyl(L * 0.47, H * 0.52, 0, H * 0.30, 0.04, 'x', 12),
          poly([L * 0.47, H * 0.52, H * 0.30], [L * 0.53, H * 0.52, H * 0.40])
        ));
      if (c.casing) {
        add('obmurovka', 'Обмуровка и обшивка', c.casing, 'steel', 1.1,
          merge(
            cyl(0, H * 0.52, 0, H * 0.50, L * 0.86, 'x', 12),
            cyl(-L * 0.43, H * 0.52, 0, H * 0.50, 0.03, 'x', 12),
            cyl(L * 0.43, H * 0.52, 0, H * 0.50, 0.03, 'x', 12)
          ));
      }
    } else if (c.shape === 'collector') {
      add('kollektory', 'Верхний и нижний коллекторы',
        'Два горизонтальных водяных коллектора — несущая основа схемы', 'gold', 2,
        merge(cyl(0, H * 0.86, 0, 0.26, L * 0.9, 'x', 10),
              cyl(0, 0.28, 0, 0.26, L * 0.9, 'x', 10),
              /* опускные перемычки по торцам — контур замыкается */
              cyl(-L * 0.44, H * 0.57, 0, 0.18, H * 0.58, 'y', 8),
              cyl(L * 0.44, H * 0.57, 0, 0.18, H * 0.58, 'y', 8)));
      var scr = [], i, n = 9;
      for (i = 0; i < n; i++) {
        var t = -L * 0.42 + (L * 0.84 * i) / (n - 1);
        scr.push(cyl(t, H * 0.57, -W * 0.42, 0.07, H * 0.58, 'y', 6));
        scr.push(cyl(t, H * 0.57, W * 0.42, 0.07, H * 0.58, 'y', 6));
      }
      add('ekran-trubny', 'Экран из цельнотянутых труб',
        'Вертикальные трубы между коллекторами образуют стены топки', 'gold', 1.3,
        merge.apply(null, scr));
    } else {
      add('korpus', 'Корпус котла', c.korpus, 'gold', 2,
        box(0, H * 0.46, 0, L * 0.9, H * 0.82, W * 0.86));
    }

    /* ── Шатровый свод ───────────────────────────────────────── */
    if (c.domes) {
      add('svod-shatrovy', 'Шатровый свод топки',
        'Два арочных шатра над топочным объёмом, разделённые перегородкой', 'gold', 1.5,
        merge(vault(0, H * 0.84, -W * 0.2, W * 0.22, L * 0.86, 7),
              vault(0, H * 0.84, W * 0.2, W * 0.22, L * 0.86, 7)));
    }

    /* ── Огневая часть ───────────────────────────────────────── */
    if (c.flame === 'tube') {
      add('zharovaya-truba', 'Жаровая труба',
        'I ход газов — прямой канал от горелки к поворотной камере', 'gold', 1.4,
        cyl(0, H * 0.42, 0, H * 0.19, L * 0.78, 'x', 12));
      add('dymogarnye-truby', 'Дымогарные трубы', c.tubes, 'gold', 1,
        tubes(0, H * 0.72, 0, 0.055, L * 0.74, 2, 4, 0.22));
      add('povorotnye-kamery', 'Поворотные камеры',
        'Передняя и задняя камеры разворота газов между ходами', 'gold', 1.2,
        merge(box(-L * 0.45, H * 0.52, 0, 0.16, H * 0.66, W * 0.66),
              box(L * 0.45, H * 0.52, 0, 0.16, H * 0.66, W * 0.66)));
      add('gorelochny-blok', 'Горелочный блок', c.burner, 'ember', 1.6,
        merge(box(-L * 0.55, H * 0.42, 0, 0.55, 0.62, 0.62),
              cone(-L * 0.46, H * 0.42, 0, 0.19, 0.5, 'x', 8),
              /* улитка наддувного вентилятора и газовая рампа */
              cyl(-L * 0.58, H * 0.42, -0.42, 0.28, 0.3, 'x', 10),
              poly([-L * 0.58, H * 0.42 - 0.28, -0.42],
                   [-L * 0.58, H * 0.10, -0.42],
                   [-L * 0.40, H * 0.10, -0.42])));
    } else {
      add('topka', 'Топочная камера', c.topka, 'ember', 1.4,
        box(0, H * 0.42, 0, L * 0.66, H * 0.42, W * 0.6));
      /* Наклонная решётка — не украшение: по ней топливо само ползёт
         от загрузки к зольному концу, и именно за это её и берут. */
      add('kolosnikovaya-reshetka', 'Колосниковая решётка', c.grate, 'ember', 1.5,
        c.slopedGrate
          ? stepGrate(0, H * 0.19, 0, L * 0.68, W * 0.62, 6, H * 0.16)
          : grate(0, H * 0.2, 0, L * 0.68, W * 0.62, 8));
      add('zolnik',
        c.slopedGrate ? 'Зольный бункер' : 'Зольный ящик',
        c.slopedGrate
          ? 'Приёмный бункер золы под нижним концом решётки'
          : 'Выкатной короб под решёткой, ручная выборка золы', 'steel', 1.1,
        c.slopedGrate
          ? merge(box(L * 0.26, H * 0.08, 0, L * 0.24, H * 0.16, W * 0.58),
                  poly([L * 0.14, H * 0.16, 0], [L * 0.38, H * 0.16, 0]))
          : box(0, H * 0.09, 0, L * 0.64, H * 0.14, W * 0.58));
    }

    /* ── Подача топлива ──────────────────────────────────────── */
    if (c.feed === 'hand') {
      add('dvertsa-zagruzochnaya', 'Загрузочная дверца', c.door, 'ember', 1.4,
        { pts: [[-L * 0.45, H * 0.34, -0.24], [-L * 0.45, H * 0.62, -0.24],
                [-L * 0.45, H * 0.62, 0.24], [-L * 0.45, H * 0.34, 0.24]],
          edges: [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2]] });
    } else if (c.feed === 'bunker') {
      add('bunker-topliva', 'Топливный бункер', c.bunker, 'ember', 1.5,
        { pts: [[-L * 0.86, 0.2, -W * 0.34], [-L * 0.54, 0.2, -W * 0.34],
                [-L * 0.54, 0.2, W * 0.34], [-L * 0.86, 0.2, W * 0.34],
                [-L * 0.80, H * 0.9, -W * 0.24], [-L * 0.60, H * 0.9, -W * 0.24],
                [-L * 0.60, H * 0.9, W * 0.24], [-L * 0.80, H * 0.9, W * 0.24]],
          edges: [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4],
                  [0, 4], [1, 5], [2, 6], [3, 7]] });
      add('shnek-podachi', 'Шнек подачи', c.screw, 'ember', 1.3,
        cyl(-L * 0.56, 0.26, 0, 0.14, L * 0.36, 'x', 8));
    }

    /* ── Газовый тракт ───────────────────────────────────────── */
    add('gazohod', 'Газоход и дымовой патрубок', c.flue, 'dim', 1.2,
      cyl(c.flueX * L, H * 1.02, 0, H * 0.11, H * 0.42, 'y', 8));

    /* ── Присоединения ───────────────────────────────────────── */
    add('patrubki', 'Патрубки подачи и обратки', c.pipes, 'dim', 1.1,
      nozzles(L * 0.5, H * 0.8, H * 0.2, 0, 0.09));

    add('rama-opornaya', 'Опорная рама', c.frame, 'steel', 1.2,
      merge(box(0, 0.08, 0, L * 0.88, 0.16, W * 0.8),
            { pts: [[-L * 0.4, 0, -W * 0.36], [-L * 0.4, 0.16, -W * 0.36],
                    [L * 0.4, 0, -W * 0.36], [L * 0.4, 0.16, -W * 0.36],
                    [-L * 0.4, 0, W * 0.36], [-L * 0.4, 0.16, W * 0.36],
                    [L * 0.4, 0, W * 0.36], [L * 0.4, 0.16, W * 0.36]],
              edges: [[0, 1], [2, 3], [4, 5], [6, 7]] }));

    return parts;
  }

  var BOILERS = {
    '07-01': { shape: 'box', len: 3.0, h: 2.1, w: 1.9, domes: true, feed: 'hand', flueX: 0,
      korpus: 'Стальной прямоугольный корпус, вода, рабочее давление 0,6 МПа',
      topka: 'Слоевое сжигание угля и дров, безнакипный водяной контур',
      grate: 'Колосники под топочным объёмом, топливо — уголь, дрова',
      door: 'Фронтальная дверца ручной загрузки с запорным штурвалом',
      flue: 'Отвод газов вверх между шатрами, над перегородкой топки',
      pipes: 'Подача и обратка на задней стенке, вода до 0,6 МПа',
      frame: 'Опорная рама котла' },

    '07-02': { shape: 'cyl', len: 3.0, h: 2.0, w: 1.6, feed: 'hand', flueX: 0.38, flame: 'solid',
      casing: 'Лёгкая обмуровка вместо кирпичной — масса на 30% ниже аналогов',
      korpus: 'Горизонтальный цилиндр с трубными досками, вода в рубашке',
      topka: 'Жаровая камера в нижней трети корпуса, ручная загрузка',
      grate: 'Колосниковая решётка, под ней зольный подпод',
      door: 'Дверца ручной загрузки на переднем торце',
      flue: 'Сборная дымовая камера за задней трубной доской',
      pipes: 'Подача сверху, обратка снизу на заднем торце',
      frame: 'Сварная рама — монтаж без фундамента' },

    '07-03': { shape: 'collector', len: 3.2, h: 2.7, w: 1.9, feed: 'hand', flueX: 0, flame: 'solid',
      topka: 'Слоевое сжигание внутри трубного экрана, КПД до 82% на угле',
      grate: 'Основание топки под ручную загрузку твёрдого топлива',
      door: 'Проём ручной загрузки на фронтальной стенке',
      flue: 'Отвод газов вверх по центру, минимальные потери тяги',
      pipes: 'Подача из верхнего коллектора, обратка в нижний, 1,0 МПа',
      frame: 'Опорная рама коллекторной сборки' },

    '07-04': { shape: 'box', len: 4.2, h: 2.6, w: 2.9, domes: true, feed: 'bunker', flueX: 0.3,
      korpus: 'Прямоугольный водогрейный корпус, вода',
      topka: 'Слоевое сжигание угля до 50 мм, щепы, торфобрикета',
      grate: 'Колосники под механическую подачу, регулировка 30–100%',
      bunker: 'Объём 3–12 м³, загрузка 1–2 раза в смену',
      screw: 'Шнековая или поршневая подача с забрасывателем',
      flue: 'Отвод газов из зоны шатров вверх',
      pipes: 'Теплоноситель — вода, давление по запросу',
      frame: 'Опорная рама котлоагрегата' },

    '07-05': { shape: 'cyl', len: 4.5, h: 2.3, w: 2.0, flame: 'tube', feed: 'burner', flueX: 0.36,
      casing: 'Тепловая изоляция и наружная обшивка по всей образующей',
      korpus: 'Горизонтальный барабан с водяной рубашкой, 0,6 МПа',
      tubes: 'Два пучка — II и III ход газов, трёхходовая схема, КПД до 92%',
      burner: 'Блочная горелка ELCO / Weishaupt, газ или мазут',
      flue: 'Отвод уходящих газов после III хода',
      pipes: 'Присоединение к тепловой сети, вода под 0,6 МПа',
      frame: 'Опорная рама с тепловой изоляцией и обшивкой' },

    '07-06': { shape: 'box', len: 4.6, h: 2.6, w: 3.0, feed: 'bunker', flueX: 0.34, flame: 'solid',
      slopedGrate: true,
      korpus: 'Топка большого объёма под влажное топливо, футеровка стен',
      topka: 'Слоевое горение над решёткой и дожигание летучих',
      grate: 'Наклонная подвижная решётка с автоматическим шурованием',
      bunker: 'Приёмный бункер опила и щепы, влажность до 55% без сушки',
      screw: 'Механическая подача из бункера в топку',
      flue: 'Отвод дымовых газов вверх-назад',
      pipes: 'Водогрейный контур вокруг топки',
      frame: 'Опорная рама топки' },

    '07-07': { shape: 'cyl', len: 8.0, h: 3.5, w: 3.2, flame: 'tube', feed: 'burner', flueX: 0.4,
      casing: 'Изоляция и обшивка барабана, масса агрегата 12–28 тонн',
      korpus: 'Барабан с эллиптическими торцами, безнакипный контур — без химводоподготовки',
      tubes: 'II ход — дымогарный возврат; двухходовая схема',
      burner: 'Наддувная горелка под газ или мазут',
      flue: 'Отвод продуктов сгорания вверх у газоходного торца',
      pipes: 'Подача у горелочного торца, обратка у газоходного',
      frame: 'Четыре опорных башмака под массу до 28 тонн, ж/д габарит' }
  };

  /* Реестр моделей. Котельная — это здание с оборудованием внутри,
     котёл — само изделие; рисуются они по-разному, поэтому у каждой
     семьи свой сборщик, а страница выбирает по data-blueprint. */
  var MODELS = {};
  Object.keys(VARIANTS).forEach(function (k) {
    MODELS[k] = function () {
      return { parts: boilerHouse(VARIANTS[k]), flows: houseFlow(VARIANTS[k]) };
    };
  });
  Object.keys(BOILERS).forEach(function (k) {
    MODELS[k] = function () {
      return { parts: boilerUnit(BOILERS[k]), flows: unitFlow(BOILERS[k]) };
    };
  });

  var key = host.getAttribute('data-blueprint');
  if (!MODELS[key]) return;                 /* незнакомая модель — оставляем статичную схему */
  var model = MODELS[key]();
  var parts = model.parts, flows = model.flows || [];

  /* ── Проекция ──────────────────────────────────────────────
     Поворот вокруг Y (рыскание) и X (тангаж), затем перспектива. */

  var yaw = -0.62, pitch = -0.30, targetYaw = yaw, targetPitch = pitch;
  var FOCAL = 30, DIST = 13, SCALE = 30, CENTER_Y = 2.4;
  var VB_W = 480, VB_H = 340;

  function project(p) {
    var x = p[0], y = p[1] - CENTER_Y, z = p[2];
    var cy = Math.cos(yaw), sy = Math.sin(yaw);
    var x1 = x * cy - z * sy, z1 = x * sy + z * cy;
    var cx = Math.cos(pitch), sx = Math.sin(pitch);
    var y1 = y * cx - z1 * sx, z2 = y * sx + z1 * cx;
    var k = FOCAL / (FOCAL + z2 + DIST);
    return [VB_W / 2 + x1 * SCALE * k, VB_H / 2 - y1 * SCALE * k, z2];
  }

  /* Пол рисуем по следу самой модели, а не по фиксированным ±7,5 м:
     под котлом на три метра прежняя сетка выглядела аэродромом. */
  var GRID_X = 7.5, GRID_Z = 6.6, GRID_STEP = 1.1;

  /* Подбираем масштаб один раз — по худшему ракурсу из тех, что
     пользователь реально может выкрутить. Иначе при повороте длинный
     блок вылезал бы за рамку, а на старте болтался в пустоте. */
  (function fit() {
    var all = [];
    parts.forEach(function (p) { p.geo.pts.forEach(function (q) { all.push(q); }); });
    /* Нитки потоков тоже в габарит: газовый ввод и верх трубы выходят
       за корпус, и без них масштаб подобрался бы по одному корпусу. */
    flows.forEach(function (f) { f.pts.forEach(function (q) { all.push(q); }); });

    /* Вертикальный центр — по самой модели: у котла 2 м и у блока 3,45 м
       он разный, а прибитая к 2,4 м константа кренила мелкие изделия. */
    var yLo = Infinity, yHi = -Infinity, xMax = 0, zMax = 0, q;
    for (var b = 0; b < all.length; b++) {
      q = all[b];
      if (q[1] < yLo) yLo = q[1];
      if (q[1] > yHi) yHi = q[1];
      if (Math.abs(q[0]) > xMax) xMax = Math.abs(q[0]);
      if (Math.abs(q[2]) > zMax) zMax = Math.abs(q[2]);
    }
    CENTER_Y = (yLo + yHi) / 2;
    GRID_STEP = xMax > 6 ? 1.1 : 0.55;
    GRID_X = Math.ceil((xMax * 1.25) / GRID_STEP) * GRID_STEP;
    GRID_Z = Math.ceil((Math.max(zMax * 1.6, xMax * 0.55)) / GRID_STEP) * GRID_STEP;

    var saveYaw = yaw, savePitch = pitch, worst = 0;
    var angles = [0, 0.5, 1.0, Math.PI / 2, -0.62, 2.2, Math.PI];
    var tilts = [-0.55, -0.30, 0.1];
    SCALE = 1;
    for (var a = 0; a < angles.length; a++) {
      for (var t = 0; t < tilts.length; t++) {
        yaw = angles[a]; pitch = tilts[t];
        for (var i = 0; i < all.length; i++) {
          var pr = project(all[i]);
          worst = Math.max(worst,
            Math.abs(pr[0] - VB_W / 2) / (VB_W / 2 - 14),
            Math.abs(pr[1] - VB_H / 2) / (VB_H / 2 - 14));
        }
      }
    }
    SCALE = worst > 0 ? 1 / worst : 30;
    yaw = saveYaw; pitch = savePitch;
  }());

  /* ── Разметка ──────────────────────────────────────────────── */

  /* Каркас уже лежит в разметке — забираем из него то, что скрипт не
     перерисовывает (переключатель вида и саму фотографию), и только
     потом чистим. Иначе живой чертёж сносил бы кнопки «Чертёж/Фото». */
  var keepViews = host.querySelector('.bp__views');
  var keepPhoto = host.querySelector('.bp__photo');
  if (keepViews) keepViews.parentNode.removeChild(keepViews);
  if (keepPhoto) keepPhoto.parentNode.removeChild(keepPhoto);
  while (host.firstChild) host.removeChild(host.firstChild);
  host.classList.add('bp');
  if (keepViews) host.appendChild(keepViews);

  var stage = document.createElement('div');
  stage.className = 'bp__stage';
  stage.setAttribute('tabindex', '0');
  stage.setAttribute('role', 'application');
  stage.setAttribute('aria-label',
    'Объёмная схема котельной. Тяните мышью или стрелками, чтобы повернуть.');

  var svg = document.createElementNS(SVGNS, 'svg');
  svg.setAttribute('viewBox', '0 0 ' + VB_W + ' ' + VB_H);
  svg.setAttribute('class', 'bp__svg');
  svg.setAttribute('aria-hidden', 'true');

  /* Пол — опора для взгляда, иначе блок «висит» */
  var grid = document.createElementNS(SVGNS, 'g');
  grid.setAttribute('class', 'bp__grid');
  svg.appendChild(grid);

  var gParts = document.createElementNS(SVGNS, 'g');
  svg.appendChild(gParts);

  /* Потоки рисуем ПОВЕРХ узлов: они и должны читаться первыми — это
     то, ради чего железо собрано. Каждая нитка своя <path>, движение
     даёт CSS через stroke-dashoffset, так что в покое JS не работает. */
  var gFlow = document.createElementNS(SVGNS, 'g');
  gFlow.setAttribute('class', 'bp__flow');
  gFlow.setAttribute('aria-hidden', 'true');
  svg.appendChild(gFlow);

  var flowNodes = flows.map(function (f, i) {
    var p = document.createElementNS(SVGNS, 'path');
    p.setAttribute('class', 'bp__flow-line bp__flow-line--' + f.kind);
    /* Разбег по фазе — иначе все нитки пульсируют в такт и выглядят
       как одна мигающая гирлянда, а не как разные среды. */
    p.style.animationDelay = (-i * 0.45) + 's';
    gFlow.appendChild(p);
    return { flow: f, path: p };
  });

  var nodes = parts.map(function (part) {
    var g = document.createElementNS(SVGNS, 'g');
    g.setAttribute('class', 'bp__part bp__part--' + part.tone);
    g.setAttribute('data-id', part.id);
    var path = document.createElementNS(SVGNS, 'path');
    path.setAttribute('stroke-width', part.w);
    g.appendChild(path);
    gParts.appendChild(g);
    return { part: part, g: g, path: path, seg: [], box: [0, 0, 0, 0] };
  });

  var hint = document.createElement('span');
  hint.className = 'bp__hint';
  hint.textContent = 'Тяните, чтобы повернуть';

  /* Три цвета бегут по чертежу — без ключа человек гадает, что есть
     что. Ключ маленький и в углу: он нужен один раз, на первой
     секунде, и не должен спорить с самим чертежом. */
  var KINDS = [['fuel', 'топливо'], ['flue', 'дымовые газы'],
               ['water', 'обратка'], ['hot', 'подача']];
  var used = {};
  flows.forEach(function (f) { used[f.kind] = true; });
  var fkey = document.createElement('span');
  fkey.className = 'bp__key';
  KINDS.forEach(function (k) {
    if (!used[k[0]]) return;
    var s = document.createElement('span');
    s.className = 'bp__key-item bp__key-item--' + k[0];
    s.textContent = k[1];
    fkey.appendChild(s);
  });

  stage.appendChild(svg);
  stage.appendChild(hint);
  if (fkey.firstChild) stage.appendChild(fkey);
  host.appendChild(stage);
  if (keepPhoto) host.appendChild(keepPhoto);

  /* Легенда — она же список узлов для клавиатуры и скринридера */
  var legend = document.createElement('ul');
  legend.className = 'bp__legend';
  var readout = document.createElement('p');
  readout.className = 'bp__readout';
  readout.setAttribute('aria-live', 'polite');

  var selected = null;
  var items = parts.map(function (part) {
    var li = document.createElement('li');
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'bp__chip bp__chip--' + part.tone;
    btn.textContent = part.label;
    btn.setAttribute('aria-pressed', 'false');
    btn.addEventListener('click', function () { select(part.id === selected ? null : part.id); });
    btn.addEventListener('mouseenter', function () { hover(part.id); });
    btn.addEventListener('mouseleave', function () { hover(null); });
    btn.addEventListener('focus', function () { hover(part.id); });
    btn.addEventListener('blur', function () { hover(null); });
    li.appendChild(btn);
    legend.appendChild(li);
    return { part: part, btn: btn };
  });

  host.appendChild(legend);
  host.appendChild(readout);

  /* Подсветка ходит в обе стороны. Наводишь строку или фишку — узел
     загорается на чертеже; наводишь узел на чертеже — загорается его
     фишка в легенде и в подписи появляется, что это такое. Иначе
     человек видит объёмную железку и не знает, как называется то, на
     что он смотрит, — а спрашивать некого. */
  function hover(id) {
    nodes.forEach(function (n) {
      n.g.classList.toggle('is-dim', !!id && id !== selected && n.part.id !== id);
      n.g.classList.toggle('is-hot', n.part.id === id);
    });
    items.forEach(function (it) {
      it.btn.classList.toggle('is-hot', !!id && it.part.id === id);
    });
    say(id);
  }

  /* Подпись под чертежом: пока курсор на узле — показываем его, ушёл —
     возвращаем выбранный. Место под строку зарезервировано в CSS, так
     что она появляется и исчезает, ничего не двигая. */
  function say(id) {
    var key = id || selected;
    var p = key && parts.filter(function (x) { return x.id === key; })[0];
    readout.textContent = p ? p.label + ' — ' + p.spec : '';
    readout.classList.toggle('is-on', !!p);
  }

  function select(id) {
    selected = id;
    items.forEach(function (it) {
      var on = it.part.id === id;
      it.btn.classList.toggle('is-on', on);
      it.btn.setAttribute('aria-pressed', String(on));
    });
    nodes.forEach(function (n) {
      n.g.classList.toggle('is-on', n.part.id === id);
      n.g.classList.toggle('is-off', !!id && n.part.id !== id);
      n.g.classList.remove('is-dim', 'is-hot');
    });
    say(null);
  }

  /* ── Отрисовка ─────────────────────────────────────────────── */

  function draw() {
    nodes.forEach(function (n) {
      var geo = n.part.geo, d = '', i;
      var proj = geo.pts.map(project);
      /* Отрезки и габаритную рамку складываем прямо здесь: попадание
         курсора считается по ним, а пересчитывать проекцию второй раз
         на каждое движение мыши — впустую жечь батарею. */
      var seg = n.seg;
      seg.length = 0;
      var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (i = 0; i < geo.edges.length; i++) {
        var a = proj[geo.edges[i][0]], b = proj[geo.edges[i][1]];
        d += 'M' + a[0].toFixed(1) + ' ' + a[1].toFixed(1) +
             'L' + b[0].toFixed(1) + ' ' + b[1].toFixed(1);
        seg.push(a[0], a[1], b[0], b[1]);
        if (a[0] < x0) x0 = a[0]; if (a[0] > x1) x1 = a[0];
        if (b[0] < x0) x0 = b[0]; if (b[0] > x1) x1 = b[0];
        if (a[1] < y0) y0 = a[1]; if (a[1] > y1) y1 = a[1];
        if (b[1] < y0) y0 = b[1]; if (b[1] > y1) y1 = b[1];
      }
      n.box = [x0, y0, x1, y1];
      n.path.setAttribute('d', d);
    });

    flowNodes.forEach(function (n) {
      var d = '', i, p;
      for (i = 0; i < n.flow.pts.length; i++) {
        p = project(n.flow.pts[i]);
        d += (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1);
      }
      n.path.setAttribute('d', d);
    });

    /* сетка пола поворачивается вместе с блоком */
    var g = '', t, a, b;
    for (t = -GRID_Z; t <= GRID_Z + 1e-6; t += GRID_STEP * 2) {
      a = project([-GRID_X, 0, t]); b = project([GRID_X, 0, t]);
      g += 'M' + a[0].toFixed(1) + ' ' + a[1].toFixed(1) + 'L' + b[0].toFixed(1) + ' ' + b[1].toFixed(1);
    }
    for (t = -GRID_X; t <= GRID_X + 1e-6; t += GRID_STEP) {
      a = project([t, 0, -GRID_Z]); b = project([t, 0, GRID_Z]);
      g += 'M' + a[0].toFixed(1) + ' ' + a[1].toFixed(1) + 'L' + b[0].toFixed(1) + ' ' + b[1].toFixed(1);
    }
    if (!grid.firstChild) {
      var gp = document.createElementNS(SVGNS, 'path');
      grid.appendChild(gp);
    }
    grid.firstChild.setAttribute('d', g);
  }

  /* ── Попадание курсора в узел ───────────────────────────────
     На чертеже нет заливок — одни линии толщиной в полтора пикселя.
     Штатный pointer-events по ним промахивается: попасть мышью в
     волосок нельзя, а увеличивать зону кликом по невидимой заливке
     значит, что верхняя коробка перехватит всё, что внутри неё.

     Поэтому ищем ближайший отрезок сами. Сначала отсекаем по
     габаритной рамке — обычно остаётся два-три узла из десяти,
     потом честно считаем расстояние до отрезков. При равном
     расстоянии выигрывает мелкий узел: горелка внутри корпуса
     должна перебивать корпус, иначе до неё не добраться. */

  var HIT = 9;                       /* радиус в единицах viewBox */

  function segDist2(px, py, ax, ay, bx, by) {
    var dx = bx - ax, dy = by - ay;
    var len = dx * dx + dy * dy;
    var t = len ? ((px - ax) * dx + (py - ay) * dy) / len : 0;
    t = t < 0 ? 0 : (t > 1 ? 1 : t);
    var qx = ax + t * dx - px, qy = ay + t * dy - py;
    return qx * qx + qy * qy;
  }

  function pick(vx, vy) {
    var best = null, bestD = HIT * HIT, bestArea = Infinity, i, k;
    for (i = 0; i < nodes.length; i++) {
      var n = nodes[i], b = n.box;
      if (vx < b[0] - HIT || vx > b[2] + HIT || vy < b[1] - HIT || vy > b[3] + HIT) continue;
      var s = n.seg, d = Infinity;
      for (k = 0; k < s.length; k += 4) {
        var dd = segDist2(vx, vy, s[k], s[k + 1], s[k + 2], s[k + 3]);
        if (dd < d) { d = dd; if (d === 0) break; }
      }
      if (d > bestD) continue;
      var area = (b[2] - b[0]) * (b[3] - b[1]);
      if (d < bestD - 1 || area < bestArea) { best = n.part.id; bestD = d; bestArea = area; }
    }
    return best;
  }

  /* Курсор в координатах viewBox. Соотношение сторон холста и viewBox
     совпадает (height: auto), поэтому хватает простого масштаба. */
  function toView(e) {
    var r = svg.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    return [(e.clientX - r.left) * VB_W / r.width,
            (e.clientY - r.top) * VB_H / r.height];
  }

  var hotId = null, hitRaf = null, lastEv = null;

  function repick() {
    hitRaf = null;
    if (!lastEv || dragging) return;
    var v = toView(lastEv);
    var id = v ? pick(v[0], v[1]) : null;
    if (id === hotId) return;
    hotId = id;
    stage.classList.toggle('is-over', !!id);
    hover(id);
  }

  /* ── Движение ──────────────────────────────────────────────
     Кадр считаем только когда есть что менять: пока идёт инерция,
     автоповорот или палец на экране. В покое — ноль работы. */

  var raf = null, idle = !reduced, visible = true, spun = 0;

  function loop() {
    raf = null;
    /* Автоповорот — только приглашение: он живёт около шести секунд,
       показывает, что блок живой, и замолкает. Крутиться вечно в
       фоне значит зря греть телефон. */
    if (idle && visible && ++spun > 380) idle = false;
    if (idle && visible) targetYaw += 0.0022;
    yaw += (targetYaw - yaw) * 0.12;
    pitch += (targetPitch - pitch) * 0.12;
    draw();
    var moving = Math.abs(targetYaw - yaw) > 0.0004 || Math.abs(targetPitch - pitch) > 0.0004;
    if (moving || (idle && visible)) raf = requestAnimationFrame(loop);
  }
  function kick() { if (raf === null) raf = requestAnimationFrame(loop); }

  var dragging = false, lastX = 0, lastY = 0, moved = 0;

  stage.addEventListener('pointerdown', function (e) {
    dragging = true; moved = 0; idle = false;
    lastX = e.clientX; lastY = e.clientY;
    stage.setPointerCapture(e.pointerId);
    stage.classList.add('is-grabbing');
  });
  stage.addEventListener('pointermove', function (e) {
    if (!dragging) {
      /* Поиск узла под курсором — не чаще кадра. Пересчитывать на
         каждое событие мыши незачем: их прилетает вдвое больше. */
      lastEv = e;
      if (hitRaf === null) hitRaf = requestAnimationFrame(repick);
      return;
    }
    var dx = e.clientX - lastX, dy = e.clientY - lastY;
    lastX = e.clientX; lastY = e.clientY;
    moved += Math.abs(dx) + Math.abs(dy);
    targetYaw += dx * 0.008;
    targetPitch = Math.max(-0.85, Math.min(0.5, targetPitch + dy * 0.005));
    kick();
    e.preventDefault();
  });

  /* Ушли с холста — гасим подсветку, но выбранный узел не трогаем. */
  stage.addEventListener('pointerleave', function () {
    lastEv = null;
    if (hotId === null) return;
    hotId = null;
    stage.classList.remove('is-over');
    hover(null);
  });

  function endDrag(e) {
    if (!dragging) return;
    dragging = false;
    stage.classList.remove('is-grabbing');
    /* Тап или клик без протяжки: выбираем узел под пальцем. Раньше
       любое касание чертежа просто снимало выделение — на телефоне,
       где наведения нет вовсе, ткнуть в узел было нечем. */
    if (moved < 4) {
      var v = e ? toView(e) : null;
      var id = v ? pick(v[0], v[1]) : null;
      select(id && id !== selected ? id : null);
    }
    kick();
  }
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);

  stage.addEventListener('keydown', function (e) {
    var step = 0.18, used = true;
    if (e.key === 'ArrowLeft') targetYaw -= step;
    else if (e.key === 'ArrowRight') targetYaw += step;
    else if (e.key === 'ArrowUp') targetPitch = Math.max(-0.85, targetPitch - 0.12);
    else if (e.key === 'ArrowDown') targetPitch = Math.min(0.5, targetPitch + 0.12);
    else if (e.key === 'Home') { targetYaw = -0.62; targetPitch = -0.30; }
    else used = false;
    if (used) { idle = false; kick(); e.preventDefault(); }
  });

  /* Пока блок за экраном — не считаем ни кадра */
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (ents) {
      visible = ents[0].isIntersecting;
      /* Пунктир — тоже работа для видеокарты. За экраном его гасим:
         анимация, которую никто не видит, это просто нагрев телефона. */
      stage.classList.toggle('is-live', visible);
      if (visible) kick();
    }, { threshold: 0.15 }).observe(host);
  } else {
    stage.classList.add('is-live');
  }

  /* Автоповорот только до первого касания: дальше управляет человек */
  stage.addEventListener('pointerenter', function () { idle = false; });

  /* ── Связь с таблицей характеристик ────────────────────────
     Строка «Подача топлива» подсвечивает загрузочный проём, строка
     «Утепление» — корпус. Так характеристика перестаёт быть словом в
     столбце и становится местом в изделии. Никаких абзацев с
     объяснениями для этого не нужно. */
  host.bpHighlight = function (id) { hover(id); };
  host.bpSelect = function (id) { select(id); };
  host.bpParts = parts.map(function (p) { return p.id; });

  document.querySelectorAll('[data-part]').forEach(function (el) {
    var id = el.getAttribute('data-part');
    if (host.bpParts.indexOf(id) < 0) return;
    el.classList.add('is-linked');
    el.addEventListener('mouseenter', function () { hover(id); });
    el.addEventListener('mouseleave', function () { hover(null); });
    el.addEventListener('click', function () { select(id === selected ? null : id); });
    if (el.tagName === 'TR' || el.classList.contains('spec-item')) {
      el.setAttribute('tabindex', '0');
      el.addEventListener('focus', function () { hover(id); });
      el.addEventListener('blur', function () { hover(null); });
      el.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          select(id === selected ? null : id); e.preventDefault();
        }
      });
    }
  });

  /* ── Переключатель «Чертёж / Фото» ──────────────────────────
     Чертёж отвечает, как изделие устроено; фотография — как оно
     выглядит вживую. Это разные вопросы, и прятать один ответ за
     другой незачем. Разметка уже в HTML, скрипт только оживляет. */
  var views = keepViews, photo = keepPhoto;
  if (views && photo) {
    var stageWrap = stage;
    var legendEl = legend;
    views.addEventListener('click', function (e) {
      var btn = e.target.closest('.bp__view');
      if (!btn) return;
      var wantPhoto = btn.getAttribute('data-view') === 'photo';
      views.querySelectorAll('.bp__view').forEach(function (x) {
        var on = x === btn;
        x.classList.toggle('is-on', on);
        x.setAttribute('aria-selected', String(on));
      });
      photo.hidden = !wantPhoto;
      stageWrap.hidden = wantPhoto;
      if (legendEl) legendEl.hidden = wantPhoto;
      if (readout) readout.hidden = wantPhoto;
      if (!wantPhoto) kick();
    });

    /* Лайтбокс: снимок раскрывается по центру экрана. Крестик 44px,
       Esc и клик по фону закрывают — те же правила, что у остальных
       накладок сайта. */
    var img = photo.querySelector('img');
    photo.querySelector('.bp__photo-btn').addEventListener('click', function () {
      var lb = document.createElement('div');
      lb.className = 'bp__lb';
      lb.innerHTML = '';
      var bg = document.createElement('div');
      bg.className = 'bp__lb-bg';
      var big = document.createElement('img');
      big.src = img.currentSrc || img.src;
      big.alt = img.alt;
      var x = document.createElement('button');
      x.type = 'button';
      x.className = 'bp__lb-x';
      x.setAttribute('aria-label', 'Закрыть');
      x.textContent = '×';
      lb.appendChild(bg); lb.appendChild(big); lb.appendChild(x);
      document.body.appendChild(lb);
      document.body.classList.add('modal-open');
      function close() {
        document.body.classList.remove('modal-open');
        if (lb.parentNode) lb.parentNode.removeChild(lb);
        document.removeEventListener('keydown', onKey);
      }
      function onKey(e) { if (e.key === 'Escape') close(); }
      bg.addEventListener('click', close);
      x.addEventListener('click', close);
      document.addEventListener('keydown', onKey);
      x.focus();
    });
  }

  draw();
  if (!reduced) kick();
})();
