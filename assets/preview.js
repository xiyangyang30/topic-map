'use strict';

// Read only the selected embedded copy. No document converters, CDNs or workspace access.
function createFileViewer($, webURL) {
  const dialog = $('fileViewer'),
    body = $('fileContent'),
    tools = $('fileOptions');
  const ext = (item) => item.name.split('.').pop().toLowerCase();
  const size = (item) => Math.max(1, Math.round((item.data.length * 0.75) / 1024)) + ' KB';
  const supports = (item) =>
    typeof item.data === 'string' &&
    /^(?:xlsx|docx|pptx|csv|tsv|txt|md|py|r|json|ipynb|jpe?g|webp|png|gif|html|js|sql|tex|ya?ml|pdf)$/.test(
      ext(item),
    ) &&
    (ext(item) !== 'pdf' || navigator.pdfViewerEnabled);
  const bytes = (item) => Uint8Array.from(atob(item.data), (c) => c.charCodeAt(0));
  const el = (tag, text, style) => {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (style) node.className = style;
    return node;
  };
  function link(text, raw) {
    const href = webURL(raw);
    if (!href) return document.createTextNode(text);
    const a = el('a', text);
    a.href = href;
    a.title = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
  }
  function download(item) {
    const anchor = el('a');
    anchor.href = URL.createObjectURL(
      new Blob([bytes(item)], { type: 'application/octet-stream' }),
    );
    anchor.download = item.name;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(anchor.href), 30000);
  }
  let generation = 0,
    resource;
  function cleanup() {
    generation++;
    if (resource) URL.revokeObjectURL(resource);
    resource = null;
    body.replaceChildren();
    tools.replaceChildren();
    tools.hidden = true;
    $('fileSave').onclick = null;
  }
  dialog.onclose = () => {
    if (!dialog.open) cleanup();
  };
  $('fileClose').onclick = () => dialog.close();
  function notice(message) {
    const info = el('div', message, 'fileNotice');
    info.setAttribute('role', 'status');
    body.replaceChildren(info);
  }
  async function open(item) {
    if (!supports(item)) return;
    cleanup();
    const id = generation;
    const active = () => dialog.open && id === generation;
    const kind = ext(item);
    $('fileKind').textContent = kind.toUpperCase();
    $('fileTitle').textContent = $('fileTitle').title = item.name;
    const caption = (s) => {
      $('fileInfo').textContent = size(item) + ' · ' + s;
    };
    caption('本地预览');
    $('fileSave').onclick = () => download(item);
    notice('正在读取文件…');
    dialog.showModal();
    body.scrollTo(0, 0);
    const failure = () => {
      if (active())
        notice('无法预览此文件。它可能已加密、损坏、过大或浏览器不支持。可点击右上角下载原件。');
    };
    try {
      const data = bytes(item);
      if (!data.length) return notice('文件内容为空');
      if (/^(png|jpe?g|webp|gif|pdf)$/.test(kind)) {
        const pdf = kind === 'pdf';
        if (pdf && !new TextDecoder().decode(data.subarray(0, 5)).startsWith('%PDF-'))
          return failure();
        resource = URL.createObjectURL(
          new Blob([data], {
            type: pdf ? 'application/pdf' : 'image/' + (kind === 'jpg' ? 'jpeg' : kind),
          }),
        );
        const view = el(pdf ? 'iframe' : 'img');
        view.title = view.alt = item.name;
        view.onerror = failure;
        if (!pdf) view.onclick = () => view.classList.toggle('fullSize');
        caption(pdf ? '浏览器 PDF 阅读器' : '点击图片切换原始大小');
        view.src = resource;
        body.replaceChildren(view);
        return;
      }
      if (/^(xlsx|docx|pptx)$/.test(kind)) {
        const archive = officeArchive(data);
        if (kind === 'xlsx') {
          const sheets = await workbook(archive);
          if (active()) {
            caption('只读预览 · ' + sheets.length + ' 个工作表');
            spreadsheet(sheets, active);
          }
        } else {
          const doc = await officeText(archive, kind);
          if (active()) {
            caption('正文预览 · 已简化排版');
            body.replaceChildren(doc);
          }
        }
        return;
      }
      const text = decode(data).replace(/\r\n?/g, '\n');
      if (kind === 'csv' || kind === 'tsv') {
        spreadsheet(
          [{ name: kind.toUpperCase(), read: () => delimited(text, kind === 'csv' ? ',' : '\t') }],
          active,
        );
        return;
      }
      const reader = el('article', null, 'fileReader');
      if (kind === 'md') markdown(reader, text);
      else if (kind === 'html') {
        caption('阅读模式 · 仅显示正文和链接');
        htmlReport(reader, text);
      } else reader.append(el('pre', text));
      if (!reader.textContent.trim()) return notice('没有可预览的正文');
      body.replaceChildren(reader);
    } catch {
      failure();
    }
  }
  function decode(data) {
    if (data[0] === 255 && data[1] === 254) return new TextDecoder('utf-16le').decode(data);
    if (data[0] === 254 && data[1] === 255) return new TextDecoder('utf-16be').decode(data);
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(data);
    } catch {
      return new TextDecoder('gb18030').decode(data);
    }
  }

  // Rebuild a small reading vocabulary. Never insert original nodes, styles or media.
  function htmlReport(root, text) {
    const inert = document.createElement('template');
    inert.innerHTML = text;
    const allowed = new Set(
      'h1 h2 h3 h4 h5 h6 p blockquote ul ol li hr strong b em i small sup sub br code pre div dl dt dd section table thead tbody tfoot th tr td caption'.split(
        ' ',
      ),
    );
    const skip = new Set(
      'script style noscript template object iframe embed head title link svg math audio video form nav'.split(
        ' ',
      ),
    );
    let count = 0;
    function copy(source, target, depth) {
      if (depth > 80 || ++count > 60000) throw Error();
      if (source.nodeType === 3) return target.append(source.data);
      const tag = source.localName;
      if (!tag || skip.has(tag)) return;
      if (tag === 'a') return target.append(link(source.textContent, source.getAttribute('href')));
      const node = allowed.has(tag) ? el(tag === 'i' ? 'em' : tag) : target;
      if (tag === 'table') {
        const scroll = el('div', null, 'reportTable');
        scroll.append(node);
        target.append(scroll);
      } else if (node !== target) target.append(node);
      for (const child of source.childNodes) copy(child, node, depth + 1);
    }
    for (const child of inert.content.childNodes) copy(child, root, 0);
  }

  function markdown(root, text) {
    const lines = text.split('\n');
    if (lines.length > 30000 || (text.match(/\|/g)?.length || 0) > 80000) throw Error();
    const cells = (s) =>
      s
        .trim()
        .replace(/^\||\|$/g, '')
        .split(/(?<!\\)\|/)
        .map((c) => c.trim().replace(/\\\|/g, '|'));
    const fence = /^\s*(?:\x60{3,}|~{3,})/;
    function inline(node, s) {
      let last = 0;
      for (const m of s.matchAll(
        /\[([^\]\n]{1,512})\]\((https?:\/\/[^\s)]{1,4096})\)|\*\*([^*\n]{1,2048})\*\*|\x60([^\x60\n]+)\x60/g,
      )) {
        node.append(s.slice(last, m.index));
        node.append(m[1] ? link(m[1], m[2]) : m[3] ? el('strong', m[3]) : el('code', m[4]));
        last = m.index + m[0].length;
      }
      node.append(s.slice(last));
      return node;
    }
    for (let i = 0; i < lines.length; i++) {
      const s = lines[i];
      if (!s.trim()) continue;
      if (fence.test(s)) {
        const code = [];
        while (++i < lines.length && !fence.test(lines[i])) code.push(lines[i]);
        root.append(el('pre', code.join('\n')));
      } else if (
        s.includes('|') &&
        lines[i + 1]?.includes('|') &&
        cells(lines[i + 1]).every((v) => /^:?-{3,}:?$/.test(v))
      ) {
        const table = el('table'),
          scroll = el('div', null, 'reportTable');
        const row = (raw, tag) => {
          const tr = el('tr');
          for (const cell of cells(raw)) tr.append(inline(el(tag), cell));
          table.append(tr);
        };
        row(s, 'th');
        i++;
        while (lines[i + 1]?.includes('|')) row(lines[++i], 'td');
        scroll.append(table);
        root.append(scroll);
      } else {
        const h = s.match(/^(#{1,6})\s+(.*)/);
        if (h) root.append(inline(el('h' + h[1].length), h[2]));
        else if (/^>\s?/.test(s)) root.append(inline(el('blockquote'), s.replace(/^>\s?/, '')));
        else if (/^[-*_]{3,}$/.test(s)) root.append(el('hr'));
        else root.append(inline(el('p'), s.replace(/^\s*[-*+]\s+/, '• ')));
      }
    }
  }

  // Bounded, in-memory ZIP reader for individual OOXML parts. Never extract to disk.
  function officeArchive(data) {
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    const u16 = (i) => view.getUint16(i, true),
      u32 = (i) => view.getUint32(i, true);
    const index = new Map(),
      max = 12 * 1024 * 1024;
    let end = data.length - 22;
    while (end >= Math.max(0, data.length - 65557) && u32(end) !== 0x06054b50) end--;
    if (end < 0 || u32(end) !== 0x06054b50 || u16(end + 10) > 4096) throw Error();
    let pos = u32(end + 16);
    for (let i = 0; i < u16(end + 10); i++) {
      if (u32(pos) !== 0x02014b50) throw Error();
      const len = u16(pos + 28);
      const name = decode(data.subarray(pos + 46, pos + 46 + len));
      index.set(name, pos);
      pos += 46 + len + u16(pos + 30) + u16(pos + 32);
    }
    // Bound the total inflated content, even for many tiny compressed slides.
    let remaining = 32 * 1024 * 1024;
    const seen = new Set();
    async function xml(path, optional = false) {
      if (optional && !index.has(path)) return null;
      const p = index.get(path);
      if (p === undefined || u16(p + 8) & 1) throw Error();
      const offset = u32(p + 42),
        method = u16(p + 10),
        length = u32(p + 24);
      const start = offset + 30 + u16(offset + 26) + u16(offset + 28),
        stop = start + u32(p + 20);
      if (
        u32(offset) !== 0x04034b50 ||
        stop > data.length ||
        length > max ||
        ![0, 8].includes(method)
      )
        throw Error();
      if (!seen.has(path)) {
        remaining -= length;
        if (remaining < 0) throw Error();
        seen.add(path);
      }
      let raw = data.subarray(start, stop);
      if (method === 8) {
        const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        const reader = stream.getReader();
        raw = new Uint8Array(length);
        let at = 0;
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          if (at + value.length > length) {
            await reader.cancel();
            throw Error();
          }
          raw.set(value, at);
          at += value.length;
        }
        if (at !== length) throw Error();
      }
      if (raw.length !== length) throw Error();
      const s = decode(raw);
      if (/<!DOCTYPE|<!ENTITY/i.test(s)) throw Error();
      const doc = new DOMParser().parseFromString(s, 'application/xml');
      if (doc.querySelector('parsererror')) throw Error();
      return doc;
    }
    return { xml, index };
  }

  const tags = (node, name) => (node ? Array.from(node.getElementsByTagNameNS('*', name)) : []);
  const first = (node, name) => node?.getElementsByTagNameNS('*', name)[0];
  const attr = (node, name) => node?.getAttribute(name);
  const rich = (node) =>
    tags(node, 't')
      .map((t) => t.textContent)
      .join('');
  const relId = (node) =>
    attr(node, 'r:id') ||
    node.getAttributeNS(
      'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
      'id',
    );
  const rels = (doc) =>
    new Map(tags(doc, 'Relationship').map((r) => [attr(r, 'Id'), attr(r, 'Target')]));
  async function officeText(archive, kind) {
    const root = el('article', null, 'fileReader');
    if (kind === 'pptx') {
      const pages = [...archive.index.keys()]
        .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
        .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
      if (pages.length > 250) throw Error();
      let total = 0;
      for (const name of pages) {
        const doc = await archive.xml(name);
        if ((total += doc.documentElement.textContent.length) > 2000000) throw Error();
        const lines = tags(doc, 'p').map(rich).filter(Boolean);
        root.append(el('h2', lines.shift() || name), el('p', lines.join('\n')));
      }
    } else {
      const doc = await archive.xml('word/document.xml');
      const links = rels(await archive.xml('word/_rels/document.xml.rels', true));
      function paragraph(p) {
        const style = attr(first(p, 'pStyle'), 'w:val') || '';
        const h = /^(?:heading|标题)\s*([1-6])/i.exec(style);
        const node = el(h ? 'h' + h[1] : /^title$/i.test(style) ? 'h1' : 'p');
        for (const part of p.getElementsByTagNameNS('*', '*')) {
          if (part.localName === 't') {
            const a = part.closest('*|hyperlink');
            node.append(a ? link(part.textContent, links.get(relId(a))) : part.textContent);
          } else if (part.localName === 'tab') node.append('\t');
          else if (part.localName === 'br') node.append(el('br'));
        }
        return node;
      }
      for (const node of first(doc, 'body').children) {
        if (node.localName === 'p') root.append(paragraph(node));
        if (node.localName === 'tbl') {
          const wrap = el('div', null, 'reportTable'),
            table = el('table');
          for (const row of tags(node, 'tr')) {
            const tr = el('tr');
            for (const cell of tags(row, 'tc')) {
              const td = el('td');
              for (const p of tags(cell, 'p')) td.append(paragraph(p));
              tr.append(td);
            }
            table.append(tr);
          }
          wrap.append(table);
          root.append(wrap);
        }
      }
    }
    if (!root.textContent.trim()) throw Error();
    return root;
  }

  // Formulas are never evaluated. Read cached results and literal hyperlink labels only.
  async function workbook({ xml }) {
    const book = await xml('xl/workbook.xml');
    const paths = rels(await xml('xl/_rels/workbook.xml.rels'));
    const strings = tags(await xml('xl/sharedStrings.xml', true), 'si').map(rich);
    const sheets = tags(book, 'sheet').filter(
      (s) => !['hidden', 'veryHidden'].includes(attr(s, 'state')),
    );
    if (!sheets.length || sheets.length > 256) throw Error();
    return sheets.map((sheet) => {
      const target = paths.get(relId(sheet)) || '';
      const path = target.startsWith('/') ? target.slice(1) : 'xl/' + target.replace(/^\.\//, '');
      return {
        name: attr(sheet, 'name'),
        read: async () => {
          if (!/^xl\/worksheets\/[^/]+\.xml$/.test(path)) throw Error();
          const doc = await xml(path);
          const hyperlinks = new Map();
          if (first(doc, 'hyperlink')) {
            const refs = rels(await xml(path.replace(/\/([^/]+)$/, '/_rels/$1.rels'), true));
            for (const h of tags(doc, 'hyperlink'))
              hyperlinks.set(attr(h, 'ref'), refs.get(relId(h)));
          }
          const rows = [];
          let truncated = false,
            count = 0,
            characters = 0;
          for (const row of tags(first(doc, 'sheetData'), 'row')) {
            if (rows.length >= 10000 || count >= 80000) {
              truncated = true;
              break;
            }
            const cells = [];
            for (const cell of tags(row, 'c')) {
              const ref = attr(cell, 'r'),
                col = ref?.match(/^[A-Z]{1,3}/)?.[0];
              const index = col
                ? [...col].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1
                : cells.length;
              if (index >= 256) {
                truncated = true;
                break;
              }
              count++;
              const type = attr(cell, 't');
              let value = first(cell, 'v')?.textContent || '';
              if (type === 's') value = strings[Number(value)] || '';
              if (type === 'inlineStr') value = rich(cell);
              if (type === 'b') value = value === '1' ? 'TRUE' : 'FALSE';
              const formula = first(cell, 'f')?.textContent || '';
              const m = /^=?HYPERLINK\(\s*"((?:[^"]|"")*)"\s*[,;]\s*"((?:[^"]|"")*)"\s*\)$/i.exec(
                formula,
              );
              if (m) value = m[2].replaceAll('""', '"');
              else if (formula && !value) value = '=' + formula;
              if ((characters += value.length) > 8000000) throw Error();
              cells[index] = { value, href: m ? m[1].replaceAll('""', '"') : hyperlinks.get(ref) };
            }
            if (cells.length) rows.push({ number: attr(row, 'r') || rows.length + 1, cells });
          }
          return { rows, truncated };
        },
      };
    });
  }

  function delimited(text, separator) {
    const rows = [];
    let cells = [],
      value = '',
      quoted = false,
      truncated = false,
      count = 0;
    for (let i = 0; i <= text.length; i++) {
      const c = text[i];
      if (c === '"' && quoted && text[i + 1] === '"') {
        value += '"';
        i++;
      } else if (c === '"' && (quoted || !value)) quoted = !quoted;
      else if (i === text.length || (!quoted && (c === separator || c === '\n'))) {
        if (cells.length < 256) cells.push({ value });
        else truncated = true;
        value = '';
        count++;
        if (c !== separator) {
          if (i < text.length || !text.endsWith('\n'))
            rows.push({ number: rows.length + 1, cells });
          cells = [];
          if (rows.length >= 10000 || count >= 80000) {
            truncated ||= i < text.length - 1;
            break;
          }
        }
      } else value += c;
    }
    return { rows, truncated };
  }

  function spreadsheet(sheets, active) {
    const picker = el('select'),
      filter = el('input'),
      mode = el('div', null, 'viewSwitch');
    picker.setAttribute('aria-label', '工作表');
    sheets.forEach(({ name }, i) => picker.add(new Option(name, String(i))));
    picker.hidden = sheets.length === 1;
    filter.type = 'search';
    filter.placeholder = '搜索当前表';
    filter.setAttribute('aria-label', '搜索当前表');
    const grid = el('button', '表格'),
      list = el('button', '卡片');
    mode.append(grid, list);
    tools.append(picker, filter, mode);
    tools.hidden = false;
    let version = 0,
      rows = [],
      truncated = false,
      cards = false,
      manual = false;
    const tally = el('span', null, 'rowCount');
    tally.setAttribute('role', 'status');
    tools.append(tally);
    async function choose() {
      const current = ++version;
      filter.disabled = true;
      filter.value = '';
      grid.disabled = list.disabled = true;
      rows = [];
      tally.textContent = '';
      notice('正在读取表格…');
      try {
        const result = await sheets[Number(picker.value)].read();
        if (!active() || current !== version) return;
        ({ rows, truncated } = result);
        if (!rows.length) return notice('这张表中没有可显示的数据');
        if (!manual) cards = body.clientWidth < 760 && rows[0].cells.length >= 3 && rows.length > 1;
        filter.disabled = grid.disabled = false;
        list.disabled = rows.length < 2;
        draw();
      } catch {
        if (active() && current === version) notice('无法读取这张表，请切换工作表或下载原件。');
      }
    }
    function draw() {
      if (!rows.length) return;
      const asCards = cards && rows.length > 1;
      grid.setAttribute('aria-pressed', String(!asCards));
      list.setAttribute('aria-pressed', String(asCards));
      const head = rows[0],
        cols = rows.reduce((n, row) => Math.max(n, row.cells.length), 0);
      const query = filter.value.trim().toLowerCase();
      const data = rows
        .slice(1)
        .filter((row) => !query || row.cells.some((c) => c.value.toLowerCase().includes(query)));
      tally.textContent = (query ? data.length + ' / ' : '') + Math.max(0, rows.length - 1) + ' 条';
      const wrap = el('div', null, asCards ? 'rowList' : 'rowTable');
      if (truncated)
        wrap.append(el('p', '文件较大，仅显示部分行列。下载原件可查看完整内容。', 'fileNotice'));
      const table = el('table');
      function content(c) {
        return link(c?.value || '', c?.href || c?.value);
      }
      function line(row, header = false) {
        const tr = el('tr');
        tr.append(el('th', row.number));
        for (let i = 0; i < cols; i++) {
          const cell = el(header ? 'th' : 'td');
          cell.append(content(row.cells[i]));
          tr.append(cell);
        }
        table.append(tr);
      }
      if (!asCards) {
        line(head, true);
        wrap.append(table);
      }
      function card(row) {
        const block = el('article'),
          title = el('div', null, 'recordName'),
          fields = el('dl');
        const label = el('strong');
        label.append(content(row.cells[0]));
        title.append(el('span', row.number), label);
        for (let i = 1; i < row.cells.length; i++) {
          if (!row.cells[i]?.value) continue;
          const dd = el('dd');
          dd.append(content(row.cells[i]));
          fields.append(el('dt', head.cells[i]?.value || '第 ' + (i + 1) + ' 列'), dd);
        }
        block.append(title, fields);
        wrap.append(block);
      }
      const more = el('button', '显示更多', 'moreRows');
      const step = Math.min(60, Math.max(8, Math.floor(2000 / cols)));
      let cursor = 0;
      more.onclick = () => {
        more.remove();
        const end = Math.min(data.length, cursor + step);
        for (; cursor < end; cursor++) asCards ? card(data[cursor]) : line(data[cursor]);
        if (cursor < data.length) wrap.append(more);
      };
      more.onclick();
      if (query && !data.length) wrap.append(el('div', '当前表中没有匹配的内容', 'fileNotice'));
      body.replaceChildren(wrap);
      body.scrollTo(0, 0);
    }
    filter.oninput = draw;
    grid.onclick = list.onclick = (e) => {
      manual = true;
      cards = e.currentTarget === list;
      draw();
    };
    picker.onchange = choose;
    choose();
  }
  return { supports, open, size, download };
}
