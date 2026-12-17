const { test, expect } = require('@playwright/test');

const waitForState = (page, name) => page.waitForFunction(
    state => typeof Game !== 'undefined' && Game.state === state && !Transition.active, name
);

test.beforeEach(async ({ page }) => {
    await page.route('https://**', route => route.abort()); // optional fonts
    await page.goto('/');
    await waitForState(page, 'TITLE');
});

test.afterEach(async ({ page }) => {
    expect(await page.pageErrors()).toEqual([]);
    const errors = (await page.consoleMessages()).filter(m => m.text().includes('Game frame error'));
    expect(errors.map(m => m.text())).toEqual([]);
});

test('every animation cell has transparent padding and its feet match the anchor', async ({ page }) => {
    const frames = await page.evaluate(() => {
        const result = [];
        for (const key of ['bubu', 'calico', 'captain', 'emperor']) {
            const { size, feet } = Cast[key];
            const sheet = Assets.get(key);
            const columns = sheet.width / size;
            const canvas = document.createElement('canvas');
            canvas.width = canvas.height = size;
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            for (let frame = 0; frame < feet.length; frame++) {
                ctx.clearRect(0, 0, size, size);
                ctx.drawImage(sheet, (frame % columns) * size, Math.floor(frame / columns) * size,
                    size, size, 0, 0, size, size);
                const data = ctx.getImageData(0, 0, size, size).data;
                let bottom = -1;
                let clipped = false;
                for (let i = 0; i < size * size; i++) {
                    if (data[i * 4 + 3] < 128) continue;
                    const x = i % size;
                    bottom = Math.floor(i / size);
                    if (x < 4 || x >= size - 4 || bottom < 4 || bottom >= size - 4) clipped = true;
                }
                result.push({ key, frame, clipped, offset: feet[frame][1] - bottom - 1 });
            }
        }
        return result;
    });
    expect(frames.length).toBe(25);
    expect(frames.filter(f => f.clipped || Math.abs(f.offset) > 1)).toEqual([]);
});

test('auto-play completes all 33 stages in order, then restarts with a fresh player', async ({ page }) => {
    const result = await page.evaluate(() => {
        // Run actual physics, input, damage, transitions and AI without waiting for rendering.
        let seed = 2345;
        Math.random = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296);
        const stages = [];
        const bosses = [];
        const tick = () => { Game.update(); Input.reset(); };
        Game.startRun('auto');
        let lastLevel;
        for (let tickNo = 0; tickNo < 65000 && Game.state !== 'VICTORY'; tickNo++) {
            tick();
            if (Game.state === 'GAMEOVER') break;
            if (Game.state !== 'LEVEL' || lastLevel === Game.level) continue;
            lastLevel = Game.level;
            stages.push(Game.level.label.split('　')[0]);
            if (Game.level.boss) bosses.push([Game.stageIndex + 1, Game.level.boss.name]);
            Game.draw();
        }
        const victory = Game.state === 'VICTORY';
        for (let i = 0; i < 210; i++) tick();
        return { victory, stages, bosses, loop: AutoPlay.loopCount, index: Game.stageIndex,
            score: Game.player.score, hp: Game.player.hp, save: Adventure.saved };
    });
    expect(result.victory).toBe(true);
    expect(result.stages).toEqual([
        ...Array.from({ length: 32 }, (_, i) => (1 + Math.floor(i / 4)) + '-' + (1 + i % 4)), '第 33 關'
    ]);
    expect(result.bosses).toEqual([
        ...Array.from({ length: 8 }, (_, i) => [4 * (i + 1), '魚怪大盜']), [33, '深淵鯊皇']
    ]);
    expect(result).toMatchObject({ loop: 1, index: 0, score: 0, hp: 5, save: null });
});

test('pause, reload and death restore the right checkpoint without farming score', async ({ page }) => {
    await page.keyboard.press('Enter');
    await waitForState(page, 'PROLOGUE');
    await page.click('#btn-skip');
    await waitForState(page, 'LEVEL');
    await page.keyboard.press('Escape');
    await expect(page.locator('#panel-title')).toHaveText('暫停中');
    expect(await page.evaluate(() => {
        const before = Game.player.invincibility;
        for (let i = 0; i < 120; i++) Game.update();
        return before === Game.player.invincibility;
    })).toBe(true);
    await page.click('#btn-primary');
    await page.evaluate(() => {
        Object.assign(Game.player, { score: 345, fish: 3, x: Game.level.w - 60, hp: 2 });
    });
    await page.waitForFunction(() => Game.stageIndex === 1 && !Transition.active);
    await page.reload();
    await waitForState(page, 'TITLE');
    await expect(page.locator('#btn-start')).toContainText('1-2');
    await page.click('#btn-new');
    await page.keyboard.press('Escape');
    await page.click('#btn-start');
    await waitForState(page, 'LEVEL');
    expect(await page.evaluate(() => [Game.stageIndex, Game.player.hp])).toEqual([1, 2]);
    await page.evaluate(() => {
        Game.player.score += 100;
        Game.player.invincibility = 0;
        Game.player.takeDamage(5);
    });
    await waitForState(page, 'GAMEOVER');
    await page.click('#btn-primary');
    await waitForState(page, 'LEVEL');
    expect(await page.evaluate(() => [Game.stageIndex, Game.player.hp, Game.player.score,
        Game.player.fish, Game.player.dead, Camera.x])).toEqual([1, 5, 345, 3, false, 0]);
});

test('8-4 leads to the emperor, who telegraphs and fires before the final victory', async ({ page }) => {
    const battle = await page.evaluate(() => {
        const tick = frames => { for (let i = 0; i < frames; i++) { Game.update(); Input.reset(); } };
        Game.stageIndex = 31;
        Game.changeState('LEVEL');
        tick(101);
        Game.level.boss.takeDamage(100);
        tick(160);
        const boss = Game.level.boss;
        const checkpoint = Adventure.saved.index;
        tick(160);
        const warning = boss.eruptionTimer > 18;
        tick(50);
        const fired = boss.eruptionTimer > 0 && boss.eruptionTimer <= 18;
        boss.takeDamage(100);
        tick(160);
        return { checkpoint, warning, fired, state: Game.state, saved: Adventure.saved };
    });
    expect(battle).toEqual({ checkpoint: 32, warning: true, fired: true, state: 'VICTORY', saved: null });
});

test('classic follows the exported stage order without touching the adventure save', async ({ page }) => {
    await page.evaluate(() => {
        Adventure.save({ index: 8, score: 50, hp: 5, fish: 1, ultCharge: 40 });
    });
    await page.click('#btn-classic');
    await waitForState(page, 'PROLOGUE');
    await page.keyboard.press('Escape');
    await waitForState(page, 'LEVEL');
    const result = await page.evaluate(() => {
        const labels = [];
        for (const stage of CampaignData.stages) {
            labels.push(Game.level.label);
            if (Game.level.boss) {
                Game.level.boss.introTimer = 0;
                Game.level.boss.takeDamage(100);
            } else Game.player.x = Game.level.w - 60;
            do { Game.update(); Input.reset(); } while (Transition.active ||
                (Game.state === 'LEVEL' && Game.level.boss && Game.level.boss.dead));
        }
        return { labels, state: Game.state, save: Adventure.saved.index };
    });
    expect(result).toEqual({ labels: ['經典 1　森林', '經典 2　城堡', '經典 3　Boss 戰'], state: 'VICTORY', save: 8 });
});

test.describe('touch', () => {
    test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
    test.beforeEach(async ({ page }) => {
        await page.tap('#btn-start');
        await waitForState(page, 'PROLOGUE');
        await page.tap('#btn-skip');
        await waitForState(page, 'LEVEL');
        await page.waitForFunction(() => Game.player.grounded);
    });

    test('rotating a tablet keeps the hero visible and buttons in the safe area', async ({ page }) => {
        // Simulate a home indicator and a display cutout in landscape.
        await page.addStyleTag({ content: `
            body { padding-bottom: 20px }
            @media (orientation: landscape) { body { padding-inline: 40px } }
        ` });
        for (const [width, height] of [[1024, 768], [768, 1024], [1180, 820], [844, 390]]) {
            await page.setViewportSize({ width, height });
            // Resize events can arrive after innerWidth changes. Sample one complete layout.
            await expect.poll(() => page.evaluate(([w, h]) => {
                if (document.body.clientWidth !== w || document.body.clientHeight !== h) return ['resizing'];
                const canvas = gameCanvas.getBoundingClientRect();
                const player = Game.player;
                const center = canvas.left + (player.x + player.w / 2) * canvas.width / W;
                const halfWidth = 26 * canvas.width / W;
                const feet = canvas.top + (player.y + player.h) * canvas.height / H;
                const inset = w > h ? 40 : 0;
                const buttons = document.querySelectorAll('#touch-controls [role=button]');
                return Array.from(buttons).filter(button => {
                    const box = button.getBoundingClientRect();
                    const obscuresHero = box.top < feet && box.right > center - halfWidth &&
                        box.left < center + halfWidth;
                    return !box.width || obscuresHero || box.left < inset ||
                        box.right > w - inset || box.bottom > h - 20;
                }).map(button => button.id);
            }, [width, height]), { message: `Obstructed controls at ${width}×${height}` }).toEqual([]);
        }
    });

    test('controls stay clear of spawn and resume without a stuck input', async ({ page }) => {
        const exposed = await page.evaluate(() => {
            const rect = gameCanvas.getBoundingClientRect();
            return document.elementFromPoint(rect.x + rect.width * 94 / W, rect.y + rect.height * 470 / H) === gameCanvas;
        });
        expect(exposed).toBe(true);
        await page.tap('#btn-jump');
        await page.waitForFunction(() => Game.player.vy < 0);
        await page.tap('#btn-pause');
        await expect(page.locator('#dpad')).toBeHidden();
        await page.tap('#btn-primary');
        await page.tap('#btn-auto');
        await page.waitForFunction(() => AutoPlay.enabled && Game.player.x > 120);
    });
});

test('an unavailable hero sheet offers a retry and never starts an invisible run', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.route('**/cast/bubu.png*', route => route.abort());
    await page.reload();
    await expect(page.locator('#btn-reload')).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => Game.state)).toBe('LOADING');
    await page.unroute('**/cast/bubu.png*');
    await page.click('#btn-reload');
    await waitForState(page, 'TITLE');
    await expect(page.locator('#btn-start')).toBeVisible();
});

test('missing editor data and invalid saves still allow a fresh adventure', async ({ page }) => {
    await page.evaluate(() => localStorage.setItem(Adventure.saveKey, '{"index":99}'));
    await page.route('**/data/levels/boss.json', route => route.abort());
    await page.reload();
    await waitForState(page, 'TITLE');
    await expect(page.locator('#btn-classic')).toBeHidden();
    await expect(page.locator('#btn-start')).toHaveText('開始冒險');
    await page.click('#btn-start');
    await waitForState(page, 'PROLOGUE');
    await page.keyboard.press('Escape');
    await waitForState(page, 'LEVEL');
    expect(await page.evaluate(() => Game.level.label)).toContain('1-1');
});
