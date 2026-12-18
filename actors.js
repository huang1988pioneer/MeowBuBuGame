// Each anchor is measured in its own square cell at the feet, below the torso.
// Draw the entire cell, including outstretched paws, capes and weapons.
const Cast = {
    bubu: { size: 418, height: 294, feet: [
        [235, 375], [226, 370], [234, 368], [224, 365], [230, 322],
        [232, 351], [221, 357], [220, 357], [201, 351]
    ] },
    calico: { size: 627, height: 400, feet: [
        [324, 524], [310, 525], [341, 487], [310, 516]
    ] },
    captain: { size: 512, height: 325, feet: [
        [269, 416], [275, 415], [267, 418], [265, 405], [247, 405], [260, 433]
    ] },
    emperor: { size: 512, height: 406, feet: [
        [259, 454], [269, 454], [268, 453], [252, 448], [236, 448], [252, 448]
    ] },

    // World minions: two steps, attack, recoil. Keep the torso over the
    // hitbox even when the pose extends a tail, beak or kicking foot.
    tanuki: { size: 256, height: 199, feet: [[137, 235], [136, 234], [128, 224], [124, 234]] },
    puffer: { size: 256, height: 192, feet: [[133, 229], [127, 229], [132, 230], [115, 216]] },
    boar: { size: 256, height: 192, feet: [[129, 225], [127, 224], [129, 238], [119, 232]] },
    spider: { size: 256, height: 169, feet: [[126, 213], [114, 213], [125, 215], [113, 217]] },
    lantern: { size: 256, height: 205, feet: [[130, 224], [127, 224], [128, 225], [124, 220]] },
    chick: { size: 256, height: 203, feet: [[129, 223], [126, 222], [127, 237], [121, 218]] },
    penguin: { size: 256, height: 198, feet: [[136, 235], [134, 234], [129, 208], [130, 221]] },
    snail: { size: 256, height: 164, feet: [[120, 209], [118, 211], [120, 224], [115, 219]] },

    // Measured pivots are relative to the nominal cell. Some attacks extend
    // beyond it, so the sampling cut moves into the transparent gutter.
    mantis: { size: 512, height: 407, feet: [
        [250, 451], [252, 443], [246, 449], [230, 443], [204, 449], [273, 455]
    ] },
    crab: { size: 512, height: 362, lowerCut: 480, feet: [
        [247, 433], [245, 433], [239, 431], [245, 425], [198, 425], [237, 430]
    ] },
    armadillo: { size: 512, height: 383, feet: [
        [275, 440], [272, 437], [263, 436], [234, 423], [211, 433], [262, 422]
    ] },
    bat: { size: 512, height: 414, feet: [
        [276, 459], [264, 459], [267, 456], [243, 438], [247, 437], [258, 452]
    ] },
    fox: { size: 512, height: 354, feet: [
        [277, 425], [264, 422], [271, 426], [266, 433], [234, 386], [288, 440]
    ] },
    griffin: { size: 512, height: 364, lowerCut: 484, rowCut: 480, feet: [
        [278, 430], [274, 427], [272, 429], [265, 443], [253, 424], [261, 460]
    ] },
    yeti: { size: 512, height: 430, lowerCut: 478, rowCut: 488, feet: [
        [247, 466], [246, 459], [247, 460], [232, 451], [238, 463], [247, 451]
    ] },
    dragon: { size: 512, height: 402, lowerCut: 486, feet: [
        [267, 435], [270, 431], [263, 431], [240, 445], [230, 445], [267, 458]
    ] },

    frameRect(key, frame) {
        const { size, lowerCut, rowCut } = this[key];
        const sheet = Assets.get(key);
        const columns = sheet.width / size;
        const x = (frame % columns) * size;
        const y = Math.floor(frame / columns) * size;
        const left = lowerCut && frame === 4 ? lowerCut : x;
        const right = lowerCut && frame === 3 ? lowerCut : x + size;
        const top = rowCut && y ? rowCut : y;
        const bottom = rowCut && !y ? rowCut : y + size;
        return { left, top, width: right - left, height: bottom - top, dx: left - x, dy: top - y };
    },

    draw(context, key, frame, x, y, height, dir = 1) {
        const sheet = Assets.get(key);
        if (!sheet) return;
        const { feet, height: sourceHeight } = this[key];
        const rect = this.frameRect(key, frame);
        const [cx, cy] = feet[frame];
        const scale = height / sourceHeight;
        context.save();
        context.translate(Math.round(x), Math.round(y));
        context.scale(dir * scale, scale);
        context.imageSmoothingEnabled = true;
        safeDrawImage(context, sheet, rect.left, rect.top, rect.width, rect.height,
            rect.dx - cx, rect.dy - cy, rect.width, rect.height);
        context.restore();
    }
};
