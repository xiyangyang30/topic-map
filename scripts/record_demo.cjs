// Capture the public sandbox only. No local map, login, network or model is involved.
// Dev dependencies: Playwright (Chromium) and sharp >= 0.35.
const { chromium } = require('playwright');
const sharp = require('sharp');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const fs = require('node:fs');
const docs = path.resolve(__dirname, '../docs');
const width = 1120,
  height = 748;
const chapters = [
  '展开或收起分支',
  '点气泡追问，自动生成标题',
  '三个地点，拆成三个分支',
  '查看详情，撤销误删',
  '搜「农贸市场」，也能找到「菜场」',
  '预览附件，定位到匹配行',
  '回到全图，查看讨论脉络',
];

async function record(page) {
  await page.route(/^https?:/, (route) => route.abort());
  await page.goto(pathToFileURL(path.join(docs, 'index.html')).href);
  await page.locator('[data-id="voices"]').waitFor();
  assert.equal(await page.locator('.node').count(), 6);
  await page.evaluate(() => document.fonts.ready);
  assert.equal(
    await page.locator('[data-id="voices"] .fold').getAttribute('aria-expanded'),
    'false',
  );
  await page.mouse.move(730, 465);
  await page.screenshot({ path: path.join(docs, 'preview.png') });
  // The pointer, click halo and captions sit above the actual app, outside the hit targets.
  await page.addStyleTag({
    content: `
      #tour {position:fixed;inset:0;pointer-events:none;z-index:9999}
      #guide {position:absolute;left:50%;transform:translateX(-50%);
        display:flex;gap:12px;align-items:center;color:#153e33;white-space:nowrap;
        background:#edf3ed;border:1px solid #d3e2da;border-radius:24px;padding:5px 17px 5px 6px;
        font-size:16px;font-weight:600;line-height:1.25}
      #guide span {background:#144c3e;color:white;display:flex;align-items:baseline;gap:4px;
        padding:7px 11px;border-radius:19px;font:600 14px/16px 'Segoe UI',sans-serif}
      #guide small {font:500 12px/14px 'Segoe UI',sans-serif;color:#c7dfd5}
      #pointer,#halo {position:absolute}
      #pointer {transform:translate(-3px,-2px);filter:drop-shadow(1px 2px 2px #152f2b50)}
      #halo {width:40px;height:40px;border-radius:50%;border:2px solid #ac6e2e;
        background:#f9be5450;transform:translate(-50%,-50%)}
      textarea,input{caret-color:transparent}
    `,
  });
  await page.evaluate(() => {
    document.body.insertAdjacentHTML(
      'beforeend',
      '<div id="tour"><div id="guide"><span><b></b><small></small></span><strong></strong></div><div id="halo" hidden></div>' +
        '<svg id="pointer" viewBox="0 0 29 34" width="26" height="31"><path stroke="white" stroke-width="2" stroke-linejoin="round" fill="#143c36" d="M3 2L4 27l6-6 6 11 6-3-6-10 10-1Z"/></svg></div>',
    );
  });
  const frames = [],
    delay = [];
  let x = 730,
    y = 465,
    chapter = 0;
  async function note() {
    await page.evaluate(
      ([num, total, label]) => {
        // A native modal lives above normal page layers, including the recording pointer.
        const modal = document.querySelector('#fileViewer[open]');
        const bar = document.querySelector(modal ? '.fileBar' : 'header').getBoundingClientRect();
        (modal || document.body).append(document.getElementById('tour'));
        const guide = document.getElementById('guide');
        guide.querySelector('b').textContent = String(num).padStart(2, '0');
        guide.querySelector('small').textContent = '/ ' + String(total).padStart(2, '0');
        guide.querySelector('strong').textContent = label;
        guide.style.top = Math.round(bar.y + (bar.height - guide.offsetHeight) / 2) + 'px';
      },
      [chapter + 1, chapters.length, chapters[chapter++]],
    );
  }
  async function frame(ms, pulse = 0) {
    await page.mouse.move(x, y);
    await page.evaluate(
      ([x, y, pulse]) => {
        for (const id of ['pointer', 'halo']) {
          const el = document.getElementById(id);
          el.style.left = x + 'px';
          el.style.top = y + 'px';
        }
        const ring = document.getElementById('halo');
        ring.hidden = !pulse;
        ring.style.transform = 'translate(-50%,-50%) scale(' + pulse + ')';
        ring.style.opacity = pulse > 1 ? 0.55 : 1;
      },
      [x, y, pulse],
    );
    const png = await page.screenshot();
    frames.push(png);
    delay.push(ms);
    if (process.env.SNAP_DIR && ms >= 450)
      fs.writeFileSync(
        path.join(process.env.SNAP_DIR, 'frame-' + String(frames.length).padStart(3, '0') + '.png'),
        png,
      );
  }
  async function point(selector, steps = 6, rx = 0.5, ry = 0.5) {
    const el = page.locator(selector);
    await el.waitFor();
    const rect = await el.boundingBox();
    const x0 = x,
      y0 = y;
    assert.ok(
      rect.y >= 0 && rect.y + rect.height <= height && rect.x >= 0 && rect.x + rect.width <= width,
      'Offscreen control: ' + selector,
    );
    for (let i = 1; i <= steps; i++) {
      const k = (1 - Math.cos((Math.PI * i) / steps)) / 2;
      x = Math.round(x0 + (rect.x + rect.width * rx - x0) * k);
      y = Math.round(y0 + (rect.y + rect.height * ry - y0) * k);
      await frame(i === steps ? 110 : 50);
    }
    assert.ok(
      await el.evaluate(
        (element, [x, y]) => element.contains(document.elementFromPoint(x, y)),
        [x, y],
      ),
      'Covered control: ' + selector,
    );
    await frame(60, 0.65);
    await frame(80, 1.12);
    await page.mouse.click(x, y);
  }
  const settle = async (ms = 600) => {
    await page.waitForTimeout(200);
    await frame(ms);
  };
  const voices = '[data-id="voices"]';
  const fold = voices + ' .fold';
  const nodes = async (count) => assert.equal(await page.locator('.node').count(), count);
  await note();
  await frame(1200);
  await point(fold, 7);
  await nodes(8);
  assert.equal(await page.locator(fold).getAttribute('aria-expanded'), 'true');
  await settle(1000);
  await point(fold, 6);
  await nodes(6);
  await settle(480);

  await note();
  await point(voices + ' .quick', 7);
  await page.locator('#dock.near').waitFor();
  await settle(420);
  await point('#input', 6, 0.08, 0.45);
  for (const s of ['周末', '去哪儿', '录音？', '给我三个', '地点。']) {
    await page.keyboard.insertText(s);
    await frame(s.endsWith('。') ? 620 : 140);
  }
  await point('#send', 8);
  await page.locator('.node:has-text("周末去哪儿录音")').waitFor();
  await settle(1050);

  await note();
  await point('#provider', 6);
  const reply = page.locator('#reply');
  await reply.waitFor();
  await settle(320);
  await point('#reply', 6, 0.25, 0.38);
  await reply.fill(
    [
      '1. 河边的渡口：听汽笛和水浪拍岸。',
      '2. 巷口修车摊：录下打气声与车铃声。',
      '3. 雨后的公园：听水滴落在伞面上。',
      '- 注意事项：录人声前先征得同意。',
    ].join('\n'),
  );
  await frame(950);
  await point('[data-act="parse"]', 5);
  assert.equal(await page.locator('#branches').inputValue(), '河边的渡口\n巷口修车摊\n雨后的公园');
  await settle(1050);
  await point('[data-act="append"]', 6);
  await page.locator('.node:has-text("雨后的公园")').waitFor();
  await nodes(4);
  await settle(1120);

  await note();
  const shop = '.node:has-text("巷口修车摊")';
  await point(shop, 8, 0.72, 0.62);
  await page.locator('#sheet [data-act="remove"]').waitFor();
  const details = await page.locator('#sheet').innerText();
  assert.match(details, /录下打气声与车铃声/);
  assert.doesNotMatch(details, /子方向|关联方向|注意事项/);
  await settle(850);
  await point('#sheet [data-act="remove"]', 6);
  await settle(600);
  await point('[data-act="confirm-remove"]', 6);
  await page.locator(shop).waitFor({ state: 'detached' });
  await nodes(3);
  await settle(650);
  await point('#undo', 11);
  await page.locator(shop).waitFor();
  await nodes(4);
  await settle(960);

  await note();
  await point('#find', 13);
  await page.locator('#query').waitFor();
  await settle(330);
  for (const s of ['农贸', '市场']) {
    await page.keyboard.insertText(s);
    if (s === '农贸') await frame(200);
  }
  const hit = '.resultBody:has-text("试录清单.csv")';
  await page.locator(hit).waitFor();
  assert.match(await page.locator('#matches').innerText(), /清晨的菜场/);
  await settle(1250);
  await point('[data-kind="附件"]', 5);
  assert.equal(await page.locator('.found').count(), 1);
  assert.match(await page.locator('#matches').innerText(), /近义匹配/);
  await settle(720);
  await point(hit, 5, 0.35, 0.5);
  await page.locator('#fileContent tr.fileHit').waitFor();
  assert.match(await page.locator('#fileContent tr.fileHit').innerText(), /城市声音地图/);
  assert.equal(await page.locator('#fileTitle').innerText(), '五种节目的试录清单.csv');
  await note();
  await settle(1700);
  await point('#fileClose', 8);

  await note();
  await point('#sheet [data-act="hide"]', 4);
  await point('#allMode', 4);
  await page.locator('#toast').waitFor({ state: 'hidden', timeout: 11000 });
  await nodes(15);
  assert.equal(chapter, chapters.length);
  await settle(2100);
  return { frames, delay };
}

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.BROWSER_PATH || undefined,
  });
  let capture;
  try {
    const page = await browser.newPage({
      viewport: { width, height },
      reducedMotion: 'reduce',
      locale: 'zh-CN',
    });
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    capture = await record(page);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
  const { frames, delay } = capture;
  const raw = Buffer.alloc(width * height * 3 * frames.length);
  for (const [i, frame] of frames.entries()) {
    const pixels = await sharp(frame).removeAlpha().raw().toBuffer();
    pixels.copy(raw, i * width * height * 3);
  }
  const dest = path.join(docs, 'demo.gif');
  await sharp(raw, {
    raw: { width, height: height * frames.length, channels: 3, pageHeight: height },
  })
    .gif({
      loop: 0,
      delay,
      colours: 128,
      dither: 0,
      effort: 5,
      interFrameMaxError: 5,
      interPaletteMaxError: 12,
    })
    .toFile(dest);
  const result = await sharp(dest, { animated: true }).metadata();
  assert.ok(result.pages > 30 && result.loop === 0 && result.pageHeight === height);
  assert.ok(fs.statSync(dest).size < 2 * 1024 * 1024, 'Keep the README animation under 2 MiB');
  assert.equal(
    result.delay.reduce((a, b) => a + b),
    delay.reduce((a, b) => a + b),
  );
  console.log(
    'Public demo',
    result.pages,
    'frames',
    result.delay.reduce((a, b) => a + b),
    'ms',
    fs.statSync(dest).size,
    'bytes',
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
