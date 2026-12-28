'use strict';
(() => {
  const $ = (id) => document.getElementById(id),
    R = '@',
    stage = $('stage'),
    space = $('space');
  const live = document.body.dataset.mode === 'live',
    demo = document.body.dataset.mode === 'demo';
  if (live) $('provider').removeAttribute('for');
  const key = 'topic-map-v2:' + location.pathname;
  const esc = (s) =>
    String(s ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  const shapes = {
    down: 'M6 9l6 6 6-6',
    up: 'M12 20V4m-7 7 7-7 7 7',
    right: 'M9 5l7 7-7 7',
    external: 'M6 18 18 6M7 6h11v11',
    back: 'M20 12H4m7-7-7 7 7 7',
    search: 'M20.5 20.5L16 16M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0',
    history: 'M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v5l3 2',
    fork: 'M4 4v12a3 3 0 1 0 6 0 3 3 0 1 0-6 0M4 11c9 0 14 1 14-3M21 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    plus: 'M5 12h14M12 5v14',
    minus: 'M5 12h14',
    more: 'M5 12h.01M12 12h.01M19 12h.01',
    fit: 'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',
    close: 'M6 6l12 12M6 18 18 6',
    star: 'M12 3l2.3 6.7L21 12l-6.7 2.3L12 21l-2.3-6.7L3 12l6.7-2.3Z',
    target: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
    layers: 'M2.5 7 12 2l9.5 5-9.5 5ZM3 12l9 5 9-5M3 17l9 5 9-5',
    compass: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M16 8l-2.5 5.5L8 16l2.5-5.5Z',
    bars: 'M4 19V9m5 10V4m6 15v-7m5 7V7',
    orbit: 'M5 11a7 7 0 1 0 14 0 7 7 0 1 0-14 0M6 9c-9 9-1 11 8 6s10-10 3-9',
    route:
      'M7 6h11a3 3 0 0 1 0 6H6a3 3 0 0 0 0 6h9M8 6a2.5 2.5 0 1 0-5 0 2.5 2.5 0 1 0 5 0M21 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    stop: 'M8 3h8l5 5v8l-5 5H8l-5-5V8ZM8 12h8',
    save: 'M12 3v12l-5-5m5 5 5-5M4 16v4h16v-4',
    link: 'M9 15l6-6m-5-2 3-3a5 5 0 0 1 7 7l-3 3M7 10l-3 3a5 5 0 0 0 7 7l3-3',
    chat: 'M4 18l-1 3 5-2H17q4 0 4-4V7q0-4-4-4H7Q3 3 3 7v8q0 2 1 3M8 9h8m-8 4h5',
    edit: 'M4 20l4-1L21 6l-3-3L5 16ZM15 6l3 3',
    folder: 'M3 6h7l2 3h9v10H3Z',
    flag: 'M5 21V4c5-4 8 4 15 0v10c-7 4-10-4-15 0',
  };
  function icon(k) {
    return (
      '<i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' +
      shapes[k] +
      '"' +
      (k === 'more' ? ' style="stroke-width:3.5"' : '') +
      '/></svg></i>'
    );
  }
  document.querySelectorAll('[data-i]').forEach((e) => (e.outerHTML = icon(e.dataset.i)));
  const seed = JSON.parse($('seed').textContent);
  let doc = seed,
    selected = R,
    focus = R,
    view = 'branch',
    busy = false,
    tag = '',
    timer,
    items,
    positions,
    edges,
    children,
    stats,
    closed = new Set(),
    drafts = new Map(),
    undoReply = null;
  let camera = { x: 0, y: 0, z: 1 },
    pointer = null,
    moved = false,
    offsets = new Map();
  const colors = ['#326859', '#916637', '#47667a', '#845d52', '#677042', '#42676b', '#76617a'],
    syms = ['layers', 'target', 'compass', 'route', 'bars', 'orbit', 'fork'];
  const states = {
    优先核查: '#915b22',
    待探究: '#456668',
    已选定: '#135743',
    已查明: '#2e705a',
    暂缓: '#795f4a',
    已排除: '#984736',
    已终止: '#795858',
  };
  const real = (id) => id !== R && !id.startsWith('#');
  const title = (id) => items.get(id)?.label || doc.title;
  const cut = (s, k = 20) => (s.length > k ? s.slice(0, k) + '…' : s);
  function sync(text, ok = true) {
    $('sync').textContent = text;
    $('sync').style.setProperty('--dot', ok ? '#4a826c' : '#bd7c3a');
  }
  function status() {
    sync(live ? '实时同步' : demo ? '本地演示' : '离线副本');
  }
  function toast(msg, fn, label = '查看回答') {
    clearTimeout(timer);
    const t = $('toast');
    t.hidden = false;
    t.textContent = msg;
    if (fn) {
      const b = document.createElement('button');
      b.textContent = label;
      b.onclick = () => {
        t.hidden = true;
        fn();
      };
      t.append(b);
    }
    timer = setTimeout(() => (t.hidden = true), fn ? 9500 : 3600);
  }
  function index(d) {
    if (d.schema !== 1 || !Array.isArray(d.events) || typeof d.title !== 'string' || !d.title.trim())
      throw Error('请选择导出的导图 JSON');
    const map = new Map([[R, { id: R, label: d.title }]]),
      kids = new Map([[R, []]]),
      counts = {};
    const nodes = new Map();
    for (const e of d.events)
      for (const q of e.changes) {
        if (!/^[a-z][a-z0-9-]{0,59}$/.test(q.id)) throw Error('节点编号无效');
        nodes.set(q.id, { ...nodes.get(q.id), ...q });
      }
    for (const n of nodes.values()) {
      if (typeof n.label !== 'string' || !Object.hasOwn(states, n.state))
        throw Error('节点标题或状态无效');
      n.parent ??= '#' + n.group;
      if (typeof n.parent !== 'string') throw Error('上级无效');
      if (n.parent.startsWith('#') && !map.has(n.parent))
        map.set(n.parent, { id: n.parent, label: n.parent.slice(1), parent: R });
      map.set(n.id, n);
      counts[n.state] = (counts[n.state] || 0) + 1;
    }
    for (const n of map.values())
      if (n.parent !== undefined) {
        const k = n.parent;
        if (!map.has(k)) throw Error('上级节点不存在');
        if (!kids.has(k)) kids.set(k, []);
        kids.get(k).push(n.id);
      }
    for (const e of d.events)
      if (e.groupDecision) {
        const g = map.get(e.anchor);
        if (!g || !e.anchor.startsWith('#')) throw Error('分组不存在');
        const stopped = e.groupDecision.action === 'stop';
        g.state = stopped ? '已终止' : undefined;
        g.reason = e.groupDecision.reason;
        g.source = '用户判断';
      }
    let count = 0;
    function visit(id, depth, tint, blocked) {
      if (depth > 80) throw Error('分支层数过多');
      count++;
      const n = map.get(id);
      n.color = colors[tint % colors.length];
      n.symbol = syms[tint % syms.length];
      n.order = depth === 1 ? String(tint + 1).padStart(2, '0') : '';
      n.frozen = blocked || n.state === '已终止';
      n.kids = kids.get(id) || [];
      n.kids.forEach((kid, i) => visit(kid, depth + 1, depth ? tint : i, n.frozen));
    }
    visit(R, 0, 0, false);
    if (count !== map.size) throw Error('分支不能形成循环');
    doc = d;
    items = map;
    children = kids;
    stats = counts;
    document.title = d.title + ' · 选题导图';
    if (!map.has(focus)) focus = R;
    if (!map.has(selected)) selected = focus;
  }
  try {
    index(!live && localStorage.getItem(key) ? JSON.parse(localStorage.getItem(key)) : seed);
  } catch {
    index(seed);
  }
  function box(id, x, y, w, h, kind, compact = false) {
    const shift = offsets.get(view + '|' + focus + '|' + id) || [0, 0];
    positions.set(id, { x: x + shift[0], y: y + shift[1], w, h, kind, compact });
  }
  function tree(id, flow) {
    const dense = items.size > 17 && !flow && stage.clientWidth >= 850;
    const width = dense ? 252 : flow ? 192 : 195,
      height = dense ? 59 : 86;
    function measure(i) {
      const n = items.get(i),
        kids = closed.has(i) ? [] : n.kids.map(measure);
      const span = kids.length
        ? kids.reduce((s, k) => s + k.span, 0)
        : flow
          ? width + 32
          : dense
            ? 74
            : height + 23;
      return { i, kids, span };
    }
    function place(o, left, depth, side) {
      const mid = left + o.span / 2;
      box(
        o.i,
        flow ? mid : depth * (dense ? 313 : 266) * side,
        flow ? depth * 171 : mid,
        width,
        dense && !real(o.i) ? 75 : height,
        o.i === id ? 'core' : real(o.i) ? 'leaf' : 'group',
      );
      let start = left;
      for (const k of o.kids) {
        place(k, start, depth + 1, side);
        edges.push([o.i, k.i, flow ? 'v' : 'h']);
        start += k.span;
      }
    }
    const t = measure(id);
    if (flow) place(t, -t.span / 2, 0, 1);
    else {
      box(id, 0, 0, 222, 100, 'core');
      const lanes = [[], []],
        sizes = [0, 0];
      [...t.kids]
        .sort((a, b) => b.span - a.span)
        .forEach((o) => {
          const j = sizes[0] <= sizes[1] ? 0 : 1;
          lanes[j].push(o);
          sizes[j] += o.span;
        });
      lanes.forEach((lane) => lane.sort((a, b) => t.kids.indexOf(a) - t.kids.indexOf(b)));
      lanes.forEach((lane, j) => {
        let top = -sizes[j] / 2;
        for (const k of lane) {
          place(k, top, 1, j ? 1 : -1);
          top += k.span;
          edges.push([id, k.i, 'h']);
        }
      });
    }
  }
  function fan(id) {
    const narrow = stage.clientWidth < 700,
      n = items.get(id),
      list = n.kids;
    // A short sidebar has space beside the centre. Use it before shrinking the labels.
    if (narrow && list.length >= 4 && list.length <= 8) {
      const r = room();
      const rows = Math.ceil(list.length / 2);
      const pairedHeight = 344 + (rows - 2) * 106;
      const sideScale = Math.min((r.w - 32) / 512, (r.h - 16) / 312);
      const pairScale = Math.min((r.w - 32) / 404, (r.h - 16) / pairedHeight);
      if (sideScale > pairScale * 1.06) {
        const top = Math.ceil((list.length - 2) / 2);
        box(id, 0, 0, 180, 94, 'core', true);
        list.forEach((k, i) => {
          const side = i === top || i === top + 1;
          const above = i < top;
          const count = above ? top : list.length - top - 2;
          const order = above ? i : i - top - 2;
          const x = side
            ? i === top ? -184 : 184
            : (order - (count - 1) / 2) * (count === 2 ? 222 : 164);
          const y = side ? 0 : (above ? -1 : 1) * (x === 0 ? 118 : 106);
          box(k, x, y, 144, 76, real(k) ? 'leaf' : 'group', true);
          edges.push([id, k, side ? 'h' : 'v']);
        });
        return;
      }
    }
    box(id, 0, 0, narrow ? 225 : 244, 102, 'core');
    if (!list.length) return;
    if (narrow) {
      const w = 180,
        gap = 44,
        rows = Math.ceil(list.length / 2),
        above = Math.floor(rows / 2);
      list.forEach((k, i) => {
        const row = Math.floor(i / 2),
          bottom = row >= above,
          single = i === list.length - 1 && i % 2 === 0;
        const y = (bottom ? 1 : -1) * (130 + (bottom ? row - above : above - 1 - row) * 106);
        box(k, single ? 0 : ((i % 2 ? 1 : -1) * (w + gap)) / 2, y, w, 84, real(k) ? 'leaf' : 'group');
        edges.push([id, k, single ? 'v' : 'elbow']);
      });
    } else {
      const per = Math.ceil(list.length / 2);
      list.forEach((k, i) => {
        const side = i % 2 ? 1 : -1,
          rows = i % 2 ? Math.floor(list.length / 2) : per;
        const row = Math.floor(i / 2) - (rows - 1) / 2;
        box(
          k,
          side * (316 + Math.max(0, 1.6 - Math.abs(row)) * 22),
          row * 122,
          199,
          89,
          real(k) ? 'leaf' : 'group',
        );
        edges.push([id, k, 'h']);
      });
    }
  }
  function wires() {
    $('edges').innerHTML = edges
      .map(([from, id, dir]) => {
        const a = positions.get(from),
          b = positions.get(id),
          s = b.x >= a.x ? 1 : -1,
          t = b.y >= a.y ? 1 : -1;
        let x = a.x,
          y = a.y,
          X = b.x,
          Y = b.y,
          p;
        if (dir === 'h') {
          x += (a.w / 2) * s;
          X -= (b.w / 2) * s;
          const m = (X - x) * 0.48;
          p = `M ${x} ${y} C ${x + m} ${y} ${X - m} ${Y} ${X} ${Y}`;
        } else if (dir === 'elbow') {
          y += (a.h / 2) * t;
          X -= (b.w / 2) * s;
          p = `M ${x} ${y} V ${Y - t * 17} Q ${x} ${Y} ${x + s * 17} ${Y} H ${X}`;
        } else {
          y += (a.h / 2) * t;
          Y -= (b.h / 2) * t;
          p = `M ${x} ${y} C ${x} ${(y + Y) / 2} ${X} ${(y + Y) / 2} ${X} ${Y}`;
        }
        const color = items.get(id).frozen ? '#928e86' : items.get(id).color;
        return `<path stroke="${color}" opacity=".58" d="${p}"/><circle cx="${X}" cy="${Y}" r="3.1" fill="${color}"/>`;
      })
      .join('');
  }
  function transform() {
    let { x, y, z } = camera;
    space.style.transform = `translate(${x}px,${y}px) scale(${z})`;
    stage.style.backgroundPosition = x + 'px ' + y + 'px';
    $('zoom').textContent = Math.round(z * 100) + '%';
  }
  function room() {
    const top = 56,
      bottom = $('dock').offsetHeight + (stage.clientWidth > 1039 ? 38 : 68);
    document.documentElement.style.setProperty('--bottom', $('dock').offsetHeight + 21 + 'px');
    return { w: stage.clientWidth, h: Math.max(105, stage.clientHeight - top - bottom), top };
  }
  function fit() {
    const a = [...positions.values()],
      r = room();
    const minX = Math.min(...a.map((b) => b.x - b.w / 2)),
      maxX = Math.max(...a.map((b) => b.x + b.w / 2));
    const minY = Math.min(...a.map((b) => b.y - b.h / 2)),
      maxY = Math.max(...a.map((b) => b.y + b.h / 2));
    const z = Math.max(
      0.045,
      Math.min(
        (r.w - 32) / (maxX - minX),
        (r.h - 16) / (maxY - minY),
        stage.clientWidth < 700 ? 1.06 : 1.16,
      ),
    );
    camera = { x: r.w / 2 - ((minX + maxX) * z) / 2, y: r.top + r.h / 2 - ((minY + maxY) * z) / 2, z };
    transform();
  }
  function zoomBy(mult, x = stage.clientWidth / 2, y = room().h / 2 + room().top) {
    const old = camera.z,
      z = Math.min(3, Math.max(0.035, old * mult));
    camera = { x: x - ((x - camera.x) * z) / old, y: y - ((y - camera.y) * z) / old, z };
    transform();
  }

  function card(id, b) {
    const n = items.get(id),
      element = document.createElement('div');
    element.className =
      'node ' +
      (b.kind === 'core' ? 'root ' : '') +
      (selected === id ? 'chosen ' : '') +
      (n.frozen ? 'frozen' : '');
    element.dataset.id = id;
    element.tabIndex = 0;
    element.setAttribute('role', 'button');
    if (b.h === 59) element.classList.add('dense');
    if (b.compact) element.classList.add('compact');
    element.setAttribute(
      'aria-label',
      n.label + (n.state ? '，' + n.state : '') + '，' + n.kids.length + ' 个下级方向',
    );
    element.title = n.label + ' · ' + (n.kids.length ? '点击展开，拖动调整位置' : '点击查看详情');
    element.style.cssText = `--color:${n.color};--dot:${states[n.state] || n.color};left:${b.x - b.w / 2}px;top:${b.y - b.h / 2}px;width:${b.w}px;height:${b.h}px`;
    const badge = n.kids.length
      ? `<i class="badge">${closed.has(id) ? '+' : ''}${n.kids.length}</i>`
      : '';
    if (b.kind === 'core') {
      element.innerHTML = `<div class="over">${icon('target')}${id === R ? '中心问题' : n.state || '当前分支'} · ${n.kids.length} 个分支</div><b>${esc(n.label)}</b>`;
    } else if (b.kind === 'group') {
      const priorities = ['优先核查', '已选定', '待探究', '已查明', '暂缓', '已排除', '已终止'];
      const example = n.kids
        .map((k) => items.get(k))
        .sort((a, b) => priorities.indexOf(a.state) - priorities.indexOf(b.state))[0];
      element.innerHTML = `<div class="row"><span class="sym">${icon(n.symbol)}</span><b>${esc(n.label)}</b>${badge}</div><div class="caption">${esc(example?.label || '暂无方向')}</div>`;
    } else {
      const number = n.order && !b.compact && view === 'branch'
        ? `<span class="ordinal" aria-hidden="true">${n.order}</span>`
        : '';
      element.innerHTML = `<div class="topic">${number}<b>${esc(n.label)}</b></div><div class="meta"><span class="dot"></span>${esc(n.state)}${badge}</div>`;
    }
    if (!n.frozen)
      element.innerHTML += `<button class="quick" title="添加子方向" data-action="child" aria-label="添加子方向">${icon('plus')}</button>`;
    element.onclick = (e) => {
      if (moved) return;
      if (e.target.closest('.quick')) {
        select(id);
        addPanel();
        return;
      }
      if (view !== 'branch') {
        select(id);
        details();
        return;
      }
      if (id !== focus && n.kids.length) {
        jump(id);
        return;
      }
      select(id);
      details();
    };
    element.onkeydown = (e) => {
      if (['Enter', ' '].includes(e.key) && e.target === element) {
        e.preventDefault();
        moved = false;
        element.click();
      }
    };
    element.oncontextmenu = (e) => {
      e.preventDefault();
      select(id);
      details();
    };
    return element;
  }
  function draw(reset = true) {
    const n = items.get(focus);
    $('crumbs').innerHTML =
      focus === R
        ? `<button data-act="find">${icon('layers')}<span>${items.size - 1 - [...items.keys()].filter((k) => k.startsWith('#')).length} 个方向</span></button>`
        : `<button data-act="up">${icon('back')}<span>${esc(n.parent === R ? '全部方向' : cut(title(n.parent), 16))}</span></button>`;
    $('focusMode').classList.toggle('active', view === 'branch');
    $('allMode').classList.toggle('active', view !== 'branch');
    $('legend').innerHTML = Object.entries(stats)
      .filter(([s]) => s !== '待探究')
      .slice(0, 3)
      .map(
        ([s, c]) =>
          `<button data-filter="${s}" style="--dot:${states[s]}"><i class="dot"></i>${s} ${c}</button>`,
      )
      .join('');
    positions = new Map();
    edges = [];
    if (view === 'branch') fan(focus);
    else tree(R, view === 'down');
    $('nodes').replaceChildren(...[...positions].map(([id, b]) => card(id, b)));
    wires();
    select(selected);
    if (reset) fit();
    else transform();
  }
  function select(id) {
    if (selected !== id) drafts.set(selected, $('input').value);
    selected = id;
    const n = items.get(id);
    $('input').value = drafts.get(id) || '';
    $('input').style.height = 'auto';
    document
      .querySelectorAll('.node')
      .forEach((el) => el.classList.toggle('chosen', el.dataset.id === id));
    $('selection').innerHTML =
      `<button class="sel" data-act="details" title="查看节点与问答">${icon('chat')}<span class="clip">${esc(id === R ? '中心问题' : n.label)}</span>${icon('right')}</button><div class="grow"></div>` +
      (id !== R
        ? n.frozen
          ? n.state === '已终止'
            ? '<button class="light" data-act="reopen">重启方向</button>'
            : '<button class="light" data-act="details">上级已终止</button>'
          : `<button class="danger" data-act="stop">${icon('stop')}终止</button>`
        : '') +
      `<button class="light" data-act="details">详情</button>`;
    $('input').placeholder = n.frozen
      ? '已终止，重启后可继续探索'
      : live
        ? '围绕' + (id === R ? '中心问题' : '当前方向') + '提问…'
        : '输入问题，再粘贴 AI 回答…';
    $('send').disabled = n.frozen || busy;
    $('input').disabled = n.frozen;
    $('add').disabled = n.frozen;
    $('count').disabled = !live || busy || n.frozen;
    $('count').parentElement.hidden = !live;
    $('provider').textContent = busy ? '回答中' : live ? 'Codex' : '导入回答';
    $('send').title = live
      ? '通过本机 Codex CLI 发送当前节点路径和本节点最近问答，使用现有额度'
      : '粘贴其他 AI 的回答并拆分方向';
    $('send').setAttribute('aria-label', live ? '发送问题' : '导入回答');
    $('send').innerHTML = busy ? '<span class="spinning"></span>' : icon(live ? 'up' : 'right');
  }
  function jump(id, mode = 'branch') {
    hide();
    view = mode;
    focus = mode === 'branch' ? id : R;
    select(id);
    draw();
  }
  function locate(id) {
    if (!items.has(id)) return;
    const n = items.get(id);
    jump(n.kids.length ? id : n.parent || R);
    select(id);
    if (!n.kids.length) details();
  }
  function hide() {
    $('popup').hidden = true;
    $('sheet').hidden = true;
    document.body.classList.remove('inspect');
  }
  function sheet(name, html, actions = '') {
    $('popup').hidden = true;
    const s = $('sheet');
    s.innerHTML =
      `<div class="heading">${esc(name)}<button class="icon" data-act="hide" aria-label="关闭">${icon('close')}</button></div><div class="pad">${html}<div class="err" id="err" role="alert"></div></div>` +
      (actions ? '<div class="actions">' + actions + '</div>' : '');
    s.dataset.rev = doc.events.length;
    s.hidden = false;
    s.scrollTop = 0;
    document.body.classList.add('inspect');
  }
  function act(a, label, cl = 'secondary') {
    return `<button data-act="${a}" class="${cl}">${label}</button>`;
  }
  function pill(n) {
    return n.state
      ? `<span class="pill" style="--dot:${states[n.state]}"><i class="dot"></i>${esc(n.state)}</span>`
      : '';
  }
  function linkTo(i) {
    return `<button class="link" data-go="${esc(i)}">${esc(title(i))} ${icon('right')}</button>`;
  }
  function row(n) {
    return `<button class="item" data-go="${esc(n.id)}"><span class="grow">${esc(n.label)}</span>${pill(n)}${icon('right')}</button>`;
  }
  function sourceLink(pair) {
    const [label, url] = Array.isArray(pair) ? pair : [];
    if (!/^https?:\/\//i.test(url)) return '';
    return `<p><a href="${esc(url)}" target="_blank" rel="noreferrer noopener">${esc(label)} ↗</a></p>`;
  }
  function entry(e, id = null) {
    const changes = e.changes.filter((n) => !id || id === n.id);
    return `<article class="entry"><time>${esc(e.recorded?.slice(0, 16).replace('T', ' '))} · ${e.retrospective ? '回溯 · ' : ''}${esc(e.stage)}</time>
 <strong>${esc(e.question || e.summary)}</strong>${e.answer ? '<p>' + esc(e.answer) + '</p>' : ''}
 ${id ? changes.map((n) => `<p>${esc(n.state || n.source)} · ${esc(n.reason)}</p>`).join('') : changes.map((n) => linkTo(n.id)).join('')}${id && e.anchor === id ? e.changes.map((n) => linkTo(n.id)).join('') : ''}</article>`;
  }
  function details() {
    const n = items.get(selected),
      i = n.id;
    const hist = doc.events.filter((e) => e.anchor === i || e.changes.some((k) => k.id === i)).reverse();
    let extra = '',
      actions = '';
    if (n.parent) extra += `<div class="muted">上级 ${linkTo(n.parent)}</div>`;
    extra += `<h2>${esc(n.label)}</h2>${pill(n)} <small>${esc(n.source || '')}</small>`;
    if (n.reason)
      extra += `<h3>${n.state === '已终止' ? '终止理由' : '判断依据'}</h3><p>${esc(n.reason)}</p>`;
    if (n.next && !n.frozen) extra += '<h3>下一步</h3><p>' + esc(n.next) + '</p>';
    if (n.links?.length) extra += '<h3>参考资料</h3>' + n.links.map(sourceLink).join('');
    if (n.via?.length) extra += '<h3>关联方向</h3>' + n.via.map(linkTo).join('');
    if (i !== R && !n.frozen)
      extra +=
        '<div class="bar">' +
        (real(i) ? act('edit', '修改判断', 'light') : '') +
        act('stop', '终止方向', 'danger') +
        '</div>';
    if (n.kids.length) extra += '<h3>子方向 · ' + n.kids.length + '</h3>' + n.kids.map(linkTo).join('');
    if (hist.length) extra += '<h3>讨论与变更</h3>' + hist.map((e) => entry(e, i)).join('');
    if (n.frozen) {
      let t = n;
      while (t.parent && items.get(t.parent).frozen) t = items.get(t.parent);
      actions = t === n ? act('reopen', '重新启动', 'primary') : '先打开上级方向 ' + linkTo(t.id);
    } else
      actions =
        act('ask', icon('chat') + '追问', 'primary') +
        act('add', icon('plus') + '加分支') +
        (n.kids.length ? act('enter', '聚焦') : '');
    if (view !== 'branch' && n.kids.length)
      actions += act('fold', closed.has(i) ? '展开' : '折叠', 'light');
    sheet('节点详情', extra, actions);
  }
  function history() {
    sheet(
      '讨论历程',
      `<small>共 ${doc.events.length} 次记录 · 最新在前</small>` +
        doc.events
          .slice()
          .reverse()
          .map((e) => entry(e))
          .join(''),
    );
  }
  function search(filter = '') {
    sheet(
      '查找方向',
      `<input id="query" aria-label="搜索" placeholder="搜索标题、理由、下一步或问答"><select id="filter" aria-label="筛选状态"><option value="">所有状态</option>${Object.keys(
        states,
      )
        .map((k) => '<option>' + k + '</option>')
        .join('')}</select><div id="matches"></div>`,
    );
    function match() {
      const query = $('query').value.trim().toLowerCase(),
        state = $('filter').value;
      const logs = new Set(
        doc.events
          .filter((e) => e.question && (e.question + e.answer).toLowerCase().includes(query))
          .map((e) => e.anchor),
      );
      const result = [...items.values()].filter(
        (n) =>
          (real(n.id) || (query && logs.has(n.id))) &&
          (!state || n.state === state) &&
          ([n.label, n.group, n.next, n.reason].join(' ').toLowerCase().includes(query) ||
            logs.has(n.id)),
      );
      $('matches').innerHTML = result.map(row).join('') || '<p class="muted">没有符合的方向</p>';
    }
    $('filter').value = filter;
    $('filter').onchange = match;
    $('query').oninput = match;
    match();
    $('query').focus();
  }
  function stopPanel() {
    sheet(
      '终止方向',
      `<h2>${esc(title(selected))}</h2><p class="muted">保留全部记录与子分支。可以随时重启，不影响其他方向。</p><h3>选择理由</h3>` +
        ['已有充分研究', '数据不可得', '样本或事件不足', '研究意义有限', '超出当前范围', '其他']
          .map((s) => `<label class="opt"><input type="radio" name="why" value="${s}">${s}</label>`)
          .join('') +
        '<textarea id="note" placeholder="补充说明，选择其他时必填" maxlength="1200"></textarea>',
      act('hide', '取消') + act('end', '确认终止', 'primary red'),
    );
  }
  function editPanel() {
    const n = items.get(selected);
    sheet(
      '修改判断',
      `<label class="field">方向名称<input id="name" maxlength="160" value="${esc(n.label)}"></label>
 <label class="field">状态<select id="state">${Object.keys(states)
   .filter((s) => s !== '已终止')
   .map((s) => '<option>' + s + '</option>')
   .join('')}</select></label>
 <label class="field">新的判断依据<textarea id="reason" maxlength="3000">${esc(n.reason)}</textarea></label>
 <label class="field">下一步<textarea id="next" maxlength="2000">${esc(n.next)}</textarea></label><p class="muted">此次修改将记为用户判断，原有证据保留在历程中。</p>`,
      act('hide', '取消') + act('save', '保存判断', 'primary'),
    );
    $('state').value = n.state;
  }
  function lines(text) {
    const parts = text
      .trim()
      .replace(/\s+(?=\d{1,2}[.、)）]\s*[^\d])/g, '\n')
      .split(/\r?\n|；|;/g)
      .filter(Boolean);
    const start = /^\s*(?:[-+*•]\s+|(?:\d{1,2}|[一二三四五六七八九十]+)[、.．)）]\s*|[（(]\d+[）)]\s*)/;
    const marked = parts.filter((p) => start.test(p));
    const chosen = marked.length ? marked : parts;
    return [
      ...new Set(
        chosen
          .flatMap((p) => (chosen.length === 1 && !marked.length ? p.split('、') : [p]))
          .map((s) => s.replace(start, '').replace(/\*\*/g, '').trim())
          .filter(Boolean),
      ),
    ];
  }
  function addPanel(paste = false) {
    const id = selected;
    sheet(
      paste ? '导入问答' : '添加分支',
      `<div class="muted">添加到「${esc(title(id))}」</div>` +
        (paste
          ? `<label class="field">问题<input id="question" maxlength="5000" value="${esc($('input').value)}"></label><label class="field">粘贴回答<textarea rows="5" id="reply" maxlength="50000" placeholder="在此粘贴完整回答"></textarea></label>${act('parse', '从列表提取方向')}`
          : '') +
        `<label class="field">方向标题，每行一个<textarea id="branches" rows="5" maxlength="10000" placeholder="输入一个方向，或粘贴多条编号列表"></textarea></label><div id="preview" class="muted"></div>`,
      act('hide', '取消') + act('append', paste ? '保存问答' : '确认添加', 'primary'),
    );
    $('branches').oninput = () => {
      $('preview').textContent =
        '识别出 ' + lines($('branches').value).length + ' 个方向，同级重名会跳过。';
    };
    $(paste ? 'reply' : 'branches').focus();
  }

  function localEvent(a) {
    const n = items.get(a.anchor),
      id = n.id,
      recorded = new Date().toISOString();
    if (n.frozen && a.action !== 'reopen') throw Error('请先重启此方向');
    if (a.action === 'expand') {
      const seen = new Set(n.kids.map((k) => title(k).trim().toLowerCase())),
        changes = [];
      for (let b of a.branches) {
        if (typeof b === 'string') b = { label: b };
        const label = b.label.trim();
        if (seen.has(label.toLowerCase())) continue;
        seen.add(label.toLowerCase());
        const uid =
          'n-' +
          Array.from(crypto.getRandomValues(new Uint8Array(6)), (v) =>
            v.toString(16).padStart(2, '0'),
          ).join('');
        changes.push({
          id: uid,
          label,
          parent: id,
          group: n.group || '探索方向',
          source: a.answer ? '助手建议' : '用户判断',
          reason: b.reason || '从「' + n.label + '」延伸出的独立方向。',
          next: b.next || '核查「' + label + '」的依据与可行性。',
          state: '待探究',
        });
      }
      if (!changes.length && !a.answer) throw Error('没有新的方向，请检查重复标题。');
      return {
        stage: a.answer ? '节点问答' : '延伸方向',
        recorded,
        summary: a.question || '新增 ' + changes.length + ' 个方向',
        anchor: id,
        changes,
        ...(a.answer ? { question: a.question, answer: a.answer } : {}),
      };
    }
    if (id.startsWith('#')) {
      const why = (a.reason || '重新评估这一分组。') + (a.detail ? ' · ' + a.detail : '');
      return {
        recorded,
        stage: a.action === 'stop' ? '终止分组' : '重启分组',
        summary: n.label + ' · ' + why,
        anchor: id,
        changes: [],
        groupDecision: { action: a.action, reason: why },
      };
    }
    let patch;
    if (a.action === 'edit') patch = { label: a.label, state: a.state, reason: a.reason, next: a.next };
    else if (a.action === 'stop')
      patch = {
        state: '已终止',
        prior: n.state,
        endReason: a.reason,
        reason: a.reason + (a.detail ? ' · ' + a.detail : ''),
      };
    else patch = { state: n.prior, prior: '', reason: '重新评估这一方向。', endReason: '' };
    return {
      recorded,
      stage: { edit: '修改判断', stop: '终止方向', reopen: '重启方向' }[a.action],
      summary: n.label + ' · ' + patch.reason,
      changes: [{ id, source: '用户判断', ...patch }],
    };
  }
  async function post(payload) {
    const res = await fetch('./write', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Topic-Map': '2' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw Error(data.error || '提交失败，请检查本地服务');
    return data;
  }
  async function write(a, base = doc.events.length) {
    if (base !== doc.events.length) throw Error('导图已更新，请核对新内容后重试');
    let updated;
    if (live) updated = await post({ ...a, base });
    else {
      const last = localStorage.getItem(key);
      if (last && JSON.stringify(doc) !== JSON.stringify(JSON.parse(last)))
        throw Error('另一窗口已修改，请刷新后重试。');
      updated = { ...doc, events: [...doc.events, localEvent(a)] };
      localStorage.setItem(key, JSON.stringify(updated));
    }
    if (updated.events.length >= doc.events.length) index(updated);
    tag = '';
    return updated.events.at(-1);
  }
  function fail(e) {
    const msg =
      e.message === 'Failed to fetch' ? '本地服务未连接，请重新打开导图。' : e.message || '未完成';
    if (!$('sheet').hidden && $('err')) $('err').textContent = msg;
    else toast(msg);
  }
  let writing = false;
  async function submit(a) {
    if (writing) return;
    writing = true;
    const base = Number($('sheet').dataset.rev ?? doc.events.length);
    try {
      const result = await write(a, base);
      if (a.action === 'expand') {
        if (a.answer) {
          drafts.delete(a.anchor);
          $('input').value = '';
          undoReply = null;
        }
        jump(a.anchor);
        toast(
          '已添加 ' + result.changes.length + ' 个分支' + (a.answer ? '，问答已保存' : ''),
          a.answer ? details : null,
        );
      } else {
        hide();
        draw(false);
        toast(
          { stop: '已终止，保留全部记录', reopen: '已重启，恢复原有状态', edit: '已保存新的判断' }[
            a.action
          ],
        );
      }
    } catch (e) {
      fail(e);
    } finally {
      writing = false;
    }
  }
  async function ask() {
    if (busy || items.get(selected).frozen) return;
    if (!live) return addPanel(true);
    const question = $('input').value.trim(),
      count = $('count').value,
      anchor = selected,
      base = doc.events.length;
    if (!question) {
      $('input').focus();
      return toast('先写下想探索的问题');
    }
    if (!sessionStorage.getItem('tm-send')) {
      sheet(
        '使用 Codex 提问',
        `<p>通过这台电脑已登录的 Codex CLI 发送问题。会带上中心问题、当前路径、已有子方向标题和本节点最近五次问答。</p><div class="note">${esc(question)}</div><p class="muted">这次调用使用你的 Codex 额度，不会向当前聊天插入消息。请勿填写敏感资料。</p>`,
        act('hide', '取消') + act('confirm', '发送给 Codex', 'primary'),
      );
      return;
    }
    busy = true;
    drafts.set(anchor, question);
    select(anchor);
    hide();
    const start = Date.now();
    const clock = setInterval(() => {
      $('provider').textContent = '回答中 ' + Math.floor((Date.now() - start) / 1000) + 's';
    }, 1000);
    try {
      const r = await post({ action: 'ask', anchor, base, question, count });
      undoReply = { anchor, question, answer: r.answer, branches: r.branches };
      const event = await write({ ...undoReply, action: 'expand' }, base);
      undoReply = null;
      if (drafts.get(anchor) === question) drafts.delete(anchor);
      if (selected === anchor && $('sheet').hidden) {
        if (event.changes.length) jump(anchor);
        else {
          draw(false);
          details();
        }
      } else draw(false);
      toast('回答已保存 · 新增 ' + event.changes.length + ' 个方向', () => {
        jump(anchor);
        details();
      });
    } catch (e) {
      if (undoReply) toast('导图已更新，回答尚未写入。可在菜单中找回。', recover, '找回回答');
      else fail(e);
    } finally {
      clearInterval(clock);
      busy = false;
      select(selected);
    }
  }
  function recover() {
    if (!undoReply) return;
    const r = undoReply;
    jump(r.anchor);
    addPanel(true);
    $('question').value = r.question;
    $('reply').value = r.answer;
    $('branches').value = r.branches.map((b) => b.label).join('\n');
    $('branches').oninput();
  }
  async function poll() {
    if (!live) return;
    try {
      const r = await fetch('./data', { headers: tag ? { 'If-None-Match': tag } : {} });
      if (r.status === 304) {
        status();
        return;
      }
      if (!r.ok) throw Error('disconnected');
      const d = await r.json();
      tag = r.headers.get('ETag');
      if (d.events.length > doc.events.length) {
        const e = d.events.at(-1);
        index(d);
        if (e.anchor && items.has(e.anchor) && selected === e.anchor && view === 'branch')
          focus = e.anchor;
        draw();
        toast('已同步 · ' + cut(e.summary, 26));
      }
      status();
    } catch {
      sync('连接中断', false);
    }
  }
  function exportData() {
    const a = document.createElement('a'),
      url = URL.createObjectURL(new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' }));
    a.href = url;
    a.download = 'topic-map-' + new Date().toISOString().slice(0, 10) + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  function menu(left) {
    const pop = $('popup');
    if (!pop.hidden) {
      pop.hidden = true;
      return;
    }
    pop.style.left = left ? '10px' : 'auto';
    pop.style.right = left ? 'auto' : '10px';
    pop.innerHTML =
      act('new', icon('plus') + '新建导图', '') +
      act('paste', icon('chat') + '导入回答', '') +
      (undoReply ? act('recover', icon('history') + '找回未写入的回答', '') : '') +
      act('down', icon('fork') + '从上向下发散', '') +
      act('wide', icon('layers') + '从中心向两侧发散', '') +
      act('reset', icon('fit') + '整理布局', '') +
      act('export', icon('save') + '导出 JSON', '') +
      (!live ? act('import', icon('folder') + '导入导图', '') : '') +
      act('help', icon('compass') + '使用说明', '') +
      '<small>Topic Map · v0.2  /  ' +
      doc.events.length +
      ' 次记录</small>';
    pop.hidden = false;
  }
  function help() {
    sheet(
      '使用说明',
      `<h2>以方向为单位探索</h2><p>点分组聚焦，点节点查看记录。全图可以切换双侧或自上而下排列。拖动画布、滚轮缩放。拖动卡片调整位置，布局仅保留在本次打开期间。</p><h3>一个回答，多个方向</h3><p>${live ? '输入问题后，选择智能分支或指定数量。若只想讨论已有方向，请选「只回答」。使用本机 Codex CLI，结果可能需要复核。' : '此页只在浏览器本地操作。可以粘贴问答提取方向，或手动加分支。要直接调用模型，请在本机启动服务。'}</p><h3>终止与重启</h3><p>选择理由后，子方向暂停延伸，所有依据保留。重启后恢复原状态。也可终止整个分组，子方向的原始判断会保留。</p><h3>数据保存</h3><p>${live ? '修改会写入本项目的记录文件。带有随机路径的本机链接可以修改本图，请勿分享。' : '此页的修改保存在浏览器中，请导出 JSON 备份。新建或导入将替换此页当前副本。'}</p><a href="https://github.com/xiyangyang30/topic-map" target="_blank" rel="noreferrer">安装指南与 MCP 配置 ↗</a>`,
    );
  }
  function changeDoc(d) {
    const last = doc;
    try {
      index(d);
      localStorage.setItem(key, JSON.stringify(d));
    } catch (e) {
      index(last);
      throw e;
    }
    offsets.clear();
    closed.clear();
    drafts.clear();
    $('input').value = '';
    selected = R;
    jump(R);
    toast('已打开新导图');
  }
  async function action(a) {
    $('popup').hidden = true;
    const id = selected;
    switch (a) {
      case 'hide':
        hide();
        break;
      case 'details':
        details();
        break;
      case 'up':
        jump(items.get(focus).parent || R);
        break;
      case 'fold':
        closed.has(id) ? closed.delete(id) : closed.add(id);
        hide();
        draw();
        break;
      case 'enter':
        jump(id);
        break;
      case 'down':
        jump(R, 'down');
        break;
      case 'wide':
        jump(R, 'wide');
        break;
      case 'find':
        search();
        break;
      case 'stop':
        stopPanel();
        break;
      case 'ask':
        hide();
        $('input').focus();
        break;
      case 'add':
        addPanel();
        break;
      case 'confirm':
        sessionStorage.setItem('tm-send', '1');
        hide();
        await ask();
        break;
      case 'end': {
        const reason = document.querySelector('input[name=why]:checked')?.value,
          detail = $('note').value.trim();
        if (!reason || (reason === '其他' && !detail))
          throw Error('请选理由，选择其他时请补充具体说明。');
        await submit({ action: 'stop', anchor: id, reason, detail });
        break;
      }
      case 'reopen':
        if ($('sheet').hidden) $('sheet').dataset.rev = doc.events.length;
        await submit({ action: 'reopen', anchor: id });
        break;
      case 'edit':
        editPanel();
        break;
      case 'save': {
        const [label, state, reason, next] = ['name', 'state', 'reason', 'next'].map((k) =>
          $(k).value.trim(),
        );
        if (!label || !reason || (['优先核查', '待探究'].includes(state) && !next))
          throw Error('请填写标题、判断依据以及探索中的下一步。');
        await submit({ action: 'edit', anchor: id, label, state, reason, next });
        break;
      }
      case 'paste':
        if (items.get(id).frozen) throw Error('请先重新启动');
        addPanel(true);
        break;
      case 'parse':
        $('branches').value = lines($('reply').value).join('\n');
        $('branches').oninput();
        break;
      case 'append': {
        const branches = lines($('branches').value),
          question = $('question')?.value.trim(),
          answer = $('reply')?.value.trim();
        if ($('reply') && (!answer || !question))
          throw Error('请填入问题和回答。只添加方向可点「加分支」。');
        if (!answer && !branches.length) throw Error('请添加至少一个方向。');
        if (branches.some((x) => x.length > 160) || branches.length > 40)
          throw Error('一次最多 40 个方向，每个标题最多 160 字。');
        await submit({ action: 'expand', anchor: id, branches, question, answer });
        break;
      }
      case 'new':
        sheet(
          '新建导图',
          '<label class="field">中心问题<input id="newtitle" maxlength="160" placeholder="你想研究什么问题？"></label><p class="muted">' +
            (live ? '新图将保存在同一工作区。' : '新图将替换本页副本，建议先导出备份。') +
            '</p>',
          act('export', '导出当前图') + act('create', '创建并打开', 'primary'),
        );
        $('newtitle').focus();
        break;
      case 'create': {
        const name = $('newtitle').value.trim();
        if (!name) throw Error('请输入中心问题');
        if (live) {
          const res = await post({ action: 'new', title: name, base: 0 });
          location.assign(res.url);
        } else changeDoc({ schema: 1, title: name, events: [] });
        break;
      }
      case 'import':
        sheet(
          '导入导图',
          '<p>导入的 JSON 将替换本页的浏览器副本。请先导出尚未备份的内容。</p>',
          act('export', '备份当前图') + act('upload', '选择文件', 'primary'),
        );
        break;
      case 'upload':
        $('upload').click();
        break;
      case 'recover':
        recover();
        break;
      case 'export':
        exportData();
        break;
      case 'help':
        help();
        break;
      case 'reset':
        closed.clear();
        offsets.clear();
        draw();
        break;
    }
  }
  document.addEventListener('click', (e) => {
    const link = e.target.closest('[data-go]'),
      filter = e.target.closest('[data-filter]'),
      btn = e.target.closest('[data-act]');
    if (link) locate(link.dataset.go);
    else if (filter) search(filter.dataset.filter);
    else if (btn) action(btn.dataset.act).catch(fail);
    else if (!e.target.closest('#menu,#more,#popup')) $('popup').hidden = true;
  });
  $('upload').onchange = async (e) => {
    try {
      const f = e.target.files[0];
      if (!f) return;
      if (f.size > 5000000) throw Error('请选择小于 5 MB 的导图');
      changeDoc(JSON.parse(await f.text()));
    } catch {
      toast('无法导入，请检查是否为有效的导图备份');
    } finally {
      e.target.value = '';
    }
  };
  $('menu').onclick = () => menu(true);
  $('more').onclick = () => menu(false);
  $('find').onclick = () => search();
  $('log').onclick = history;
  $('focusMode').onclick = () => jump(R);
  $('allMode').onclick = () => jump(R, view === 'wide' ? 'down' : 'wide');
  $('minus').onclick = () => zoomBy(0.83);
  $('plus').onclick = () => zoomBy(1.2);
  $('fit').onclick = fit;
  $('zoom').onclick = () => zoomBy(1 / camera.z);
  $('send').onclick = () => ask().catch(fail);
  $('add').onclick = () => addPanel();
  $('input').oninput = (e) => {
    drafts.set(selected, e.target.value);
    e.target.style.height = 'auto';
    e.target.style.height = Math.min(90, e.target.scrollHeight) + 'px';
    room();
  };
  $('input').onkeydown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      ask().catch(fail);
    }
  };
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      hide();
      return;
    }
    if (e.target.matches('input,textarea,select')) return;
    if (e.key === 'f' && !e.ctrlKey && !e.metaKey) fit();
    if (e.key === '/') {
      e.preventDefault();
      search();
    }
  });

  const pts = new Map();
  let pinch = 0;
  function distance() {
    const a = [...pts.values()];
    return Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
  }
  stage.onpointerdown = (e) => {
    if (e.button !== 0 || e.target.closest('.quick')) return;
    if (!$('sheet').hidden) hide();
    $('popup').hidden = true;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) {
      pinch = distance();
      moved = true;
      pointer = null;
      return;
    }
    const el = e.target.closest('.node'),
      id = el?.dataset.id;
    moved = false;
    pointer = {
      el,
      id,
      x: e.clientX,
      y: e.clientY,
      X: camera.x,
      Y: camera.y,
      b: { ...positions.get(id) },
      z: camera.z,
    };
  };
  stage.onpointermove = (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) {
      const d = distance(),
        p = [...pts.values()],
        r = stage.getBoundingClientRect();
      if (pinch > 0 && d > 0)
        zoomBy(d / pinch, (p[0].x + p[1].x) / 2 - r.left, (p[0].y + p[1].y) / 2 - r.top);
      pinch = d;
      return;
    }
    if (!pointer) return;
    const p = pointer,
      dx = e.clientX - p.x,
      dy = e.clientY - p.y;
    if (!moved && Math.hypot(dx, dy) < 5) return;
    moved = true;
    stage.classList.add('moving');
    stage.setPointerCapture(e.pointerId);
    if (!p.id) {
      camera.x = p.X + dx;
      camera.y = p.Y + dy;
      transform();
      return;
    }
    const b = positions.get(p.id);
    if (!b) return;
    b.x = p.b.x + dx / p.z;
    b.y = p.b.y + dy / p.z;
    p.el.style.left = b.x - b.w / 2 + 'px';
    p.el.style.top = b.y - b.h / 2 + 'px';
    wires();
  };
  function release(e) {
    if (pointer?.id && moved) {
      const k = view + '|' + focus + '|' + pointer.id,
        [x, y] = offsets.get(k) || [0, 0],
        b = positions.get(pointer.id);
      if (b) offsets.set(k, [x + b.x - pointer.b.x, y + b.y - pointer.b.y]);
    }
    pts.delete(e.pointerId);
    pointer = null;
    stage.classList.remove('moving');
    setTimeout(() => (moved = false), 10);
  }
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  stage.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const r = stage.getBoundingClientRect();
      zoomBy(
        Math.exp(-Math.max(-180, Math.min(180, e.deltaY)) * 0.0015),
        e.clientX - r.left,
        e.clientY - r.top,
      );
    },
    { passive: false },
  );
  let resize;
  window.addEventListener('resize', () => {
    clearTimeout(resize);
    resize = setTimeout(() => draw(), 90);
  });
  new ResizeObserver(() => room()).observe($('dock'));
  status();
  draw();
  if (live) {
    poll();
    setInterval(poll, 1700);
  }
})();
