// Capture the public sandbox only. No local map, login, network or model is involved.
// Dev dependencies: Playwright (Chromium) and sharp >= 0.34.3.
const { chromium } = require('playwright');
const sharp = require('sharp');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const fs = require('node:fs');
const docs = path.resolve(__dirname, '../docs');
const width = 1120,
  height = 724;

async function record(page) {
  await page.route(/^https?:/, (route) => route.abort());
  await page.goto(pathToFileURL(path.join(docs, 'index.html')).href);
  await page.locator('[data-id="voices"]').waitFor();
  assert.equal(await page.locator('.node').count(), 6);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(docs, 'preview.png') });
  // The pointer, click halo and captions sit above the actual app, outside the hit targets.
  await page.addStyleTag({
    content:
      '#guide,#pointer,#halo {position:fixed;pointer-events:none;z-index:9999}' +
      '#guide{top:10px;left:50%;transform:translateX(-50%);display:flex;gap:12px;align-items:center;color:#143f35;' +
      'background:#edf3ed;border:1px solid #d4e2da;border-radius:23px;padding:5px 17px 5px 6px;font-size:17px;font-weight:600}' +
      '#guide span{display:grid;place-items:center;width:28px;height:28px;border-radius:50%;background:#164f42;color:#fff;font:600 14px Georgia,serif}' +
      '#pointer{transform:translate(-3px,-2px);filter:drop-shadow(1px 2px 2px #152f2b50)}' +
      '#halo{width:44px;height:44px;border-radius:50%;border:2px solid #b57433;background:#f9be5460;transform:translate(-50%,-50%)}' +
      'textarea,input{caret-color:transparent}',
  });
  await page.evaluate(() => {
    document.body.insertAdjacentHTML(
      'beforeend',
      '<div id="guide"><span></span><b></b></div><div id="halo" hidden></div>' +
        '<svg id="pointer" viewBox="0 0 29 34" width="27" height="32"><path stroke="white" stroke-width="2" stroke-linejoin="round" fill="#143c36" d="M3 2L4 27l6-6 6 11 6-3-6-10 10-1Z"/></svg>',
    );
  });
  const frames = [],
    delay = [];
  let x = 700,
    y = 436,
    chapter = 0;
  const note = async (label) =>
    page.evaluate(
      ([num, label]) => {
        document.querySelector('#guide span').textContent = String(num).padStart(2, '0');
        document.querySelector('#guide b').textContent = label;
      },
      [++chapter, label],
    );
  async function frame(ms, click = false) {
    await page.mouse.move(x, y);
    await page.evaluate(
      ([x, y, click]) => {
        for (const id of ['pointer', 'halo']) {
          const el = document.getElementById(id);
          el.style.left = x + 'px';
          el.style.top = y + 'px';
        }
        document.getElementById('halo').hidden = !click;
      },
      [x, y, click],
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
    for (let i = 1; i <= steps; i++) {
      const k = (1 - Math.cos((Math.PI * i) / steps)) / 2;
      x = Math.round(x0 + (rect.x + rect.width * rx - x0) * k);
      y = Math.round(y0 + (rect.y + rect.height * ry - y0) * k);
      await frame(i === steps ? 150 : 60);
    }
    await frame(120, true);
    await page.mouse.click(x, y);
  }
  const settle = async (ms = 600) => {
    await page.waitForTimeout(200);
    await frame(ms);
  };
  await note('选一个想继续聊的方向');
  await frame(1350);
  await point('[data-id="voices"] .quick', 7);
  await page.locator('#dock.near').waitFor();
  await note('直接追问，自动生成标题');
  await settle(520);
  await point('#input', 5, 0.16, 0.45);
  for (const s of ['周末', '去哪里', '录音？', '再给我', '三个点子。']) {
    await page.keyboard.insertText(s);
    await frame(s.endsWith('。') ? 660 : 140);
  }
  await point('#send', 6);
  await page.locator('.node:has-text("周末去哪里录音")').waitFor();
  await settle(1150);
  await note('导入回答，拆出三个新分支');
  await point('#provider', 6);
  const reply = page.locator('#reply');
  await reply.waitFor();
  await settle(320);
  await point('#reply', 6, 0.3, 0.32);
  await reply.fill(
    '1. 海边的轮渡：听汽笛与海浪。\n2. 巷口的修车摊：记录打气和车铃声。\n3. 雨后的公园：听树叶上的水滴。',
  );
  await frame(860);
  await point('[data-act="parse"]', 4);
  assert.equal(
    await page.locator('#branches').inputValue(),
    '海边的轮渡\n巷口的修车摊\n雨后的公园',
  );
  await settle(980);
  await point('[data-act="append"]', 5);
  await page.locator('.node:has-text("雨后的公园")').waitFor();
  assert.equal(await page.locator('.node').count(), 4);
  await settle(1100);
  await note('只删去一个不需要的想法');
  await point('.node:has-text("巷口的修车摊")', 6, 0.75, 0.65);
  await page.locator('#sheet [data-act="remove"]').waitFor();
  await settle(650);
  await point('#sheet [data-act="remove"]', 4);
  await settle(900);
  await point('[data-act="confirm-remove"]', 4);
  await page.locator('.node:has-text("巷口的修车摊")').waitFor({ state: 'detached' });
  assert.equal(await page.locator('.node').count(), 3);
  await settle(900);
  await note('误删了？点撤销就能找回');
  await point('#undo', 10);
  await page.locator('.node:has-text("巷口的修车摊")').waitFor();
  await settle(1100);
  await note('展开全图，回看思路');
  await point('#allMode', 12);
  await page.locator('#toast').waitFor({ state: 'hidden' });
  assert.equal(await page.locator('.node').count(), 15);
  await settle(2200);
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
    capture = await record(page);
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
