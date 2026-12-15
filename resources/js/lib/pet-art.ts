// Coordinates are logical pixels. All previews and rooms use the same tiny sprite routines.
export type Outfit = Record<string, number[]>;
export type PetTouch = { x: number; lean: number; rub: boolean };
const ballColors: Record<string, string> = {
    ball: '#e45466',
    tennis: '#c2dc38',
    soccer: '#fffaf0',
    basketball: '#f78a35',
    melonball: '#83da76',
    candyball: '#ff85ac',
    galaxyball: '#6242ab',
};
export function ballStyle(equipped: Outfit) {
    return Object.keys(ballColors).find((id) => equipped[id]);
}
// The purchased bowl replaces the starter dish and keeps its saved position.
export function withBowls(equipped: Outfit): Outfit {
    const bowl = equipped.bowl ?? [24, 144];
    const waterX = Math.abs(bowl[0] - 56) < 28 && bowl[1] > 123 ? 90 : 56;

    return { ...equipped, bowl, waterDish: [waterX, 144] };
}
export const petCenters = { solo: 112, host: 85, visitor: 139 };
// Keep older room saves with a narrower bed inside the scene.
export const bedCenter = (x: number) => Math.max(37, Math.min(187, x));
export type Resident = {
    species: string;
    equipped: Outfit;
    name: string;
    bond?: number;
};
export type Catalog = {
    species: Record<string, string>;
    shop: Record<string, Record<string, [string, number, number?, number?]>>;
    full_at: number;
    daily: number;
    per_appointment: number;
};
const ink = '#432d46',
    cream = '#fff3d6',
    white = '#fffdf3',
    red = '#e45466',
    mint = '#67cda2',
    pine = '#31787a',
    gold = '#ffbd47',
    blue = '#5083c5',
    plum = '#8656a1',
    pink = '#ff91a5',
    wood = '#bd7051',
    oak = '#eca66c',
    cocoa = '#814653';
const coats: Record<string, string> = {
    cat: '#fba14a',
    pup: '#ca8057',
    bunny: cream,
    frog: '#90d760',
    fox: '#fa7641',
    panda: white,
    bear: oak,
    penguin: '#506497',
    axolotl: '#ffa5bb',
    koala: '#9fb1cd',
    chick: '#ffda60',
    dragon: '#66d6cf',
    hamster: '#efb460',
    raccoon: '#9e99b0',
    cow: white,
    seal: '#d9eef2',
};
const rooms: Record<string, string[]> = {
    peach: ['#ffe4ba', '#f5cb9c', '#eaac76', '#db915f', '#b75f54', '#8cdafa'],
    forest: ['#cbebbd', '#aed8a6', '#cf9967', '#ba7854', '#874e47', '#87d9df'],
    lilac: ['#e2d3ff', '#ceb5ed', '#ba94c5', '#a27bb0', '#754c83', '#ffa599'],
    ocean: ['#c1f2f1', '#a8e4ec', '#f2c884', '#e8af70', '#b67858', '#61c1ff'],
    night: ['#545683', '#484574', '#846592', '#6c5484', '#493861', '#373771'],
    rose: ['#ffd1dc', '#f6b1c5', '#e29688', '#ce807b', '#985678', '#b4b1fb'],
};
export function pixels(ctx: CanvasRenderingContext2D) {
    const r = (x: number, y: number, w: number, h: number, c: string) => {
        ctx.fillStyle = c;
        ctx.fillRect(Math.round(x), Math.round(y), w, h);
    };
    function box(
        x: number,
        y: number,
        w: number,
        h: number,
        c: string,
        b = ink,
    ) {
        r(x + 1, y, w - 2, h, b);
        r(x, y + 1, w, h - 2, b);
        r(x + 1, y + 1, w - 2, h - 2, c);
    }
    function oval(x: number, y: number, a: number, b: number, c: string) {
        for (let i = -b; i <= b; i++) {
            const n = Math.round(a * Math.sqrt(1 - (i * i) / (b + 0.25) ** 2));
            r(x - n, y + i, n * 2 + 1, 1, c);
        }
    }
    function dot(x: number, y: number, a: number, b: number, c: string) {
        oval(x, y, a, b, ink);
        oval(x, y, a - 1, b - 1, c);
    }
    function spark(x: number, y: number, c = gold) {
        r(x - 2, y, 5, 1, c);
        r(x, y - 2, 1, 5, c);
    }
    function heart(x: number, y: number, c = red) {
        r(x - 3, y - 2, 3, 1, c);
        r(x + 1, y - 2, 3, 1, c);
        r(x - 4, y - 1, 9, 3, c);

        for (let i = 0; i < 4; i++) {
            r(x - 3 + i, y + 2 + i, 7 - 2 * i, 1, c);
        }
    }
    function at(x: number, y: number, draw: () => void) {
        ctx.save();
        ctx.translate(x, y);
        draw();
        ctx.restore();
    }
    function hat(id: string) {
        switch (id) {
            case 'sprout':
                r(0, -6, 2, 7, pine);
                oval(-3, -6, 4, 2, pine);
                oval(4, -8, 4, 3, pine);
                oval(4, -9, 3, 1, mint);
                break;
            case 'bow':
                for (const s of [-1, 1]) {
                    dot(s * 5, -2, 5, 4, red);
                }

                box(-2, -4, 5, 5, pink);
                break;
            case 'cap':
                dot(0, -1, 10, 6, blue);
                box(-10, 0, 26, 4, blue);
                spark(1, -3, white);
                break;
            case 'beret':
                box(-1, -9, 4, 5, plum);
                dot(-2, -3, 12, 5, plum);
                box(-9, 0, 19, 3, ink);
                break;
            case 'crown':
                for (const x of [-9, -1, 7]) {
                    box(x, -9, 4, 10, gold);
                    r(x + 1, -8, 2, 2, red);
                }

                box(-9, -4, 20, 7, gold);
                r(-1, -3, 4, 4, red);
                break;
            case 'witch':
                for (let i = 0; i < 13; i++) {
                    r(-i + 3, -13 + i, Math.floor(i * 1.5) + 2, 1, ink);
                }

                r(-8, -3, 15, 3, plum);
                box(-14, 0, 28, 4, ink);
                spark(2, -3);
                break;
            case 'flower':
                for (const s of [-4, 4]) {
                    dot(s, -3, 4, 3, white);
                    dot(0, -3 + s, 3, 4, white);
                }

                dot(0, -3, 3, 3, gold);
                break;
            case 'beanie':
                dot(0, -2, 11, 7, red);
                dot(0, -10, 4, 4, white);
                box(-11, -1, 23, 5, cream);
                break;
            case 'chef':
                box(-9, -8, 19, 11, white);

                for (const x of [-7, 0, 7]) {
                    dot(x, x ? -8 : -11, 6, 5, white);
                }

                r(-9, -9, 19, 6, white);
                break;
            case 'party':
                for (let i = 0; i < 14; i++) {
                    r(
                        -Math.floor(i / 2),
                        i - 12,
                        1 + 2 * Math.floor(i / 2),
                        1,
                        i % 5 < 2 ? gold : plum,
                    );
                }

                dot(0, -12, 3, 3, red);
                break;
            case 'halo':
                oval(0, -6, 12, 3, gold);
                oval(0, -6, 9, 1, cream);
                spark(9, -8, white);
                break;
            case 'straw':
                dot(0, -2, 9, 6, gold);
                r(-9, -3, 19, 3, red);
                dot(0, 1, 15, 2, gold);
                break;
        }
    }
    function clothes(id: string) {
        if (id === 'scarf') {
            box(-10, -4, 21, 6, red);
            box(4, 0, 6, 8, red);
            r(5, 5, 4, 1, gold);

            return;
        }

        if (id === 'tie') {
            box(-9, -5, 19, 4, white);
            box(-2, -3, 5, 10, red);

            return;
        }

        const c = (
            {
                hoodie: mint,
                sailor: white,
                dress: pink,
                overalls: blue,
                tux: ink,
                stripe: gold,
                cape: plum,
                jersey: red,
            } as Record<string, string>
        )[id];
        box(-10, -5, 21, 13, c);
        r(-8, 6, 17, 1, cream);

        if (id === 'stripe') {
            r(-9, -2, 19, 3, ink);
            r(-9, 3, 19, 2, ink);
        }

        if (id === 'tux' || id === 'sailor') {
            r(-4, -4, 9, 9, id === 'tux' ? white : blue);
            r(-4, -3, 9, 3, red);
            r(-1, -2, 3, 4, red);
        }

        if (id === 'cape' || id === 'dress') {
            box(-13, 4, 27, 5, c);
            spark(0, 0, id === 'cape' ? gold : white);
        }

        if (id === 'hoodie') {
            box(-5, 1, 11, 5, pine);
            r(-3, -4, 1, 4, white);
            r(3, -4, 1, 4, white);
        }

        if (id === 'overalls') {
            for (const x of [-6, 5]) {
                r(x, -2, 2, 2, gold);
            }

            box(-4, 1, 9, 5, blue);
        }

        if (id === 'jersey') {
            r(-2, -2, 5, 2, white);
            r(0, -1, 2, 6, white);
        }
    }
    function glasses(id: string) {
        r(-4, -1, 9, 2, ink);

        for (const s of [-1, 1]) {
            const x = s * 7;

            if (id === 'round') {
                for (const i of [-5, 5]) {
                    r(x - 4, i, 9, 1, ink);
                    r(x + i, -4, 1, 9, ink);
                }
            } else {
                box(
                    x - 6,
                    -4,
                    13,
                    9,
                    id === 'pink' ? red : id === 'gold' ? gold : ink,
                );
                r(x - 4, -2, 3, 1, white);
                r(x - 3, -1, 2, 1, white);
            }
        }
    }
    // Rotate the complete head sprite once, keeping the pixel edges of the face and hat aligned.
    let headLayer: HTMLCanvasElement | undefined;
    function headAt(x: number, y: number, pose: number, draw: () => void) {
        if (!pose) {
            at(x, y, draw);

            return;
        }

        if (!headLayer) {
            headLayer = document.createElement('canvas');
            headLayer.width = headLayer.height = 64;
        }

        const scene = ctx;
        ctx = headLayer.getContext('2d')!;

        try {
            ctx.clearRect(0, 0, 64, 64);
            at(32, 36, draw);
        } finally {
            ctx = scene;
        }

        at(x, y, () => {
            ctx.imageSmoothingEnabled = false;
            ctx.rotate(-0.42 * pose);
            ctx.scale(1 - 0.13 * pose, 1 - 0.18 * pose);
            ctx.drawImage(headLayer!, -32, -36);
        });
    }
    function animal(
        p: Resident,
        x: number,
        y: number,
        asleep = false,
        bounce = 0,
        touch?: PetTouch,
        stride = 0,
        facing = -1,
        recline = asleep ? 1 : 0,
        dip = 0,
    ) {
        at(x, y, () => {
            if (p.bond !== undefined) {
                const size = p.bond >= 30 ? 1 : p.bond >= 10 ? 0.93 : 0.86;
                const scale = size + (1 - size) * recline;
                ctx.scale(scale, scale);
            }

            if (facing > 0) {
                ctx.scale(-1, 1);
            }

            const id = p.species,
                c = coats[id],
                has = (...ids: string[]) => ids.includes(id);
            const stretch = Math.round(recline * 9);
            const shift = Math.round(recline * 12);
            oval(0, -1, 17 + stretch, 3, '#58394d40');

            if (bounce < 0) {
                ctx.translate(0, bounce);
            }

            if (!recline && (p.bond ?? 0) >= 10) {
                spark(-21, -31, gold);

                if ((p.bond ?? 0) >= 30) {
                    spark(21, -39, white);
                    spark(23, -27, gold);
                }
            }

            if (recline > 0) {
                const hip = Math.round(recline * 7);
                dot(hip, -10 + Math.round(recline * 2), 11 + stretch, 10, c);
                oval(hip, -9, 7 + stretch, 7, cream);

                if (has('cat', 'fox', 'raccoon', 'dragon', 'pup')) {
                    dot(hip + 10 + stretch, -6, 5, 5, c);
                    oval(hip + 11 + stretch, -6, 3, 3, cream);
                }

                dot(hip + 6 + stretch, -3, 5, 3, c);
            } else {
                if (has('cat', 'fox', 'raccoon', 'dragon', 'pup')) {
                    dot(14, -10 + stride, 6, 8, c);
                    oval(15, -14 + stride, 4, 3, has('raccoon') ? ink : cream);
                }

                dot(0, -10, 11, 10, c);
                oval(0, -9, 7, 7, cream);

                for (const s of [-1, 1]) {
                    dot(
                        s * (7 + stride),
                        -3 - Math.max(0, s * stride),
                        5,
                        3,
                        c,
                    );
                }

                for (const key of Object.keys(p.equipped)) {
                    at(0, -11, () => {
                        if (
                            [
                                'scarf',
                                'hoodie',
                                'dress',
                                'overalls',
                                'stripe',
                                'tux',
                                'cape',
                                'tie',
                                'jersey',
                                'sailor',
                            ].includes(key)
                        ) {
                            clothes(key);
                        }
                    });
                }
            }

            headAt(
                (touch?.lean ?? 0) - shift - Math.round(17 * dip),
                -26 + Math.round(recline * 12 + dip * 10) + Math.max(0, bounce),
                recline,
                () => {
                    for (const s of [-1, 1]) {
                        if (has('cat', 'fox', 'dragon')) {
                            for (let i = 0; i < 11; i++) {
                                r(
                                    s * 11 - Math.floor(i / 2),
                                    -18 + i,
                                    3 + 2 * Math.floor(i / 2),
                                    1,
                                    ink,
                                );

                                if (i > 1) {
                                    r(
                                        s * 11 - Math.floor(i / 2) + 1,
                                        -18 + i,
                                        1 + 2 * Math.floor(i / 2),
                                        1,
                                        i > 5 ? pink : c,
                                    );
                                }
                            }
                        } else if (id === 'bunny') {
                            dot(s * 8, -14, 4, 11, c);
                            oval(s * 8, -15, 2, 7, pink);
                        } else if (id === 'pup') {
                            dot(s * 14, -4, 5, 10, cocoa);
                        } else if (id === 'axolotl') {
                            for (const i of [-1, 0, 1]) {
                                dot(s * 16, i * 6 - 2, 5, 2, red);
                            }
                        } else if (id === 'cow') {
                            dot(s * 9, -11, 3, 5, gold);
                            dot(s * 15, -6, 5, 3, ink);
                        } else if (!has('chick', 'penguin', 'seal')) {
                            const a = id === 'koala' ? 8 : 5;
                            dot(
                                s * 11,
                                -10,
                                a,
                                a,
                                has('panda', 'raccoon') ? ink : c,
                            );
                            oval(s * 11, -10, 3, 3, has('frog') ? c : pink);
                        }
                    }

                    if (id === 'chick') {
                        r(-1, -16, 3, 7, gold);
                        r(1, -17, 4, 3, gold);
                    }

                    dot(0, 0, 16, 13, c);
                    oval(
                        0,
                        5,
                        12,
                        7,
                        has('cow', 'axolotl', 'frog') ? c : cream,
                    );

                    if (has('cat', 'hamster')) {
                        for (const i of [-1, 0, 1]) {
                            r(
                                i * 5 - 1,
                                -11,
                                3,
                                i ? 4 : 6,
                                has('cat') ? wood : white,
                            );
                        }
                    }

                    if (id === 'cow') {
                        oval(-8, -5, 6, 6, ink);
                    }

                    if (id === 'dragon') {
                        spark(0, -7, gold);
                        r(-1, -17, 3, 5, blue);
                    }

                    for (const s of [-1, 1]) {
                        const ex = s * 7;

                        if (has('panda', 'raccoon', 'penguin')) {
                            oval(ex, 0, 6, 6, id === 'penguin' ? cream : ink);
                        }

                        if ((touch || dip > 0.85) && !asleep) {
                            const color = has('panda', 'raccoon') ? white : ink;
                            r(ex - 2, 0, 5, 2, color);
                            r(ex - 3, 1, 2, 2, color);
                            r(ex + 2, 1, 2, 2, color);
                            oval(s * 11, 5, 3, 2, pink);
                        } else if (asleep) {
                            const lid = has('panda', 'raccoon') ? cream : ink;
                            r(ex - 2, 2, 5, 1, lid);
                            r(ex - 3, 1, 2, 1, lid);
                            r(ex + 2, 1, 2, 1, lid);
                        } else {
                            oval(ex, 0, 2, 3, ink);
                            r(ex - 1, -2, 2, 2, white);
                        }

                        r(s * 11 - 2, 4, 5, 2, pink);

                        if (has('cat', 'seal')) {
                            r(s * 15 - 2, 6, 5, 1, cocoa);
                        }
                    }

                    if (has('chick', 'penguin')) {
                        box(-3, 2, 7, 4, gold);
                    } else if (id === 'cow') {
                        oval(0, 5, 6, 4, pink);
                        r(-3, 4, 1, 2, ink);
                        r(2, 4, 1, 2, ink);
                    } else if (id === 'koala') {
                        oval(0, 3, 3, 4, ink);
                    } else {
                        r(-1, 2, 3, 2, ink);
                        r(0, 4, 1, 2, ink);
                        r(-3, 6, 3, 1, ink);
                        r(1, 6, 3, 1, ink);
                    }

                    for (const key of Object.keys(p.equipped)) {
                        if (
                            !asleep &&
                            ['round', 'shades', 'pink', 'gold'].includes(key)
                        ) {
                            glasses(key);
                        }

                        at(0, -12, () => hat(key));
                    }
                },
            );

            if (recline > 0) {
                dot(-shift - 7, -2, 5, 3, c);
                oval(-shift - 8, -2, 3, 2, cream);
                r(-shift - 10, -2, 1, 2, wood);
                r(-shift - 8, -2, 1, 2, wood);
            }

            if (asleep) {
                for (const j of [0, 1]) {
                    at(9 + j * 8, -33 - j * 8, () => {
                        r(0, 0, 5, 1, ink);
                        r(0, 4, 5, 1, ink);

                        for (let i = 1; i < 4; i++) {
                            r(4 - i, i, 1, 1, ink);
                        }
                    });
                }
            }
        });
    }

    // Draw the quilt in strips so the same stitched edge follows the sleeping body.
    function quilt(fullness = 0) {
        const rise = (i: number) =>
            Math.round(
                3 * Math.sin((Math.PI * (i + 4)) / 36) +
                    fullness * 8 * Math.sin((Math.PI * (i + 4)) / 36) ** 0.55,
            );

        for (let i = -4; i <= 32; i++) {
            const top = -19 - rise(i);
            const hem =
                -7 - (i === -4 || i === 32 ? 2 : i === -3 || i === 31 ? 1 : 0);
            r(i, top, 1, hem - top + 1, ink);

            if (i === -4 || i === 32) {
                continue;
            }

            r(i, top + 1, 1, hem - top - 1, '#5088ce');
            r(i, top + 1, 1, 2, '#addfff');
            r(i, top + 3, 1, 3, '#78baf0');
            r(i, hem - 3, 1, 3, '#395da0');
            r(i, hem - 3, 1, 1, '#82bce8');

            if (i % 4 === 0) {
                r(i, hem - 2, 2, 1, '#b5dbff');
            }

            if (i < 2) {
                r(
                    i,
                    top + 1,
                    1,
                    hem - top - 1,
                    i === 1 ? '#365284' : '#d1efff',
                );
                r(i, top + 1, 1, 3, white);
                r(i, hem - 4, 1, 4, '#86b6e7');
            }
        }

        for (const i of [7, 18, 27]) {
            spark(i, -14 - Math.round(fullness * rise(i) * 0.55), cream);
        }

        r(12, -12, 1, 1, white);
        r(23, -15, 1, 1, white);
    }
    function bed() {
        oval(0, 0, 36, 3, '#59304a38');
        box(-32, -31, 8, 17, wood);
        r(-30, -30, 5, 2, oak);

        // Walnut posts with turned caps, a lower footboard and a solid side rail.
        for (const [x, h] of [
            [-35, 34],
            [29, 21],
        ]) {
            box(x, -h, 7, h + 1, wood);
            r(x + 1, -h + 1, 2, h - 2, oak);
            r(x + 5, -h + 2, 1, h - 3, cocoa);
            box(x - 1, -h - 2, 9, 5, oak);
            r(x + 1, -h - 1, 5, 1, '#ffe1a1');
            r(x + 1, -3, 5, 2, cocoa);
        }

        box(-30, -15, 61, 11, wood);
        r(-29, -9, 59, 2, oak);
        r(-29, -6, 59, 1, cocoa);
        r(-23, -7, 8, 1, '#d68c62');
        // Mattress piping and a plump pillow with a shadow along its lower seam.
        box(-29, -19, 59, 10, '#ffe2c3');
        r(-28, -18, 56, 5, white);
        r(-28, -12, 55, 1, '#e4b49d');
        oval(-16, -19, 13, 3, '#c98f82');
        oval(-16, -21, 13, 5, cocoa);
        oval(-16, -21, 12, 4, '#ffd9b7');
        oval(-16, -22, 12, 3, white);
        r(-26, -24, 4, 1, cream);
        r(-27, -19, 9, 1, '#eebd9e');
        r(-26, -21, 4, 1, '#ffdec4');
        r(-10, -22, 4, 1, '#ffdec4');
        quilt();
        box(29, -19, 7, 15, wood);
        r(30, -18, 2, 12, oak);
        r(34, -18, 1, 12, cocoa);
    }
    function prop(id: string, x: number, y: number) {
        at(x, y, () => {
            const legs = () => {
                for (const s of [-1, 1]) {
                    box(s * 16 - 2, -12, 5, 13, wood);
                }
            };
            function books() {
                [red, blue, gold, mint, plum].forEach((c, i) => {
                    box(i * 4 - 10, -12 + (i % 3), 5, 13 - (i % 3), c);
                    r(i * 4 - 9, -4, 3, 1, cream);
                });
            }
            function pot() {
                box(-8, -10, 17, 11, wood);
                box(-9, -12, 19, 4, oak);
                r(-5, -7, 2, 5, oak);
            }

            switch (id) {
                case 'mat':
                case 'rug': {
                    const c = id === 'mat' ? red : blue;
                    oval(0, -6, 42, 10, c);
                    oval(0, -7, 40, 9, cream);
                    oval(0, -7, 37, 8, c);
                    oval(0, -7, 34, 7, id === 'mat' ? '#ffb88f' : '#75cdda');

                    for (const s of [-1, 1]) {
                        spark(s * 28, -7, cream);
                    }

                    break;
                }
                case 'bed':
                    bed();
                    break;
                case 'chair':
                case 'sofa': {
                    const w = id === 'chair' ? 14 : 24,
                        c = w === 14 ? mint : pink;
                    box(-w, -24, w * 2, 22, c);
                    box(-w + 4, -20, w - 4, 10, cream);
                    box(-w, -11, w * 2, 10, c);

                    for (const s of [-1, 1]) {
                        box(s * (w - 2) - 3, -15, 7, 15, c);
                    }

                    break;
                }
                case 'desk':
                case 'pc':
                case 'piano':
                    legs();
                    box(-21, -16, 43, 6, oak);

                    if (id === 'pc') {
                        box(-3, -22, 7, 7, ink);
                        box(-14, -36, 29, 17, blue);
                        r(-12, -34, 25, 12, '#93e5ec');
                        heart(0, -29);
                        r(-8, -16, 18, 2, ink);
                    } else if (id === 'piano') {
                        box(-21, -30, 43, 17, ink);
                        r(-19, -19, 39, 5, cream);

                        for (let i = -17; i < 19; i += 4) {
                            r(i, -19, 2, 3, ink);
                        }

                        r(-5, -25, 10, 1, gold);
                    } else {
                        at(-8, -16, books);
                    }

                    break;
                case 'shelf':
                case 'dresser':
                    box(-16, -38, 33, 39, wood);

                    for (let i = 0; i < 3; i++) {
                        box(
                            -14,
                            -36 + i * 12,
                            29,
                            12,
                            id === 'shelf' ? cocoa : oak,
                        );

                        if (id === 'shelf') {
                            at(i % 2 ? 2 : -2, -26 + i * 12, books);
                        } else {
                            box(-3, -32 + i * 12, 7, 3, gold);
                        }
                    }

                    break;
                case 'lamp':
                    box(-7, -3, 15, 4, wood);
                    box(-1, -30, 3, 30, wood);
                    box(-8, -39, 17, 11, gold);
                    box(-11, -31, 23, 6, cream);
                    spark(0, -34, white);
                    break;
                case 'aquarium':
                    box(-17, -25, 35, 26, pine);
                    r(-15, -21, 31, 17, '#6dd7ee');
                    r(-15, -5, 31, 3, gold);
                    oval(3, -12, 5, 3, '#ff8344');
                    r(-5, -15, 4, 6, red);
                    r(5, -13, 1, 1, ink);
                    spark(9, -18, white);
                    break;
                case 'tent':
                    for (let i = 0; i < 34; i++) {
                        let w = Math.floor(i * 0.65);
                        r(-w, i - 34, 2 * w + 1, 1, i % 7 === 0 ? red : pink);

                        if (i > 12) {
                            w = Math.floor((i - 12) * 0.49);
                            r(-w, i - 34, 2 * w + 1, 1, cocoa);
                        }
                    }

                    spark(0, -31);
                    break;
                case 'stool':
                    box(-6, -15, 13, 16, cream);
                    dot(0, -15, 13, 7, red);

                    for (const i of [-7, 0, 7]) {
                        oval(i, i ? -14 : -18, 2, 2, white);
                    }

                    break;
                case 'fern':
                case 'flowers':
                case 'bonsai':
                case 'cactus':
                    if (id === 'bonsai') {
                        box(-2, -28, 6, 20, wood);

                        for (const i of [-9, 8, 0]) {
                            dot(i, i ? -24 : -31, 9, 6, mint);
                        }
                    } else if (id === 'cactus') {
                        for (const i of [-6, 6, 0]) {
                            box(i - 3, i ? -22 : -30, 7, 19, mint);
                        }

                        spark(2, -30, red);
                    } else {
                        for (const i of [-2, -1, 0, 1, 2]) {
                            const h = -34 + Math.abs(i) * 6;
                            r(i * 4, h, 2, -h - 9, pine);
                            dot(i * 5, h, 4, 6, i % 2 ? mint : '#80bd65');

                            if (id === 'flowers') {
                                dot(i * 5, h - 4, 4, 4, i % 2 ? gold : red);
                            }
                        }
                    }

                    pot();
                    break;
                case 'books':
                    books();
                    break;
                case 'cake':
                    box(-10, -10, 21, 11, pink);
                    box(-10, -12, 21, 5, cream);
                    dot(0, -14, 3, 3, red);
                    break;
                case 'gift':
                    box(-9, -16, 19, 17, red);
                    box(-10, -17, 21, 6, pink);
                    r(-1, -17, 4, 17, gold);

                    for (const i of [-4, 4]) {
                        dot(i, -19, 4, 3, gold);
                    }

                    break;
                case 'duck':
                    dot(0, -5, 10, 5, gold);
                    dot(-4, -11, 6, 6, gold);
                    r(-7, -12, 2, 2, ink);
                    r(-13, -9, 6, 3, red);
                    break;
                case 'star':
                    for (const i of [-1, 1]) {
                        dot(7 * i, -11, 5, 5, gold);
                        dot(5 * i, -5, 5, 5, gold);
                    }

                    dot(0, -15, 5, 6, gold);
                    oval(0, -10, 8, 6, gold);
                    spark(0, -10, white);
                    break;
                case 'bowl':
                case 'waterDish':
                    dish(0, 0, id === 'waterDish');
                    break;
                case 'rocket':
                    box(-9, -10, 19, 11, red);
                    dot(0, -16, 7, 14, white);
                    dot(0, -17, 4, 4, blue);
                    r(-3, -29, 7, 4, red);
                    break;
                case 'print':
                    box(-17, -24, 35, 25, wood);
                    r(-15, -22, 31, 21, cream);
                    r(-13, -20, 27, 17, '#87d6ed');
                    oval(6, -16, 3, 3, gold);

                    for (let i = 0; i < 11; i++) {
                        r(-4 - i, -14 + i, 2 * i + 1, 1, pine);
                        r(7 - i / 2, -14 + i, i + 1, 1, mint);
                    }

                    break;
                case 'clock':
                    dot(0, -11, 11, 11, wood);
                    oval(0, -11, 9, 9, cream);
                    r(0, -18, 1, 8, ink);
                    r(0, -11, 6, 1, ink);
                    break;
                case 'bunting':
                    r(-25, -12, 51, 1, cocoa);
                    [red, gold, mint, blue, plum].forEach((c, n) => {
                        for (let j = 0; j < 5; j++) {
                            r(-24 + n * 10 + j, -11 + j * 2, 9 - 2 * j, 2, c);
                        }
                    });
                    break;
                case 'rainbow':
                    for (let i = 0; i < 16; i++) {
                        const h = Math.round(Math.sqrt(225 - i * i));

                        for (const s of [-1, 1]) {
                            [red, gold, mint, blue].forEach((c, j) =>
                                r(i * s, -h - 6 + j * 2, 2, 3, c),
                            );
                        }
                    }

                    for (const s of [-1, 1]) {
                        oval(s * 14, -3, 7, 3, white);
                    }

                    break;
                case 'shelves':
                    box(-17, -3, 35, 5, wood);
                    at(0, -4, books);
                    break;
                case 'heart':
                    ctx.scale(2, 2);
                    heart(0, -6, red);
                    heart(0, -7, pink);
                    spark(-2, -8, white);
                    break;
                case 'vine':
                    for (let i = 0; i < 3; i++) {
                        r(i * 6 - 6, -29, 1, 27 - i * 6, pine);

                        for (let j = 0; j < 5 - i; j++) {
                            oval(
                                i * 6 - 6 + (j % 2 ? 2 : -2),
                                -26 + j * 6,
                                3,
                                2,
                                mint,
                            );
                        }
                    }

                    break;
                case 'moon':
                    for (let i = -10; i <= 10; i++) {
                        const w = Math.round(Math.sqrt(100 - i * i));
                        r(
                            -w,
                            -12 + i,
                            Math.max(1, Math.round(w * 0.85)),
                            1,
                            gold,
                        );
                    }

                    spark(6, -12);
                    spark(11, -19);
                    break;
            }
        });
    }
    function dish(x: number, y: number, water: boolean, phase = 0) {
        at(x, y, () => {
            const base = water ? '#437cc6' : '#d44d56';
            const rim = water ? '#91dcff' : '#ffa06f';
            box(-11, -5, 23, 6, base);
            box(-10, -8, 21, 7, base);
            oval(0, -8, 11, 4, ink);
            oval(0, -8, 10, 3, rim);
            oval(0, -8, 8, 2, water ? '#49b9ea' : '#874730');

            if (water) {
                r(-6 + phase, -9, 5, 1, white);
                r(2 - phase, -8, 4, 1, '#c6fbff');
                r(0, -4, 1, 1, cream);
                r(-1, -3, 3, 2, cream);
            } else {
                for (const [u, v] of [
                    [-6, -9],
                    [-3, -11],
                    [0, -9],
                    [3, -10],
                    [5, -8],
                ]) {
                    box(u, v, 3, 3, gold, cocoa);
                }

                r(-3, -3, 7, 1, cream);

                for (const u of [-4, 3]) {
                    r(u, -4, 2, 3, cream);
                }
            }

            r(-9, -4, 2, 3, rim);
        });
    }
    function background(p: Resident, sleep: boolean, seconds = 0) {
        const [wall, stripe, board, line, edge, sky] =
            rooms[Object.keys(p.equipped).find((k) => rooms[k]) ?? 'peach'];
        r(0, 0, 224, 150, wall);

        for (let x = 0; x < 224; x += 14) {
            r(x, 0, 3, 90, stripe);

            for (let y = 7; y < 88; y += 19) {
                spark(x + 8, y, stripe);
            }
        }

        r(0, 83, 224, 10, edge);
        r(0, 84, 224, 2, board);

        for (let j = 0; j < 6; j++) {
            const y = 91 + j * 10;
            r(0, y, 224, 10, line);
            r(0, y + 1, 224, 8, board);

            for (let i = -1; i < 6; i++) {
                const x = i * 47 + (j % 2 ? 23 : 0);
                r(x, y, 1, 10, line);
                r(x + 6, y + 4, 14, 1, line);
                r(x + 33, y + 6, 7, 1, line);
            }
        }

        box(74, 12, 76, 59, wood, cocoa);
        r(77, 15, 70, 53, sleep ? '#50518b' : sky);
        oval(130, 29, 8, 8, sleep ? cream : '#ffeb88');

        if (sleep || sky === '#373771') {
            for (const x of [83, 95, 102, 116, 141]) {
                spark(x, 20 + (x % 18), cream);
            }
        }

        ctx.save();
        ctx.beginPath();
        ctx.rect(77, 15, 70, 53);
        ctx.clip();
        const cloud = sleep || sky === '#373771' ? '#8586bd' : white;

        for (const [origin, y, speed] of [
            [93, 30, 2],
            [123, 40, 3],
        ]) {
            const x = 66 + Math.floor((origin - 66 + seconds * speed) % 92);
            oval(x, y, 10, 2, cloud);
            oval(x - 2, y - 2, 5, 4, cloud);
            oval(x + 4, y - 1, 4, 3, cloud);
        }

        ctx.restore();

        for (let i = 0; i < 70; i++) {
            const h = Math.round(10 + 5 * Math.sin(i * 0.13));
            r(77 + i, 68 - h, 1, h, '#5ab197');
            const f = Math.round(7 + 3 * Math.cos(i * 0.1));
            r(77 + i, 68 - f, 1, f, '#87d679');
        }

        r(110, 15, 4, 54, cream);
        r(77, 44, 70, 3, cream);
        box(69, 68, 86, 6, oak, cocoa);
        r(71, 69, 82, 1, cream);

        for (const s of [-1, 1]) {
            const x = s === -1 ? 66 : 144;

            for (let i = 0; i < 56; i++) {
                const w = Math.round(6 + Math.abs(i - 34) * 0.37);
                r(
                    s === -1 ? x : x + 14 - w,
                    i + 11,
                    w,
                    1,
                    i === 34 ? gold : '#d96272',
                );
                r(s === -1 ? x + 2 : x + 9, i + 11, 3, 1, pink);
            }
        }

        box(61, 7, 102, 5, wood, cocoa);

        for (let x = 0; x < 224; x++) {
            const y = 2 + Math.round(5 * Math.abs(Math.sin(x * 0.044)));
            r(x, y, 1, 1, cocoa);

            if (x % 14 === 6) {
                r(x, y, 1, 3, cocoa);
                oval(x, y + 4, 2, 2, gold);
                r(x, y + 3, 1, 2, cream);
            }
        }

        const things = Object.entries(withBowls(p.equipped))
            .filter(([id, pos]) => id !== 'ball' && pos.length === 2)
            .sort((a, b) => a[1][1] - b[1][1]);

        for (const [id, [x, y]] of things) {
            if (['rug', 'mat'].includes(id)) {
                prop(id, x, y);
            }
        }

        for (const [id, [x, y]] of things) {
            if (!['rug', 'mat'].includes(id)) {
                if (y > 90) {
                    oval(x, y, 13, 2, '#63375b36');
                }

                prop(id, id === 'bed' ? bedCenter(x) : x, y);
            }
        }
    }
    function room(
        p: Resident,
        sleep: boolean,
        friend?: Resident,
        bounce = 0,
        touch?: PetTouch,
    ) {
        background(p, sleep);
        const design = ballStyle(p.equipped);

        if (design && !sleep) {
            const [x, y] = p.equipped[design];
            toy(x ?? 161, y === undefined ? 134 : y - 7, 0, design, false);
        }

        function drawPet(resident: Resident, x: number) {
            const active = touch?.x === x;
            animal(
                resident,
                x,
                127,
                sleep,
                touch && !active ? 0 : bounce,
                active ? touch : undefined,
            );
        }
        drawPet(p, friend ? petCenters.host : petCenters.solo);

        if (friend) {
            drawPet(friend, petCenters.visitor);

            if (!touch) {
                heart(112, 78);
            }
        }

        if (sleep) {
            r(0, 0, 224, 150, '#3125584d');
        }

        if (touch) {
            affection(touch, 63 + Math.min(0, bounce), sleep);
        }
    }
    function affection(touch: PetTouch, y: number, sleep = false) {
        heart(touch.x, y, sleep ? pink : red);
        spark(touch.x - 10, y + 4, cream);
        spark(touch.x + 10, y - 3, gold);

        if (touch.rub) {
            heart(touch.x - 17, y - 5, pink);
            heart(touch.x + 17, y + 6, pink);
        }
    }
    function toy(
        x: number,
        y: number,
        angle: number,
        design: string | undefined,
        shadow = true,
    ) {
        const height = Math.max(0, 134 - y);

        if (shadow) {
            oval(
                x,
                142,
                Math.max(3, 9 - Math.floor(height / 14)),
                2,
                '#47264045',
            );
        }

        // Rotate each pattern in local pixel coordinates as the ball rolls.
        dot(x, y, 8, 8, design ? ballColors[design] : pine);
        const sin = Math.sin(angle),
            cos = Math.cos(angle);

        for (let j = -7; j <= 7; j++) {
            for (let i = -7; i <= 7; i++) {
                if (i * i + j * j > 49) {
                    continue;
                }

                const u = i * cos + j * sin;
                const v = j * cos - i * sin;
                const d = Math.abs(u);
                const radius = Math.hypot(i, j);
                let color;

                switch (design) {
                    case 'tennis':
                        if (Math.abs(d - 2 - v * v * 0.12) < 0.85) {
                            color = white;
                        }

                        break;
                    case 'soccer': {
                        const spoke = Math.cos(5 * Math.atan2(u, v));

                        if (radius < 2.5 || (radius > 4.8 && spoke > 0.3)) {
                            color = ink;
                        } else if (spoke > 0.92) {
                            color = '#a8adc4';
                        }

                        break;
                    }
                    case 'basketball':
                        if (
                            d < 0.55 ||
                            Math.abs(v) < 0.55 ||
                            Math.abs(d - 3 - v * v * 0.1) < 0.65
                        ) {
                            color = '#673344';
                        }

                        break;
                    case 'melonball':
                        if (
                            Math.cos(u * 1.35 + 0.55 * Math.sin(v * 1.4)) > 0.3
                        ) {
                            color = '#278853';
                        }

                        break;
                    case 'candyball':
                        if (
                            Math.sin(4 * Math.atan2(u, v) + radius * 0.85) > 0
                        ) {
                            color = cream;
                        }

                        break;
                    case 'galaxyball':
                        if (Math.abs(v + u * 0.45) < 1.5) {
                            color = '#ad88ff';
                        }

                        if (
                            Math.abs(u - 3) + Math.abs(v + 3) < 1.6 ||
                            Math.abs(u + 2) + Math.abs(v - 3) < 1.6
                        ) {
                            color = gold;
                        }

                        break;
                    default:
                        if (d < 4) {
                            color =
                                d < 1.6
                                    ? design === 'ball'
                                        ? blue
                                        : gold
                                    : cream;
                        }
                }

                if (color) {
                    r(x + i, y + j, 1, 1, color);
                }
            }
        }

        r(x - 4, y - 5, 3, 2, white);
    }
    function tuckIn(item: string, x: number, y: number, fullness = 1) {
        if (item === 'bed') {
            at(x, y, () => quilt(fullness));
        }

        r(0, 0, 224, 150, 'rgba(42,35,89,' + 0.25 * fullness + ')');
    }

    function furnitureReaction(
        item: string,
        x: number,
        y: number,
        remaining: number,
    ) {
        const phase = Math.floor(remaining * 4) % 3;

        if (item === 'piano') {
            for (const i of [-1, 1]) {
                at(x + 13 * i, y - 51 - phase * 3 + i * 3, () => {
                    oval(0, 0, 2, 1, plum);
                    r(1, -7, 1, 7, plum);
                    r(1, -7, 4, 2, plum);
                });
            }
        } else if (item === 'aquarium') {
            for (let i = 0; i < 3; i++) {
                dot(
                    x + (x > 112 ? -1 : 1) * (21 + i * 4),
                    y - 20 - i * 6 - phase * 2,
                    2,
                    2,
                    '#8ce4ff',
                );
            }
        } else {
            heart(x, y - 59 - phase, pink);
        }
    }
    function preview(category: string, id: string) {
        if (category === 'Balls') {
            ctx.save();
            ctx.scale(2, 2);
            toy(16, 12, 0.25, id, false);
            ctx.restore();
        } else if (category === 'Hats') {
            at(32, 33, () => hat(id));
        } else if (category === 'Clothes') {
            at(32, 26, () => clothes(id));
        } else if (category === 'Glasses') {
            at(32, 25, () => glasses(id));
        } else if (category === 'Rooms') {
            const [a, b, c] = rooms[id];
            box(12, 10, 40, 31, a);
            r(13, 32, 38, 8, c);

            for (let i = 15; i < 50; i += 6) {
                r(i, 11, 2, 21, b);
            }

            box(24, 14, 16, 14, '#84def3');
            r(31, 15, 2, 12, cream);
        } else if (['mat', 'rug', 'bed'].includes(id)) {
            ctx.save();
            ctx.scale(0.7, 0.7);
            prop(id, 46, 42);
            ctx.restore();
        } else {
            prop(id, 32, category === 'Wall art' ? 36 : 42);
        }
    }

    return {
        r,
        oval,
        box,
        spark,
        heart,
        animal,
        room,
        preview,
        background,
        affection,
        toy,
        tuckIn,
        furnitureReaction,
        dish,
    };
}
