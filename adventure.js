// Main adventure and the optional JSON campaign share the same level lifecycle.
const Adventure = {
    worlds: ['月影竹林', '夕照水城', '赤岩峽谷', '星晶洞窟', '古木神社', '雲端遺跡', '極光冰城', '熔岩要塞'],
    perWorld: 4,
    get finalIndex() { return this.worlds.length * this.perWorld; },
    saveKey: 'meowbubu.adventure.v1',
    saved: null,
    persistent: true,

    stage(index) {
        const final = index === this.finalIndex;
        const world = Math.min(this.worlds.length, Math.floor(index / this.perWorld) + 1);
        const part = index % this.perWorld + 1;
        return {
            world, part, final, boss: final || part === this.perWorld,
            number: final ? '33' : world + '-' + part,
            name: final ? '深淵王座' : this.worlds[world - 1],
            width: final ? 960 : part === this.perWorld ? 1080 : 2400 + world * 160 + part * 90
        };
    },

    createLevel(index, classic) {
        if (classic) {
            const stage = CampaignData.stages[index];
            const data = CampaignData.levels[stage.levelId];
            const level = buildLevelFromData(data);
            level.label = '經典 ' + (index + 1) + '　' + (stage.label || data.name || stage.levelId);
            return level;
        }

        const stage = this.stage(index);
        // Keep platform and pickup positions identical after retrying or reloading.
        let seed = (index + 1) * 7919;
        const random = () => {
            seed = (1664525 * seed + 1013904223) >>> 0;
            return seed / 4294967296;
        };
        const level = generateLevel({
            width: stage.width, type: stage.boss ? 'boss' : 'normal',
            bg: 'world' + stage.world, groundY: 490, part: stage.part, world: stage.world, final: stage.final
        }, random);
        level.label = stage.final ? '第 33 關　終極首領' : stage.number + '　' + stage.name;
        return level;
    },

    load() {
        try {
            const save = JSON.parse(localStorage.getItem(this.saveKey));
            if (save && Number.isInteger(save.index) && save.index >= 0 && save.index <= this.finalIndex &&
                Number.isSafeInteger(save.score) && save.score >= 0 &&
                Number.isSafeInteger(save.fish) && save.fish >= 0 &&
                Number.isInteger(save.hp) && save.hp > 0 && save.hp <= 5 &&
                Number.isFinite(save.ultCharge) && save.ultCharge >= 0 && save.ultCharge <= 100) {
                this.saved = save;
            }
        } catch (_) { /* Storage may be disabled or a prior save may be invalid. */ }
    },

    save(checkpoint) {
        this.saved = checkpoint;
        try {
            if (checkpoint) localStorage.setItem(this.saveKey, JSON.stringify(checkpoint));
            else localStorage.removeItem(this.saveKey);
            this.persistent = true;
        } catch (_) {
            this.persistent = false;
        }
    }
};
