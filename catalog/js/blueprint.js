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

  /* ── Модель модульной котельной ────────────────────────────
     Блок 12×3×3 м, начало координат — центр пола. */

  function boilerHouse(variant) {
    var L = 12, H = 3, D = 3;
    var parts = [];

    parts.push({
      id: 'korpus', label: 'Блок-контейнер',
      spec: '12 × 3 × 3 м, каркас из профиля, утепление 100 мм',
      tone: 'gold', w: 2,
      geo: merge(
        box(0, H / 2, 0, L, H, D),
        /* скат крыши */
        { pts: [[-L/2, H, 0], [L/2, H, 0], [-L/2, H + 0.45, 0], [L/2, H + 0.45, 0]],
          edges: [[0,2],[1,3],[2,3]] }
      )
    });

    parts.push({
      id: 'truba', label: 'Дымовая труба',
      spec: 'H = 9 м, нержавеющая сталь, с искрогасителем',
      tone: 'steel', w: 1.4,
      geo: cyl(-3.4, H + 2.6, 0, 0.32, 5.2, 'y', 10)
    });

    parts.push({
      id: 'kotel', label: 'Котёл водогрейный',
      spec: variant.power + ', КПД ' + variant.eff,
      tone: 'gold', w: 1.6,
      geo: merge(
        cyl(-3.4, 1.15, 0, 0.85, 3.6, 'x', 14),
        /* фронт с топочной дверцей */
        { pts: [[-1.6, 0.55, -0.55], [-1.6, 1.75, -0.55], [-1.6, 1.75, 0.55], [-1.6, 0.55, 0.55]],
          edges: [[0,1],[1,2],[2,3],[3,0]] }
      )
    });

    parts.push({
      id: 'obvyazka', label: 'Насосная группа',
      spec: 'Сетевые и подпиточные насосы, грязевики, запорная арматура',
      tone: 'steel', w: 1.2,
      geo: merge(
        box(0.9, 0.75, -0.85, 1.5, 1.3, 0.7),
        cyl(0.9, 1.65, -0.85, 0.16, 1.4, 'x', 8)
      )
    });

    parts.push({
      id: 'bak', label: 'Расширительный бак',
      spec: 'Мембранный, объём по расчёту системы',
      tone: 'steel', w: 1.2,
      geo: cyl(2.9, 1.5, 0.75, 0.55, 1.6, 'y', 10)
    });

    parts.push({
      id: 'shkaf', label: 'Шкаф автоматики',
      spec: 'Собственная сборка, ' + variant.control,
      tone: 'gold', w: 1.3,
      geo: box(4.7, 1.25, -1.0, 0.9, 1.9, 0.45)
    });

    parts.push({
      id: 'dver', label: 'Вход в блок',
      spec: 'Утеплённая дверь, аварийный выход по нормам',
      tone: 'steel', w: 1.2,
      geo: { pts: [[3.4, 0, 1.5], [4.6, 0, 1.5], [4.6, 2.1, 1.5], [3.4, 2.1, 1.5]],
             edges: [[0,1],[1,2],[2,3],[3,0]] }
    });

    /* Узел, который и отличает модификации друг от друга */
    if (variant.feed === 'bunker') {
      parts.push({
        id: 'bunker', label: 'Бункер и шнек',
        spec: 'Механическая подача топлива, запас на ' + variant.hours,
        tone: 'ember', w: 1.5,
        geo: merge(
          /* усечённая пирамида — бункер */
          { pts: [[-5.6, 0.7, -1.2], [-3.6, 0.7, -1.2], [-3.6, 0.7, 1.2], [-5.6, 0.7, 1.2],
                  [-5.2, 2.5, -0.8], [-4.0, 2.5, -0.8], [-4.0, 2.5, 0.8], [-5.2, 2.5, 0.8]],
            edges: [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]] },
          cyl(-3.9, 0.75, 0, 0.18, 1.6, 'x', 8)
        )
      });
    } else if (variant.feed === 'burner') {
      parts.push({
        id: 'gorelka', label: 'Горелка',
        spec: variant.burner,
        tone: 'ember', w: 1.5,
        geo: merge(
          box(-5.5, 1.15, 0, 0.9, 0.8, 0.8),
          cyl(-4.9, 1.15, 0, 0.22, 1.0, 'x', 8)
        )
      });
    } else {
      parts.push({
        id: 'zagruzka', label: 'Загрузочный проём',
        spec: 'Ручная загрузка, колосниковая решётка, зольник',
        tone: 'ember', w: 1.5,
        geo: merge(
          { pts: [[-5.3, 0.9, -0.5], [-5.3, 1.7, -0.5], [-5.3, 1.7, 0.5], [-5.3, 0.9, 0.5]],
            edges: [[0,1],[1,2],[2,3],[3,0]] },
          box(-5.0, 0.35, 0, 0.7, 0.5, 1.0)
        )
      });
    }

    /* Трубопроводы — «нить», по которой читается направление потока */
    parts.push({
      id: 'truby', label: 'Трубопроводы',
      spec: 'Подача и обратка, выход на объект через торец блока',
      tone: 'dim', w: 1,
      geo: { pts: [
          [-1.6, 1.9, -0.3], [0.9, 1.9, -0.3], [0.9, 1.9, -0.85],
          [-1.6, 0.6, 0.3], [0.9, 0.6, 0.3], [2.9, 0.6, 0.3], [2.9, 0.9, 0.75],
          [0.9, 1.4, -0.85], [5.9, 1.4, -0.85]
        ],
        edges: [[0,1],[1,2],[3,4],[4,5],[5,6],[7,8]] }
    });

    return parts;
  }

  /* ── Варианты по модификациям ─────────────────────────────── */
  var VARIANTS = {
    'buran-k':  { power: '0,4 – 3,15 МВт', eff: 'до 82%', control: 'ручное управление горением',
                  feed: 'manual' },
    'buran-ka': { power: '0,5 – 4,8 МВт', eff: 'до 82%', control: 'автоматика подачи и золоудаления',
                  feed: 'bunker', hours: '8–24 часа работы' },
    'buran-g':  { power: '0,5 – 4,0 МВт', eff: 'до 93%', control: 'каскадное управление 2–4 котлами',
                  feed: 'burner', burner: 'ELCO / Weishaupt, газ ↔ дизель без замены' }
  };

  /* Реестр моделей. Котельная — это здание с оборудованием внутри,
     котёл — само изделие; рисуются они по-разному, поэтому у каждой
     семьи свой сборщик, а страница выбирает по data-blueprint. */
  var MODELS = {};
  Object.keys(VARIANTS).forEach(function (k) {
    MODELS[k] = function () { return boilerHouse(VARIANTS[k]); };
  });

  var key = host.getAttribute('data-blueprint');
  if (!MODELS[key]) return;                 /* незнакомая модель — оставляем статичную схему */
  var parts = MODELS[key]();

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

  /* Подбираем масштаб один раз — по худшему ракурсу из тех, что
     пользователь реально может выкрутить. Иначе при повороте длинный
     блок вылезал бы за рамку, а на старте болтался в пустоте. */
  (function fit() {
    var all = [];
    parts.forEach(function (p) { p.geo.pts.forEach(function (q) { all.push(q); }); });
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

  while (host.firstChild) host.removeChild(host.firstChild);
  host.classList.add('bp');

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

  var nodes = parts.map(function (part) {
    var g = document.createElementNS(SVGNS, 'g');
    g.setAttribute('class', 'bp__part bp__part--' + part.tone);
    g.setAttribute('data-id', part.id);
    var path = document.createElementNS(SVGNS, 'path');
    path.setAttribute('stroke-width', part.w);
    g.appendChild(path);
    gParts.appendChild(g);
    return { part: part, g: g, path: path };
  });

  var hint = document.createElement('span');
  hint.className = 'bp__hint';
  hint.textContent = reduced ? 'Тяните, чтобы повернуть' : 'Тяните, чтобы повернуть';

  stage.appendChild(svg);
  stage.appendChild(hint);
  host.appendChild(stage);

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

  function hover(id) {
    nodes.forEach(function (n) {
      n.g.classList.toggle('is-dim', !!id && id !== selected && n.part.id !== id);
      n.g.classList.toggle('is-hot', n.part.id === id);
    });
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
    var p = id && parts.filter(function (x) { return x.id === id; })[0];
    readout.textContent = p ? p.label + ' — ' + p.spec : '';
    readout.classList.toggle('is-on', !!p);
  }

  /* ── Отрисовка ─────────────────────────────────────────────── */

  function draw() {
    nodes.forEach(function (n) {
      var geo = n.part.geo, d = '', i;
      var proj = geo.pts.map(project);
      for (i = 0; i < geo.edges.length; i++) {
        var a = proj[geo.edges[i][0]], b = proj[geo.edges[i][1]];
        d += 'M' + a[0].toFixed(1) + ' ' + a[1].toFixed(1) +
             'L' + b[0].toFixed(1) + ' ' + b[1].toFixed(1);
      }
      n.path.setAttribute('d', d);
    });

    /* сетка пола поворачивается вместе с блоком */
    var g = '', i, t;
    for (i = -3; i <= 3; i++) {
      t = i * 2.2;
      var a = project([-7.5, 0, t]), b = project([7.5, 0, t]);
      g += 'M' + a[0].toFixed(1) + ' ' + a[1].toFixed(1) + 'L' + b[0].toFixed(1) + ' ' + b[1].toFixed(1);
    }
    for (i = -7; i <= 7; i++) {
      t = i * 1.1;
      var c = project([t, 0, -6.6]), e = project([t, 0, 6.6]);
      g += 'M' + c[0].toFixed(1) + ' ' + c[1].toFixed(1) + 'L' + e[0].toFixed(1) + ' ' + e[1].toFixed(1);
    }
    if (!grid.firstChild) {
      var gp = document.createElementNS(SVGNS, 'path');
      grid.appendChild(gp);
    }
    grid.firstChild.setAttribute('d', g);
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
    if (!dragging) return;
    var dx = e.clientX - lastX, dy = e.clientY - lastY;
    lastX = e.clientX; lastY = e.clientY;
    moved += Math.abs(dx) + Math.abs(dy);
    targetYaw += dx * 0.008;
    targetPitch = Math.max(-0.85, Math.min(0.5, targetPitch + dy * 0.005));
    kick();
    e.preventDefault();
  });
  function endDrag() {
    if (!dragging) return;
    dragging = false;
    stage.classList.remove('is-grabbing');
    if (moved < 4) select(null);   /* клик без протяжки — снять выделение */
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
      if (visible) kick();
    }, { threshold: 0.15 }).observe(host);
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

  draw();
  if (!reduced) kick();
})();
