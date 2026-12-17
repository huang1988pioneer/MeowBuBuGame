const Menu = {
    confirming: false,

    init() {
        const bind = (id, action) => {
            const button = document.getElementById(id);
            button.addEventListener('click', () => {
                button.blur();
                if (Transition.active) return;
                SFX.init();
                action();
            });
        };
        bind('btn-start', () => this.primary());
        bind('btn-bosses', () => Game.changeState('BOSSES'));
        bind('btn-leave-bosses', () => Game.toTitle());
        bind('btn-fight', () => Game.startPractice(BossMenu.index));
        bind('btn-classic', () => Game.startRun('classic'));
        bind('btn-demo', () => Game.startRun('auto'));
        bind('btn-new', () => {
            this.confirming = true;
            this.refresh();
        });
        bind('btn-skip', () => Transition.start(() => Game.changeState('LEVEL')));
        bind('btn-auto', () => AutoPlay.toggle());
        bind('btn-pause', () => Game.pause());
        bind('btn-primary', () => this.primary());
        bind('btn-retry', () => Game.retry());
        bind('btn-back', () => this.back());
        bind('btn-sound', () => this.toggleSound());
        try { SFX.setMuted(localStorage.getItem('meowbubu.muted') === '1'); } catch (_) {}
        this.syncSound();
    },

    toggleSound() {
        SFX.setMuted(!SFX.muted);
        try { localStorage.setItem('meowbubu.muted', SFX.muted ? '1' : '0'); } catch (_) {}
        this.syncSound();
    },

    syncSound() {
        const button = document.getElementById('btn-sound');
        button.setAttribute('aria-pressed', String(SFX.muted));
        button.title = (SFX.muted ? '開啟聲音' : '靜音') + ' (M)';
    },

    primary() {
        if (Transition.active) return;
        if (this.confirming) {
            this.confirming = false;
            Game.startRun('adventure');
        } else if (Game.paused) Game.resume();
        else if (Game.state === 'TITLE') Game.startRun('adventure', Adventure.saved);
        else if (Game.state === 'GAMEOVER') Game.retry();
        else if (Game.state === 'VICTORY') this.back();
    },

    back() {
        if (this.confirming) {
            this.confirming = false;
            this.refresh();
        } else if (Game.mode === 'practice' && Game.state !== 'BOSSES') {
            Game.changeState('BOSSES');
        } else Game.toTitle();
    },

    handleKey(e) {
        const key = normalizeKey(e);
        if (key === 'Escape') {
            if (!e.repeat && !Transition.active) {
                if (this.confirming) this.back();
                else if (Game.paused) Game.resume();
                else if (Game.state === 'LEVEL') Game.pause();
                else if (Game.state === 'PROLOGUE') Transition.start(() => Game.changeState('LEVEL'));
                else if (['GAMEOVER', 'VICTORY', 'BOSSES'].includes(Game.state)) this.back();
            }
            return true;
        }
        if (e.code === 'KeyM') {
            if (!e.repeat) this.toggleSound();
            return true;
        }
        if (Game.state === 'BOSSES') {
            if (!Transition.active) BossMenu.handleKey(e);
            return true;
        }
        if (Game.state === 'TITLE' && !this.confirming && !Transition.active && e.code === 'KeyB') {
            if (!e.repeat) Game.changeState('BOSSES');
            return true;
        }
        if (e.target.tagName === 'BUTTON' && (key === 'Enter' || key === ' ')) return true;
        if (Game.paused || this.confirming) {
            if (!e.repeat && key === 'Enter') this.primary();
            return true;
        }
        return false;
    },

    refresh() {
        const el = id => document.getElementById(id);
        const title = Game.state === 'TITLE' && !this.confirming;
        const live = Game.state === 'LEVEL' && !Game.paused;
        const won = Game.state === 'VICTORY';
        const result = won || Game.state === 'GAMEOVER';
        el('game-container').classList.toggle('playing', live);
        el('game-container').classList.toggle('in-level', Game.state === 'LEVEL');
        Layout.fit();
        const selecting = Game.state === 'BOSSES';
        el('toolbar').hidden = this.confirming || Game.paused || result || selecting;
        el('boss-select').hidden = !selecting;
        if (selecting) BossMenu.open();
        el('btn-skip').hidden = Game.state !== 'PROLOGUE';
        el('btn-auto').hidden = el('btn-pause').hidden = !live;
        el('title-menu').hidden = !title;
        el('panel').hidden = !this.confirming && !Game.paused && !result;

        if (title) {
            const stage = Adventure.saved && Adventure.stage(Adventure.saved.index);
            el('btn-start').textContent = stage ? '繼續冒險　' + stage.number + ' ' + stage.name : '開始冒險';
            el('btn-new').hidden = !stage;
            el('btn-classic').hidden = !CampaignData.stages.length;
            el('title-hint').textContent = TouchUI.isActive() ? '建議橫持手機　·　長按跳躍可跳得更高' :
                'Enter 開始　·　H 掛機　·　Esc 暫停　·　M 靜音';
        }
        if (el('panel').hidden) return;
        el('btn-retry').hidden = !Game.paused;
        el('btn-back').hidden = won;
        el('btn-back').textContent = this.confirming ? '取消' : '回標題';
        if (this.confirming) {
            el('panel-stage').textContent = '新冒險';
            el('panel-title').textContent = '從 1-1 重新開始？';
            el('panel-detail').textContent = '進入第一關後將取代目前的主線存檔。';
            el('btn-primary').textContent = '重新開始';
            el('panel-hint').textContent = '';
            return;
        }
        el('panel-stage').textContent = Game.level.label;
        if (Game.mode === 'practice') {
            const boss = Game.level.boss;
            el('panel-title').textContent = Game.paused ? '暫停中' : won ? '擊敗了' + boss.name + '！' : '挑戰失敗';
            el('panel-detail').textContent = won
                ? '剩餘生命　' + Game.player.hp + ' / ' + Game.player.maxHp + '　　　分數　' + Game.player.score
                : boss.name + '　·　剩餘生命 ' + boss.hp + ' / ' + boss.maxHp;
            el('panel-hint').textContent = won ? '挑戰完成　·　主線進度已保留' : boss.fight.spec.hint;
            el('btn-primary').textContent = Game.paused ? '繼續遊戲' : won ? '選擇首領' : '再戰一次';
            el('btn-retry').hidden = !Game.paused && !won;
            el('btn-retry').textContent = '再戰一次';
            el('btn-back').textContent = '選擇首領';
            return;
        }
        el('btn-retry').textContent = '重試本關';
        el('panel-title').textContent = Game.paused ? '暫停中' : won ? '奪回了喵布布的魚！' : '喵布布倒下了…';
        el('panel-detail').textContent = '分數　' + Game.player.score + '　　　收集魚數　' + Game.player.fish;
        el('btn-primary').textContent = Game.paused ? '繼續遊戲' : won ? '回標題' : '重試本關';
        let hint = Game.mode === 'adventure'
            ? (Adventure.persistent ? '已自動儲存至本關起點' : '瀏覽器無法儲存，進度僅保留於本分頁')
            : '此模式不會覆蓋主線存檔';
        if (Game.paused) {
            hint += TouchUI.isActive() ? '' : '　·　空白跳躍　Z 攻擊　X 技能　V 大絕';
        } else if (AutoPlay.enabled) hint = '掛機中，即將自動重新出發';
        else if (won) hint = Game.mode === 'classic' ? '經典戰役完成' : '全 33 關完成';
        el('panel-hint').textContent = hint;
    }
};

// The portraits use the same character cells, moves and hints as the campaign.
const BossMenu = {
    index: 0,
    ticks: 0,

    open() {
        const grid = document.getElementById('boss-grid');
        if (!grid.children.length) {
            Guardians.forEach((boss, index) => {
                const button = document.createElement('button');
                button.type = 'button';
                button.setAttribute('aria-pressed', 'false');
                button.style.setProperty('--accent', boss.color);
                const portrait = document.createElement('canvas');
                portrait.width = 288;
                portrait.height = 184;
                this.paint(portrait, index, 0);
                const stage = document.createElement('span');
                stage.textContent = (index + 1) + '-' + Adventure.perWorld;
                const name = document.createElement('strong');
                name.textContent = boss.name;
                button.append(portrait, stage, name);
                button.addEventListener('click', () => this.select(index));
                grid.append(button);
            });
        }
        this.reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        this.select(this.index);
    },

    paint(portrait, index, frame) {
        const c = portrait.getContext('2d');
        const { width, height } = portrait;
        c.clearRect(0, 0, width, height);
        safeDrawImage(c, Assets.get('world' + (index + 1)), 0, 0, width, height);
        c.fillStyle = 'rgba(3, 12, 32, .48)';
        c.fillRect(0, 0, width, height);
        Cast.draw(c, Guardians[index].sprite, frame, width / 2, height - 10, 136, index % 4 < 2 ? 1 : -1);
    },

    // Preview each move in turn, using the fight's actual wind-up and attack poses.
    update() {
        if (this.reducedMotion || ++this.ticks % 12) return;
        const moves = Guardians[this.index].moves;
        const turn = Math.floor(this.ticks / 108) % moves.length;
        const attack = moves[turn].frame || (turn ? 5 : 4);
        const frame = [0, 1, 0, 2, 0, 3, 3, attack, attack][(this.ticks / 12) % 9];
        this.paint(this.portrait, this.index, frame);
    },

    select(index) {
        const buttons = document.getElementById('boss-grid').children;
        if (this.portrait) this.paint(this.portrait, this.index, 0);
        buttons[this.index].setAttribute('aria-pressed', 'false');
        this.index = index;
        this.ticks = 0;
        this.portrait = buttons[index].querySelector('canvas');
        const boss = Guardians[index];
        buttons[index].setAttribute('aria-pressed', 'true');
        buttons[index].focus({ preventScroll: true });
        document.getElementById('boss-moves').textContent =
            Adventure.worlds[index] + '　·　' + boss.moves.map(move => move.name).join(' / ');
        document.getElementById('boss-tip').textContent = boss.hint;
    },

    handleKey(e) {
        const key = normalizeKey(e);
        const delta = { ArrowRight: 1, ArrowLeft: -1, ArrowUp: -4, ArrowDown: 4 }[key];
        if (delta) {
            e.preventDefault();
            this.select((this.index + delta + Guardians.length) % Guardians.length);
        } else if (key === 'Enter' && document.activeElement === document.getElementById('boss-grid').children[this.index]) {
            e.preventDefault();
            if (!e.repeat) {
                SFX.init();
                Game.startPractice(this.index);
            }
        }
    }
};
