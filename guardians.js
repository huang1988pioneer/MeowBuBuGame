// World encounters use simulation ticks throughout, including warnings and delayed hits.
// Each move gets a fresh target snapshot at wind-up. The boss stays vulnerable throughout.
const Guardians = [
    {
        sprite: 'mantis', name: '竹影螳王', color: '#baff76',
        hint: '跳過突進，留意折返的葉刃',
        moves: [
            {
                name: '疾風鐮斬', warn: 35, duration: 26,
                prepare(f) {
                    f.forwardZone('slash', 350, 62, this.warn, 21);
                },
                step(f, t) {
                    if (t <= 20) f.advance(15);
                }
            },
            {
                name: '迴旋葉刃', warn: 34, duration: 54,
                step(f, t) {
                    if (t === 1 || (t === 20 && f.boss.phase >= 2)) {
                        f.fire('leaf', 10, 0, t === 1 ? 36 : 105);
                    }
                }
            }
        ]
    },
    {
        sprite: 'crab', name: '潮汐蟹將', color: '#77f4ff',
        hint: '躍上平台，避開兩側湧來的浪潮',
        moves: [
            {
                name: '彈跳水泡', warn: 30, duration: 58, frame: 5,
                step(f, t) {
                    if (t % 18 === 1 && t <= 37) f.fire('bubble', 4 + t / 20, -6, 60);
                }
            },
            {
                name: '雙潮夾擊', warn: 42, duration: 66, frame: 4,
                prepare(f) {
                    f.zone('tide', f.level.w / 2, f.level.w, 40, this.warn, 0);
                },
                step(f, t) {
                    if (t !== 1) return;
                    const speed = 6 + f.boss.phase;
                    f.shot('wave', 0, f.floor - 22, speed, 0);
                    f.shot('wave', f.level.w, f.floor - 22, -speed, 0);
                }
            }
        ]
    },
    {
        sprite: 'armadillo', name: '赤岩穿山甲', color: '#ffcd76',
        hint: '翻滾撞牆會反彈，跳離落地衝擊波',
        moves: [
            {
                name: '岩甲反彈', warn: 35, duration: 96, frame: 5,
                step(f) {
                    const start = f.center;
                    f.advance(11 + f.boss.phase);
                    f.rotation += (f.center - start) / 51;
                    if (f.boss.x === 0 || f.boss.x === f.level.w - f.boss.w) {
                        f.boss.dir *= -1;
                        Camera.shake(4, 8);
                    }
                }
            },
            {
                name: '裂地重擊', warn: 30, duration: 58, frame: 4,
                prepare(f) {
                    f.zone('impact', f.target, 140, 55, this.warn + 42, 10);
                },
                step(f, t) {
                    const p = Math.min(1, t / 42);
                    f.moveTo(f.startX + (f.target - f.startX) * p, 780 * p * (1 - p));
                    if (t === 42) {
                        Camera.shake(7, 14);
                        for (const vx of [-8, 8]) f.shot('rock', f.center, f.floor - 16, vx, 0);
                    }
                }
            }
        ]
    },
    {
        sprite: 'bat', name: '紫晶蝠后', color: '#f2abff',
        hint: '穿過音波間隙，移出紫色落晶標記',
        moves: [
            {
                name: '扇形音波', warn: 32, duration: 66,
                step(f, t) {
                    f.moveTo(f.startX, 135 * Math.sin(Math.PI * t / this.duration));
                    if (t !== 21 && t !== 45) return;
                    const angle = Math.atan2(f.targetY - (f.floor - 55), Math.abs(f.target - f.center));
                    for (let i = -1; i <= 1; i++) {
                        const a = angle + i * 0.42;
                        f.fire('echo', Math.cos(a) * 6, Math.sin(a) * 6, 55);
                    }
                }
            },
            {
                name: '星晶雨', warn: 40, duration: 68,
                prepare(f) {
                    for (let i = 0; i < 3 + f.boss.phase; i++) {
                        const offset = Math.ceil(i / 2) * (i % 2 ? 105 : -105);
                        const x = f.target + offset;
                        if (x > 0 && x < f.level.w) f.zone('crystal', x, 40, 415, this.warn + i * 9, 0);
                    }
                }
            }
        ]
    },
    {
        sprite: 'fox', name: '千歲靈狐', color: '#ffac91',
        hint: '看清狐影落點，繞過追蹤的狐火',
        moves: [
            {
                name: '狐影奇襲', warn: 42, duration: 35,
                prepare(f) {
                    const offset = f.center > f.target ? -125 : 125;
                    f.flank = f.target + offset;
                    if (f.flank < f.boss.w / 2 || f.flank > f.level.w - f.boss.w / 2) {
                        f.flank = f.target - offset;
                    }
                    f.zone('ambush', f.target, 150, 72, this.warn + 10, 12);
                },
                step(f, t) {
                    if (t === 1) {
                        Particles.emit(f.center, f.floor - 50, 15, f.spec.color, 'sparkle');
                        f.moveTo(f.flank);
                        f.boss.dir = f.center > f.target ? -1 : 1;
                    }
                    if (t >= 10 && t <= 25) f.advance(12);
                }
            },
            {
                name: '追魂狐火', warn: 36, duration: 58,
                step(f, t) {
                    if (t === 1 || t === 20 || t === 39) f.fire('wisp', 3, -4, 68);
                }
            }
        ]
    },
    {
        sprite: 'griffin', name: '雷翼獅鷲', color: '#fff47c',
        hint: '避開俯衝落點，連續移動躲落雷',
        moves: [
            {
                name: '破空俯衝', warn: 32, duration: 65,
                prepare(f) {
                    f.zone('impact', f.target, 116, 66, this.warn + 50, 10);
                },
                step(f, t) {
                    if (t <= 24) {
                        f.moveTo(f.startX, 225 * Math.sin(t * Math.PI / 48));
                    } else {
                        const p = Math.min(1, (t - 24) / 26);
                        f.moveTo(f.startX + p * (f.target - f.startX), 225 * (1 - p));
                        if (t === 50) Camera.shake(5, 10);
                    }
                }
            },
            {
                name: '連鎖落雷', warn: 30, duration: 88,
                step(f, t, player) {
                    if (t === 1 || t === 23 || t === 45) {
                        f.zone('thunder', player.x + player.w / 2, 54, 425, 32, 10);
                    }
                }
            }
        ]
    },
    {
        sprite: 'yeti', name: '霜角雪怪', color: '#9beaff',
        hint: '跳過冰刺，逆風移動抵抗吹雪',
        moves: [
            {
                name: '冰拳地裂', warn: 39, duration: 80, frame: 5,
                prepare(f) {
                    for (let i = 1; i <= 12; i++) {
                        const x = f.center + f.boss.dir * i * 82;
                        if (x < 0 || x > f.level.w) break;
                        f.zone('ice', x, 78, 80, this.warn + i * 6, 23);
                    }
                }
            },
            {
                name: '極寒吹雪', warn: 35, duration: 88, frame: 4,
                step(f, t, player) {
                    if (!player.dead && player.ultTimer === 0) player.vx += f.boss.dir * 0.62;
                    if (t % 14 === 1) f.fire('snow', 7, 0, [27, 126, 76][Math.floor(t / 14) % 3]);
                }
            }
        ]
    },
    {
        sprite: 'dragon', name: '熔心魔龍', color: '#ff9951',
        hint: '躍上高台躲龍息，遠離隕火殘留的熔岩',
        moves: [
            {
                name: '熔岩龍息', warn: 48, duration: 62,
                prepare(f) {
                    f.forwardZone('breath', 620, 76, this.warn, this.duration);
                }
            },
            {
                name: '隕火墜落', warn: 42, duration: 94,
                prepare(f) {
                    const direction = f.target < f.level.w / 2 ? 1 : -1;
                    for (let i = 0; i < 2 + f.boss.phase; i++) {
                        const x = f.target + direction * 128 * i;
                        f.zone('lava', x, 98, 24, this.warn + 30 + i * 12, 90);
                    }
                }
            }
        ]
    }
];

class GuardianFight {
    constructor(boss, spec) {
        this.boss = boss;
        this.spec = spec;
        this.zones = [];
        this.rotation = 0;
        this.move = null;
    }

    get center() { return this.boss.x + this.boss.w / 2; }
    get floor() { return this.boss.y + this.boss.h; }

    moveTo(center, lift = 0) {
        const b = this.boss;
        b.x = Math.max(0, Math.min(this.level.w - b.w, center - b.w / 2));
        b.y = this.level.groundY - b.h - lift;
    }

    advance(distance) {
        this.moveTo(this.center + this.boss.dir * distance);
    }

    shot(kind, x, y, vx, vy) {
        this.level.projectiles.push(new GuardianShot(kind, x, y, vx, vy, this.spec.color));
    }

    fire(kind, speed, vy, height) {
        this.shot(kind, this.center + this.boss.dir * 30, this.floor - height, this.boss.dir * speed, vy);
    }

    zone(kind, center, width, height, delay, duration) {
        this.zones.push({
            kind, x: center - width / 2, y: this.level.groundY - height,
            w: width, h: height, delay, duration, dir: this.boss.dir
        });
    }

    forwardZone(kind, length, height, delay, duration) {
        this.zone(kind, this.center + length / 2 * this.boss.dir, length, height, delay, duration);
    }

    update(level, player) {
        this.level = level;
        // Advance existing warnings before scheduling new ones so the first
        // damaging tick is also the first frame drawn as active.
        this.updateZones(player);
        const b = this.boss;
        if (b.state === 'idle') {
            const dx = player.x + player.w / 2 - this.center;
            b.dir = dx > 0 ? 1 : -1;
            if (Math.abs(dx) > 126) this.advance(1.3 + b.phase * 0.45);
            if (b.timer >= 58 - b.phase * 8) {
                b.state = 'windup';
                b.timer = 0;
                this.startX = this.center;
                this.target = player.x + player.w / 2;
                this.targetY = player.y + player.h / 2;
                this.move = this.spec.moves[b.attacks++ % this.spec.moves.length];
                if (this.move.prepare) this.move.prepare(this);
            }
        } else if (b.state === 'windup' && b.timer >= this.move.warn) {
            b.state = 'attack';
            b.timer = 0;
            SFX.attack();
        } else if (b.state === 'attack') {
            if (this.move.step) this.move.step(this, b.timer, player);
            if (b.timer >= this.move.duration) {
                this.moveTo(this.center);
                b.state = 'idle';
                b.timer = 0;
                this.move = null;
                this.rotation = 0;
            }
        }
    }

    updateZones(player) {
        for (const zone of this.zones) {
            if (zone.delay > 0) {
                zone.delay--;
                if (zone.delay === 0) {
                    if (zone.kind === 'crystal') this.shot('crystal', zone.x + zone.w / 2, zone.y, 0, 10);
                    else if (zone.kind === 'thunder' || zone.kind === 'lava') Camera.shake(4, 8);
                }
            } else {
                zone.duration--;
            }
            if (!zone.delay && zone.duration > 0 && aabb(zone, player)) player.takeDamage(1);
        }
        this.zones = this.zones.filter(z => z.delay > 0 || z.duration > 0);
    }
}

// Enemy projectiles share the level's update/filter cycle with player shots.
class GuardianShot {
    constructor(kind, x, y, vx, vy, color) {
        this.kind = kind;
        this.x = x;
        this.y = y;
        this.initialVx = this.vx = vx;
        this.vy = vy;
        this.color = color;
        this.radius = kind === 'wave' ? 22 : kind === 'bubble' ? 16 : 12;
        this.life = 0;
        this.dead = false;
        this.isPlayer = false;
    }

    update(level) {
        if (level.boss.dead) {
            this.dead = true;
            return;
        }
        const player = Game.player;
        this.life++;
        if (this.kind === 'leaf') {
            // Decelerate, then retrace the blade's flight.
            this.vx = this.initialVx * (1 - this.life / 44);
        } else if (this.kind === 'bubble') {
            this.vy += 0.24;
        } else if (this.kind === 'wisp' && this.life > 14 && this.life < 70) {
            const dx = player.x + player.w / 2 - this.x;
            const dy = player.y + player.h / 2 - this.y;
            const speed = 5 / (Math.hypot(dx, dy) || 1);
            this.vx += (dx * speed - this.vx) * 0.09;
            this.vy += (dy * speed - this.vy) * 0.09;
        }
        this.x += this.vx;
        this.y += this.vy;
        const r = this.radius;
        if (this.kind === 'bubble' && this.y + r >= level.groundY) {
            this.y = level.groundY - r;
            this.vy = -8;
        }
        if (this.y > level.groundY + r || this.y < -50 || this.life > 200 ||
            this.x < -r || this.x > level.w + r) {
            this.dead = true;
            return;
        }
        // Circle against the player's hit box.
        const dx = this.x - Math.max(player.x, Math.min(this.x, player.x + player.w));
        const dy = this.y - Math.max(player.y, Math.min(this.y, player.y + player.h));
        if (dx * dx + dy * dy <= r * r) {
            player.takeDamage(1);
            Particles.emit(this.x, this.y, 6, this.color, 'sparkle');
            this.dead = true;
        }
    }

    draw(ctx) {
        ctx.save();
        ctx.translate(this.x, this.y);
        const r = this.radius;
        ctx.fillStyle = this.color;
        ctx.strokeStyle = '#fff';
        ctx.shadowColor = this.color;
        ctx.shadowBlur = 9;
        ctx.lineWidth = 2;
        ctx.beginPath();
        switch (this.kind) {
            case 'leaf':
                ctx.rotate(this.life * 0.24);
                ctx.moveTo(-18, 0);
                ctx.quadraticCurveTo(-1, -17, 18, 0);
                ctx.quadraticCurveTo(1, 17, -18, 0);
                ctx.moveTo(-14, 0);
                ctx.lineTo(14, 0);
                break;
            case 'bubble':
                ctx.fillStyle = 'rgba(41,169,255,.6)';
                ctx.arc(0, 0, r, 0, Math.PI * 2);
                ctx.moveTo(-11, -3);
                ctx.quadraticCurveTo(-10, -10, -2, -11);
                break;
            case 'wave':
                ctx.scale(Math.sign(this.vx), 1);
                ctx.moveTo(-30, 22);
                ctx.quadraticCurveTo(-20, -34, 22, -21);
                ctx.quadraticCurveTo(0, -6, 22, 22);
                ctx.closePath();
                break;
            case 'rock':
                ctx.rotate(this.life * 0.13);
                for (let i = 0; i < 7; i++) ctx.lineTo(14 * Math.cos(i * Math.PI / 3), 14 * Math.sin(i * Math.PI / 3));
                break;
            case 'echo':
                ctx.rotate(Math.atan2(this.vy, this.vx));
                ctx.arc(-4, 0, 15, -1.2, 1.2);
                ctx.quadraticCurveTo(10, 0, 1, -14);
                break;
            case 'crystal':
                ctx.moveTo(0, -15);
                ctx.lineTo(11, -6);
                ctx.lineTo(0, 19);
                ctx.lineTo(-11, -6);
                ctx.closePath();
                break;
            case 'wisp':
                ctx.rotate(Math.atan2(this.vy, this.vx));
                ctx.moveTo(-23, 0);
                ctx.quadraticCurveTo(8, -25, 12, 0);
                ctx.quadraticCurveTo(8, 25, -23, 0);
                break;
            case 'snow':
                ctx.rotate(this.life * 0.05);
                ctx.lineWidth = 3;
                for (let i = 0; i < 6; i++) {
                    ctx.rotate(Math.PI / 3);
                    ctx.moveTo(0, 0);
                    ctx.lineTo(0, 14);
                    ctx.moveTo(-4, 8);
                    ctx.lineTo(0, 11);
                    ctx.lineTo(4, 8);
                }
                break;
        }
        ctx.fill();
        ctx.stroke();
        ctx.restore();
    }
}

// Warning fills and active effects use the same rectangles as collision detection.
function drawGuardianZone(ctx, z, color) {
    const { x, y, w, h, delay, kind, duration } = z;
    const cx = x + w / 2;
    const bottom = y + h;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.fillStyle = color;
    ctx.globalAlpha = delay ? 0.16 + 0.06 * Math.cos(delay * 0.3) : 0.65;
    ctx.fillRect(x, y, w, h);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    if (delay) {
        ctx.setLineDash([8, 5]);
        ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
        ctx.fillRect(x, bottom - 4, w, 4);
        ctx.restore();
        if (kind === 'lava' && delay <= 30) {
            const meteorY = y - (y - 65) * delay / 30;
            ctx.save();
            ctx.shadowColor = '#ff6500';
            ctx.shadowBlur = 18;
            ctx.fillStyle = '#ffc047';
            ctx.beginPath();
            ctx.moveTo(cx, meteorY - 52);
            ctx.lineTo(cx - 14, meteorY);
            ctx.arc(cx, meteorY, 14, Math.PI, 0, true);
            ctx.fill();
            ctx.restore();
        } else {
            ctx.save();
            ctx.textAlign = 'center';
            ctx.fillStyle = '#fff4ab';
            ctx.shadowColor = '#301322';
            ctx.shadowBlur = 5;
            ctx.font = '900 21px sans-serif';
            ctx.fillText('!', cx, bottom - 12);
            ctx.restore();
        }
        return;
    }

    if (kind === 'breath') {
        drawDragonBreath(ctx, z);
        ctx.restore();
        return;
    }
    ctx.shadowBlur = 10;
    ctx.shadowColor = color;
    ctx.strokeStyle = '#fff9d8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    if (kind === 'thunder') {
        ctx.moveTo(cx, y);
        for (let i = 1; i <= 12; i++) {
            const boltX = cx + (i % 2 ? 1 : -1) * (8 + 10 * Math.sin(i + duration));
            ctx.lineTo(boltX, y + i * h / 12);
        }
    } else if (kind === 'ice') {
        ctx.fillStyle = '#56c6ff';
        ctx.moveTo(x, bottom);
        ctx.lineTo(x + w * 0.22, y + 30);
        ctx.lineTo(x + w * 0.32, y + 46);
        ctx.lineTo(cx, y);
        ctx.lineTo(x + w * 0.68, y + 46);
        ctx.lineTo(x + w * 0.78, y + 30);
        ctx.lineTo(x + w, bottom);
        ctx.fill();
    } else if (kind === 'lava') {
        ctx.fillStyle = '#ff531f';
        ctx.moveTo(x, bottom);
        for (let i = 0; i <= w; i += 10) {
            ctx.lineTo(x + i, y + h * (0.3 + 0.22 * Math.sin(i * 0.09 + duration * z.dir)));
        }
        ctx.lineTo(x + w, bottom);
        ctx.fill();
    } else {
        ctx.moveTo(x, bottom);
        ctx.quadraticCurveTo(cx, y - h, x + w, bottom);
    }
    ctx.stroke();
    ctx.restore();
}

// Draw in the direction locked at wind-up. The zone clip keeps sparks inside the hitbox.
function drawDragonBreath(ctx, { x, y, w, h, dir, duration }) {
    ctx.translate(dir > 0 ? x : x + w, y);
    ctx.scale(dir, 1);
    ctx.fillStyle = 'rgba(184, 28, 6, .44)';
    ctx.fillRect(0, 0, w, h);
    const colors = ['#ef3514', '#ff7917', '#ffcf38', '#fff8aa'];
    colors.forEach((color, layer) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        for (const side of [-1, 1]) {
            for (let i = 0; i <= w; i += 5) {
                const d = side < 0 ? i : w - i;
                const spread = Math.min(1, Math.max(0, (d - 48) / 140));
                const phase = d + duration * 9 + side * 17 + layer * 9;
                const flicker = 0.2 * Math.sin(phase * 0.08) + 0.1 * Math.sin(phase * 0.21);
                const radius = (9 + spread * (h / 2 - 9)) * (0.98 - layer * 0.24 + flicker);
                const center = 18 + spread * (h / 2 - 18 + 5 * Math.sin(phase * 0.04));
                ctx.lineTo(d, Math.round((center + side * radius) / 3) * 3);
            }
        }
        ctx.fill();
    });
    for (let i = 0; i < 24; i++) {
        const d = (i * 103 - duration * 12 % w + w) % w;
        ctx.fillRect(d, (i * 29 + duration) % h, 5 + (i % 4) * 3, 3);
    }
}
