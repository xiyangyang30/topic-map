// Run in an isolated temporary workspace with Playwright installed.
const { chromium } = require('playwright'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path');
const { execFileSync } = require('node:child_process'),
  { pathToFileURL } = require('node:url');
const wd = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'topic-check-'));
const cli = (...args) =>
  JSON.parse(
    execFileSync(
      process.env.PYTHON || 'python',
      ['-X', 'utf8', path.resolve(__dirname, '../scripts/map.py'), ...args],
      { cwd: wd, encoding: 'utf8' },
    ),
  );
(async () => {
  const { url } = cli('demo');
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.BROWSER_PATH || undefined,
  });
  const errors = [];
  try {
    const p = await browser.newPage({ viewport: { width: 510, height: 810 } });
    p.setDefaultTimeout(3700);
    p.on('pageerror', (e) => {
      errors.push(e.message);
      console.error(e.message);
    });
    const click = (s) => p.locator(s).first().click();
    const input = (s, v) => p.locator(s).first().fill(v);
    const screenshot = async (f) => {
      if (process.env.SNAP_DIR)
        await p.screenshot({ path: path.join(process.env.SNAP_DIR, f + '.png') });
    };
    async function checkShortPanel(name) {
      const original = p.viewportSize();
      await p.setViewportSize({ width: 492, height: 589 });
      await p.waitForSelector('.root.compact');
      await screenshot(name);
      assert.ok(parseFloat(await p.locator('#zoom').innerText()) >= 85);
      const rects = await p
        .locator('.node')
        .evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().toJSON()));
      for (const [i, a] of rects.entries()) {
        assert.ok(a.left > 0 && a.right < 492 && a.top > 95 && a.bottom < 425);
        for (const b of rects.slice(i + 1)) {
          assert.ok(a.right < b.left || b.right < a.left || a.bottom < b.top || b.bottom < a.top);
        }
      }
      await p.setViewportSize(original);
      await p.waitForSelector('.root.compact', { state: 'detached' });
    }
    await p.goto(url);
    await p.waitForSelector('.node');
    await screenshot('narrow');
    assert.equal(await p.locator('.node').count(), 6);
    await checkShortPanel('short');
    await click('[data-id="voices"]');
    await click('#add');
    await input('#branches', '1. 类别甲\n2. 类别乙\n3. 类别丙\n4. 类别丁\n5. 类别戊');
    await click('[data-act="append"]');
    await p.waitForSelector('#sheet[hidden]', { state: 'attached' });
    assert.equal(await p.locator('.node').count(), 8);
    await p.locator('.node').filter({ hasText: '类别丙' }).click();
    await click('#sheet [data-act="stop"]');
    await click('#sheet [data-act="end"]');
    assert.match(await p.locator('#err').textContent(), /理由/);
    await click('#sheet .opt');
    await click('#sheet [data-act="end"]');
    await p.waitForSelector('.node.frozen');
    await p.reload();
    await p.waitForSelector('.node');
    await click('[data-id="voices"]');
    await click('.node.frozen');
    await click('#sheet [data-act="reopen"]');
    await p.waitForSelector('.node.frozen', { state: 'detached' });
    assert.equal(cli('show', 'demo').revision, 5);
    await click('#allMode');
    await p.setViewportSize({ width: 1320, height: 850 });
    await p.waitForTimeout(200);
    await screenshot('wide');
    assert.equal(await p.locator('.node').count(), 16);
    const trial = await fetch(url + 'write', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    assert.equal(trial.status, 403);
    // Hit the real persistence endpoint, substituting only the paid inference response.
    await p.route(url + 'write', async (route) => {
      const body = route.request().postDataJSON();
      if (body.action !== 'ask') return route.continue();
      assert.equal(body.anchor, 'swap');
      assert.equal(body.count, '5');
      await route.fulfill({
        json: {
          answer: 'UI integration fixture',
          branches: Array.from({ length: 5 }, (_, i) => ({
            label: '方法 ' + i,
            reason: '例子',
            next: '验证',
          })),
        },
      });
    });
    await click('#focusMode');
    await click('[data-id="swap"]');
    await input('#input', '提出五个可选方向');
    await p.selectOption('#count', '5');
    await click('#send');
    await click('[data-act="confirm"]');
    await p.waitForSelector('.node:has-text("方法 4")');
    assert.equal(cli('show', 'demo').revision, 6);
    cli(
      'decide',
      'demo',
      '--node',
      'swap',
      '--action',
      'stop',
      '--reason',
      '测试同步',
      '--base',
      '6',
    );
    await p.waitForSelector('.node.frozen');
    await click('#selection [data-act="reopen"]');
    await p.waitForSelector('.node.frozen', { state: 'detached' });
    assert.equal(cli('show', 'demo').revision, 8);
    await click('#newMap');
    assert.equal(
      await p.locator('.profiles [aria-pressed=true]').getAttribute('data-profile'),
      'general',
    );
    await click('[data-profile="planning"]');
    await input('#newtitle', '周末聚会');
    await input('#background', '四个人，预算两百');
    await click('[data-act="create"]');
    await p.waitForSelector('.root:has-text("周末聚会")');
    const liveMap = cli('list').find((x) => x.title === '周末聚会');
    assert.equal(liveMap.mode, 'planning');
    await click('.mode-name');
    assert.equal(await p.locator('#background').inputValue(), '四个人，预算两百');
    await click('[data-profile="decision"]');
    await click('[data-act="configure-save"]');
    await p.waitForSelector('.mode-name:has-text("选择比较")');
    assert.equal(cli('show', liveMap.key).mode, 'decision');
    await click('#add');
    await input('#branches', '自助餐\n火锅');
    await click('[data-act="append"]');
    await p.waitForSelector('.node:has-text("火锅")');
    assert.equal(cli('show', liveMap.key).nodes[0].next, '');
    await click('#undo');
    await p.waitForSelector('.node:has-text("火锅")', { state: 'detached' });
    await click('#undo');
    await p.waitForSelector('.mode-name:has-text("行动规划")');
    assert.equal(cli('show', liveMap.key).revision, 4);
    await p.reload();
    await click('#redo');
    await p.waitForSelector('.mode-name:has-text("选择比较")');
    await p.keyboard.press('Control+Shift+z');
    await p.waitForSelector('.node:has-text("火锅")');
    assert.equal(cli('show', liveMap.key).nodes.length, 2);
    await click('.node:has-text("自助餐")');
    await click('#sheet [data-act="remove"]');
    await click('[data-act="confirm-remove"]');
    await p.waitForSelector('.node:has-text("自助餐")', { state: 'detached' });
    assert.equal(cli('show', liveMap.key).nodes[0].label, '火锅');
    await click('#toast button');
    await p.waitForSelector('.node:has-text("自助餐")');
    await click('#input');
    await p.keyboard.type('draft');
    await p.keyboard.press('Control+z');
    assert.equal(await p.locator('#input').inputValue(), '');
    assert.equal(cli('show', liveMap.key).revision, 8);
    await p.goto(pathToFileURL(path.resolve(__dirname, '../docs/index.html')).href);
    cli('stop', liveMap.key);
    await p.waitForSelector('.node');
    await screenshot('public');
    assert.ok(await p.locator('#undo').isDisabled());
    await click('[data-id="voices"]');
    await click('#selection [data-act="remove"]');
    assert.ok((await p.locator('#sheet').innerText()).includes('共移除 3'));
    await screenshot('remove');
    await click('[data-act="hide"]');
    assert.equal(await p.locator('.node').count(), 3);
    await p.keyboard.press('Delete');
    await click('[data-act="confirm-remove"]');
    assert.equal(await p.locator('.node').count(), 7);
    assert.equal(await p.locator('[data-id="market"]').count(), 1);
    await p.keyboard.press('Control+z');
    await p.waitForSelector('[data-id="voices"]');
    await p.keyboard.press('Control+y');
    await p.waitForSelector('[data-id="market"]');
    await click('#undo');
    await click('[data-id="voices"]');
    await click('#selection [data-act="remove"]');
    await click('#sheet [value="tree"]');
    await click('[data-act="confirm-remove"]');
    assert.equal(await p.locator('.node').count(), 5);
    await p.reload();
    await p.waitForSelector('.node');
    await click('#more');
    const [dl] = await Promise.all([p.waitForEvent('download'), click('[data-act="outline"]')]);
    const md = fs.readFileSync(await dl.path(), 'utf8');
    assert.ok(
      md.includes('交换人生一天') &&
        md.includes('互换爱好') &&
        !md.includes('城市声音地图') &&
        !md.includes('末班车') &&
        !md.includes('手机录'),
    );
    await click('#more');
    const [backup] = await Promise.all([p.waitForEvent('download'), click('[data-act="export"]')]);
    cli('import', 'roundtrip', '--input', await backup.path());
    const backed = cli('show', 'roundtrip');
    assert.equal(backed.nodes.length, 7);
    assert.equal(cli('undo', 'roundtrip', '--base', String(backed.revision)).nodes.length, 10);
    await click('#log');
    await click('#sheet [data-act="undo"]');
    await p.waitForSelector('[data-id="voices"]');
    await click('#focusMode');
    assert.equal(await p.locator('.node').count(), 6);
    await click('#newMap');
    await click('[data-profile="creative"]');
    await p.waitForTimeout(200);
    await screenshot('new-topic');
    await click('#sheet [data-act="hide"]');
    await p.setViewportSize({ width: 375, height: 740 });
    await p.waitForSelector('.ordinal');
    await p.waitForTimeout(220);
    await screenshot('phone');
    assert.ok(await p.evaluate(() => document.querySelector('header').scrollWidth <= innerWidth));
    await p.setViewportSize({ width: 1320, height: 850 });
    await click('#provider');
    await input('#question', '从这个方向发散');
    await input('#reply', '1. 新方向甲\n2. 新方向乙\n3. 新方向丙\n4. 新方向丁\n5. 新方向戊');
    await click('[data-act="parse"]');
    await click('[data-act="append"]');
    await p.waitForSelector('#sheet[hidden]', { state: 'attached' });
    assert.ok(await p.locator('#redo').isDisabled());
    await click('#undo');
    assert.equal(await p.locator('.node').count(), 6);
    await click('#promptCopy');
    assert.ok(!(await p.locator('#carry').inputValue()).includes('新方向甲'));
    await click('#sheet [data-act="hide"]');
    await click('#redo');
    await p.reload();
    await p.waitForSelector('.node');
    assert.equal(await p.locator('.node').count(), 11);
    await click('#newMap');
    await click('[data-profile="learning"]');
    await click('[data-act="example"]');
    await p.waitForSelector('.root:has-text("爵士乐")');
    await click('.mode-name');
    await input('#background', '每周三次练习');
    await click('[data-act="configure-save"]');
    await click('.node:has-text("听辨乐器")');
    await click('#sheet [data-act="ask"]');
    await input('#input', '都有哪些乐器？');
    await click('#promptCopy');
    const carry = await p.locator('#carry').inputValue();
    assert.ok(
      carry.includes('每周三次练习') &&
        carry.includes('听辨乐器') &&
        !carry.includes('节目') &&
        !carry.includes('跟着节奏'),
    );
    await click('#sheet [data-act="hide"]');
    await click('#send');
    await input('#reply', '这只是对刚才那个问题多补充一句。');
    await click('[data-act="parse"]');
    assert.equal(await p.locator('#branches').inputValue(), '');
    await input('#reply', '1. **萨克斯**：有辨识度的音色\n2. **钢琴**：明亮清晰');
    await click('[data-act="parse"]');
    assert.equal(await p.locator('#branches').inputValue(), '萨克斯\n钢琴');
    await click('[data-act="append"]');
    await p.waitForSelector('.node:has-text("钢琴")');
    await click('.node:has-text("萨克斯")');
    await p.waitForSelector('#sheet:has-text("有辨识度的音色")');
    await click('#sheet [data-act="stop"]');
    assert.ok((await p.locator('#sheet').innerText()).includes('已经理解'));
    await click('#sheet [data-act="hide"]');
    await click('#library');
    await click('.item:has-text("播客")');
    await p.waitForSelector('.root:has-text("播客")');
    assert.equal(await p.locator('.node').count(), 11);
    await click('#library');
    await click('.item:has-text("爵士")');
    await p.reload();
    await p.waitForSelector('.root:has-text("爵士")');
    assert.equal(await p.locator('.node').count(), 5);
    await click('.node:has-text("听辨乐器")');
    await p.waitForSelector('.node:has-text("钢琴")');
    if (process.env.LEGACY_SOURCE) {
      cli('import', 'legacy', '--input', process.env.LEGACY_SOURCE);
      const link = cli('live', 'legacy').url;
      try {
        await p.setViewportSize({ width: 490, height: 802 });
        await p.goto(link);
        await p.waitForSelector('.node');
        await screenshot('legacy');
        if ((await p.locator('.node').count()) === 8) await checkShortPanel('legacy-short');
        await click('[data-id^="#"]');
        await click('#selection [data-act="stop"]');
        assert.ok((await p.locator('#sheet').innerText()).includes('已有充分研究'));
        await click('#sheet .opt');
        await click('#sheet [data-act="end"]');
        await p.waitForSelector('.node.root.frozen');
        await click('#selection [data-act="reopen"]');
        await p.waitForSelector('.node.root.frozen', { state: 'detached' });
        await p.waitForSelector('#toast[hidden]', { state: 'attached', timeout: 5500 });
        await click('#focusMode');
        await click('[data-id^="#"]');
        await screenshot('focus');
        await click('#allMode');
        await p.setViewportSize({ width: 1460, height: 920 });
        await p.waitForTimeout(300);
        await screenshot('legacy-wide');
      } finally {
        cli('stop', 'legacy');
      }
    }
    assert.deepEqual(errors, []);
    console.log(
      'PASS: live + Pages, undo/redo, deletion scopes, shortcuts, draft isolation, export roundtrip, multi-map, layouts and guarded sync',
    );
  } finally {
    await browser.close();
    cli('stop', 'demo');
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
