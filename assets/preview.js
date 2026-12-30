'use strict';

// Read only the selected embedded copy. No document converters, CDNs or workspace access.
function createFileViewer($, webURL) {
  const dialog = $('fileViewer'),
    body = $('fileContent'),
    tools = $('workTabs');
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
    body.onscroll = null;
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
  async function open(item, position = {}) {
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
        view.src = resource + (pdf && position.page ? '#page=' + Number(position.page) : '');
        body.replaceChildren(view);
        return;
      }
      const { sheets, reader } = await parse(kind, data);
      if (!active()) return;
      if (sheets) return spreadsheet(sheets, active, position);
      if (!reader.textContent.trim()) return notice('没有可预览的正文');
      body.replaceChildren(reader);
      if (position.block != null) {
        const hit = blocks(reader)[position.block]?.element;
        if (hit) reveal(hit, active);
      } else if (position.line != null) {
        const pre = reader.querySelector('pre');
        const lines = pre.textContent.split('\n');
        const mark = el('mark', lines[position.line]);
        pre.replaceChildren(
          lines.slice(0, position.line).join('\n') + (position.line ? '\n' : ''),
          mark,
          '\n' + lines.slice(position.line + 1).join('\n'),
        );
        reveal(mark, active);
      }
    } catch {
      failure();
    }
  }
  function reveal(hit, active) {
    hit.classList.add('fileHit');
    requestAnimationFrame(() => {
      if (active() && hit.isConnected) hit.scrollIntoView({ block: 'center', inline: 'nearest' });
    });
  }
  async function parse(kind, data) {
    if (kind === 'xlsx') return { sheets: await workbook(officeArchive(data)) };
    if (kind === 'docx' || kind === 'pptx')
      return { reader: await officeText(officeArchive(data), kind) };
    const text = decode(data).replace(/\r\n?/g, '\n');
    if (kind === 'csv' || kind === 'tsv')
      return {
        sheets: [
          { name: kind.toUpperCase(), read: () => delimited(text, kind === 'csv' ? ',' : '\t') },
        ],
      };
    const reader = el('article', null, 'fileReader');
    if (kind === 'md') markdown(reader, text);
    else if (kind === 'html') htmlReport(reader, text);
    else reader.append(el('pre', text));
    return { reader };
  }
  // Group inline text by its actual source paragraph or row. Links are indexed, never fetched.
  function blocks(root) {
    const parts = new Map(),
      walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const t = walker.currentNode,
        parent = t.parentElement;
      if (!t.data.trim()) continue;
      const element =
        parent.closest('tr') ||
        parent.closest('h1,h2,h3,h4,h5,h6,p,li,dt,dd,pre,blockquote,div,section') ||
        parent;
      if (!parts.has(element)) parts.set(element, []);
      const values = parts.get(element);
      values.push(t.data);
      const href = parent.closest('a')?.href;
      if (href && href !== t.data) values.push(href);
    }
    return Array.from(parts, ([element, text]) => ({ element, text: text.join(' ') }));
  }
  async function extract(item, add, active) {
    const kind = ext(item);
    if (!supports(item) || /^(png|jpe?g|webp|gif|pdf)$/.test(kind)) return false;
    const { sheets, reader } = await parse(kind, bytes(item));
    let complete = true;
    if (sheets) {
      for (const [sheet, s] of sheets.entries()) {
        if (!active()) return false;
        if (sheets.length > 1) add(s.name, { sheet }, s.name);
        try {
          const { rows, truncated } = await s.read();
          if (truncated) complete = false;
          for (const row of rows) {
            const text = row.cells.map((c) => c.value).join('  ');
            const hrefs = row.cells.map((c) => c.href).filter(Boolean);
            add(
              [text, ...hrefs].join(' '),
              { sheet, row: row.number },
              s.name + ' · 第 ' + row.number + ' 行',
            );
          }
        } catch {
          complete = false;
        }
      }
    } else if (reader.firstElementChild?.tagName === 'PRE' && !/^(md|html)$/.test(kind)) {
      const lines = reader.textContent.split('\n');
      for (let line = 0; line < Math.min(60000, lines.length); line++)
        add(lines[line], { line }, '第 ' + (line + 1) + ' 行');
      complete = lines.length <= 60000;
    } else {
      blocks(reader).forEach(({ text }, block) => add(text, { block }, ''));
    }
    return complete;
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

  function sheetStyles(xml) {
    if (!xml) return [];
    function color(node) {
      const value = attr(node, 'rgb');
      return /^(?:[0-9a-f]{2})?[0-9a-f]{6}$/i.test(value) ? '#' + value.slice(-6) : '';
    }
    const fonts = tags(first(xml, 'fonts'), 'font'),
      fills = tags(first(xml, 'fills'), 'fill');
    const formats = new Map(
      tags(xml, 'numFmt').map((n) => [attr(n, 'numFmtId'), attr(n, 'formatCode')]),
    );
    return tags(first(xml, 'cellXfs'), 'xf').map((xf) => {
      const font = fonts[Number(attr(xf, 'fontId'))],
        fill = fills[Number(attr(xf, 'fillId'))];
      const align = first(xf, 'alignment');
      const size = Number(attr(first(font, 'sz'), 'val'));
      const id = attr(xf, 'numFmtId'),
        code = formats.get(id) || '';
      return {
        date: (Number(id) >= 14 && Number(id) <= 17) || /y{2,4}[^a-z]*m/i.test(code),
        percent: id === '9' || id === '10' || /^[0.]+%$/.test(code),
        css: {
          color: color(first(font, 'color')),
          backgroundColor: color(first(fill, 'fgColor')),
          fontSize: size ? Math.min(24, Math.max(9, size)) + 'pt' : '',
          fontWeight: first(font, 'b') ? 'bold' : '',
          fontStyle: first(font, 'i') ? 'italic' : '',
          textAlign:
            { left: 'left', center: 'center', right: 'right' }[attr(align, 'horizontal')] || '',
          verticalAlign:
            { center: 'middle', top: 'top', bottom: 'bottom' }[attr(align, 'vertical')] || '',
        },
      };
    });
  }
  function formatNumber(text, style, date1904) {
    if (!style || !text || !Number.isFinite(Number(text))) return text;
    if (style.percent) return +(Number(text) * 100).toFixed(8) + '%';
    if (!style.date || +text < 0 || +text > 2900000) return text;
    const serial = Math.floor(Number(text));
    if (!date1904 && serial === 60) return '1900-02-29';
    const epoch = date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, serial < 60 ? 31 : 30);
    return new Date(epoch + serial * 86400000).toISOString().slice(0, 10);
  }
  // Formulas are never evaluated. Read cached results and literal hyperlink labels only.
  async function workbook({ xml }) {
    const book = await xml('xl/workbook.xml');
    const paths = rels(await xml('xl/_rels/workbook.xml.rels'));
    const styles = sheetStyles(await xml('xl/styles.xml', true));
    const date1904 = /^(1|true)$/.test(attr(first(book, 'workbookPr'), 'date1904'));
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
          const widths = [];
          for (const col of tags(doc, 'col')) {
            const w = Number(attr(col, 'width'));
            if (!w) continue;
            for (
              let i = Math.max(1, Number(attr(col, 'min')));
              i <= Math.min(256, Number(attr(col, 'max')));
              i++
            )
              widths[i - 1] = Math.max(48, Math.min(560, 7 * w + 5));
          }
          const freeze = attr(first(doc, 'pane'), 'ySplit') === '1';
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
              const style = styles[Number(attr(cell, 's') || 0)];
              if (!type || type === 'n') value = formatNumber(value, style, date1904);
              if ((characters += value.length) > 8000000) throw Error();
              cells[index] = {
                value,
                style,
                href: m ? m[1].replaceAll('""', '"') : hyperlinks.get(ref),
              };
            }
            if (cells.length)
              rows.push({
                number: attr(row, 'r') || rows.length + 1,
                height: Math.min(450, Number(attr(row, 'ht'))) || 0,
                cells,
              });
          }
          return { rows, truncated, widths, freeze };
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

  function spreadsheet(sheets, active, position) {
    const initial = sheets[position.sheet] ? position.sheet : 0;
    let version = 0;
    const tabs = sheets.map(({ name }, i) => {
      const tab = el('button', name);
      tab.onclick = () => choose(i);
      tools.append(tab);
      return tab;
    });
    tools.hidden = sheets.length < 2;
    async function choose(index, target) {
      const request = ++version;
      tabs.forEach((b, i) => b.setAttribute('aria-pressed', String(i === index)));
      if (tabs.length > 1) tabs[index].scrollIntoView({ block: 'nearest', inline: 'nearest' });
      notice('正在读取工作表…');
      try {
        const result = await sheets[index].read();
        if (!active() || request !== version) return;
        if (!result.rows.length) return notice('这张工作表没有数据');
        drawSheet(result, target, () => active() && request === version);
      } catch {
        if (active() && request === version) notice('这张工作表无法预览，可下载原件查看。');
      }
    }
    choose(initial, position.row);
  }
  function drawSheet({ rows, truncated, widths = [], freeze = false }, target, active) {
    const cols = rows.reduce((n, row) => Math.max(n, row.cells.length), 0);
    const page = el('div', null, 'workPage'),
      table = el('table', null, 'workSheet');
    const sizes = Array.from({ length: cols }, (_, i) => widths[i] || 158);
    const width = sizes.reduce((a, b) => a + b, 0);
    // Keep the file's column proportions without shrinking text to fit a narrow panel.
    const scale = Math.min(1, Math.max(0.83, (body.clientWidth - 46) / width));
    const group = el('colgroup');
    for (const w of [40, ...sizes.map((w) => w * scale)]) {
      const col = el('col');
      col.style.width = w + 'px';
      group.append(col);
    }
    table.style.width = Math.ceil(40 + width * scale) + 'px';
    table.append(group);
    const letters = el('tr', null, 'columnNames');
    letters.append(el('th', ''));
    for (let i = 0; i < cols; i++) {
      let name = '';
      for (let j = i + 1; j > 0; j = Math.floor((j - 1) / 26))
        name = String.fromCharCode(65 + ((j - 1) % 26)) + name;
      letters.append(el('th', name));
    }
    table.createTHead().append(letters);
    const tbody = table.createTBody();
    page.append(table);
    body.replaceChildren(page);
    body.scrollTo(0, 0);
    let cursor = 0;
    const hit = target != null ? rows.findIndex((row) => row.number === target) : -1;
    const step = Math.max(16, Math.min(150, Math.floor(3500 / cols)));
    function append(count) {
      const fragment = document.createDocumentFragment();
      const end = Math.min(rows.length, cursor + count);
      for (; cursor < end; cursor++) {
        const row = rows[cursor],
          tr = el('tr');
        if (!cursor && freeze) tr.className = 'frozenRow';
        if (row.height) tr.style.height = row.height + 'pt';
        const th = el('th', row.number);
        th.scope = 'row';
        tr.append(th);
        for (let i = 0; i < cols; i++) {
          const c = row.cells[i],
            cell = el('td');
          if (c) {
            if (c.style) Object.assign(cell.style, c.style.css);
            cell.append(link(c.value, c.href || c.value));
          }
          tr.append(cell);
        }
        fragment.append(tr);
        if (cursor === hit) reveal(tr, active);
      }
      tbody.append(fragment);
    }
    append(Math.max(step, hit + 1));
    if (truncated) page.append(el('p', '仅预览部分行列，完整内容请下载原件。', 'fileNotice'));
    body.onscroll = () => {
      if (
        active() &&
        cursor < rows.length &&
        body.scrollHeight - body.scrollTop < body.clientHeight + 640
      )
        append(step);
    };
    if (hit >= 0) body.scrollLeft = 0;
  }
  return { supports, open, size, download, extract };
}
