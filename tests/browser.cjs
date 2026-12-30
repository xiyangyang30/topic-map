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
    async function batch() {
      await click('#menu');
      await click('[data-group="edit"]');
      await click('#subMenu [data-act="add"]');
    }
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
    const toggle = p.locator('[data-id="voices"] .fold');
    const initialRev = cli('show', 'demo').revision;
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    assert.equal(await p.locator('[data-id="small"] .fold').count(), 0);
    assert.ok(
      await toggle.evaluate((btn) => {
        const parent = btn.closest('.node').getBoundingClientRect(),
          pos = btn.getBoundingClientRect();
        return (
          Math.abs(pos.left + pos.width / 2 - parent.left) < 9 &&
          Math.abs(pos.top + pos.height / 2 - parent.top) < 9
        );
      }),
    );
    await toggle.click();
    assert.equal(await p.locator('.node').count(), 8);
    assert.ok(await p.locator('#sheet').isHidden());
    assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
    await toggle.press('Space');
    assert.equal(await p.locator('.node').count(), 6);
    assert.ok(await toggle.evaluate((btn) => btn === document.activeElement));
    await toggle.press('Enter');
    await click('.root .fold');
    assert.equal(await p.locator('.node').count(), 1);
    await click('.root .fold');
    assert.equal(await p.locator('.node').count(), 8);
    await toggle.click();
    assert.equal(cli('show', 'demo').revision, initialRev);
    await click('[data-id="voices"]');
    await batch();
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
    for (const layout of ['wide', 'down']) {
      if (layout === 'down') await click('#allMode');
      await toggle.click();
      assert.equal(await p.locator('.node').count(), 9);
      await toggle.click();
      assert.equal(await p.locator('.node').count(), 16);
      await p.locator('[data-id="voices"]').click({ button: 'right' });
      assert.equal(await p.locator('#sheet [data-act="fold"],#sheet .entry [data-go]').count(), 0);
      assert.doesNotMatch(await p.locator('#sheet').innerText(), /子方向|关联方向/);
      await p.keyboard.press('Escape');
    }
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
    await batch();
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
    await click('#provider');
    await input(
      '#reply',
      [
        '## 五个方向',
        '1. **现场录音**：周末',
        '2. 聊唱片',
        '3. 即兴演奏',
        '4. 节奏练习',
        '5. 音色猜谜',
        '    - 先找一段录音',
        '6. 现场录音！',
        '## 注意事项',
        '- 别忘了预约',
        '## 参考资料',
        '- 另附清单',
      ].join('\n'),
    );
    await click('[data-act="parse"]');
    assert.equal(
      await p.locator('#branches').inputValue(),
      '现场录音\n聊唱片\n即兴演奏\n节奏练习\n音色猜谜',
    );
    await input(
      '#reply',
      '## 背景\n仅供参考\n## 方案一：街头录音\n## 方案二：圆桌讨论\n## 检索限制\n### 补充材料',
    );
    await click('[data-act="parse"]');
    assert.equal(await p.locator('#branches').inputValue(), '街头录音\n圆桌讨论');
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
    const fresh = await browser.newPage({ viewport: { width: 1080, height: 780 } });
    fresh.setDefaultTimeout(4500);
    fresh.on('pageerror', (e) => errors.push(e.message));
    const press = (s) => fresh.locator(s).first().click();
    const photo = async (name) => {
      if (process.env.SNAP_DIR)
        await fresh.screenshot({ path: path.join(process.env.SNAP_DIR, name + '.png') });
    };
    const pageURL = pathToFileURL(path.resolve(__dirname, '../docs/index.html')).href;
    await fresh.goto(pageURL);
    for (const id of ['swap', 'parallel']) {
      await fresh.locator('[data-id="' + id + '"]').click({ button: 'right' });
      await fresh.waitForSelector('#sheet:not([hidden])');
      assert.equal(await fresh.locator('#sheet .entry').count(), 0);
      assert.ok(!(await fresh.locator('#sheet').innerText()).includes('有没有适合我们'));
      if (id === 'swap') await photo('clean-child');
      await fresh.keyboard.press('Escape');
    }
    await press('.node.root');
    assert.ok((await fresh.locator('#sheet').innerText()).includes('有没有适合我们'));
    assert.equal(await fresh.locator('#sheet .entry [data-go]').count(), 0);
    await fresh.keyboard.press('Escape');
    await press('#menu');
    await fresh.locator('[data-group="view"]').hover();
    await fresh.waitForSelector('#subMenu [data-act="wide"]');
    await photo('menu');
    assert.equal(await fresh.locator('#mainMenu button').count(), 6);
    await fresh.keyboard.press('Escape');
    await fresh.keyboard.press('Escape');
    await press('#menu');
    await fresh.keyboard.press('ArrowRight');
    assert.ok(await fresh.locator('#subMenu [data-act="new"]').isVisible());
    await fresh.keyboard.press('ArrowLeft');
    await fresh.keyboard.press('Escape');
    await fresh.setViewportSize({ width: 375, height: 720 });
    await press('#menu');
    await press('[data-group="edit"]');
    await photo('phone-menu');
    assert.ok(await fresh.locator('.goBack').isVisible());
    await press('.goBack');
    await fresh.keyboard.press('Escape');
    await fresh.setViewportSize({ width: 1160, height: 800 });
    await fresh.locator('[data-id="swap"]').hover();
    await press('[data-id="swap"] .quick');
    await fresh.waitForSelector('#dock.near');
    assert.equal(
      await fresh.locator('#input').evaluate((el) => el === document.activeElement),
      true,
    );
    await fresh.fill('#input', '如何设计第一期开场？');
    await photo('quick');
    await fresh.keyboard.press('Enter');
    await fresh.waitForSelector('.node:has-text("设计第一期开场")');
    await press('.node:has-text("设计第一期开场")');
    await press('#sheet [data-act="paste"]');
    assert.equal(await fresh.inputValue('#question'), '如何设计第一期开场？');
    await fresh.fill(
      '#reply',
      '看[示例网站](https://example.org/ideas)，也可以读 ./demo/example.docx。',
    );
    await press('#sheet [data-act="append"]');
    await press('#selection [data-act="details"]');
    assert.equal(await fresh.locator('#sheet .entry').count(), 1);
    assert.equal(
      await fresh.locator('a.artifact').getAttribute('href'),
      'https://example.org/ideas',
    );
    assert.ok((await fresh.locator('#sheet').innerText()).includes('仅记录路径'));
    await press('#sheet [data-act="attach"]');
    await fresh.locator('#fileList').setInputFiles([
      { name: '笔记.md', mimeType: 'text/markdown', buffer: Buffer.from('# 只属于这一支') },
      { name: '录音.py', mimeType: 'text/plain', buffer: Buffer.from('print(1)') },
    ]);
    await fresh.fill('#fileURL', 'https://example.com/guide');
    await fresh.fill('#fileLabel', '制作指南');
    await press('[data-act="saveFiles"]');
    await fresh.waitForSelector('[data-preview]:has-text("笔记.md")');
    assert.equal(await fresh.locator('.artifact').count(), 5);
    let previewDownloads = 0;
    fresh.on('download', () => previewDownloads++);
    await press('[data-preview]:has-text("笔记.md")');
    assert.equal(await fresh.locator('#fileContent h1').innerText(), '只属于这一支');
    await fresh.keyboard.press('Delete');
    await fresh.keyboard.press('Escape');
    assert.ok(await fresh.locator('#fileViewer').isHidden());
    assert.ok(await fresh.locator('#sheet [data-preview]').first().isVisible());
    await press('[data-preview]:has-text("录音.py")');
    assert.equal(await fresh.locator('#fileContent pre').innerText(), 'print(1)');
    await press('#fileClose');
    assert.equal(previewDownloads, 0);
    const [attachment] = await Promise.all([
      fresh.waitForEvent('download'),
      press('.artifact:has-text("笔记.md") [data-file]'),
    ]);
    assert.equal(fs.readFileSync(await attachment.path(), 'utf8'), '# 只属于这一支');
    await fresh.reload();
    await press('[data-id="swap"]');
    await press('.node:has-text("设计第一期开场")');
    assert.equal(await fresh.locator('.artifact').count(), 5);
    await photo('attached');
    await fresh.keyboard.press('Escape');
    await press('#undo');
    await press('#selection [data-act="details"]');
    assert.equal(await fresh.locator('.artifact').count(), 2);
    await fresh.keyboard.press('Escape');
    await press('#redo');
    await press('#more');
    const [bkp] = await Promise.all([fresh.waitForEvent('download'), press('[data-act="export"]')]);
    cli('import', 'output', '--input', await bkp.path());
    const saved = cli('show', 'output');
    assert.equal(saved.artifacts[saved.nodes.at(-1).id].length, 3);
    const isolated = cli('demo', 'newtest');
    try {
      await fresh.route(isolated.url + 'write', async (route) => {
        const body = route.request().postDataJSON();
        if (body.action !== 'ask') return route.continue();
        assert.equal(body.count, 'followup');
        assert.equal(body.anchor, 'parallel');
        await route.fulfill({
          json: {
            answer: '从明信片开始。参考 https://example.org/outline 。',
            branches: [],
            title: '开场的明信片',
            artifacts: [{ name: '明信片.md', data: Buffer.from('开场').toString('base64') }],
          },
        });
      });
      await fresh.goto(isolated.url);
      await fresh.locator('[data-id="parallel"]').hover();
      await press('[data-id="parallel"] .quick');
      await fresh.fill('#input', '节目如何开场？');
      await fresh.keyboard.press('Enter');
      await press('#sheet [data-act="confirm"]');
      await fresh.waitForSelector('#sheet h2:has-text("开场的明信片")');
      assert.equal(await fresh.locator('#sheet .entry').count(), 1);
      assert.equal(await fresh.locator('.artifact').count(), 2);
      assert.ok(!(await fresh.locator('#sheet').innerText()).includes('交换人生一天'));
      await photo('live-reply');
      await fresh.keyboard.press('Escape');
      await press('#undo');
      await fresh.waitForSelector('.node:has-text("开场的明信片")', { state: 'detached' });
      await press('#redo');
      await fresh.waitForSelector('.node:has-text("开场的明信片")');
      await fresh.locator('.node.root').click({ button: 'right' });
      assert.equal(await fresh.locator('#sheet .entry').count(), 0);
      assert.equal(await fresh.locator('.artifact').count(), 0);
      await fresh.goto('about:blank');
      await fresh.goto(isolated.url + '#node=@&preview=0');
      await fresh.waitForSelector('.workSheet td');
      assert.equal(await fresh.locator('.workSheet tbody tr').count(), 6);
      assert.equal(await fresh.locator('#fileViewer :is(input,select,.rowList)').count(), 0);
      await press('#fileClose');
      await press('#sheet [data-act="attach"]');
      const office = (kind) =>
        execFileSync(
          process.env.PYTHON || 'python',
          [
            '-B',
            '-X',
            'utf8',
            '-c',
            'import artifacts,sys; sys.stdout.buffer.write(artifacts.office(sys.argv[1],"plan,who\\nrecord,Lin"))',
            kind,
          ],
          { cwd: path.resolve(__dirname, '../scripts') },
        );
      const sample = (name, buffer) => ({ name, buffer, mimeType: 'application/octet-stream' });
      await fresh
        .locator('#fileList')
        .setInputFiles([
          sample('plan.xlsx', office('xlsx')),
          sample('plan.docx', office('docx')),
          sample('broken.xlsx', Buffer.from('bad')),
          sample('路线.md', Buffer.from('# 朋友聚会\n\n旅行预算\n\nZ15 号线 · 2 站\n\nZ15.3 出口')),
          sample(
            'note.html',
            Buffer.from(
              '<h2>计划</h2><script>throw Error(1)</script><img src=x onerror=alert(1)><a href="javascript:alert(1)">无效</a><a href="https://example.org/">链接</a>',
            ),
          ),
        ]);
      await press('[data-act="saveFiles"]');
      await press('[data-preview]:has-text("plan.xlsx")');
      assert.equal(await fresh.locator('#fileContent td').last().innerText(), 'Lin');
      await press('#fileClose');
      await press('[data-preview]:has-text("plan.docx")');
      assert.match(await fresh.locator('#fileContent article').innerText(), /record,Lin/);
      await press('#fileClose');
      await press('[data-preview]:has-text("broken.xlsx")');
      assert.match(await fresh.locator('#fileContent').innerText(), /无法预览/);
      await press('#fileClose');
      await press('[data-preview]:has-text("note.html")');
      assert.equal(await fresh.locator('#fileContent :is(script,img)').count(), 0);
      assert.equal(await fresh.locator('#fileContent a').count(), 1);
      assert.equal(
        await fresh.locator('#fileContent a').getAttribute('href'),
        'https://example.org/',
      );
      await press('#fileClose');
      await fresh.keyboard.press('Control+k');
      await fresh.fill('#query', '农贸市场');
      await fresh.waitForSelector('.found .resultBody:has-text("试录清单.csv")');
      await press('[data-kind="附件"]');
      assert.equal(await fresh.locator('.found').count(), 1);
      assert.match(await fresh.locator('#matches').innerText(), /近义匹配/);
      await press('.resultBody');
      await fresh.waitForSelector('#fileContent tr.fileHit');
      assert.match(await fresh.locator('#fileContent tr.fileHit').innerText(), /城市声音地图/);
      await fresh.keyboard.press('Escape');
      assert.equal(await fresh.inputValue('#query'), '农贸市场');
      await fresh.fill('#query', 'LIN reCord');
      await fresh.waitForSelector('.resultBody:has-text("plan.docx")');
      assert.equal(await fresh.locator('.resultBody:has-text("plan.xlsx")').count(), 1);
      await fresh.fill('#query', '好友聚会');
      await press('.resultBody:has-text("路线.md")');
      await fresh.waitForSelector('#fileContent h1.fileHit');
      await fresh.keyboard.press('Control+k');
      await fresh.fill('#query', '旅行预蒜');
      await fresh.waitForSelector('.found:has-text("近似拼写")');
      await fresh.fill('#query', 'Ｚ１５.２');
      assert.equal(await fresh.locator('.found').count(), 0);
      await fresh.fill('#query', 'Ｚ１５.３');
      assert.equal(await fresh.locator('.found').count(), 1);
      await fresh.fill('#query', 'broken.xlsx');
      assert.equal(await fresh.locator('.found').count(), 1);
      await press('[data-kind="链接"]');
      await fresh.fill('#query', 'example.org/outline');
      assert.equal(
        await fresh.locator('.resultBody').getAttribute('href'),
        'https://example.org/outline',
      );
      await press('.resultPath');
      assert.ok(await fresh.locator('#sheet .artifact.matchedItem').isVisible());
      await press('#backToResults');
      assert.equal(await fresh.inputValue('#query'), 'example.org/outline');
      await press('[data-kind="讨论"]');
      await fresh.fill('#query', '明信片 参考');
      assert.equal(await fresh.locator('.found').count(), 1);
      await press('[data-kind="节点"]');
      await fresh.fill('#query', '清晨 菜场');
      await press('.resultBody');
      assert.equal(await fresh.locator('#sheet h2').innerText(), '清晨的菜场');
      await fresh.keyboard.press('Escape');
      await press('#undo');
      await press('#find');
      await fresh.fill('#query', 'plan.xlsx');
      await press('[data-kind="附件"]');
      assert.equal(await fresh.locator('.found').count(), 0);
      console.log(
        'PASS: direct file view and map search across nodes, synonyms, links, file names, Office text, rows and undo',
      );
      console.log(
        'PASS: node-local history, desktop and mobile flyouts, follow-up auto titles, file roundtrip, links, undo',
      );
    } finally {
      cli('stop', 'newtest');
      await fresh.close();
    }
    // The static page requires explicit opt-in. No browser speech services are used by tests.
    const talk = await browser.newPage({ viewport: { width: 340, height: 700 } });
    talk.setDefaultTimeout(4500);
    talk.on('pageerror', (e) => errors.push(e.message));
    await talk.addInitScript(() => {
      window.recognitions = [];
      window.SpeechRecognition = class {
        start() {
          window.recognitions.push(this);
          this.onstart();
        }
        emit(text, final = true) {
          const result = [{ transcript: text }];
          result.isFinal = final;
          this.onresult({ results: [result] });
        }
        stop() {
          this.onend();
        }
        abort() {
          this.aborted = true;
        }
      };
      window.spoken = [];
      window.SpeechSynthesisUtterance = class {
        constructor(text) {
          this.text = text;
        }
      };
      Object.defineProperty(window, 'speechSynthesis', {
        value: {
          cancel: () => {
            window.canceled = true;
          },
          getVoices: () => [
            { lang: 'zh-CN', localService: false },
            { lang: 'zh-CN', localService: true },
          ],
          speak: (line) => window.spoken.push([line.text, line.voice.localService]),
        },
      });
    });
    const touch = (selector) => talk.locator(selector).first().click();
    await talk.goto(pageURL);
    await talk.fill('#input', '原有草稿');
    await touch('#mic');
    assert.ok(await talk.isVisible('#voiceNotice'));
    assert.equal(await talk.evaluate(() => window.recognitions.length), 0);
    await touch('#voiceFinish');
    await talk.evaluate(() => window.recognitions.at(-1).emit('临时文字', false));
    assert.ok((await talk.inputValue('#input')).includes('临时文字'));
    assert.ok(await talk.locator('#voiceBar').evaluate((el) => el.scrollWidth <= el.clientWidth));
    await talk.keyboard.press('Escape');
    await talk.evaluate(() => {
      if (window.recognitions[0].onresult) window.recognitions[0].emit('过期文字');
      window.recognitions[0].onend?.();
    });
    assert.equal(await talk.inputValue('#input'), '原有草稿');
    await touch('#mic');
    await talk.evaluate(() => window.recognitions.at(-1).onerror({ error: 'not-allowed' }));
    assert.ok((await talk.innerText('#toast')).includes('麦克风权限'));
    assert.equal(await talk.inputValue('#input'), '原有草稿');
    await talk.locator('#input').evaluate((el) => el.setSelectionRange(2, 4));
    await touch('#mic');
    await talk.evaluate(() => window.recognitions.at(-1).emit('内容'));
    await touch('#voiceFinish');
    assert.equal(await talk.inputValue('#input'), '原有内容');
    await touch('#mic');
    await touch('[data-id="voices"]');
    assert.ok(await talk.isHidden('#voiceBar'));
    assert.equal(await talk.inputValue('#input'), '');
    await touch('.node.root');
    await touch('#listen');
    assert.deepEqual(await talk.evaluate(() => window.spoken.map((p) => p[1])), [true]);
    await talk.keyboard.press('Escape');
    assert.ok(await talk.evaluate(() => window.canceled));
    await touch('#focusMode');
    assert.equal(await talk.inputValue('#input'), '原有内容');
    await talk.fill('#input', '');
    await touch('#mic');
    await talk.evaluate(() => window.recognitions.at(-1).emit('如何设计第一期开场？'));
    await touch('#voiceSend');
    await talk.waitForSelector('.node:has-text("设计第一期开场")');
    assert.equal(await talk.locator('.node:has-text("设计第一期开场")').count(), 1);
    await talk.close();
    const audioEndpoint = url + 'transcribe';
    const headers = {
      Origin: new URL(url).origin,
      'X-Topic-Map': '10',
      'Content-Type': 'application/octet-stream',
    };
    for (const change of [
      { Origin: 'https://example.org' },
      { 'X-Topic-Map': 'old' },
      { 'Content-Type': 'application/json' },
    ]) {
      const response = await p.request.post(audioEndpoint, {
        headers: { ...headers, ...change },
        data: Buffer.alloc(8),
      });
      assert.equal(response.status(), 403);
    }
    assert.equal(
      (await p.request.post(audioEndpoint, { headers, data: Buffer.alloc(8) })).status(),
      400,
    );
    console.log(
      'PASS: voice opt-in, draft safety, cancellation, permission errors, direct follow-up, local readout and protected audio endpoint',
    );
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
