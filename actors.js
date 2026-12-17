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

    draw(context, key, frame, x, y, height, dir = 1) {
        const sheet = Assets.get(key);
        if (!sheet) return;
        const { size, feet, height: sourceHeight } = this[key];
        const columns = sheet.width / size;
        const [cx, cy] = feet[frame];
        const scale = height / sourceHeight;
        context.save();
        context.translate(Math.round(x), Math.round(y));
        context.scale(dir * scale, scale);
        context.imageSmoothingEnabled = true;
        safeDrawImage(context, sheet, (frame % columns) * size, Math.floor(frame / columns) * size,
            size, size, -cx, -cy, size, size);
        context.restore();
    }
};
