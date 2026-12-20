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
        const sprites = [...Guardians, ...Minions].map(spec => spec.sprite);
        for (const key of ['bubu', 'calico', 'captain', 'emperor', ...sprites]) {
            const { feet } = Cast[key];
            const sheet = Assets.get(key);
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            for (let frame = 0; frame < feet.length; frame++) {
                const { left, top, width, height, dy } = Cast.frameRect(key, frame);
                canvas.width = width;
                canvas.height = height;
                ctx.drawImage(sheet, left, top, width, height, 0, 0, width, height);
                const data = ctx.getImageData(0, 0, width, height).data;
                let bottom = -1;
                let clipped = false;
                for (let i = 0; i < width * height; i++) {
                    if (data[i * 4 + 3] < 128) continue;
                    const x = i % width;
                    bottom = Math.floor(i / width);
                    if (x < 4 || x >= width - 4 || bottom < 4 || bottom >= height - 4) clipped = true;
                }
                result.push({ key, frame, clipped, offset: feet[frame][1] - dy - bottom - 1 });
            }
        }
        return result;
    });
    expect(frames.length).toBe(105);
    expect(frames.filter(f => f.clipped || Math.abs(f.offset) > 1)).toEqual([]);
});

test('all 24 adventure stages introduce their world minion and classic keeps calicos', async ({ page }) => {
    const worlds = await page.evaluate(() => {
        const sprites = [];
        for (let i = 0; i < Adventure.finalIndex; i++) {
            if (Adventure.stage(i).boss) continue;
            const { enemies, minion, groundY } = Adventure.createLevel(i);
            if (!enemies.every(e => e.minion === minion) ||
                !enemies.some(e => e.x < W && groundY - e.y - e.h <= minion.vertical)) {
                throw new Error('Unexpected enemy placement in ' + Adventure.stage(i).number);
            }
            sprites.push(minion.sprite);
        }
        const classic = Adventure.createLevel(0, true);
        return { sprites, classic: classic.enemies.length > 0 && classic.enemies.every(e => !e.minion) };
    });
    expect(worlds.classic).toBe(true);
    expect(worlds.sprites).toEqual(['tanuki', 'puffer', 'boar', 'spider', 'lantern', 'chick', 'penguin', 'snail']
        .flatMap(key => [key, key, key]));
});

test('each minion warns, hits a stationary player and can be dodged', async ({ page }) => {
    const fights = await page.evaluate(() => {
        const fight = (world, dodge) => {
            Game.stageIndex = world * 4;
            Game.checkpoint = null;
            Game.changeState('LEVEL');
            const { level, player } = Game;
            const { minion, groundY } = level;
            // Isolate one encounter on flat ground without pickup healing or spawn protection.
            const enemy = new Enemy(400, groundY - 28, minion);
            level.enemies = [enemy];
            level.platforms = level.platforms.filter(p => !p.oneWay);
            level.hearts = [];
            Object.assign(player, { x: 320, y: groundY - player.h, invincibility: 0 });
            const shots = new Set();
            let warning = 0, hit = null, effect = null;
            for (let t = -minion.warn; t < Math.max(45, minion.duration); t++) {
                if (dodge && t === -14 && enemy.zone) Input.keys.ArrowLeft = true;
                if (dodge && t === -3 && !enemy.zone) Input.keys.ArrowUp = Input.justPressed.ArrowUp = true;
                Game.update();
                Input.reset();
                if (enemy.state === 'windup') warning++;
                if (t === -1 || t === 5 || t === 36) Game.draw();
                if (hit === null && player.hp < player.maxHp) hit = t;
                for (const shot of level.projectiles) shots.add(shot);
                if (enemy.zone) effect = enemy.zone.kind;
                else if (t === 12 && enemy.state === 'attack' && enemy.x < 400) {
                    effect = enemy.y + enemy.h < groundY ? 'jump' : 'slide';
                }
            }
            return { warning, hit, effect, shots: [...shots].map(s => s.kind) };
        };
        return Minions.map((spec, i) => ({ ...fight(i, false), dodge: fight(i, true).hit, warn: spec.warn }));
    });
    for (const fight of fights) {
        expect(fight.warning).toBe(fight.warn);
        expect(fight.hit).toBeGreaterThanOrEqual(0);
        expect(fight.dodge).toBeNull();
    }
    expect(fights.map(f => f.effect || f.shots)).toEqual([
        'jump', ['water', 'water'], ['stone', 'stone'], ['needle', 'needle', 'needle'],
        'flare', 'thunder', 'slide', 'lava'
    ]);
});

test('interrupts cancel a windup and defeated minions leave no active hazards', async ({ page }) => {
    const results = await page.evaluate(() => {
        const tick = n => { for (let i = 0; i < n; i++) { Game.update(); Input.reset(); } };
        return Minions.map((spec, i) => {
            Game.stageIndex = i * 4;
            Game.changeState('LEVEL');
            const { level, player } = Game;
            const pad = level.platforms[1];
            Object.assign(player, { x: pad.x + 12, y: pad.y - player.h });
            const enemy = new Enemy(pad.x + 80, pad.y - 28, spec);
            level.enemies = [enemy];
            tick(spec.warn);
            enemy.takeDamage(1, 1);
            tick(1);
            Game.draw();
            const interrupted = enemy.state === 'hurt' && !enemy.zone && !level.projectiles.length;
            tick(55);
            const target = enemy.zone;
            if (spec.sprite === 'snail' && target?.y + target?.h !== pad.y) {
                throw new Error('Lava must land on the targeted platform');
            }
            tick(spec.warn);
            const attacked = enemy.state === 'attack';
            enemy.takeDamage(1, 1);
            tick(1);
            return interrupted && attacked && enemy.dead && !enemy.zone && !enemy.ember && !level.projectiles.length;
        });
    });
    expect(results).toEqual(Array(8).fill(true));
});

test('each world guardian warns before both attacks and creates its own hazards', async ({ page }) => {
    const encounters = await page.evaluate(() => {
        const results = [];
        for (let world = 1; world <= 8; world++) {
            Game.stageIndex = world * 4 - 1;
            Game.changeState('LEVEL');
            const boss = Game.level.boss;
            boss.introTimer = 0;
            Object.assign(Game.player, { x: 330, invincibility: 1000 });
            const events = [];
            const effects = new Set();
            for (let tick = 0; tick < 480; tick++) {
                Game.update();
                Input.reset();
                if (boss.timer === 0 && boss.fight.move) {
                    events.push([boss.state, boss.fight.move.name]);
                    Game.draw();
                }
                for (const zone of boss.fight.zones) effects.add(zone.kind);
                for (const shot of Game.level.projectiles) effects.add(shot.kind);
                if (boss.attacks === 2 && boss.state === 'idle') break;
            }
            results.push({ sprite: boss.sprite, events, effects: [...effects].sort() });
            boss.takeDamage(boss.hp);
            Game.update();
            if (boss.fight.move || boss.fight.zones.length || Game.level.projectiles.length) {
                throw new Error('Hazards survived the defeat of ' + boss.name);
            }
        }
        return results;
    });
    const moves = new Set();
    for (const { events } of encounters) {
        expect(events.map(([state]) => state)).toEqual(['windup', 'attack', 'windup', 'attack']);
        for (const i of [0, 2]) {
            expect(events[i][1]).toBe(events[i + 1][1]);
            moves.add(events[i][1]);
        }
    }
    expect(moves.size).toBe(16);
    expect(encounters.map(({ sprite, effects }) => [sprite, effects])).toEqual([
        ['mantis', ['leaf', 'slash']], ['crab', ['bubble', 'tide', 'wave']],
        ['armadillo', ['impact', 'rock']], ['bat', ['crystal', 'echo']],
        ['fox', ['ambush', 'wisp']], ['griffin', ['impact', 'thunder']],
        ['yeti', ['ice', 'snow']], ['dragon', ['breath', 'lava']]
    ]);
});

test('dragon breath only hurts inside the active area and leaves platforms safe', async ({ page }) => {
    const samples = await page.evaluate(() => {
        const run = height => {
            Game.stageIndex = 31;
            Game.checkpoint = null;
            Game.changeState('LEVEL');
            const { boss, groundY } = Game.level;
            boss.introTimer = 0;
            const player = Game.player;
            Object.assign(player, { x: 470, y: groundY - player.h - height, invincibility: 0 });
            const hits = [];
            let warnings = 0;
            for (let tick = 0; tick < 180; tick++) {
                const hp = player.hp;
                Game.update();
                Input.reset();
                const zone = boss.fight.zones[0];
                if (zone && zone.delay) warnings++;
                if (player.hp < hp) hits.push([boss.state, boss.timer, zone?.delay]);
            }
            return { warnings, hits };
        };
        return [run(0), run(180)];
    });
    expect(samples).toEqual([
        { warnings: 48, hits: [['attack', 0, 0]] },
        { warnings: 48, hits: [] }
    ]);
});

test('auto-play completes all 33 stages in order, then restarts with a fresh player', async ({ page }) => {
    const result = await page.evaluate(() => {
        // Run actual physics, input, damage, transitions and AI without waiting for rendering.
        let seed = 2345;
        Math.random = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296);
        const stages = [];
        const bosses = [];
        const tick = () => { Game.update(); Input.reset(); };
        const story = new Set();
        Game.startRun('auto');
        let lastLevel;
        for (let tickNo = 0; tickNo < 65000 && Game.state !== 'VICTORY'; tickNo++) {
            tick();
            if (Game.inStory()) {
                const key = Game.state + Game.storyStep;
                if (!story.has(key)) Game.draw();
                story.add(key);
            }
            if (Game.state === 'GAMEOVER') break;
            if (Game.state !== 'LEVEL' || lastLevel === Game.level) continue;
            lastLevel = Game.level;
            stages.push(Game.level.label.split('　')[0]);
            if (Game.level.boss) bosses.push([Game.stageIndex + 1, Game.level.boss.name]);
            Game.draw();
        }
        const victory = Game.state === 'VICTORY';
        for (let i = 0; i < 210; i++) tick();
        const restart = Game.state;
        for (let i = 0; i < 1500 && Game.state !== 'LEVEL'; i++) tick();
        return { story: [...story], restart, victory, stages, bosses, loop: AutoPlay.loopCount, index: Game.stageIndex,
            score: Game.player.score, hp: Game.player.hp, save: Adventure.saved };
    });
    expect(result.victory).toBe(true);
    expect(result.story).toEqual(['PROLOGUE', 'EPILOGUE'].flatMap(state =>
        Array.from({ length: 5 }, (_, index) => state + index)));
    expect(result.restart).toBe('PROLOGUE');
    expect(result.stages).toEqual([
        ...Array.from({ length: 32 }, (_, i) => (1 + Math.floor(i / 4)) + '-' + (1 + i % 4)), '第 33 關'
    ]);
    expect(result.bosses).toEqual([
        [4, '竹影螳王'], [8, '潮汐蟹將'], [12, '赤岩穿山甲'], [16, '紫晶蝠后'],
        [20, '千歲靈狐'], [24, '雷翼獅鷲'], [28, '霜角雪怪'], [32, '熔心魔龍'], [33, '深淵鯊皇']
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
    expect(battle).toEqual({ checkpoint: 32, warning: true, fired: true, state: 'EPILOGUE', saved: null });
    await expect(page.locator('#btn-skip')).toHaveText('跳過尾聲');
    for (let i = 0; i < 5; i++) {
        await page.waitForFunction(n => Game.storyStep === n &&
            Game.storyCharIdx >= Game.epilogueTexts[n].length, i);
        await page.keyboard.press('Enter');
    }
    await waitForState(page, 'VICTORY');
    await expect(page.locator('#panel-title')).toHaveText('奪回了喵布布的魚！');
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
    expect(result).toEqual({ labels: ['經典 1　森林', '經典 2　城堡', '經典 3　Boss 戰'], state: 'EPILOGUE', save: 8 });
    await page.click('#btn-skip');
    await waitForState(page, 'VICTORY');
    expect(await page.evaluate(() => Adventure.saved.index)).toBe(8);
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

    test('tapping advances the ending and skip goes to the results', async ({ page }) => {
        await page.evaluate(() => Game.changeState('EPILOGUE'));
        await page.waitForFunction(() => Game.storyCharIdx === Game.storyLines()[0].length);
        await page.tap('#game-canvas');
        await page.waitForFunction(() => Game.storyStep === 1);
        await page.tap('#btn-skip');
        await waitForState(page, 'VICTORY');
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

test('practice selects each world boss and ends after one fight without touching the save', async ({ page }) => {
    const save = { index: 25, score: 3150, fish: 21, hp: 3, ultCharge: 90 };
    await page.evaluate(snapshot => Adventure.save(snapshot), save);
    await page.click('#btn-bosses');
    const portraits = page.locator('#boss-grid button');
    await expect(portraits).toHaveCount(8);
    const fights = await page.evaluate(() => {
        SFX.setMuted(true);
        const summary = [];
        const tick = n => { for (let i = 0; i < n; i++) { Game.update(); Input.reset(); } };
        for (const button of document.querySelectorAll('#boss-grid button')) {
            button.click();
            const moves = document.querySelector('#boss-moves').textContent;
            document.querySelector('#btn-fight').click();
            tick(140);
            const boss = Game.level.boss;
            AutoPlay.setEnabled(true, false);
            boss.takeDamage(boss.maxHp);
            tick(370); // Includes the usual auto-play restart delay.
            summary.push({
                stage: Game.stageIndex + 1,
                match: button.textContent.includes(boss.name) &&
                    boss.fight.spec.moves.every(move => moves.includes(move.name)),
                state: Game.state, auto: AutoPlay.enabled
            });
            document.querySelector('#btn-primary').click();
            tick(40);
        }
        return summary;
    });
    expect(fights).toEqual(Array.from({ length: 8 }, (_, i) => ({
        stage: (i + 1) * 4, match: true, state: 'VICTORY', auto: false
    })));
    await waitForState(page, 'BOSSES');
    await page.click('#btn-leave-bosses');
    await waitForState(page, 'TITLE');
    await expect(page.locator('#btn-start')).toContainText('7-2');
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem(Adventure.saveKey)))).toEqual(save);
    await page.click('#btn-start');
    await waitForState(page, 'LEVEL');
    expect(await page.evaluate(() => [Game.mode, Game.checkpoint])).toEqual(['adventure', save]);
});

test('practice keyboard controls, loss and retry keep the selected boss', async ({ page }) => {
    await page.keyboard.press('b');
    await page.keyboard.press('ArrowLeft');
    await expect(page.locator('#boss-grid [aria-pressed=true]')).toContainText('8-4');
    await page.keyboard.press('Enter');
    await waitForState(page, 'LEVEL');
    await page.evaluate(() => {
        Game.level.boss.introTimer = 0;
        Game.level.boss.takeDamage(5);
        Game.player.invincibility = 0;
        Game.player.takeDamage(5);
        for (let i = 0; i < 160; i++) { Game.update(); Input.reset(); }
    });
    await waitForState(page, 'GAMEOVER');
    await page.click('#btn-primary');
    await waitForState(page, 'LEVEL');
    expect(await page.evaluate(() => [Game.stageIndex, Game.player.hp,
        Game.level.boss.hp === Game.level.boss.maxHp, Adventure.saved])).toEqual([31, 5, true, null]);
    await page.keyboard.press('Escape');
    await page.click('#btn-back');
    await expect(page.locator('#boss-grid [aria-pressed=true]')).toContainText('8-4');
    await page.keyboard.press('Escape');
    await waitForState(page, 'TITLE');
});
