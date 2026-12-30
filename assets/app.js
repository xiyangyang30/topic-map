'use strict';
(() => {
  const $ = (id) => document.getElementById(id),
    R = '@',
    stage = $('stage'),
    space = $('space');
  const live = document.body.dataset.mode === 'live',
    demo = document.body.dataset.mode === 'demo';
  if (live) {
    $('provider').disabled = true;
    $('library').hidden = true;
    $('promptCopy').hidden = true;
  }
  const connected = live && document.body.dataset.connected === 'yes';
  let channel = { status: '连接中', watch: 'smart' },
    checkChannel = false;
  const modes = JSON.parse($('modes').textContent);
  const modeOf = (d) => (Object.hasOwn(d, 'mode') ? d.mode : 'research');
  const profile = () => modes[modeOf(doc)];
  const legacy = 'topic-map-v2:' + location.pathname;
  const scope = 'topic-map-v3:' + encodeURIComponent(location.pathname) + ':';
  const localPrefix = scope + 'map:';
  const seedKey = localPrefix + 'original';
  const activeKey = scope + 'active';
  const validKey = (k) => k === legacy || k?.startsWith(localPrefix);
  let key = seedKey;
  const esc = (s) =>
    String(s ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  const shapes = {
    clip: 'M20 10 10 20a6 6 0 0 1-8-8l10-10a4 4 0 0 1 6 6L8 18a2 2 0 0 1-3-3l10-10',
    check: 'M5 12l4 4L19 6',
    mic: 'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0ZM5 10v1a7 7 0 0 0 14 0v-1M12 18v4M9 22h6',
    speaker: 'M3 9h4l5-4v14l-5-4H3ZM16 8a6 6 0 0 1 0 8M19 5a10 10 0 0 1 0 14',
    square: 'M6 6h12v12H6Z',
    down: 'M6 9l6 6 6-6',
    up: 'M12 20V4m-7 7 7-7 7 7',
    right: 'M9 5l7 7-7 7',
    external: 'M6 18 18 6M7 6h11v11',
    back: 'M20 12H4m7-7-7 7 7 7',
    undo: 'M3 10h11a6 6 0 0 1 0 12h-3M9 4l-6 6 6 6',
    redo: 'M21 10H10a6 6 0 0 0 0 12h3M15 4l6 6-6 6',
    trash: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
    outline: 'M8 6h13M8 12h13M8 18h13M3 6h.5M3 12h.5M3 18h.5',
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
  const fileExt =
    /\.(?:xlsx?|docx?|pdf|pptx?|csv|tsv|txt|md|py|r|json|ipynb|jpe?g|webp|png|gif|zip|html|js|sql|tex|ya?ml|sav|dta|rds)$/i;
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
    edits,
    closed = new Set(),
    // Focus mode starts one level deep, full maps start fully expanded.
    opened = new Set([R]),
    drafts = new Map(),
    undoReply = null;
  const apiVersion = '10';
  const voice = createVoice({ $, icon, toast, room, target: () => selected, version: apiVersion });
  let camera = { x: 0, y: 0, z: 1 },
    pointer = null,
    moved = false,
    offsets = new Map();
  const colors = ['#326859', '#916637', '#47667a', '#845d52', '#677042', '#42676b', '#76617a'],
    syms = ['layers', 'target', 'compass', 'route', 'bars', 'orbit', 'fork'];
  const states = {
    待探索: '#456668',
    进行中: '#376180',
    优先考虑: '#915b22',
    已完成: '#2e705a',
    优先核查: '#915b22',
    待探究: '#456668',
    已选定: '#135743',
    已查明: '#2e705a',
    暂缓: '#795f4a',
    已排除: '#984736',
    已终止: '#795858',
  };
  function availableStates(current, filter = false) {
    const research = modeOf(doc) === 'research';
    const excluded = research
      ? ['待探索', '优先考虑', '进行中', '已完成']
      : ['优先核查', '待探究', '已查明'];
    return Object.keys(states).filter(
      (s) =>
        (filter || s !== '已终止') &&
        (!excluded.includes(s) || s === current || (filter && stats[s])),
    );
  }
  const real = (id) => id !== R && !id.startsWith('#');
  const title = (id) => items.get(id)?.label || doc.title;
  const cut = (s, k = 20) => (s.length > k ? s.slice(0, k) + '…' : s);
  function sync(text, ok = true) {
    $('sync').textContent = text;
    $('sync').title = text;
    $('sync').style.setProperty('--dot', ok ? '#4a826c' : '#bd7c3a');
  }
  function status() {
    if (connected) {
      sync(
        channel.warning
          ? '检查同步'
          : channel.pending
            ? channel.status
            : channel.connected
              ? '对话已连接'
              : '连接中',
        !channel.warning,
      );
    } else sync(live ? '实时同步' : demo ? '本机保存' : '离线副本');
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
  function timeline(d) {
    const base = d.historyBase ?? {
      start: d.events.length,
      mode: modeOf(d),
      background: d.background ?? '',
    };
    const { start } = base,
      done = [],
      pending = [];
    if (
      !Number.isInteger(start) ||
      start < 0 ||
      start > d.events.length ||
      !Object.hasOwn(modes, base.mode) ||
      typeof base.background !== 'string' ||
      base.background.length > 2000
    )
      throw Error('历史起点无效');
    for (const [pos, e] of d.events.entries()) {
      if (!Array.isArray(e.changes)) throw Error('记录格式无效');
      if (e.artifacts) checkOutputs(e.artifacts);
      if (
        e.thread &&
        (!e.changes.length ||
          e.changes.slice(1).some((x) => x.parent !== e.thread) ||
          e.changes[0].id !== e.thread ||
          e.changes[0].parent !== e.anchor ||
          !e.question)
      )
        throw Error('追问节点记录无效');
      if (!Object.hasOwn(e, 'history')) {
        done.push(e);
        pending.length = 0;
      } else if (pos < start || e.changes.length || e.remove || e.settings || e.groupDecision) {
        throw Error('撤销记录无效');
      } else if (e.history === 'undo' && done.length > start) pending.push(done.pop());
      else if (e.history === 'redo' && pending.length) done.push(pending.pop());
      else throw Error('无法还原这份历史记录');
    }
    const { mode, background } =
      done
        .slice(start)
        .reverse()
        .find((e) => e.settings)?.settings || base;
    return {
      done,
      pending,
      start,
      mode,
      background,
      undo: done.length > start ? done.at(-1) : null,
      redo: pending.at(-1),
    };
  }
  const parentOf = (n) => n.parent ?? '#' + n.group;
  function removalSet(nodes, { id, keepChildren }) {
    if (!real(id) || !nodes.has(id) || typeof keepChildren !== 'boolean')
      throw Error('请选择具体分支');
    const p = parentOf(nodes.get(id)),
      kids = new Map();
    for (const n of nodes.values()) {
      const k = parentOf(n);
      if (!kids.has(k)) kids.set(k, []);
      kids.get(k).push(n.id);
    }
    if (keepChildren) {
      const label = (i) => nodes.get(i).label.trim().toLowerCase();
      const siblings = new Set(
        kids
          .get(p)
          .filter((i) => i !== id)
          .map(label),
      );
      for (const child of kids.get(id) || []) {
        if (siblings.has(label(child))) throw Error('移到上一级后有同名方向，请先改名');
        siblings.add(label(child));
      }
      return new Set([id]);
    }
    const removed = new Set([id]);
    for (const i of removed) for (const child of kids.get(i) || []) removed.add(child);
    return removed;
  }
  let finder, refreshSearch;
  function index(d, persist = false) {
    if (
      d.schema !== 1 ||
      !Array.isArray(d.events) ||
      typeof d.title !== 'string' ||
      !d.title.trim()
    )
      throw Error('请选择导出的导图 JSON');
    if (
      typeof modeOf(d) !== 'string' ||
      !Object.hasOwn(modes, modeOf(d)) ||
      typeof (d.background ?? '') !== 'string' ||
      (d.background || '').length > 2000 ||
      d.title.length > 160
    )
      throw Error('对话方式或背景格式无效');
    const map = new Map([[R, { id: R, label: d.title }]]),
      kids = new Map([[R, []]]),
      counts = {};
    const nodes = new Map(),
      removed = new Set(),
      next = timeline(d);
    if (next.mode !== modeOf(d) || next.background !== (d.background ?? ''))
      throw Error('历史和当前设置不一致');
    for (const e of next.done) {
      if (e.remove) {
        const { id } = e.remove;
        const ids = removalSet(nodes, e.remove),
          p = parentOf(nodes.get(id));
        for (const k of ids) {
          nodes.delete(k);
          removed.add(k);
        }
        for (const n of nodes.values()) {
          if (parentOf(n) === id) {
            n.parent = p;
            if (p.startsWith('#')) n.group = p.slice(1);
          }
          if (n.via) n.via = n.via.filter((ref) => !ids.has(ref));
        }
        continue;
      }
      for (const q of e.changes) {
        if (!/^[a-z][a-z0-9-]{0,59}$/.test(q.id) || removed.has(q.id)) throw Error('节点编号无效');
        nodes.set(q.id, { ...nodes.get(q.id), ...q });
      }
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
    for (const e of next.done)
      if (e.groupDecision) {
        const g = map.get(e.anchor);
        if (!g && e.anchor.startsWith('#')) continue;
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
    if (persist) localStorage.setItem(key, JSON.stringify(d));
    edits = next;
    for (const op of ['undo', 'redo']) {
      const name = op === 'undo' ? '撤销' : '重做';
      const target = edits[op];
      $(op).disabled = !target;
      $(op).title = target
        ? name +
          ' · ' +
          cut(target.summary, 28) +
          (op === 'undo' ? ' (Ctrl/⌘ Z)' : ' (Ctrl/⌘ Shift Z)')
        : '没有可' + name + '的操作';
    }
    const nearest = (id) => {
      while (!map.has(id)) id = items?.get(id)?.parent || R;
      return id;
    };
    if (!map.has(focus)) focusOn(nearest(focus));
    for (const set of [closed, opened]) for (const k of set) if (!map.has(k)) set.delete(k);
    if (!map.has(selected) || map.get(selected).frozen) voice.stop();
    selected = nearest(selected);
    finder?.invalidate();
    doc = d;
    items = map;
    children = kids;
    stats = counts;
    document.title = d.title + ' · 对话导图';
  }
  function storedMap(k) {
    if (!validKey(k)) throw Error('导图不在当前页面的列表里');
    const raw = localStorage.getItem(k);
    if (raw) return JSON.parse(raw);
    if (k === seedKey) return seed;
    throw Error('未找到该导图');
  }
  try {
    if (!live) {
      const last = localStorage.getItem(activeKey);
      if (validKey(last)) key = last;
      else if (localStorage.getItem(legacy)) key = legacy;
    }
    index(live ? seed : storedMap(key));
  } catch {
    key = seedKey;
    index(seed);
    toast('暂时无法读取本机副本，已打开初始图。请检查浏览器存储。');
  }
  function box(id, x, y, w, h, kind, compact = false) {
    const shift = offsets.get(view + '|' + focus + '|' + id) || [0, 0];
    positions.set(id, { x: x + shift[0], y: y + shift[1], w, h, kind, compact });
  }
  function focusOn(id) {
    focus = id;
    opened.clear();
    opened.add(id);
  }
  function isExpanded(id) {
    return view === 'branch' ? opened.has(id) : !closed.has(id);
  }
  function toggleChildren(id, keyboard) {
    const before = positions.get(id);
    const set = view === 'branch' ? opened : closed;
    if (set.has(id)) set.delete(id);
    else set.add(id);
    // Preserve drafts but never leave the composer addressed to an invisible descendant.
    if (!isExpanded(id)) {
      for (let p = items.get(selected)?.parent; p; p = items.get(p)?.parent) {
        if (p === id) {
          if (!$('sheet').hidden) hide();
          select(id);
          break;
        }
      }
    }
    const pinned = view !== 'branch' && camera.z > fitScale * 1.01;
    draw(!pinned);
    if (pinned) {
      const after = positions.get(id);
      camera.x += (before.x - after.x) * camera.z;
      camera.y += (before.y - after.y) * camera.z;
      transform();
    }
    if (keyboard)
      Array.from($('nodes').children)
        .find((el) => el.dataset.id === id)
        ?.querySelector('.fold')
        ?.focus({ preventScroll: true });
  }
  function tree(id, flow) {
    const dense = items.size > 17 && !flow && stage.clientWidth >= 850;
    const width = dense ? 252 : flow ? 192 : 195,
      height = dense ? 59 : 86;
    function measure(i) {
      const all = items.get(i).kids.map(measure);
      const kids = isExpanded(i) ? all : [];
      const span = kids.length
        ? kids.reduce((s, k) => s + k.span, 0)
        : flow
          ? width + 32
          : dense
            ? 74
            : height + 23;
      // Balance by the complete tree so folding one branch never swaps other sides.
      const weight = all.reduce((sum, k) => sum + k.weight, 0) || 1;
      return { i, kids, span, weight };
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
      const weights = [0, 0],
        order = [...t.kids];
      if (view !== 'branch') order.sort((a, b) => b.weight - a.weight);
      order.forEach((o, index) => {
        const j = view === 'branch' ? index % 2 : weights[0] <= weights[1] ? 0 : 1;
        weights[j] += o.weight;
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
  // Use four short stacks around the centre instead of squeezing many columns into a sidebar.
  function compactBranches(id, list) {
    box(id, 0, 0, 204, 90, 'core', true);
    const stacks = [0, 0, 0, 0];
    function size(i) {
      return 1 + (opened.has(i) ? items.get(i).kids.reduce((total, k) => total + size(k), 0) : 0);
    }
    function stack(i, parent, lane, depth) {
      const side = lane % 2 ? 1 : -1,
        direction = lane < 2 ? -1 : 1;
      const y = direction * (109 + stacks[lane]++ * 89);
      box(i, side * (103 + depth * 27), y, 165, 71, real(i) ? 'leaf' : 'group', true);
      edges.push([parent, i, depth ? 'twig' : 'elbow']);
      if (opened.has(i)) for (const child of items.get(i).kids) stack(child, i, lane, depth + 1);
    }
    // Keep every sibling on its usual side. Fill the shorter stack first.
    list
      .map((i, index) => ({ i, side: index % 2, count: size(i) }))
      .sort((a, b) => b.count - a.count)
      .forEach(({ i, side }) =>
        stack(i, id, stacks[side] <= stacks[side + 2] ? side : side + 2, 0),
      );
  }
  function fan(id) {
    const narrow = stage.clientWidth < 700,
      n = items.get(id),
      list = isExpanded(id) ? n.kids : [];
    if (list.some((k) => opened.has(k) && items.get(k).kids.length)) {
      if (narrow) compactBranches(id, list);
      else tree(id, false);
      return;
    }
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
            ? i === top
              ? -184
              : 184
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
        box(
          k,
          single ? 0 : ((i % 2 ? 1 : -1) * (w + gap)) / 2,
          y,
          w,
          84,
          real(k) ? 'leaf' : 'group',
        );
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
        } else if (dir === 'elbow' || dir === 'twig') {
          if (dir === 'twig') x -= (a.w / 2 - 10) * s;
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
      bottom =
        $('dock').offsetHeight +
        (stage.clientWidth >= 1180 &&
        innerHeight > 600 &&
        !document.body.classList.contains('inspect')
          ? 38
          : 70);
    document.documentElement.style.setProperty('--bottom', $('dock').offsetHeight + 21 + 'px');
    return { w: stage.clientWidth, h: Math.max(105, stage.clientHeight - top - bottom), top };
  }
  let fitScale = 1;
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
        (r.h - 26) / (maxY - minY),
        stage.clientWidth < 700 ? 1.06 : 1.16,
      ),
    );
    fitScale = z;
    camera = {
      x: r.w / 2 - ((minX + maxX) * z) / 2,
      y: r.top + r.h / 2 - ((minY + maxY) * z) / 2,
      z,
    };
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
    element.title =
      n.label +
      ' · ' +
      (view === 'branch' && id !== focus && n.kids.length
        ? '点击聚焦，拖动调整位置'
        : '点击查看详情');
    element.style.cssText = `--color:${n.color};--dot:${states[n.state] || n.color};left:${b.x - b.w / 2}px;top:${b.y - b.h / 2}px;width:${b.w}px;height:${b.h}px`;
    const badge = n.kids.length ? `<i class="badge">${n.kids.length}</i>` : '';
    if (b.kind === 'core') {
      element.innerHTML = `<div class="over">${icon('target')}${id === R ? '中心话题' : n.state || '当前分支'} · ${n.kids.length} 个分支</div><b>${esc(n.label)}</b>`;
    } else if (b.kind === 'group') {
      const priorities = [
        '优先考虑',
        '优先核查',
        '进行中',
        '已选定',
        '待探索',
        '待探究',
        '已完成',
        '已查明',
        '暂缓',
        '已排除',
        '已终止',
      ];
      const example = n.kids
        .map((k) => items.get(k))
        .sort((a, b) => priorities.indexOf(a.state) - priorities.indexOf(b.state))[0];
      element.innerHTML = `<div class="row"><span class="sym">${icon(n.symbol)}</span><b>${esc(n.label)}</b>${badge}</div><div class="caption">${esc(example?.label || '暂无方向')}</div>`;
    } else {
      const number =
        n.order && !b.compact && view === 'branch'
          ? `<span class="ordinal" aria-hidden="true">${n.order}</span>`
          : '';
      element.innerHTML = `<div class="topic">${number}<b>${esc(n.label)}</b></div><div class="meta"><span class="dot"></span>${esc(n.state)}${badge}</div>`;
    }
    if (n.kids.length) {
      const expanded = isExpanded(id);
      const text =
        (expanded ? '折叠' : '展开') + '「' + n.label + '」的 ' + n.kids.length + ' 个分支';
      element.innerHTML += `<button type="button" class="fold" title="${esc(text)}" aria-label="${esc(text)}" aria-expanded="${expanded}">${icon(expanded ? 'minus' : 'plus')}</button>`;
    }
    if (!n.frozen)
      element.innerHTML += `<button class="quick" title="追问并自动命名" aria-label="在此节点追问">${icon('chat')}</button>`;
    element.onclick = (e) => {
      if (e.target.closest('.fold')) {
        e.stopPropagation();
        $('popup').hidden = true;
        toggleChildren(id, e.detail === 0);
        return;
      }
      if (moved) return;
      if (e.target.closest('.quick')) {
        quickAsk(id);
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
      `<button class="mode-name" data-act="configure" title="对话方式与背景" aria-label="对话方式与背景">${icon(profile().icon)}<span>${esc(profile().label)}</span>${icon('down')}</button>` +
      (focus === R
        ? `<button data-act="find">${icon('layers')}<span>${items.size - 1 - [...items.keys()].filter((k) => k.startsWith('#')).length} 个方向</span></button>`
        : `<button data-act="up">${icon('back')}<span>${esc(n.parent === R ? '全部方向' : cut(title(n.parent), 16))}</span></button>`);
    $('focusMode').classList.toggle('active', view === 'branch');
    $('allMode').classList.toggle('active', view !== 'branch');
    $('legend').innerHTML = Object.entries(stats)
      .filter(([s]) => !['待探究', '待探索'].includes(s))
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
    if (selected !== id || items.get(id).frozen) voice.stop();
    if (selected !== id) resetComposer();
    if (selected !== id) drafts.set(selected, $('input').value);
    selected = id;
    const n = items.get(id);
    if (!voice.active()) {
      $('input').value = drafts.get(id) || '';
      $('input').style.height = 'auto';
      $('mic').disabled = n.frozen;
    }
    document
      .querySelectorAll('.node')
      .forEach((el) => el.classList.toggle('chosen', el.dataset.id === id));
    $('selection').innerHTML =
      `<button class="sel" data-act="details" title="查看节点与问答">${icon('chat')}<span class="clip">${esc(id === R ? '中心话题' : n.label)}</span>${icon('right')}</button><div class="grow"></div>` +
      (id !== R
        ? n.frozen
          ? n.state === '已终止'
            ? '<button class="light" data-act="reopen">重启方向</button>'
            : '<button class="light" data-act="details">上级已终止</button>'
          : `<button class="danger" data-act="stop">${icon('stop')}终止</button>`
        : '') +
      (removable(n)
        ? `<button class="light" data-act="remove" aria-label="删除分支" title="删除分支 (Delete)">${icon('trash')}删除</button>`
        : '') +
      `<button class="light" data-act="details">详情</button>`;
    $('input').placeholder = n.frozen
      ? '已终止，重启后可继续探索'
      : live
        ? id === R
          ? profile().prompt
          : '接着聊「' + cut(n.label, 20) + '」…'
        : '输入追问，按回车生成新分支…';
    $('send').disabled = n.frozen || busy;
    $('input').disabled = n.frozen;
    $('add').disabled = n.frozen;
    $('promptCopy').disabled = n.frozen;
    $('count').disabled = !live || busy || n.frozen;
    $('count').parentElement.hidden = !live;
    $('provider').textContent = busy ? '回答中' : live ? 'Codex' : '导入回答';
    $('provider').disabled = live || n.frozen;
    $('send').title = live
      ? '通过本机 Codex CLI 发送当前节点路径和本节点最近问答，使用现有额度'
      : '保存追问并自动生成子标题，无需 AI';
    $('send').setAttribute('aria-label', live ? '发送问题' : '保存追问');
    $('send').innerHTML = busy ? '<span class="spinning"></span>' : icon('up');
    if (connected) channelUI();
  }
  function resetComposer() {
    $('dock').classList.remove('near', 'asking');
    if ($('count').value === 'followup') $('count').value = 'auto';
  }
  function quickAsk(id) {
    if (items.get(id).frozen || busy) return;
    hide();
    select(id);
    $('count').value = 'followup';
    $('dock').classList.add('asking');
    const label = cut(title(id), 18);
    $('input').placeholder = live
      ? '追问「' + label + '」，自动生成标题…'
      : '写下问题，按回车生成子标题…';
    const place = () => {
      const node = [...$('nodes').children].find((el) => el.dataset.id === id);
      const dock = $('dock');
      if (!node || !dock.classList.contains('asking') || innerWidth < 720 || innerHeight < 520)
        return;
      const r = node.getBoundingClientRect();
      dock.classList.add('near');
      const w = dock.offsetWidth,
        h = dock.offsetHeight;
      let x = r.left + (r.width - w) / 2,
        y = r.bottom + 14;
      if (y + h > innerHeight - 12) y = r.top - h - 14;
      dock.style.setProperty('--ask-x', Math.max(12, Math.min(x, innerWidth - w - 12)) + 'px');
      dock.style.setProperty('--ask-y', Math.max(68, Math.min(y, innerHeight - h - 10)) + 'px');
    };
    $('input').focus({ preventScroll: true });
    requestAnimationFrame(() => requestAnimationFrame(place));
  }
  function jump(id, mode = 'branch') {
    hide();
    view = mode;
    focusOn(mode === 'branch' ? id : R);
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
    voice.stop();
    refreshSearch = null;
    resetComposer();
    $('popup').hidden = true;
    $('sheet').hidden = true;
    document.body.classList.remove('inspect');
  }
  function sheet(name, html, actions = '') {
    voice.stop();
    refreshSearch = null;
    $('dock').classList.remove('near');
    $('toast').hidden = true;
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
    if (!items.has(i)) return '<small class="removed">已删除的方向</small>';
    return `<button class="link" data-go="${esc(i)}">${esc(title(i))} ${icon('right')}</button>`;
  }
  function row(n) {
    return `<button class="item" data-go="${esc(n.id)}"><span class="grow">${esc(n.label)}</span>${pill(n)}${icon('right')}</button>`;
  }
  function owner(e) {
    return e.thread ?? e.anchor;
  }
  function pendingQuestion(id) {
    const first = edits.done.find((e) => e.thread === id && !e.answer);
    return first &&
      !edits.done.some((e) => owner(e) === id && e.answer && e.question === first.question)
      ? first.question
      : '';
  }
  function entry(e, id = null) {
    const direct = !id || owner(e) === id;
    const changed = e.changes.find((x) => x.id === id);
    const children = e.changes.filter((x) => x.id !== id);
    const note = direct && e.retrospective && ['分支梳理', '整理笔记'].includes(e.stage);
    const heading = note
      ? id
        ? ''
        : title(owner(e))
      : direct
        ? e.question || e.summary
        : changed?.label || title(id);
    const body = direct ? e.answer : changed?.reason;
    const stage = direct ? e.stage : '节点更新';
    return (
      '<article class="entry"><time>' +
      esc(e.recorded?.slice(0, 16).replace('T', ' ')) +
      ' · ' +
      esc(note ? '整理笔记' : (e.retrospective ? '回顾摘要 · ' : '') + stage) +
      '</time>' +
      (heading ? '<strong>' + esc(heading) + '</strong>' : '') +
      (body ? '<p>' + esc(body) + '</p>' : '') +
      (!id ? children.map((x) => linkTo(x.id)).join('') : '') +
      '</article>'
    );
  }
  function historyFor(id) {
    let created = false;
    const own = [];
    for (const e of edits.done) {
      const change = e.changes.some((x) => x.id === id);
      const direct = owner(e) === id;
      // First appearance in a parent's batch is provenance, never the child's Q&A.
      if ((direct && !(e.thread && !e.answer && !pendingQuestion(id))) || (change && created))
        own.push(e);
      if (change) created = true;
    }
    return own.reverse();
  }
  function webURL(raw) {
    if (
      typeof raw !== 'string' ||
      !/^(https?):\/\//i.test(raw) ||
      /[\s\\]/.test(raw) ||
      raw.length > 4096
    )
      return '';
    try {
      const url = new URL(raw);
      if (!url.hostname || url.username || url.password) return '';
      return url.href;
    } catch {
      return '';
    }
  }
  function checkOutputs(list) {
    if (!Array.isArray(list) || !list.length || list.length > 16)
      throw Error('每次添加 1 到 16 份产物');
    let total = 0;
    for (const item of list) {
      if (typeof item.name !== 'string' || !item.name.trim() || item.name.length > 180)
        throw Error('缺少文件名或链接名称');
      if (item.url && webURL(item.url) && !Object.hasOwn(item, 'data')) continue;
      if (
        item.url ||
        !fileExt.test(item.name) ||
        /[\\/:*?"<>|\x00-\x1f]/.test(item.name) ||
        typeof item.data !== 'string'
      )
        throw Error('附件类型或链接无效');
      total += atob(item.data).length;
    }
    if (total > 4194304) throw Error('每次附件合计最多 4 MB');
    return list;
  }
  function collectOutputs(n, hist) {
    const results = [],
      seen = new Set();
    const addLink = (name, raw) => {
      const url = webURL(raw);
      if (!url || seen.has(url)) return;
      seen.add(url);
      results.push({ name: name || new URL(url).hostname, url });
    };
    for (const e of hist)
      if (owner(e) === n.id)
        for (const a of e.artifacts || []) {
          if (a.url) addLink(a.name, a.url);
          else if (!results.some((f) => f.name === a.name && f.data === a.data)) results.push(a);
        }
    for (const [name, url] of n.links || []) addLink(name, url);
    const texts = hist.filter((e) => owner(e) === n.id && e.answer).map((e) => e.answer);
    if (n.reason && !hist.some((e) => e.thread === n.id && e.question === n.reason))
      texts.push(n.reason);
    const files = new Set(results.filter((f) => !f.url).map((f) => f.name));
    for (const text of texts) {
      let rest = text.replace(
        /\[([^\]\n]{1,160})\]\((https?:\/\/[^\s]+?)\)(?=\s|$|[。，、！；,;.!?])/gi,
        (_, name, url) => {
          addLink(name, url);
          return ' ';
        },
      );
      rest = rest.replace(/https?:\/\/[^\s<>"'，。；、！？【】「」]+/gi, (raw) => {
        let url = raw.replace(/[.,;!?。\]）]+$/g, '');
        while (url.endsWith(')') && url.split(')').length > url.split('(').length)
          url = url.slice(0, -1);
        addLink('', url);
        return ' ';
      });
      for (const [match] of rest.matchAll(
        /(?:[a-z]:[\\/]|sandbox:\/|\.{0,2}\/|(?:[\p{L}\d_-]+[\\/])+)[^\n"'<>|，。；）)]*?\.[a-z0-9]{1,6}(?=$|[\s\x60),.;\]，。；）])/giu,
      )) {
        const name = match.split(/[\\/]/).at(-1);
        if (!fileExt.test(name) || files.has(name) || seen.has(match)) continue;
        seen.add(match);
        results.push({ name, path: match });
      }
    }
    return results.sort((a, b) => Number(!a.data) - Number(!b.data));
  }
  const viewer = createFileViewer($, webURL);
  finder = createMapSearch({ viewer, post, live, webURL, collectOutputs, owner, historyFor });
  function outputRow(item, index) {
    const label = item.url ? '网址' : item.path ? '路径' : item.name.split('.').pop().toUpperCase();
    const preview = viewer.supports(item);
    const tip = item.url
      ? new URL(item.url).hostname
      : item.path
        ? '仅记录路径 · 点击复制'
        : viewer.size(item) + (preview ? ' · 点击预览' : ' · 仅支持下载');
    const name = esc(item.name);
    const inner =
      '<span class="ext">' +
      esc(label) +
      '</span><span class="fileName">' +
      name +
      '<small>' +
      esc(tip) +
      '</small></span>';
    if (item.url)
      return `<a class="artifact" target="_blank" rel="noreferrer noopener" href="${esc(webURL(item.url))}" title="${esc(item.url)}">${inner}${icon('external')}</a>`;
    if (item.path)
      return `<button class="artifact" data-file="${index}" title="${esc(item.path)}">${inner}${icon('link')}</button>`;
    const labelArea = preview
      ? `<button class="fileLabel" data-preview="${index}" title="预览 ${name}">${inner}</button>`
      : `<div class="fileLabel">${inner}</div>`;
    return `<div class="artifact readable">
      ${labelArea}
      <button class="icon" data-file="${index}" title="下载原文件" aria-label="下载 ${name}">${icon('save')}</button>
    </div>`;
  }
  function bindFiles(outputs) {
    for (const b of $('sheet').querySelectorAll('[data-preview]'))
      b.onclick = () => viewer.open(outputs[Number(b.dataset.preview)]);
    for (const b of $('sheet').querySelectorAll('[data-file]'))
      b.onclick = async () => {
        const a = outputs[Number(b.dataset.file)];
        if (!a.path) return viewer.download(a);
        try {
          await navigator.clipboard.writeText(a.path);
          toast('已复制路径');
        } catch {
          sheet('文件路径', '<p>' + esc(a.path) + '</p>');
        }
      };
  }
  function attachPanel() {
    sheet(
      '添加产物',
      '<div class="muted">保存到「' +
        esc(title(selected)) +
        '」</div>' +
        '<label class="field">文件<input type="file" multiple id="fileList"></label><p class="muted">可同时选择多个文件，合计最多 4 MB。副本会保存在这张图和完整备份中。</p>' +
        '<label class="field">网址<input type="url" id="fileURL" placeholder="https://"></label>' +
        '<label class="field">链接名称（选填）<input id="fileLabel" maxlength="180"></label>',
      act('details', '取消') + act('saveFiles', '添加到节点', 'primary'),
    );
  }
  async function readFiles() {
    const files = [...$('fileList').files],
      url = $('fileURL').value.trim(),
      name = $('fileLabel').value.trim();
    if (files.reduce((s, f) => s + f.size, 0) > 4194304) throw Error('每次附件合计最多 4 MB');
    if (url && !webURL(url)) throw Error('请输入完整的 http 或 https 网址');
    const outputs = [];
    if (url) outputs.push({ name: name || new URL(url).hostname, url });
    for (const f of files) {
      if (!fileExt.test(f.name)) throw Error('暂不支持这种文件类型');
      const buf = new Uint8Array(await f.arrayBuffer());
      let binary = '';
      for (let j = 0; j < buf.length; j += 32768)
        binary += String.fromCharCode(...buf.subarray(j, j + 32768));
      outputs.push({ name: f.name, data: btoa(binary) });
    }
    return checkOutputs(outputs);
  }
  function details() {
    const n = items.get(selected),
      i = n.id;
    const hist = historyFor(i),
      outputs = collectOutputs(n, hist);
    const latest = hist.find((e) => owner(e) === i && e.answer);
    const reply = latest?.syncId ? latest : null;
    let extra = '',
      actions = '';
    if (n.parent) extra += `<div class="muted">上级 ${linkTo(n.parent)}</div>`;
    extra += `<h2>${esc(n.label)}</h2>${pill(n)} <small>${esc(n.source || '')}</small>`;
    if (i === R) {
      extra +=
        '<div class="bar">' +
        act('configure', icon(profile().icon) + esc(profile().label) + ' · 调整背景') +
        '</div>';
      if (doc.background) extra += '<h3>共同背景</h3><p>' + esc(doc.background) + '</p>';
    }
    if (reply)
      extra += '<h3>最新回答</h3><div class="answer-card"><p>' + esc(reply.answer) + '</p></div>';
    if (
      n.reason &&
      n.reason !== reply?.answer &&
      !edits.done.some((e) => e.thread === i && e.question === n.reason)
    )
      extra += `<h3>${n.state === '已终止' ? '终止理由' : modeOf(doc) === 'research' ? '判断依据' : '想法与说明'}</h3><p>${esc(n.reason)}</p>`;
    if (n.next && !n.frozen) extra += '<h3>下一步</h3><p>' + esc(n.next) + '</p>';
    if (pendingQuestion(i))
      extra +=
        '<div class="pending"><p>' +
        esc(pendingQuestion(i)) +
        '</p>' +
        (!n.frozen ? act('paste', '补充回答', 'secondary') : '') +
        '</div>';
    if (outputs.length || !n.frozen)
      extra +=
        '<div class="files-title"><h3>文件与链接' +
        (outputs.length ? ' · ' + outputs.length : '') +
        '</h3>' +
        (!n.frozen ? act('attach', icon('clip') + '添加', 'light') : '') +
        '</div>' +
        outputs.map(outputRow).join('');
    if (i !== R && (!n.frozen || removable(n)))
      extra +=
        '<div class="bar">' +
        (real(i) && !n.frozen ? act('edit', '编辑分支', 'light') : '') +
        (!n.frozen ? act('stop', '终止方向', 'light') : '') +
        (removable(n) ? act('remove', icon('trash') + '删除分支', 'danger') : '') +
        '</div>';
    const log = hist.filter((e) => !e.thread || e.answer);
    if (log.length) {
      const rows = log.map((e) => entry(e === reply ? { ...e, answer: '' } : e, i));
      const notesOnly = log.every((e) => e.retrospective || !e.question);
      if (!notesOnly) extra += '<h3>讨论与变更</h3>' + rows.shift();
      if (rows.length) {
        const caption = !notesOnly
          ? '较早的记录'
          : log.every((e) => e.retrospective)
            ? '回顾与笔记'
            : '讨论与变更';
        extra += `<details class="older"><summary>${caption} · ${rows.length}</summary>${rows.join('')}</details>`;
      }
    }
    if (n.frozen) {
      let t = n;
      while (t.parent && items.get(t.parent).frozen) t = items.get(t.parent);
      actions = t === n ? act('reopen', '重新启动', 'primary') : '先打开上级方向 ' + linkTo(t.id);
    } else
      actions =
        act('ask', icon('chat') + '追问', 'primary') +
        act('add', '手动添加') +
        (n.kids.length ? act('enter', '聚焦') : '');
    sheet('节点详情', extra, actions);
    voice.bindRead(
      $('sheet').querySelector('.heading'),
      latest?.answer || n.reason || (i === R ? doc.background : ''),
      !!latest,
    );
    bindFiles(outputs);
  }
  function history() {
    sheet(
      '讨论历程',
      `<small>当前 ${edits.done.length} 次记录 · 最新在前</small>` +
        `<div class="bar past"><button class="secondary" data-act="undo" ${!edits.undo ? 'disabled' : ''}>${icon('undo')}撤销</button><button class="secondary" data-act="redo" ${!edits.redo ? 'disabled' : ''}>${icon('redo')}重做</button></div>` +
        (edits.undo
          ? '<p class="muted">可撤销 · ' + esc(cut(edits.undo.summary, 34)) + '</p>'
          : '') +
        (edits.redo
          ? '<p class="muted">可重做 · ' + esc(cut(edits.redo.summary, 34)) + '</p>'
          : '') +
        (!edits.undo && edits.start
          ? '<p class="muted">已到历史起点。要移除原有方向，请选中分支后点「删除」。</p>'
          : '') +
        edits.done
          .slice()
          .reverse()
          .map((e) => entry(e))
          .join(''),
    );
  }
  function search(filter = '', restore = {}) {
    const categories = ['全部', '节点', '讨论', '链接', '附件'];
    let category = restore.category || '',
      limit = restore.limit || 30;
    const choices = categories
      .map((c) => `<button data-kind="${c === '全部' ? '' : c}">${c}</button>`)
      .join('');
    const statusOptions = availableStates(null, true)
      .map((k) => '<option>' + k + '</option>')
      .join('');
    sheet(
      '搜索整张导图',
      `<div class="searchHead">
        <label>${icon('search')}<input id="query" type="search" maxlength="160" aria-label="搜索整张导图" placeholder="搜索节点、问答、文献和附件" autocomplete="off"></label>
        <div class="searchKinds" role="group" aria-label="搜索范围">${choices}</div>
        <div class="searchMeta"><span id="totalHits" role="status"></span><select id="filter" aria-label="筛选状态"><option value="">所有状态</option>${statusOptions}</select></div>
      </div><div id="matches"></div><div id="coverage"></div>`,
    );
    const query = $('query'),
      state = $('filter'),
      list = $('matches'),
      panel = $('sheet');
    query.value = restore.query || '';
    state.value = filter;
    const current = () => !panel.hidden && $('query') === query;
    let index = finder.prepare(doc, items, render);
    refreshSearch = () => {
      index = finder.prepare(doc, items, render);
      panel.dataset.rev = doc.events.length;
      render();
    };
    function go(r) {
      const saved = { query: query.value, category, limit, scroll: panel.scrollTop };
      locate(r.n.id);
      if (panel.hidden) details();
      const back = document.createElement('button');
      back.id = 'backToResults';
      back.innerHTML = icon('back') + '返回搜索结果';
      back.onclick = () => search(state.value, saved);
      panel.querySelector('.heading').prepend(back);
      let target = null;
      if (r.file || r.url) {
        const i = collectOutputs(r.n, historyFor(r.n.id)).findIndex(
          (f) =>
            f === r.file || (r.url && f.url === r.url) || (r.file?.path && r.file.path === f.path),
        );
        target = panel.querySelectorAll('.artifact')[i];
      } else if (r.event) {
        const log = historyFor(r.n.id).filter((e) => !e.thread || e.answer);
        target =
          (r.event.syncId && panel.querySelector('.answer-card')) ||
          panel.querySelectorAll('.entry')[log.indexOf(r.event)];
      }
      if (target) {
        const older = target.closest('details');
        if (older) older.open = true;
        target.classList.add('matchedItem');
        requestAnimationFrame(() => target.scrollIntoView({ block: 'center' }));
      }
    }
    function hitView(hit) {
      const r = hit.record,
        n = r.n;
      const path = [];
      for (let i = n; i; i = items.get(i.parent)) path.unshift(i.label);
      const block = document.createElement('div');
      block.className = 'found';
      const meta = document.createElement('button');
      meta.className = 'resultPath';
      meta.title = '前往节点 · ' + path.join(' › ');
      meta.innerHTML =
        '<span>' +
        esc(r.kind) +
        '</span><b>' +
        esc(path.slice(-2).join(' › ')) +
        '</b>' +
        icon('right');
      meta.onclick = () => go(r);
      const open = document.createElement(r.url ? 'a' : 'button');
      open.className = 'resultBody';
      if (r.url) {
        open.href = r.url;
        open.target = '_blank';
        open.rel = 'noopener noreferrer';
      } else if (r.file && viewer.supports(r.file)) {
        open.onclick = () => viewer.open(r.file, r.position);
      } else open.onclick = () => go(r);
      const title = document.createElement('strong');
      title.textContent = r.title;
      if (r.url) title.insertAdjacentHTML('beforeend', icon('external'));
      open.append(title);
      const note = [r.location, hit.typo ? '近似拼写' : hit.related ? '近义匹配' : '']
        .filter(Boolean)
        .join(' · ');
      if (note) {
        const source = document.createElement('small');
        source.textContent = note;
        open.append(source);
      }
      if (hit.spans) {
        const summary = document.createElement('span');
        summary.className = 'hitText';
        summary.append(finder.excerpt(r.text, hit.spans));
        if (r.text !== r.title) open.append(summary);
        else title.replaceChildren(finder.excerpt(r.text, hit.spans));
      }
      block.append(meta, open);
      return block;
    }
    function render() {
      if (!current()) return;
      const q = query.value.trim();
      for (const b of panel.querySelectorAll('[data-kind]'))
        b.setAttribute('aria-pressed', String(category === b.dataset.kind));
      list.replaceChildren();
      const pending = !index.done;
      $('coverage').textContent = index.unread
        ? index.unread + ' 份附件只检索了文件名或部分正文。'
        : '';
      if (!q && (!category || category === '节点')) {
        const nodes = [...items.values()].filter(
          (n) => real(n.id) && (!state.value || n.state === state.value),
        );
        $('totalHits').textContent = nodes.length + ' 个节点';
        list.innerHTML = nodes.map(row).join('') || '<p class="muted">没有符合的节点</p>';
        for (const b of list.querySelectorAll('[data-go]'))
          b.onclick = (e) => {
            e.stopPropagation();
            go({ n: items.get(b.dataset.go) });
          };
        return;
      }
      const hits = q
        ? finder.results(index, q, category, state.value)
        : index.records
            .filter(
              (r) =>
                r.kind === category && !r.position && (!state.value || r.n.state === state.value),
            )
            .map((record) => ({ record }));
      $('totalHits').textContent = hits.length + ' 条结果' + (pending ? ' · 正在读取附件' : '');
      for (const hit of hits.slice(0, limit)) list.append(hitView(hit));
      if (hits.length > limit) {
        const more = document.createElement('button');
        more.className = 'secondary searchMore';
        more.textContent = '显示更多结果';
        more.onclick = () => {
          const top = panel.scrollTop;
          limit += 30;
          render();
          panel.scrollTop = top;
        };
        list.append(more);
      }
      if (!hits.length)
        list.innerHTML =
          '<p class="muted">' +
          (pending ? '正在读取附件…' : '没有匹配结果，试试更短的词或用空格分隔关键词。') +
          '</p>';
    }
    function reset() {
      limit = 30;
      panel.scrollTop = 0;
      render();
    }
    for (const b of panel.querySelectorAll('[data-kind]'))
      b.onclick = () => {
        category = b.dataset.kind;
        reset();
      };
    state.onchange = reset;
    query.oninput = reset;
    query.onkeydown = (e) => {
      if (e.isComposing) return;
      const first = list.querySelector('.resultBody,.item');
      if (e.key === 'Enter' && first) {
        e.preventDefault();
        first.click();
      }
      if (e.key === 'ArrowDown' && first) {
        e.preventDefault();
        first.focus();
      }
    };
    list.onkeydown = (e) => {
      if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return;
      const options = [...list.querySelectorAll('.resultBody,.item')];
      const i = options.indexOf(e.target);
      if (i < 0) return;
      e.preventDefault();
      (e.key === 'ArrowUp' ? options[i - 1] || query : options[i + 1] || e.target).focus();
    };
    render();
    query.focus({ preventScroll: true });
    panel.scrollTop = restore.scroll || 0;
  }
  function removable(n) {
    return real(n.id) && !items.get(n.parent)?.frozen;
  }
  function removePanel() {
    const n = items.get(selected);
    if (!removable(n)) throw Error('请选择可删除的分支');
    const all = removalSet(items, { id: n.id, keepChildren: false }).size;
    sheet(
      '删除分支',
      '<h2>' +
        esc(n.label) +
        '</h2>' +
        (n.kids.length
          ? '<p class="muted">这个分支下还有 ' +
            (all - 1) +
            ' 个方向。</p>' +
            '<label class="remove-option"><input type="radio" name="scope" value="single" checked><span>仅删除当前节点<small>将 ' +
            n.kids.length +
            ' 个直属方向移到「' +
            esc(cut(title(n.parent), 20)) +
            '」下。</small></span></label>' +
            '<label class="remove-option"><input type="radio" name="scope" value="tree"><span>删除整条分支<small>包括下级，共移除 ' +
            all +
            ' 个方向。</small></span></label>'
          : '<p>将从画布移除这个方向，其他分支保持不变。</p>') +
        '<p class="muted">删除后可以撤销。原始问答仍保存在讨论历程和 JSON 备份中。</p>',
      act('hide', '取消') + act('confirm-remove', '确认删除', 'primary red'),
    );
    const choice = $('sheet').querySelector('[value="single"]');
    if (choice) {
      const update = () =>
        ($('sheet').querySelector('[data-act="confirm-remove"]').textContent = choice.checked
          ? '删除 1 个节点'
          : '删除 ' + all + ' 个节点');
      $('sheet')
        .querySelectorAll('[name="scope"]')
        .forEach((el) => (el.onchange = update));
      update();
    }
    $('sheet').querySelector('.actions [data-act="hide"]').focus({ preventScroll: true });
  }
  function stopPanel() {
    sheet(
      '终止方向',
      `<h2>${esc(title(selected))}</h2><p class="muted">保留全部记录与子分支。可以随时重启，不影响其他方向。</p><h3>选择理由</h3>` +
        [...profile().reasons, '其他']
          .map(
            (s) =>
              `<label class="opt"><input type="radio" name="why" value="${esc(s)}">${esc(s)}</label>`,
          )
          .join('') +
        '<textarea id="note" placeholder="补充说明，选择其他时必填" maxlength="1200"></textarea>',
      act('hide', '取消') + act('end', '确认终止', 'primary red'),
    );
  }
  function editPanel() {
    const n = items.get(selected);
    sheet(
      '编辑分支',
      `<label class="field">方向名称<input id="name" maxlength="160" value="${esc(n.label)}"></label>
 <label class="field">状态<select id="state">${availableStates(n.state)
   .map((s) => '<option>' + s + '</option>')
   .join('')}</select></label>
 <label class="field">想法或理由<textarea id="reason" maxlength="3000">${esc(n.reason)}</textarea></label>
 <label class="field">下一步<textarea id="next" maxlength="2000">${esc(n.next)}</textarea></label><p class="muted">原有记录会保留在讨论历程中。</p>`,
      act('hide', '取消') + act('save', '保存修改', 'primary'),
    );
    $('state').value = n.state;
  }
  function lines(text) {
    const parts = text
      .trim()
      .replace(/\s+(?=\d{1,2}[.、)）]\s*[^\d])/g, '\n')
      .split(/\r?\n|；|;/g)
      .filter(Boolean);
    const start =
      /^\s*(?:[-+*•]\s+|(?:\d{1,2}|[一二三四五六七八九十]+)[、.．)）]\s*|[（(]\d+[）)]\s*)/;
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
  const { prefix, ...headings } = JSON.parse($('headings').textContent);
  const optionPrefix = new RegExp(prefix, 'i');
  const sectionTypes = Object.entries(headings).map(([type, pattern]) => [
    type,
    new RegExp(pattern, 'i'),
  ]);
  function suggestions(text) {
    const options = [],
      headings = [];
    const key = (s) =>
      s
        .normalize('NFKC')
        .replace(/\s+/g, '')
        .replace(/[：:。.!?？]+$/, '')
        .toLowerCase();
    const seen = new Set([selected, ...items.get(selected).kids].map((id) => key(title(id))));
    let skip = 0,
      fence = '',
      marked = false,
      headingLevel = 0,
      listLevel = null;
    for (const raw of text.split(/\r?\n/)) {
      const row = raw.trim();
      if (row.startsWith('```') || row.startsWith('~~~')) {
        if (!fence || row.startsWith(fence)) fence = fence ? '' : row.slice(0, 3);
        continue;
      }
      if (!row || fence) continue;
      const heading = row.match(/^(#{1,6})\s+(.+)/);
      const level = heading?.[1].length || 0;
      if (skip && (!level || level > skip)) continue;
      const numbered = /^(\s*)(?:[-+*•]\s+|[（(]?(?:\d{1,2}|[一二三四五六七八九十]+)[.．、)）]\s*)/;
      const bullet = !heading && raw.match(numbered);
      // Ignore prose, indented subpoints and captions inside a notes section.
      if (!heading && !bullet && !/^\*\*[^*]+\*\*[：:]?$/.test(row)) continue;
      const clean = (heading ? heading[2] : row)
        .replace(numbered, '')
        .replace(/\*\*/g, '')
        .replace(optionPrefix, '')
        .replace(/[：:。？！!?]+$/, '')
        .trim();
      const label = clean.split(/[：:]|\s+[–—-]\s+/)[0].trim();
      const type = sectionTypes.find(([, re]) => re.test(label))?.[0];
      if (heading || type) {
        marked = true;
        skip = type === 'note' ? level || 1 : 0;
        listLevel = null;
        if (type || level === 1) continue;
      }
      if (heading) {
        if (!headingLevel || level < headingLevel) {
          headings.length = 0;
          headingLevel = level;
        }
        if (level === headingLevel) headings.push(clean);
      } else if (bullet) {
        marked = true;
        listLevel ??= bullet[1].length;
        if (bullet[1].length <= listLevel) options.push(clean);
      }
    }
    let chosen = headings.length >= 2 ? headings : options;
    if (!marked && !fence && !/[\r\n]/.test(text.trim()) && /[；;、]/.test(text)) {
      const parts = lines(text);
      if (parts.length >= 2 && parts.every((s) => s.length <= 28 && !/[。！？?!]/.test(s)))
        chosen = parts;
    }
    const result = [];
    for (const s of chosen) {
      if (/^https?:\/\/|^\[.+\]\(https?:/i.test(s)) continue;
      const parts = s.match(/^(.{1,48}?)(?:[：:]\s*|\s+[–—-]\s+)(.+)$/);
      const label = parts ? parts[1].trim() : s;
      if (
        !label ||
        label.length > 80 ||
        seen.has(key(label)) ||
        sectionTypes.some(([, re]) => re.test(label))
      )
        continue;
      seen.add(key(label));
      result.push(parts ? { label, reason: parts[2].trim() } : { label });
    }
    return result;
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
    if (paste && !$('question').value) $('question').value = pendingQuestion(id);
    $(paste ? 'reply' : 'branches').focus();
  }

  function localEvent(a, parentNode = null) {
    const n = parentNode || items.get(a.anchor),
      id = n.id,
      recorded = new Date().toISOString();
    if (a.action === 'undo' || a.action === 'redo') {
      const target = edits[a.action],
        stage = a.action === 'undo' ? '撤销' : '重做';
      if (!target) throw Error('没有可' + stage + '的操作');
      return {
        recorded,
        stage,
        summary: stage + ' · ' + target.summary,
        history: a.action,
        changes: [],
      };
    }
    if (a.action === 'remove') {
      if (!removable(n)) throw Error('请选择可删除的分支');
      const remove = { id, keepChildren: a.keepChildren };
      const count = removalSet(items, remove).size;
      return {
        recorded,
        stage: a.keepChildren ? '删除节点' : '删除分支',
        summary:
          '删除「' +
          n.label +
          '」' +
          (a.keepChildren ? '，下级移到上一级' : count > 1 ? '等 ' + count + ' 个方向' : ''),
        remove,
        changes: [],
      };
    }
    if (n.frozen && a.action !== 'reopen') throw Error('请先重启此方向');
    if (a.action === 'configure')
      return {
        stage: '调整对话',
        summary: modes[a.mode].label + ' · 更新对话设置',
        recorded,
        changes: [],
        settings: { mode: a.mode, background: a.background },
      };
    if (a.action === 'attach')
      return {
        anchor: id,
        stage: '添加产物',
        summary: a.artifacts
          .map((f) => f.name)
          .join('、')
          .slice(0, 140),
        artifacts: a.artifacts,
        changes: [],
        recorded,
      };
    if (a.action === 'followup') {
      const question = a.question.trim();
      const stem = cut(
        question
          .replace(
            /^(?:请问|请你|请|能不能|如何|可以|帮我|给我|想知道|能否|说说|介绍一下|再|一下)+/,
            '',
          )
          .split(/[？?！!。；;\n]/)[0]
          .trim() || question,
        22,
      );
      let label = stem,
        k = 2;
      while (n.kids.some((child) => title(child).trim().toLowerCase() === label.toLowerCase()))
        label = stem + ' · ' + k++;
      const e = localEvent({
        action: 'expand',
        anchor: id,
        branches: [{ label, reason: question }],
      });
      e.changes[0].source = '讨论记录';
      if (a.branches?.length) {
        const nested = localEvent(
          { action: 'expand', anchor: e.changes[0].id, branches: a.branches },
          { ...e.changes[0], kids: [] },
        );
        for (const item of nested.changes) item.source = '助手建议';
        e.changes.push(...nested.changes);
      }
      return {
        ...e,
        stage: '分支追问',
        summary: label,
        question,
        thread: e.changes[0].id,
        ...(a.answer ? { answer: a.answer } : {}),
        ...(a.artifacts?.length ? { artifacts: a.artifacts } : {}),
      };
    }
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
          next:
            b.next || (modeOf(doc) === 'research' ? '核查「' + label + '」的依据与可行性。' : ''),
          state: modeOf(doc) === 'research' ? '待探究' : '待探索',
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
        ...(a.artifacts?.length ? { artifacts: a.artifacts } : {}),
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
    if (a.action === 'edit')
      patch = { label: a.label, state: a.state, reason: a.reason, next: a.next };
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
      headers: { 'Content-Type': 'application/json', 'X-Topic-Map': apiVersion },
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
      const event = localEvent(a);
      const historyBase = doc.historyBase ?? {
        start: doc.events.length,
        mode: modeOf(doc),
        background: doc.background ?? '',
      };
      updated = { ...doc, historyBase, events: [...doc.events, event] };
      const { mode, background } = timeline(updated);
      Object.assign(updated, { mode, background });
    }
    if (updated.events.length >= doc.events.length) index(updated, !live);
    tag = '';
    return updated.events.at(-1);
  }
  function fail(e) {
    const msg =
      e.name === 'QuotaExceededError'
        ? '浏览器存储空间不足，未写入。请导出备份或减少附件。'
        : e.message === 'Failed to fetch'
          ? '本地服务未连接，请重新打开导图。'
          : e.message || '未完成';
    if (!$('sheet').hidden && $('err')) $('err').textContent = msg;
    else toast(msg);
  }
  let writing = false;
  function undoToast(msg) {
    const rev = doc.events.length,
      original = doc;
    toast(
      msg,
      () => {
        if (original !== doc || rev !== doc.events.length)
          return toast('导图已有更新，请在讨论历程中核对');
        action('undo').catch(fail);
      },
      '撤销',
    );
  }
  async function historyStep(op) {
    if (writing || busy) throw Error('请先等待当前操作完成');
    if (
      !$('sheet').hidden &&
      !refreshSearch &&
      $('sheet').querySelector('input,textarea,select,.actions [data-act="confirm-remove"]')
    ) {
      toast('请先完成或取消面板中的操作');
      return;
    }
    const target = edits[op];
    if (!target) return;
    const base = $('sheet').hidden ? doc.events.length : Number($('sheet').dataset.rev);
    writing = true;
    try {
      const e = await write({ action: op, anchor: R }, base);
      if (refreshSearch) refreshSearch();
      else hide();
      const id = target.remove?.id ?? target.anchor ?? target.changes[0]?.id;
      if (id && items.has(id)) {
        const parent = items.get(id).parent ?? R;
        if (view === 'branch') focusOn(target.anchor === id && !target.remove ? id : parent);
        select(id);
        for (let p = parent; p; p = items.get(p)?.parent) closed.delete(p);
      }
      draw();
      if (op === 'redo') undoToast(cut(e.summary, 30));
      else toast(cut(e.summary, 30));
    } finally {
      writing = false;
    }
  }
  async function submit(a) {
    if (writing) return;
    writing = true;
    const base = Number($('sheet').dataset.rev ?? doc.events.length);
    try {
      const result = await write(a, base);
      if (a.action === 'attach') {
        details();
        toast('已添加到当前节点');
      } else if (a.action === 'followup') {
        drafts.delete(a.anchor);
        $('input').value = '';
        if (a.answer) undoReply = null;
        jump(result.changes.length > 1 ? result.thread : a.anchor);
        select(result.thread);
        toast('已生成「' + result.summary + '」', details, '查看节点');
      } else if (a.action === 'expand') {
        if (a.answer) {
          drafts.delete(a.anchor);
          $('input').value = '';
          undoReply = null;
        }
        jump(a.anchor);
        const message = '已添加 ' + result.changes.length + ' 个分支';
        if (a.answer) toast((result.changes.length ? message + '，' : '') + '问答已保存', details);
        else undoToast(message);
      } else if (a.action === 'remove') {
        hide();
        if (view === 'branch') focusOn(selected);
        closed.delete(selected);
        draw();
        undoToast(cut(result.summary, 28));
      } else {
        hide();
        draw(false);
        toast(
          {
            stop: '已终止，保留全部记录',
            reopen: '已重启，恢复原有状态',
            edit: '已保存修改',
            configure: '已更新对话方式和背景',
          }[a.action],
        );
      }
    } catch (e) {
      fail(e);
    } finally {
      writing = false;
    }
  }
  function channelUI() {
    const waiting = !!channel.pending;
    const label = waiting
      ? channel.status
      : channel.warning
        ? '检查连接'
        : channel.connected
          ? '当前对话'
          : '连接中';
    $('provider').disabled = false;
    $('provider').innerHTML = icon('chat') + '<span>' + esc(label) + '</span>' + icon('down');
    $('provider').title = '当前 Codex 对话 · 查看同步设置';
    $('send').disabled = !channel.connected || waiting || busy || items.get(selected)?.frozen;
    $('send').title = waiting ? '已有问题在等待回复，点击左侧状态查看' : '发送到当前 Codex 对话';
    $('send').setAttribute('aria-label', $('send').title);
    $('addFile').hidden = false;
    $('addFile').disabled = !!items.get(selected)?.frozen;
    status();
  }
  function channelPanel() {
    const target = channel.watch;
    const label =
      target === 'smart'
        ? '自动识别同名主题'
        : target === 'off'
          ? '暂停自动收录'
          : '下一轮 → ' + title(target);
    let html =
      '<div class="channel-card"><strong>' +
      esc(channel.status) +
      '</strong><p>' +
      (channel.pending
        ? '本次提问来自「' + esc(title(channel.anchor)) + '」。可以切换节点，回答会回到原处。'
        : '节点问题将进入打开这张图的 Codex 对话。使用该对话的上下文、工具、额度和权限。') +
      '</p></div>';
    if (channel.warning) html += '<p class="err">' + esc(channel.warning) + '</p>';
    if (channel.pending) {
      html +=
        '<p class="muted">对话忙时请等待当前轮结束。解除等待只停止导图跟踪，未撤回的消息仍可能在聊天中执行。</p>' +
        '<div class="bar">' +
        act('cancel-queue', '撤回排队消息', 'secondary') +
        act('detach-queue', '解除等待', 'light') +
        '</div>';
    }
    html +=
      '<h3>聊天 → 导图</h3><p>' +
      esc(label) +
      '</p>' +
      '<p class="muted">仅检查连接后这条对话的新问答。自动匹配唯一的完整节点名（至少四个字符）。也可以指定下一轮回答的归属。</p>' +
      '<button class="item" data-act="capture-next">' +
      icon('target') +
      '<span>下一轮收进「' +
      esc(cut(title(selected), 16)) +
      '」</span></button>' +
      '<button class="item" data-act="capture-smart">' +
      icon('layers') +
      '自动识别同名主题</button>' +
      '<button class="item" data-act="capture-off">' +
      icon('stop') +
      '暂停自动收录</button>' +
      '<p class="muted">暂停后仍会接收从导图发出的追问及明确要求写入的内容。</p>';
    sheet('对话同步', html, act('hide', '完成', 'primary'));
  }
  async function updateConnection() {
    if (!connected || checkChannel) return;
    checkChannel = true;
    try {
      const response = await fetch('./connection', { cache: 'no-store' });
      if (!response.ok) throw Error();
      const data = await response.json();
      if (!busy && JSON.stringify(channel) !== JSON.stringify(data)) {
        channel = data;
        channelUI();
      }
    } catch {
      channel = { ...channel, connected: false, warning: '本地连接中断。请在原对话重新打开导图。' };
      channelUI();
    } finally {
      checkChannel = false;
    }
  }
  async function enqueue(anchor, question, count, base) {
    if (!channel.connected || channel.pending) return channelPanel();
    if (!sessionStorage.getItem('tm-bound')) {
      sheet(
        '发送到当前对话',
        '<p>问题会出现在打开本图的 Codex 对话里。若该对话正在工作，会先排队。</p>' +
          '<div class="note">' +
          esc(question) +
          '</div>' +
          '<p class="muted">共享该对话的上下文和权限。当前节点与上级的附件会在本地准备副本，可供读取。按需联网及生成文件，使用你的 Codex 额度。</p>',
        act('hide', '取消') + act('confirm-bound', '发送到当前对话', 'primary'),
      );
      return;
    }
    busy = true;
    channelUI();
    try {
      channel = await post({ action: 'queue', anchor, question, count, base });
      if (!channel.warning && selected === anchor && $('input').value.trim() === question) {
        drafts.delete(anchor);
        $('input').value = '';
        resetComposer();
      }
      toast(channel.warning || '已送入当前对话 · 回答后自动写回', channelPanel, '查看状态');
    } finally {
      busy = false;
      select(selected);
    }
  }
  async function ask() {
    if (voice.active() || busy || items.get(selected).frozen) return;
    const question = $('input').value.trim(),
      count = $('count').value,
      anchor = selected,
      base = doc.events.length;
    if (!question) {
      $('input').focus();
      return toast('先写下想探索的问题');
    }
    if (!live) {
      $('sheet').dataset.rev = base;
      return submit({ action: 'followup', question, anchor });
    }
    if (connected) return enqueue(anchor, question, count, base);
    if (!sessionStorage.getItem('tm-send')) {
      sheet(
        '使用 Codex 提问',
        `<p>通过本机 Codex CLI 发送问题。会带上中心话题、对话方式、共同背景、当前路径、已有关联的子方向标题和本节点最近五次问答。</p><div class="note">${esc(question)}</div><p class="muted">这次调用使用你的 Codex 额度，不会向当前聊天插入消息。请勿填写敏感资料。</p>`,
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
      const single = count === 'followup' || (count === 'auto' && r.branches.length < 2);
      undoReply = {
        anchor,
        question,
        answer: r.answer,
        title: r.title,
        artifacts: r.artifacts,
        branches: single && r.branches.length < 2 ? [] : r.branches,
        action: single ? 'followup' : 'expand',
      };
      const event = await write(undoReply, base);
      undoReply = null;
      if (drafts.get(anchor) === question) drafts.delete(anchor);
      if (selected === anchor && $('sheet').hidden) {
        if (event.thread) {
          jump(event.changes.length > 1 ? event.thread : anchor);
          select(event.thread);
          details();
        } else if (event.changes.length) jump(anchor);
        else {
          draw(false);
          details();
        }
      } else draw(false);
      if (!event.thread)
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
    if (!items.has(r.anchor) || items.get(r.anchor).frozen) {
      sheet(
        '找回未写入的回答',
        '<p>原方向已移除或暂停。可以复制回答，或先恢复原方向。</p><textarea id="carry" rows="12" readonly>' +
          esc(r.question + '\n\n' + r.answer) +
          '</textarea>',
        act('copy', '复制到剪贴板', 'primary'),
      );
      return;
    }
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
      if (connected) void updateConnection();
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
        const oldSelection = selected;
        index(d);
        if (refreshSearch) refreshSearch();
        else if (oldSelection !== selected) hide();
        if (e.anchor && items.has(e.anchor) && selected === e.anchor && view === 'branch')
          focusOn(e.anchor);
        draw();
        const target = owner(e);
        if (connected && e.syncId && items.has(target)) {
          if (
            !voice.active() &&
            selected === e.anchor &&
            $('sheet').hidden &&
            !$('input').value.trim() &&
            e.thread
          )
            locate(target);
          toast(
            '已回写 · ' + cut(title(target), 18),
            () => {
              if (items.has(target)) {
                locate(target);
                details();
              }
            },
            '查看回答',
          );
        } else toast('已同步 · ' + cut(e.summary, 26));
      }
      status();
    } catch {
      sync('连接中断', false);
    }
  }
  function outline() {
    const lines = [];
    const literal = (s) => s.replace(/[\r\n\t]+/g, ' ').replace(/[!#*+\-.[\]<>_~&`\\|]/g, '\\$&');
    function visit(id, depth) {
      const n = items.get(id);
      const prefix = depth ? '  '.repeat(depth - 1) + '- ' : '# ';
      lines.push(prefix + literal(n.label) + (n.state ? ' · ' + n.state : ''));
      if (!depth) lines.push('');
      for (const child of n.kids) visit(child, depth + 1);
    }
    visit(R, 0);
    return lines.join('\n') + '\n';
  }
  function exportData(md = false) {
    const a = document.createElement('a'),
      url = URL.createObjectURL(
        new Blob([md ? outline() : JSON.stringify(doc, null, 2)], {
          type: md ? 'text/markdown;charset=utf-8' : 'application/json',
        }),
      );
    a.href = url;
    a.download =
      'topic-map-' +
      doc.title.replace(/[^\p{L}\p{N}-]+/gu, '-').slice(0, 40) +
      '-' +
      new Date().toISOString().slice(0, 10) +
      (md ? '.md' : '.json');
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  const menuGroups = {
    file: ['文件', 'folder'],
    edit: ['编辑', 'edit'],
    view: ['视图', 'layers'],
    exportFiles: ['导出', 'save'],
  };
  function menuItems(group) {
    const item = (op, key, label, hint = '', disabled = false) =>
      '<button role="menuitem" tabindex="-1" data-act="' +
      op +
      '" ' +
      (disabled ? 'disabled' : '') +
      '>' +
      icon(key) +
      '<span>' +
      label +
      '</span>' +
      (hint ? '<kbd>' + hint + '</kbd>' : '') +
      '</button>';
    const n = items.get(selected);
    const rule = '<hr role="separator">';
    const output = () =>
      item('outline', 'outline', '当前大纲', 'Markdown') +
      item('export', 'save', '完整备份', 'JSON');
    switch (group) {
      case 'file':
        return (
          item('new', 'plus', '新建导图') +
          (!live
            ? item('library', 'folder', '我的导图') +
              rule +
              item('import', 'folder', '导入导图', 'JSON')
            : '') +
          item('paste', 'chat', '导入回答', '', n.frozen) +
          item('attach', 'clip', '添加文件或链接', '', n.frozen)
        );
      case 'edit':
        return (
          item('undo', 'undo', '撤销', 'Ctrl Z', !edits.undo) +
          item('redo', 'redo', '重做', 'Ctrl ⇧ Z', !edits.redo) +
          rule +
          item('ask', 'chat', '追问并新建分支', '', n.frozen) +
          item('add', 'fork', '手动添加分支', '', n.frozen) +
          item('prompt', 'link', '复制分支提问', '', n.frozen) +
          (real(n.id)
            ? rule +
              item('edit', 'edit', '编辑当前节点', '', n.frozen) +
              item('remove', 'trash', '删除分支', 'Del', !removable(n))
            : '')
        );
      case 'view':
        return (
          item('home', view === 'branch' ? 'check' : 'compass', '聚焦分支') +
          item('wide', view === 'wide' ? 'check' : 'layers', '从中心向两侧') +
          item('down', view === 'down' ? 'check' : 'fork', '从上向下') +
          rule +
          item('fit', 'fit', '适应画布', 'F') +
          item('reset', 'route', '整理布局') +
          item('find', 'search', '搜索整张导图', 'Ctrl K') +
          item('history', 'history', '讨论历程')
        );
      case 'exportFiles':
        return output();
      case 'quick':
        return (
          item('details', 'chat', '当前节点') +
          item('attach', 'clip', '添加文件或链接', '', n.frozen) +
          item('paste', 'chat', '导入回答', '', n.frozen) +
          rule +
          output()
        );
      default:
        return (
          Object.entries(menuGroups)
            .map(
              ([k, [name, sym]]) =>
                '<button data-group="' +
                k +
                '" role="menuitem" tabindex="-1" aria-haspopup="menu" aria-expanded="false" aria-controls="subMenu">' +
                icon(sym) +
                '<span>' +
                name +
                '</span>' +
                icon('right') +
                '</button>',
            )
            .join('') +
          rule +
          item('configure', 'compass', '对话设置') +
          item('help', 'chat', '使用帮助')
        );
    }
  }
  const popup = $('popup'),
    mainMenu = $('mainMenu'),
    subMenu = $('subMenu');
  let mainTrigger, activeGroup;
  function menuButtons(container) {
    return [...container.querySelectorAll('button:not(:disabled)')];
  }
  function closeSubMenu(focus = false) {
    const last = activeGroup;
    if (last) last.setAttribute('aria-expanded', 'false');
    popup.classList.remove('drill');
    subMenu.hidden = true;
    subMenu.replaceChildren();
    activeGroup = null;
    if (focus) last?.focus();
  }
  function submenu(button, focus = false) {
    if (!button) return;
    const group = button.dataset.group;
    if (!group) return closeSubMenu();
    if (button !== activeGroup) {
      closeSubMenu();
      activeGroup = button;
      button.setAttribute('aria-expanded', 'true');
      const narrow = innerWidth < 454,
        name = menuGroups[group][0];
      subMenu.innerHTML =
        (narrow
          ? '<button class="goBack" role="menuitem" tabindex="-1">' +
            icon('back') +
            name +
            '</button><hr>'
          : '') + menuItems(group);
      subMenu.setAttribute('aria-label', name);
      subMenu.hidden = false;
      const top = button.getBoundingClientRect().top - 5;
      popup.classList.toggle('drill', narrow);
      subMenu.style.top = narrow
        ? ''
        : Math.max(6, Math.min(top, innerHeight - subMenu.offsetHeight - 8)) + 'px';
      subMenu.scrollTop = 0;
      if (narrow) subMenu.querySelector('.goBack').onclick = () => closeSubMenu(true);
    }
    if (focus)
      menuButtons(subMenu)
        .find((b) => !b.classList.contains('goBack'))
        ?.focus();
  }
  function menu(left) {
    const trigger = $(left ? 'menu' : 'more');
    if (!popup.hidden && trigger === mainTrigger) {
      popup.hidden = true;
      return;
    }
    hide();
    closeSubMenu();
    mainTrigger = trigger;
    mainMenu.innerHTML =
      (undoReply ? act('recover', icon('history') + '找回回答', '') + '<hr>' : '') +
      menuItems(left ? 'root' : 'quick');
    mainMenu.setAttribute('aria-label', left ? '导图菜单' : '常用操作');
    popup.classList.toggle('right-menu', !left);
    popup.hidden = false;
    menuButtons(mainMenu)[0]?.focus({ preventScroll: true });
  }
  for (const trigger of [$('menu'), $('more')]) {
    trigger.setAttribute('aria-haspopup', 'menu');
    trigger.setAttribute('aria-controls', 'mainMenu');
    trigger.setAttribute('aria-expanded', 'false');
  }
  new MutationObserver(() => {
    for (const trigger of [$('menu'), $('more')])
      trigger.setAttribute('aria-expanded', String(!popup.hidden && trigger === mainTrigger));
    if (popup.hidden) closeSubMenu();
  }).observe(popup, { attributes: true, attributeFilter: ['hidden'] });
  mainMenu.onpointerover = (e) => {
    if (e.pointerType === 'mouse' && innerWidth >= 454) {
      const b = e.target.closest('button');
      if (b && !b.contains(e.relatedTarget)) submenu(b);
    }
  };
  mainMenu.onclick = (e) => {
    const b = e.target.closest('[data-group]');
    if (b) submenu(b, true);
  };
  popup.onkeydown = (e) => {
    const sub = e.target.closest('#subMenu'),
      options = menuButtons(sub || mainMenu);
    if (e.key === 'Tab') {
      popup.hidden = true;
      return;
    }
    if (
      !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'Escape'].includes(e.key)
    )
      return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Escape' || e.key === 'ArrowLeft') {
      if (activeGroup) closeSubMenu(true);
      else {
        popup.hidden = true;
        mainTrigger?.focus();
      }
    } else if (e.key === 'ArrowRight') {
      if (!sub) submenu(e.target.closest('[data-group]'), true);
    } else {
      if (!sub) closeSubMenu();
      const idx = options.indexOf(e.target.closest('button')),
        count = options.length;
      options[
        e.key === 'Home'
          ? 0
          : e.key === 'End'
            ? count - 1
            : (idx + (e.key === 'ArrowDown' ? 1 : -1) + count) % count
      ]?.focus();
    }
  };
  window.addEventListener('resize', () => {
    popup.hidden = true;
    resetComposer();
  });
  function help() {
    sheet(
      '使用帮助',
      '<h2>在节点上直接提问</h2><p>点卡片右上角的对话气泡，输入问题后按 Enter。Shift + Enter 换行，Esc 收起输入框。新节点会自动命名，之后可在详情中改名。</p>' +
        (live
          ? '<p>追问建分支会把问答保存在新节点。若有多个独立想法，它们会在下面并列展开。选择智能分支时，多个方向会直接在原节点下展开。只回答会把这一轮留在原节点。</p>'
          : '<p>这个页面在浏览器里运行，先根据问题生成标题。选中新节点，点「复制提问」交给 AI，再用「导入回答」接回来。有多个方向时点「从列表提取方向」。</p>') +
        '<h3>文件与链接</h3><p>点文件名在本地预览，点右侧箭头下载原件。Excel 在页底切换工作表。按 Esc 关闭预览。一次最多添加 4 MB。仅有路径的记录可复制路径，需添加原文件后才能预览。</p>' +
        '<h3>全图搜索</h3><p>按 Ctrl / ⌘ K 或点顶部放大镜。用空格分隔关键词，可匹配常见近义表达。点文件结果查看原文，点上方节点路径返回所在分支。</p>' +
        '<h3>菜单与画布</h3><p>点左上角打开菜单。文件管理导入与附件，编辑里可以手动批量添加分支，视图里可以切换布局。拖动空白平移，滚轮缩放，按 F 适应窗口。</p>' +
        '<h3>撤销和终止</h3><p>按 Delete 或点删除，选择是否保留下级。Ctrl / ⌘ + Z 撤销，加 Shift 重做。终止会保留分支和理由，随时可以重启。</p>' +
        '<h3>分享与备份</h3><p>Markdown 只含当前标题与状态。JSON 含附件与完整历史，包括已移除内容，请妥善保管。</p>' +
        (live
          ? '<p>提问会使用本机 Codex 额度。临时网址可修改本图，请勿公开。</p>'
          : '<p>浏览器存储有容量限制。清除浏览数据前请导出 JSON。</p>') +
        '<a href="https://github.com/xiyangyang30/topic-map" target="_blank" rel="noreferrer">安装指南与 MCP 配置 ↗</a>',
    );
  }
  function setup(create) {
    const cards = Object.entries(modes)
      .map(
        ([value, m]) =>
          `<button type="button" data-profile="${value}" aria-pressed="false">${icon(m.icon)}${esc(m.label)}</button>`,
      )
      .join('');
    sheet(
      create ? '新建导图' : '对话方式与背景',
      (create
        ? '<label class="field subject">想聊什么？<input id="newtitle" maxlength="160" placeholder="一个想法、一个选择，或一句话"></label>'
        : '<h2>' + esc(doc.title) + '</h2>') +
        '<div class="section-title">对话方式</div><div class="profiles">' +
        cards +
        '</div>' +
        '<p class="muted" id="modeHint"></p>' +
        '<label class="field">共同背景 <small>可选</small><textarea id="background" maxlength="2000" rows="3" placeholder="告诉 AI 你的目标、偏好或限制。各分支共享这段背景。">' +
        esc(create ? '' : doc.background || '') +
        '</textarea></label>' +
        (create
          ? '<button class="example-card" data-act="example"><span>试用示例</span><b id="exampleTitle"></b><small id="exampleList"></small>' +
            icon('right') +
            '</button>'
          : '<p class="muted">切换方式会调整后续提问和终止理由。已有分支、状态与对话记录保持原样。</p>'),
      act('hide', '取消') +
        act(create ? 'create' : 'configure-save', create ? '创建空白导图' : '保存设置', 'primary'),
    );
    const buttons = [...$('sheet').querySelectorAll('[data-profile]')];
    function pick(k) {
      buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.profile === k)));
      const m = modes[k];
      $('modeHint').textContent = m.prompt.replace(/…$/, '。');
      if (create) {
        $('exampleTitle').textContent = m.example;
        $('exampleList').textContent =
          m.ideas.slice(0, 2).join(' · ') + ' 等 ' + m.ideas.length + ' 个分支';
      }
    }
    for (const b of buttons) b.onclick = () => pick(b.dataset.profile);
    pick(create ? 'general' : modeOf(doc));
    if (create) $('newtitle').focus();
  }
  function chosenMode() {
    return $('sheet').querySelector('[data-profile][aria-pressed="true"]').dataset.profile;
  }
  function promptPanel() {
    const node = items.get(selected);
    if (node.frozen) throw Error('请先重启此方向');
    const path = [];
    for (let n = node; n && n.id !== R; n = items.get(n.parent)) path.unshift(n.label);
    const recent = edits.done.filter((e) => owner(e) === selected && e.answer).slice(-3);
    const question =
      $('input').value.trim() ||
      pendingQuestion(selected) ||
      '请围绕当前话题提出几个可以独立继续聊的方向。';
    const body = [
      '主题 · ' + doc.title,
      '对话方式 · ' + profile().label + '。' + profile().guidance,
      doc.background && '共同背景 · ' + doc.background,
      path.length ? '当前分支 · ' + path.join(' → ') : '',
      node.reason && '分支说明 · ' + node.reason,
      node.kids.length ? '已聊过的方向 · ' + node.kids.map(title).join('、') : '',
      ...recent.map((e) =>
        e.retrospective
          ? '整理笔记 · ' + e.answer.slice(0, 1600)
          : '此前提问 · ' + e.question + '\n回答 · ' + e.answer.slice(0, 1600),
      ),
      '这次想聊 · ' + question,
      '如果有多个新的方向，请把每个方向写成单独一行的编号列表，短标题后接冒号和简短说明。如果只是解释或补充，直接回答即可。',
    ]
      .filter(Boolean)
      .join('\n\n');
    sheet(
      '复制分支提问',
      '<p class="muted">先检查或编辑下方内容。复制后可粘贴到任意 AI，再用「导入回答」接回当前分支。</p><textarea id="carry" rows="12" aria-label="提问预览">' +
        esc(body) +
        '</textarea>',
      act('hide', '取消') + act('copy', '复制到剪贴板', 'primary'),
    );
  }
  function listDocuments() {
    const entries = new Set([seedKey]);
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (validKey(k)) entries.add(k);
    }
    const rows = [];
    for (const k of entries) {
      try {
        const d = storedMap(k);
        const m = modes[modeOf(d)];
        rows.push({
          k,
          title: d.title,
          description: m.label + ' · ' + timeline(d).done.length + ' 次记录',
          modified: d.events.at(-1)?.recorded || '',
        });
      } catch {
        /* Preserve unreadable storage entries. */
      }
    }
    rows.sort(
      (a, b) => Number(b.k === key) - Number(a.k === key) || b.modified.localeCompare(a.modified),
    );
    sheet(
      '我的导图',
      '<p class="muted">仅保存在这个浏览器中。跨设备前请导出 JSON 备份。</p>' +
        rows
          .map(
            (r, i) =>
              `<button class="item" data-map-index="${i}">${icon('layers')}<span class="grow">${esc(r.title)}<small>${esc(r.description)}</small></span>${r.k === key ? '<small>当前</small>' : icon('right')}</button>`,
          )
          .join(''),
      act('import', '导入备份') + act('new', '新建导图', 'primary'),
    );
    for (const b of $('sheet').querySelectorAll('[data-map-index]')) {
      b.onclick = () => {
        const k = rows[Number(b.dataset.mapIndex)].k;
        try {
          if (k === key) hide();
          else changeDoc(storedMap(k), k);
        } catch (e) {
          fail(e);
        }
      };
    }
  }
  async function createDocument(example) {
    if (busy || writing) throw Error('请等待当前回答保存，再新建导图。');
    const mode = chosenMode(),
      m = modes[mode];
    const title = (example ? m.example : $('newtitle').value).trim();
    const background = (example ? m.background : $('background').value).trim();
    if (!title) throw Error('请先写下想聊的话题');
    if (live) {
      writing = true;
      try {
        const res = await post({ action: 'new', title, mode, background, example, base: 0 });
        location.assign(res.url);
      } finally {
        writing = false;
      }
      return;
    }
    const events = [];
    if (example)
      events.push({
        stage: '示例',
        summary: m.example,
        recorded: new Date().toISOString(),
        anchor: R,
        changes: m.ideas.map((label, i) => ({
          id: 'idea-' + i,
          label,
          parent: R,
          group: '探索方向',
          source: '讨论记录',
          reason: '「' + m.example + '」的备选方向。',
          state: mode === 'research' ? '待探究' : '待探索',
          next: mode === 'research' ? '核查「' + label + '」的依据与可行性。' : '',
        })),
      });
    changeDoc({ schema: 1, title, mode, background, events });
  }
  function changeDoc(d, existingKey) {
    if (live) throw Error('本地服务请使用独立的新图');
    const last = doc;
    const nextKey =
      existingKey || localPrefix + Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
    try {
      index(d);
      if (!existingKey) localStorage.setItem(nextKey, JSON.stringify(d));
      localStorage.setItem(activeKey, nextKey);
      key = nextKey;
    } catch (e) {
      index(last);
      throw e;
    }
    voice.stop();
    offsets.clear();
    closed.clear();
    drafts.clear();
    $('input').value = '';
    selected = R;
    jump(R);
    toast(existingKey ? '已切换导图' : '已打开新导图');
  }
  async function action(a) {
    $('popup').hidden = true;
    const id = selected;
    switch (a) {
      case 'undo':
      case 'redo':
        await historyStep(a);
        break;
      case 'remove':
        removePanel();
        break;
      case 'confirm-remove':
        await submit({
          action: 'remove',
          anchor: id,
          keepChildren: !!$('sheet').querySelector('[name=scope][value=single]:checked'),
        });
        break;
      case 'outline':
        exportData(true);
        break;
      case 'hide':
        hide();
        break;
      case 'details':
        details();
        break;
      case 'up':
        jump(items.get(focus).parent || R);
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
      case 'home':
        jump(R);
        break;
      case 'history':
        history();
        break;
      case 'fit':
        fit();
        break;
      case 'stop':
        stopPanel();
        break;
      case 'attach':
        attachPanel();
        break;
      case 'saveFiles': {
        const current = $('fileList');
        const outputs = await readFiles();
        if (selected !== id || $('sheet').hidden || current !== $('fileList')) return;
        await submit({ action: 'attach', anchor: id, artifacts: outputs });
        break;
      }
      case 'ask':
        quickAsk(id);
        break;
      case 'add':
        addPanel();
        break;
      case 'confirm-bound':
        sessionStorage.setItem('tm-bound', '1');
        $('sheet').hidden = true;
        document.body.classList.remove('inspect');
        await ask();
        break;
      case 'capture-off':
      case 'capture-next':
      case 'capture-smart':
      case 'cancel-queue':
      case 'detach-queue': {
        const name = a.split('-')[0];
        if (
          name === 'detach' &&
          !window.confirm('停止跟踪本次追问？已发送的问题仍可能在当前对话中执行。')
        )
          break;
        channel = await post({
          action: name,
          base: doc.events.length,
          request: channel.pending,
          target: a === 'capture-next' ? selected : a === 'capture-off' ? 'off' : 'smart',
        });
        channelUI();
        hide();
        toast(
          name === 'capture'
            ? '已更新聊天收录设置'
            : name === 'cancel'
              ? '排队消息已撤回'
              : '已解除等待',
        );
        break;
      }
      case 'confirm':
        sessionStorage.setItem('tm-send', '1');
        $('sheet').hidden = true;
        document.body.classList.remove('inspect');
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
        if (!label || !reason) throw Error('请填写分支名称和说明。');
        if (['优先核查', '待探究'].includes(state) && !next)
          throw Error('请为这个研究方向填写下一步。');
        await submit({ action: 'edit', anchor: id, label, state, reason, next });
        break;
      }
      case 'paste':
        if (items.get(id).frozen) throw Error('请先重新启动');
        addPanel(true);
        break;
      case 'parse':
        $('branches').value = suggestions($('reply').value)
          .map((b) => b.label)
          .join('\n');
        $('branches').oninput();
        if (!$('branches').value)
          $('preview').textContent = '没有发现独立列表。可以只保存问答，或手动补上方向。';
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
        const parsed = new Map((answer ? suggestions(answer) : []).map((b) => [b.label, b]));
        const itemsToSave = branches.map((label) => parsed.get(label) || { label });
        const recovered =
          undoReply?.anchor === id && undoReply.question === question && undoReply.answer === answer
            ? undoReply
            : null;
        const single =
          recovered?.action === 'followup' ||
          (answer && $('dock').classList.contains('asking') && !pendingQuestion(id));
        await submit({
          action: single ? 'followup' : 'expand',
          anchor: id,
          branches: itemsToSave,
          question,
          answer,
          artifacts: recovered?.artifacts,
          title: recovered?.title,
        });
        break;
      }
      case 'new':
        setup(true);
        break;
      case 'library':
        if (!live) listDocuments();
        break;
      case 'configure':
        setup(false);
        break;
      case 'configure-save': {
        const mode = chosenMode(),
          background = $('background').value.trim();
        if (mode === modeOf(doc) && background === (doc.background || '')) {
          hide();
          break;
        }
        await submit({ action: 'configure', anchor: R, mode, background });
        break;
      }
      case 'create':
      case 'example':
        await createDocument(a === 'example');
        break;
      case 'prompt':
        promptPanel();
        break;
      case 'copy': {
        const el = $('carry');
        el.focus();
        el.select();
        try {
          await navigator.clipboard.writeText(el.value);
        } catch {
          throw Error('浏览器未允许自动复制。内容已选中，请按 Ctrl+C 或 ⌘C 复制。');
        }
        hide();
        toast('已复制，可以粘贴到其他 AI');
        break;
      }
      case 'import':
        sheet(
          '导入导图',
          '<p>备份会作为一张新图打开，原有导图继续保留。</p>',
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
        focusOn(focus);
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
      if (f.size > 32000000) throw Error('请选择小于 32 MB 的导图');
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
  $('add').onclick = () => quickAsk(selected);
  if (!live) $('provider').onclick = () => addPanel(true);
  if (connected) $('provider').onclick = channelPanel;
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
    if (e.isComposing || e.defaultPrevented) return;
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if ($('fileViewer').open) $('fileViewer').close();
      if (!$('sheet').hidden && $('query')) {
        $('query').focus();
        $('query').select();
      } else if ($('sheet').hidden || !$('sheet').querySelector('input,textarea,select')) search();
      else toast('请先完成当前编辑');
      return;
    }
    if ($('fileViewer').open) return;
    if (e.key === 'Escape') {
      if (voice.active()) return $('voiceCancel').click();
      hide();
      return;
    }
    if (e.target.matches('input,textarea,select') || e.target.isContentEditable) return;
    const key = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (key === 'z' || key === 'y')) {
      e.preventDefault();
      if (!e.repeat) action(key === 'y' || e.shiftKey ? 'redo' : 'undo').catch(fail);
      return;
    }
    if (
      e.key === 'Delete' &&
      !e.repeat &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      ($('sheet').hidden || $('sheet').querySelector('[data-act="remove"]'))
    ) {
      const id = e.target.closest('.node')?.dataset.id ?? selected;
      if (!items.has(id) || !removable(items.get(id))) return;
      e.preventDefault();
      select(id);
      removePanel();
      return;
    }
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
    if (e.button !== 0 || e.target.closest('.quick,.fold')) return;
    resetComposer();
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
  // Opening the inspector also changes the usable canvas width on desktop.
  let extent = stage.clientWidth + 'x' + stage.clientHeight;
  new ResizeObserver(() => {
    const next = stage.clientWidth + 'x' + stage.clientHeight;
    if (next !== extent) {
      extent = next;
      draw();
    }
  }).observe(stage);
  new ResizeObserver(() => room()).observe($('dock'));
  status();
  draw();
  const [, target, file] =
    location.hash.match(/^#node=(@|[a-z][a-z0-9-]{0,59})(?:&preview=(\d{1,4}))?$/) || [];
  const start = location.hash.match(/^#focus=(@|[a-z][a-z0-9-]{0,59})$/)?.[1];
  if (start && items.has(start)) jump(start);
  if (target && items.has(target)) {
    locate(target);
    if ($('sheet').hidden) details();
    if (file) $('sheet').querySelector(`[data-preview="${file}"]`)?.click();
  }
  if (live) {
    poll();
    setInterval(poll, 1700);
  }
})();
