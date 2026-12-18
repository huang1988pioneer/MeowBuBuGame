// Same order as Adventure.worlds. Ranges and movement are in world pixels.
// Negative attack time is the warning. A locked target never follows a dodge.
const Minions = [
    {
        sprite: 'tanuki', name: '竹葉狸', move: '飛葉跳踢', color: '#baff62',
        tip: '等牠起跳，再離開落點', range: 144, vertical: 108, warn: 28, duration: 31,
        act(e, level, t) {
            if (!t) e.vy = -6.4;
            // Gravity and landing still use the normal one-way platform rules.
            if (t < 24) advanceMinion(e, level, Math.abs(e.targetX - e.startX) / 24);
            else e.vx = 0;
        }
    },
    {
        sprite: 'puffer', name: '水花河豚', move: '波浪水彈', color: '#69ecff',
        tip: '跳過一前一後的兩顆水彈', range: 280, vertical: 145, warn: 30, duration: 27,
        act(e, level, t) {
            if (t === 0 || t === 16) fireMinionShot(e, level, 'water', 4);
        }
    },
    {
        sprite: 'boar', name: '裂岩山豬', move: '雙向碎岩', color: '#ffc16b',
        tip: '山豬低頭時，跳過兩側滾石', range: 185, vertical: 100, warn: 34, duration: 18,
        act(e, level, t) {
            if (t) return;
            for (const dir of [-1, 1]) {
                level.projectiles.push(new MinionShot(e, 'stone', 4.2 * dir, 0));
            }
        }
    },
    {
        sprite: 'spider', name: '晶刺蛛', move: '晶針散射', color: '#ef9aff',
        tip: '拉開距離，穿過三枚晶針的空隙', range: 270, vertical: 190, warn: 33, duration: 18,
        act(e, level, t) {
            if (t) return;
            for (const angle of [-0.36, 0, 0.36]) fireMinionShot(e, level, 'needle', 4.6, angle);
        }
    },
    {
        sprite: 'lantern', name: '赤燈妖', move: '燈火爆燃', color: '#ff8062',
        tip: '退出火圈，或攻擊牠打斷蓄力', range: 126, vertical: 110, warn: 39, duration: 15,
        prepare(e) {
            e.zone = { kind: 'flare', x: e.startX, y: e.y + 8, radius: 95 };
        }
    },
    {
        sprite: 'chick', name: '雷羽雛鳥', move: '定點雷擊', color: '#ffed70',
        tip: '黃線出現後，橫移避開落雷', range: 255, vertical: 205, warn: 43, duration: 10,
        prepare(e, level) {
            e.zone = { kind: 'thunder', x: e.targetX - 20, y: 70, w: 40, h: level.groundY - 70 };
        }
    },
    {
        sprite: 'penguin', name: '冰滑企鵝', move: '冰面滑衝', color: '#91e8ff',
        tip: '跳過滑衝，趁牠煞車時反擊', range: 215, vertical: 100, warn: 29, duration: 41,
        act(e, level, t) {
            advanceMinion(e, level, Math.min(7.6, (this.duration - t) * 0.45));
        }
    },
    {
        sprite: 'snail', name: '熔火蝸牛', move: '拋射熔漿', color: '#ffac52',
        tip: '避開拋物線，等熔漿消退再落地', range: 285, vertical: 190, warn: 32, duration: 90,
        prepare(e, level, player) {
            // Find the surface below the target, including raised platforms.
            let floor = level.groundY;
            for (const p of level.platforms) {
                if (e.targetX >= p.x && e.targetX <= p.x + p.w && p.y >= player.y + player.h - 1) {
                    floor = Math.min(floor, p.y);
                }
            }
            e.zone = { kind: 'lava', x: e.targetX - 36, y: floor - 18, w: 72, h: 18, flight: 36 };
        },
        act(e, level, t) {
            const p = t / e.zone.flight;
            e.ember = p < 1 ? {
                x: e.startX + (e.targetX - e.startX) * p,
                y: e.y - 9 + (e.zone.y - e.y + 9) * p - 420 * p * (1 - p),
                radius: 10
            } : null;
        }
    }
];

function advanceMinion(e, level, speed) {
    e.vx = e.dir * speed;
    e.x = Math.max(0, Math.min(level.w - e.w, e.x + e.vx));
}

function updateMinion(e, level, player, grounded) {
    const spec = e.minion;
    if (e.cooldown > 0) e.cooldown--;
    if (e.state === 'walk') {
        if (!grounded) return;
        const x = e.x + e.w / 2;
        const dx = player.x + player.w / 2 - x;
        const dy = player.y + player.h - (e.y + e.h);
        if (e.cooldown || player.dead || Math.abs(dx) > spec.range || Math.abs(dy) > spec.vertical ||
            x < Camera.x || x > Camera.x + W) {
            e.patrol(level);
            return;
        }
        e.dir = dx < 0 ? -1 : 1;
        e.startX = x;
        e.targetX = x + dx;
        e.targetY = player.y + player.h / 2;
        e.vx = 0;
        e.state = 'windup';
        e.attackTimer = -spec.warn;
        if (spec.prepare) spec.prepare(e, level, player);
    } else {
        e.attackTimer++;
    }
    const t = e.attackTimer;
    const z = e.zone;
    if (z) {
        z.delay = Math.max(0, (z.flight || 0) - t);
        z.duration = spec.duration - t;
        z.dir = e.dir;
    }
    if (t < 0) return;
    if (t >= spec.duration) {
        e.state = 'walk';
        e.zone = e.ember = null;
        e.cooldown = 100;
        return;
    }
    e.state = 'attack';
    if (spec.act) spec.act(e, level, t);
    if (e.ember && circleHitsPlayer(e.ember, player)) player.takeDamage(1);
    if (!z || z.delay) return;
    if (z.radius ? circleHitsPlayer(z, player) : aabb(z, player)) player.takeDamage(1);
}

function drawMinionTip(ctx, spec, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(W / 2 - 190, 68);
    ctx.fillStyle = 'rgba(10, 16, 38, .91)';
    ctx.fillRect(0, 0, 380, 70);
    ctx.fillStyle = spec.color;
    ctx.fillRect(0, 0, 4, 70);
    Cast.draw(ctx, spec.sprite, 0, 44, 59, 49);
    ctx.textAlign = 'left';
    ctx.font = '900 21px "Noto Sans TC", sans-serif';
    ctx.fillText(spec.name + ' · ' + spec.move, 86, 28);
    ctx.fillStyle = '#fff8e4';
    ctx.font = 'bold 18px "Noto Sans TC", sans-serif';
    ctx.fillText(spec.tip, 86, 55, 282);
    ctx.restore();
}

function drawMinionAttack(ctx, e) {
    if (e.state !== 'windup' && e.state !== 'attack') return;
    const { color, warn } = e.minion;
    const z = e.zone;
    ctx.save();
    if (z && z.kind === 'flare') {
        const fire = ctx.createRadialGradient(z.x, z.y, 0, z.x, z.y, z.radius);
        fire.addColorStop(0, '#ffcf47');
        fire.addColorStop(1, '#ff3513');
        ctx.globalAlpha = z.delay ? 0.2 : 0.7;
        ctx.fillStyle = fire;
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = z.delay ? color : '#ffec7c';
        ctx.lineWidth = 3;
        if (z.delay) ctx.setLineDash([8, 5]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        const progress = z.delay ? 1 - z.delay / warn : 1 - z.duration / e.minion.duration;
        ctx.arc(z.x, z.y, z.radius * progress, 0, Math.PI * 2);
        ctx.stroke();
    } else if (z) {
        drawAttackZone(ctx, z, color);
    }

    // Leaves behind the airborne kick and ice chips at the penguin's feet.
    if (e.state === 'attack' && e.vx) {
        const slide = e.minion.sprite === 'penguin';
        ctx.save();
        ctx.translate(e.x + e.w / 2, e.y + e.h - (slide ? 3 : 19));
        ctx.scale(e.dir, 1);
        for (let i = 0; i < 5; i++) {
            const age = (e.attackTimer + i * 3) % 14;
            if (age > e.attackTimer) continue;
            ctx.save();
            const rise = slide ? age * (14 - age) * 0.26 : e.vy * age - 0.26 * age * age;
            ctx.translate(-12 - age * Math.abs(e.vx) * 0.65, -rise);
            ctx.globalAlpha = 1 - age / 14;
            ctx.rotate(i + age * 0.28);
            ctx.fillStyle = i % 2 ? color : slide ? '#fff' : '#73de39';
            if (slide) ctx.fillRect(-3, -3, 6, 6);
            else {
                ctx.beginPath();
                ctx.ellipse(0, 0, 7, 3, 0, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.restore();
        }
        ctx.restore();
    }

    if (e.ember) {
        ctx.fillStyle = '#fff5a1';
        ctx.strokeStyle = '#ff5200';
        ctx.lineWidth = 5;
        ctx.shadowColor = color;
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(e.ember.x, e.ember.y, e.ember.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
    }

    // A filling ring counts down to the first active frame, even for
    // enemies that don't mark a separate danger zone on the ground.
    if (e.state === 'windup') {
        ctx.translate(e.startX, e.y - 36);
        ctx.fillStyle = '#27132d';
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = ctx.fillStyle = color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        const start = -Math.PI / 2;
        ctx.arc(0, 0, 13, start, start + Math.PI * 2 * (1 + e.attackTimer / warn));
        ctx.stroke();
        ctx.fillRect(-2, -8, 4, 10);
        ctx.fillRect(-2, 4, 4, 4);
    }
    ctx.restore();
}

function fireMinionShot(e, level, kind, speed, offset = 0) {
    const angle = Math.atan2(e.targetY - (e.y + 8), e.targetX - e.startX) + offset;
    level.projectiles.push(new MinionShot(e, kind, speed * Math.cos(angle), speed * Math.sin(angle)));
}

class MinionShot {
    constructor(owner, kind, vx, vy) {
        this.owner = owner;
        this.kind = kind;
        this.vx = vx;
        this.vy = vy;
        this.x = owner.startX;
        this.y = kind === 'stone' ? owner.y + owner.h - 10 : owner.y + 8;
        this.radius = kind === 'needle' ? 6 : 10;
        this.life = 0;
        this.isPlayer = false;
        this.dead = false;
    }

    update(level) {
        this.life++;
        if (this.owner.dead || this.life > 95) {
            this.dead = true;
            return;
        }
        this.x += this.vx;
        if (this.kind === 'stone') {
            const prev = this.y + this.radius;
            this.vy += 0.5;
            this.y += this.vy;
            for (const p of level.platforms) {
                if (this.x >= p.x && this.x <= p.x + p.w && prev <= p.y && this.y + this.radius >= p.y) {
                    this.y = p.y - this.radius;
                    this.vy = 0;
                }
            }
        } else {
            this.y += this.vy;
            if (this.kind === 'water') this.y += 2.2 * Math.cos(this.life * 0.18);
        }
        if (this.y > level.groundY || this.x < 0 || this.x > level.w) this.dead = true;
        else if (circleHitsPlayer(this, Game.player)) {
            Game.player.takeDamage(1);
            this.dead = true;
        }
    }

    draw(ctx) {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.fillStyle = this.owner.minion.color;
        ctx.strokeStyle = '#fffbe5';
        ctx.lineWidth = 2;
        ctx.beginPath();
        if (this.kind === 'needle') {
            ctx.rotate(Math.atan2(this.vy, this.vx));
            ctx.moveTo(-12, 0);
            ctx.lineTo(-5, -5);
            ctx.lineTo(13, 0);
            ctx.lineTo(-5, 5);
            ctx.closePath();
        } else if (this.kind === 'stone') {
            ctx.rotate(this.life * Math.sign(this.vx) * 0.26);
            ctx.strokeStyle = '#641f12';
            for (let i = 0; i < 6; i++) ctx.lineTo(11 * Math.cos(i * Math.PI / 3), 11 * Math.sin(i * Math.PI / 3));
            ctx.closePath();
            ctx.moveTo(-4, 0);
            ctx.lineTo(-1, -5);
            ctx.lineTo(6, 0);
        } else {
            ctx.fillStyle = '#1cb9fc';
            ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
            ctx.moveTo(-6, -1);
            ctx.lineTo(-2, -5);
        }
        ctx.fill();
        ctx.stroke();
        ctx.restore();
    }
}
