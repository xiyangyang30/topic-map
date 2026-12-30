'use strict';

// Local search only. Aliases are alternatives for retrieval, never rewrites of the source.
function createMapSearch({ viewer, post, live, webURL, collectOutputs, owner, historyFor }) {
  const fold = (s) =>
    s
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]/gu, '');
  const common = [
    '妈妈 母亲 母方 老妈 母体 maternal mother mothers mom mum',
    '爸爸 父亲 父方 老爸 father paternal dad',
    '家长 父母 双亲 parents parental',
    '孩子 子女 子代 儿女 后代 offspring children',
    '婴儿 宝宝 婴幼儿 婴孩 婴孩儿 infant infancy baby',
    '成年 成人 adulthood adult',
    '小时候 儿时 童年 儿童期 childhood',
    '孕期 怀孕期间 妊娠期 妊娠期间 怀孕 pregnancy prenatal',
    '围产期 围生期 围出生期 出生前后 perinatal',
    '抽烟 吸烟 吸菸 抽菸 吸煙 抽煙 抽香烟 smoking smoke smoker smokers',
    '被动吸烟 二手烟 二手菸 环境烟草烟雾 secondhandsmoke passivesmoking',
    '饮酒 喝酒 饮用酒精 drinking alcohol',
    '喂母乳 母乳喂养 母乳哺育 哺乳 母乳 breastfeeding breastfed',
    '血压高 高血压 hypertension hypertensive',
    '糖尿病 diabetes',
    '肥胖 肥胖症 obesity',
    '心血管 cardiovascular',
    '脑卒中 中风 卒中 stroke',
    '恶性肿瘤 癌症 癌病 cancer malignancy',
    '肿瘤 肿瘤性疾病 neoplasm tumor tumour',
    '睡觉 睡眠 sleep',
    '睡不着 失眠 insomnia',
    '睡眠呼吸暂停 睡眠呼吸中止 sleepapnea sleepapnoea',
    '眼病 眼部疾病 眼科疾病',
    '心脏 心脏病学 cardiac heart',
    '肾脏 renal kidney',
    '疾病 病症 疾患 disease illness',
    '健康 health',
    '性别 sex gender',
    '高血糖 血糖高 hyperglycemia',
    '抑郁 抑郁症 depression',
    '食道 食管 esophagus oesophagus',
    '出生体重 出生时体重 birthweight',
    'ukb ukbiobank 英国生物银行 英国生物样本库',
    '全基因组关联研究 gwas',
    '体质指数 身体质量指数 bmi',
    '文献 论文 文章 研究论文 paper article publication',
    '期刊 杂志 journal',
    '综述 文献综述 review',
    '检索 搜索 查找 查新 查询 search',
    '引用 引文 参考文献 citation references',
    '研究 科研 research study',
    '课题 选题 研究方向 研究主题 topic',
    '队列 cohort',
    '横断面 横截面 crosssectional',
    '随访 追踪 followup',
    '关联 相关性 联系 association',
    '交互作用 交互效应 交互 interaction',
    '影响 效应 effect impact',
    '结局 结果 终点 outcome endpoint',
    '暴露 exposure',
    '机制 机理 原理 mechanism',
    '风险 危险性 risk',
    '数据资料 数据 data',
    '分析 解析 analysis',
    '统计方法 分析方法 统计学方法',
    '样本量 样本数 样本大小 样本规模 samplesize',
    '数据库 资料库 database',
    '摘要 简介 abstract',
    '结论 总结 小结 归纳 conclusion summary',
    '方案 计划 规划 策划 plan',
    '策略 战略 strategy',
    '目标 目的 goal objective',
    '建议 推荐 提议 suggestion recommendation',
    '好处 优点 优势 利益 benefit',
    '坏处 缺点 劣势 弊端 drawback',
    '问题 难题 疑问 question issue',
    '想法 思路 点子 创意 灵感 idea',
    '挑选 筛选 选择 选取',
    '备选 候选 替代方案 alternative',
    '结束 终止 停止 中止 放弃',
    '暂缓 搁置 推迟 延期',
    '理由 原因 缘由 reason cause',
    '开始 启动 开启 start',
    '完成 已完成 done',
    '下一步 后续 待办 任务 todo',
    '时间安排 日程 排期 时间表 schedule',
    '截止日期 截止时间 最后期限 deadline',
    '成本 费用 预算 花费 开销 支出 经费 价钱 价格 多少钱 budget cost price expenses',
    '收入 收益 营收 revenue income',
    '购买 买入 采购 purchase buy',
    '用户 使用者 user',
    '需求 要求 诉求 requirement',
    '产品 商品 product',
    '设计 design',
    '开发 编程 写代码 coding',
    '错误 报错 故障 缺陷 bug error',
    '修复 修正 修补 fix',
    '优化 改善 改进 提升',
    '界面 页面 ui interface',
    '使用体验 用户体验 ux',
    '配色 颜色 色彩 color colour',
    '文档 文件 附件 产物 file document attachment',
    '工作簿 电子表格 excel xlsx',
    '表格 数据表 表单 spreadsheet',
    '幻灯片 演示文稿 ppt powerpoint pptx',
    'word docx',
    'markdown md',
    'python py',
    '网址 链接 网页 url link',
    '照片 图片 相片 图像 image photo',
    '视频 影片 video',
    '音乐 乐曲 music',
    '播客 podcast',
    '录音 录制 收音 recording',
    '试录 试播 试听',
    '声音 声响 audio sound',
    '片头 开场 开头 开场白 引子 opening',
    '故事 情节 剧情 story',
    '朋友 好友 伙伴 friend',
    '菜市场 菜场 农贸市场 集市',
    '早上 清晨 早晨 晨间 morning',
    '夜晚 晚上 夜间 night',
    '旅行 旅游 出游 出行 旅程 trip travel',
    '路线 线路 路径 route',
    '住宿 酒店 宾馆 hotel',
    '餐厅 饭店 餐馆 restaurant',
    '吃饭 用餐 就餐',
    '锻炼 运动 体育活动 身体活动 exercise',
    '工作 职业 job career',
    '学习 研习 自学 learning',
    '考试 测验 考核 exam',
    '学校 校园 school',
    '老师 教师 教员 teacher',
    '课程 学科 course',
    '人工智能 ai 人工智慧',
    '机器学习 ml machinelearning',
    '大语言模型 大模型 llm',
  ];
  let dictionary, phrases;
  function configure(background = '') {
    dictionary = new Map();
    const add = (words) => {
      const terms = words.map(fold).filter(Boolean);
      if (terms.length < 2) return;
      const alternatives = [...new Set(terms.flatMap((s) => dictionary.get(s) || [s]))];
      for (const term of alternatives) dictionary.set(term, alternatives);
    };
    for (const group of common) add(group.split(' '));
    // Optional map-specific vocabulary belongs to its existing background, not global preferences.
    for (const line of background.split('\n')) {
      const group = /^\s*(?:近义词|同义词|别名|aliases)\s*[:：](.*)$/i.exec(line);
      if (group) add(group[1].split(/[=＝、,，|]/));
    }
    // Only normalized letters and digits reach the pattern. Prefer the longest phrase.
    phrases = new RegExp(
      [...dictionary.keys()]
        .filter((s) => /\p{Script=Han}/u.test(s) && s.length > 1)
        .sort((a, b) => b.length - a.length)
        .join('|'),
      'gu',
    );
  }
  function tokens(source) {
    const raw = source
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[a-z0-9]*\d[a-z0-9]*(?:[._/-][a-z0-9]+)+/gi, fold);
    const full = fold(raw),
      keywords = [];
    if (dictionary.has(full)) return { full, parts: [full] };
    for (const term of raw.replace(/(\p{Script=Han}+)/gu, ' $1 ').match(/[\p{L}\p{N}]+/gu) || []) {
      if (dictionary.has(term) || !/\p{Script=Han}/u.test(term)) {
        keywords.push(term);
        continue;
      }
      let start = 0;
      const other = (part) => {
        const word = part.replace(/^[的与和及]|[的与和及]$/g, '');
        if (word) keywords.push(word);
      };
      for (const hit of term.matchAll(phrases)) {
        other(term.slice(start, hit.index));
        keywords.push(hit[0]);
        start = hit.index + hit[0].length;
      }
      other(term.slice(start));
    }
    return { full, parts: [...new Set(keywords)] };
  }
  // At most one substitution, missing character, extra character or transposed pair.
  // Numbers, identifiers with digits, and short tokens must match exactly.
  function nearby(word, text) {
    const n = word.length;
    if (n > 28 || n < (/\p{Script=Han}/u.test(word) ? 3 : 5) || /\d/u.test(word)) return null;
    const mid = n >> 1;
    for (const [piece, offset] of [
      [word.slice(0, mid), 0],
      [word.slice(mid), mid],
    ]) {
      let pos = -1,
        attempts = 0;
      while ((pos = text.indexOf(piece, pos + 1)) >= 0 && attempts++ < 200) {
        for (const shift of [0, -1, 1]) {
          const at = pos - offset + shift;
          if (at < 0 || at + n - 1 > text.length) continue;
          let i = 0;
          while (i < n && word[i] === text[at + i]) i++;
          if (i === n) return { at, len: n };
          const rest = word.slice(i + 1);
          if (text.startsWith(rest, at + i + 1) && at + n <= text.length) return { at, len: n };
          if (text.startsWith(rest, at + i)) return { at, len: n - 1 };
          if (text.startsWith(word.slice(i), at + i + 1)) return { at, len: n + 1 };
          if (
            word[i + 1] === text[at + i] &&
            word[i] === text[at + i + 1] &&
            text.startsWith(word.slice(i + 2), at + i + 2)
          )
            return { at, len: n };
        }
      }
    }
    return null;
  }
  function match(q, text, fuzzy = false) {
    const exact = text.indexOf(q.full);
    if (exact !== -1)
      return {
        score: text === q.full ? 160 : exact === 0 ? 128 : 118,
        spans: [{ at: exact, len: q.full.length }],
      };
    if (!q.parts.length) return;
    if (fuzzy && q.parts.length > 1) {
      const joined = nearby(q.full, text);
      if (joined) return { score: 30, spans: [joined], typo: true };
    }
    const spans = [];
    let related = false,
      typo = false;
    for (const term of q.parts) {
      let at = text.indexOf(term),
        len = term.length;
      if (at === -1 && dictionary.has(term)) {
        for (const alt of dictionary.get(term)) {
          const pos = text.indexOf(alt);
          if (pos >= 0 && (at < 0 || pos < at)) {
            at = pos;
            len = alt.length;
            related = true;
          }
        }
      }
      if (at < 0) {
        if (!fuzzy || typo) return;
        const hit = nearby(term, text);
        if (!hit) return;
        typo = true;
        spans.push(hit);
      } else spans.push({ at, len });
    }
    spans.sort((a, b) => a.at - b.at);
    const spread = spans.at(-1).at + spans.at(-1).len - spans[0].at;
    return {
      score: (typo ? 12 : related ? 65 : 96) + Math.max(0, 15 - Math.floor(spread / 2)),
      spans,
      related,
      typo,
    };
  }

  function makeIndex(doc, items) {
    const records = [],
      jobs = [],
      originals = new Map();
    const add = (n, kind, title, text, more = {}) => {
      if (!text?.trim()) return;
      records.push({ n, kind, title, text, norm: fold(text), ...more });
    };
    for (const [ei, e] of doc.events.entries())
      (e.artifacts || []).forEach((file, ai) => originals.set(file, { ei, ai }));
    for (const n of items.values()) {
      const logs = historyFor(n.id);
      const fields = [
        n.label,
        n.reason,
        n.next,
        n.group,
        n.state,
        n.source,
        n.id === '@' ? doc.background : null,
        ...(n.via || []).map((id) => items.get(id)?.label),
      ];
      add(n, '节点', n.label, fields.filter(Boolean).join('\n'), { heading: fold(n.label) });
      const seen = new Set();
      for (const e of logs) {
        const own = owner(e) === n.id;
        const changed = e.changes.find((x) => x.id === n.id);
        const note = own
          ? [e.question, e.answer, e.summary, e.groupDecision?.reason]
          : [changed?.label, changed?.reason, changed?.next, changed?.source, changed?.state];
        const record = [...new Set(note.filter(Boolean))].join('\n');
        if (!record || seen.has(record)) continue;
        seen.add(record);
        add(
          n,
          '讨论',
          n.label,
          [record, e.stage, e.recorded?.slice(0, 10)].filter(Boolean).join(' '),
          { event: e },
        );
      }
      for (const file of collectOutputs(n, logs)) {
        if (file.url) {
          const url = webURL(file.url);
          if (url)
            add(n, '链接', file.name, file.name + ' ' + url, { url, heading: fold(file.name) });
          continue;
        }
        add(n, '附件', file.name, [file.name, file.path].filter(Boolean).join(' '), {
          file,
          heading: fold(file.name),
        });
        if (typeof file.data === 'string' && file.data)
          jobs.push({ file, n, ref: originals.get(file) });
      }
    }
    return { doc, records, jobs, unread: 0, done: false };
  }
  async function indexFiles(index, active, update) {
    const { doc, jobs, records } = index;
    for (const { file, n, ref } of jobs) {
      if (!active()) return;
      const add = (text, position, location) => {
        if (text?.trim())
          records.push({
            n,
            kind: '附件',
            file,
            title: file.name,
            text,
            norm: fold(text),
            location,
            position,
          });
      };
      try {
        if (live && ref && /\.pdf$/i.test(file.name)) {
          const result = await post({
            action: 'pdf-text',
            base: doc.events.length,
            anchor: n.id,
            ...ref,
          });
          result.pages.forEach((s, i) => add(s, { page: i + 1 }, '第 ' + (i + 1) + ' 页'));
          if (result.partial || !result.pages.some((s) => s.trim())) index.unread++;
        } else if (!(await viewer.extract(file, add, active))) index.unread++;
      } catch {
        index.unread++;
      }
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    index.done = true;
    if (active()) update();
  }
  function results(index, query, category, state) {
    const q = tokens(query),
      found = [];
    if (!q.full) return found;
    const eligible = (r) => (!state || state === r.n.state) && (!category || category === r.kind);
    function run(fuzzy) {
      for (const record of index.records) {
        if (!eligible(record)) continue;
        const hit = match(q, record.norm, fuzzy);
        if (!hit) continue;
        if (record.heading?.includes(q.full)) hit.score += record.heading === q.full ? 98 : 58;
        else if (record.heading && match(q, record.heading, fuzzy)) hit.score += 36;
        if (record.kind === '节点') hit.score += 14;
        if (record.kind === '链接') hit.score += 5;
        found.push({ ...hit, record });
      }
    }
    run(false);
    if (
      !found.length &&
      index.done &&
      q.parts.length <= 6 &&
      q.full.length >= 3 &&
      q.full.length <= 32
    )
      run(true);
    return found.sort((a, b) => b.score - a.score || a.record.text.length - b.record.text.length);
  }
  // Convert folded offsets back to the untouched source, including its punctuation and fullwidth forms.
  function excerpt(text, spans) {
    const out = document.createDocumentFragment(),
      ranges = [];
    let pos = 0,
      at = 0,
      first = 0;
    for (const char of text) {
      const next = pos + fold(char).length;
      if (next > pos) {
        while (first < spans.length && spans[first].at + spans[first].len <= pos) first++;
        if (first >= spans.length) break;
        const s = spans[first];
        if (next > s.at) {
          if (!ranges[first]) ranges[first] = [at, at];
          ranges[first][1] = at + char.length;
        }
      }
      pos = next;
      at += char.length;
    }
    const highlights = ranges.filter(Boolean);
    if (!highlights.length) {
      out.append(text.slice(0, 90));
      return out;
    }
    let cursor = Math.max(0, highlights[0][0] - 20);
    if (cursor) out.append('…');
    const show = highlights.slice(0, 5);
    for (const [begin, end] of show) {
      if (begin - cursor > 40) {
        out.append(text.slice(cursor, cursor + 12), ' … ');
        cursor = begin - 14;
      }
      out.append(text.slice(cursor, begin));
      const mark = document.createElement('mark');
      mark.textContent = text.slice(begin, end);
      out.append(mark);
      cursor = end;
    }
    out.append(text.slice(cursor, cursor + 50) + (text.length > cursor + 50 ? '…' : ''));
    return out;
  }
  let cache;
  function prepare(doc, items, render) {
    if (cache?.doc === doc) {
      cache.update = render;
      return cache;
    }
    configure(doc.background);
    const index = makeIndex(doc, items);
    cache = index;
    index.update = render;
    if (!index.jobs.length) index.done = true;
    else
      setTimeout(
        () =>
          indexFiles(
            index,
            () => index === cache,
            () => index.update(),
          ),
        0,
      );
    return index;
  }
  return {
    prepare,
    results,
    excerpt,
    invalidate: () => {
      cache = null;
    },
  };
}
