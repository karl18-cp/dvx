import { pixels } from './pet-art';
import type { Resident } from './pet-art';

export const rides = ['slide', 'swing', 'bounce'] as const;
type Ride = (typeof rides)[number];
export type Gesture = 'wave' | 'heart' | 'ball';
export type Player = Resident & {
    id: number;
    owner: string;
    activity: 'explore' | 'move' | Ride;
    started: number;
    x: number;
    y: number;
    from_x: number;
    from_y: number;
    gesture: Gesture | null;
    recipient: number | null;
    sent: number | null;
};
export type Park = { players: Player[]; me: number; now: number };
type Point = { x: number; y: number };
export const parkWidth = 576;
const slideX = 93;
export const swingX = parkWidth / 2;
const bounceX = 454;
const trees = [
    [15, 110],
    [160, 107],
    [205, 111],
    [380, 109],
    [511, 111],
    [562, 109],
];
const start = {
    slide: { x: slideX, y: 144 },
    swing: { x: swingX, y: 143 },
    bounce: { x: bounceX, y: 147 },
};
const end = {
    slide: { x: slideX + 75, y: 154 },
    swing: { x: swingX, y: 143 },
    bounce: { x: bounceX, y: 147 },
};
const pi = Math.PI;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
function trip(a: Point, b: Point, t: number) {
    const f = Math.min(1, Math.max(0, t));

    return {
        x: lerp(a.x, b.x, f),
        y: lerp(a.y, b.y, f),
        walk: f < 1,
        dir: a.x < b.x ? 1 : -1,
    };
}
// All walks cover the same number of world pixels per second.
function walkTime(a: Point, b: Point) {
    return Math.max(0.05, Math.hypot(b.x - a.x, b.y - a.y) / 145);
}
function ride(id: Ride, t: number) {
    if (id === 'slide') {
        if (t < 0.38) {
            return trip(start.slide, { x: slideX, y: 73 }, t / 0.38);
        }

        const p = Math.min(1, (t - 0.38) / 0.62);

        return {
            x: slideX + 75 * p * p,
            y: 73 + (81 * (1 - Math.cos(pi * p * p))) / 2,
            walk: false,
            dir: 1,
        };
    }

    if (id === 'swing') {
        const angle = 0.62 * Math.sin(4 * pi * t) * Math.sin(pi * t);

        return {
            x: swingX + 83 * Math.sin(angle),
            y: 52 + 83 * Math.cos(angle) + 8 * Math.abs(2 * t - 1) ** 6,
            walk: false,
            dir: 1,
            seat: true,
        };
    }

    const h = 1 - Math.abs(2 * ((3 * t) % 1) - 1);

    return { x: bounceX, y: 147 - 59 * h * (2 - h), walk: false, dir: -1 };
}

// Reconstruct each path locally using the same park clock on every client.
export function position(p: Player, now: number) {
    let age = Math.max(0, (now - p.started) / 1000);
    let home: Point = { x: p.x, y: p.y };
    const from = { x: p.from_x, y: p.from_y };

    if (p.activity === 'move') {
        return trip(from, home, age / walkTime(from, home));
    } else if (p.activity !== 'explore') {
        const id = p.activity;

        const approach = walkTime(from, start[id]);

        if (age < approach) {
            return trip(from, start[id], age / approach);
        }

        age -= approach;

        if (age < 4.5) {
            return ride(id, age / 4.5);
        }

        home = end[id];
        age -= 4.5;
    }

    // Stagger automatic rides even when a group enters together.
    const cycleLength = 14 + ((p.id * 7) % 11) * 0.6;
    const round = Math.floor(age / cycleLength);
    // Use the same round for both calculations. A floating-point remainder
    // can otherwise put the pet at the end of the next ride for one frame.
    const t = Math.max(0, age - round * cycleLength);
    const pick = (cycle: number) => rides[(p.id + cycle) % 3];
    const origin = round === 0 ? home : end[pick(round - 1)];
    const meadow = {
        x: 30 + ((p.id * 197 + round * 71) % (parkWidth - 60)),
        y: 171 + ((p.id * 31 + round * 17) % 51),
    };
    const id = pick(round);

    const outward = walkTime(origin, meadow);
    const approach = walkTime(meadow, start[id]);
    const depart = cycleLength - 4.5 - approach;

    if (t < outward) {
        return trip(origin, meadow, t / outward);
    }

    if (t < depart) {
        return trip(meadow, meadow, 1);
    }

    if (t < cycleLength - 4.5) {
        return trip(meadow, start[id], (t - depart) / approach);
    }

    return ride(id, (t - (cycleLength - 4.5)) / 4.5);
}

export function parkArt(ctx: CanvasRenderingContext2D) {
    const art = pixels(ctx);
    const { r, oval, box, spark } = art;
    const ink = '#473249',
        wood = '#b86446',
        gold = '#ffc860',
        cream = '#fff2c8',
        dark = '#265f55',
        green = '#50ac68';
    function line(
        x: number,
        y: number,
        u: number,
        v: number,
        c: string,
        w = 1,
    ) {
        const count = Math.max(1, Math.ceil(Math.hypot(u - x, v - y)));

        for (let i = 0; i <= count; i++) {
            r(lerp(x, u, i / count), lerp(y, v, i / count), w, w, c);
        }
    }
    function flower(x: number, y: number, c: string) {
        r(x, y, 1, 5, dark);
        r(x - 2, y + 2, 2, 1, green);
        spark(x, y, c);
        r(x, y, 1, 1, gold);
    }
    function tree(x: number, y: number, rose = false) {
        oval(x, y, 23, 5, '#62b574');
        box(x - 4, y - 36, 10, 37, wood, ink);
        r(x - 2, y - 33, 3, 31, '#e39359');

        for (const s of [-1, 1]) {
            line(x, y - 14, x + s * 11, y - 30, wood, 4);
        }

        for (const [dx, dy, size] of [
            [-12, -33, 16],
            [12, -34, 16],
            [0, -50, 19],
            [0, -34, 18],
        ]) {
            oval(x + dx, y + dy, size, size, rose ? '#ac536b' : dark);
            oval(
                x + dx,
                y + dy - 2,
                size - 1,
                size - 2,
                rose ? '#f493a4' : green,
            );
            oval(
                x + dx - 3,
                y + dy - 7,
                size - 5,
                size - 8,
                rose ? '#ffbfbd' : '#94d965',
            );
        }

        for (let i = 0; i < 14; i++) {
            spark(
                x + ((i * 7) % 39) - 19,
                y - 32 - ((i * 17) % 21),
                rose ? cream : '#c2ec70',
            );
        }
    }
    function ropes(x: number, y: number) {
        for (const s of [-1, 1]) {
            line(swingX + s * 19, 52, x + s * 19, y, ink, 2);
            line(swingX + s * 19, 52, x + s * 19, y, gold);
        }

        box(x - 23, y, 48, 6, wood);
        r(x - 21, y + 1, 44, 2, gold);
    }
    function sky(seconds: number) {
        r(0, 0, parkWidth, 100, '#87d9f6');
        oval(465, 26, 18, 18, '#ffeb99');
        oval(465, 26, 14, 14, '#fff6b6');

        for (const [origin, y, speed] of [
            [47, 24, 3],
            [134, 15, 2],
            [226, 33, 4],
            [331, 47, 3],
            [402, 19, 2],
            [529, 37, 4],
        ]) {
            const x =
                Math.floor((origin + 26 + seconds * speed) % (parkWidth + 52)) -
                26;
            oval(x, y, 24, 5, '#ceeffa');
            oval(x - 7, y - 4, 11, 9, '#fffdf0');
            oval(x + 6, y - 2, 12, 7, '#fffdf0');
            oval(x, y, 23, 4, '#fffdf0');
        }
    }

    function breeze(seconds: number) {
        // A brief pair of curling streaks between the rides.
        const phase = (seconds % 7) / 2.6;

        if (phase < 1) {
            const left = Math.floor(seconds / 7) % 2 ? 312 : 118;
            ctx.save();
            ctx.globalAlpha = 0.8 * Math.sin(pi * phase);

            for (const offset of [0, 9]) {
                const x = left + Math.round(phase * 65) - offset;
                const y = 61 + offset - Math.round(5 * Math.sin(pi * phase));
                r(x, y, 26 - offset, 1, cream);

                if (!offset) {
                    r(x + 26, y - 1, 2, 1, cream);
                    r(x + 28, y - 5, 1, 4, cream);
                    r(x + 24, y - 6, 4, 1, cream);
                    r(x + 23, y - 5, 1, 2, cream);
                }
            }

            ctx.restore();
        }

        trees.forEach(([tx, ty], i) => {
            const t = ((seconds + i * 3.7) % 8) / 5.5;

            if (t >= 1) {
                return;
            }

            const angle = t * pi * 5 + i;
            const x = tx + Math.round(9 * Math.sin(angle) + 32 * t) - 8;
            const y = ty - 42 + Math.round(61 * t + 2 * Math.sin(angle * 2));
            const pink = i % 2 === 1;
            r(x, y, 3, 1, pink ? '#da627e' : '#388859');
            r(
                x + (Math.cos(angle) > 0 ? 1 : 0),
                y - 1,
                2,
                1,
                pink ? '#ffcecd' : '#d2ed72',
            );
        });
    }
    function scenery() {
        for (let i = 0; i < 13; i++) {
            oval(i * 51, 95, 64, 46 - (i % 3) * 9, '#67bfac');
        }

        for (let i = 0; i < 23; i++) {
            oval(i * 27, 102, 29, 16 + ((i * 13) % 20), '#489569');
        }

        r(0, 100, parkWidth, 140, '#a9da79');

        for (const y of [93, 101]) {
            r(0, y, parkWidth, 5, '#b27258');
            r(0, y, parkWidth, 3, cream);
        }

        for (let x = 5; x < parkWidth; x += 16) {
            box(x, 87, 6, 24, cream, wood);
            r(x + 1, 89, 2, 20, '#fffce1');
        }

        trees.forEach(([x, y], i) => tree(x, y, i % 2 === 1));

        for (let y = 0; y < 240; y++) {
            const bend = Math.sin((y - 120) * 0.037);

            if (y >= 160) {
                r(0, y, parkWidth, 1, y < 175 ? '#ead085' : '#a9da79');
            }

            if (y > 175) {
                r(269 + Math.round(bend * 58), y, 38, 1, '#ead085');
            }
        }

        for (let i = 0; i < 285; i++) {
            const x = (i * 1297) % parkWidth,
                y = 112 + ((i * 41) % 127);

            if (y >= 160 && y < 175) {
                r(x, y, 4, 1, '#f7df9b');
                continue;
            }

            if (
                y > 175 &&
                Math.abs(x - 288 - Math.sin((y - 120) * 0.037) * 58) < 23
            ) {
                continue;
            }

            r(x, y, 3, 1, '#87c16d');
            r(x + 1, y - 1, 1, 2, green);

            if (i % 7 === 0) {
                flower(x, y - 4, i % 2 ? '#ff807f' : '#fffde0');
            }
        }

        for (const x of [0, parkWidth - 3]) {
            tree(x, 243, x === 0);

            for (let j = 0; j < 10; j++) {
                flower(
                    x + (x ? -1 : 1) * j * 4,
                    232 + (j % 3),
                    j % 2 ? cream : '#ff9dae',
                );
            }
        }

        // Slide ladder, deck, roof and curved chute.
        ctx.save();
        ctx.translate(slideX - 55, 0);
        oval(77, 146, 54, 6, '#80bf70');

        for (const x of [38, 69]) {
            box(x, 67, 5, 80, wood);
        }

        for (let y = 79; y < 145; y += 10) {
            box(41, y, 30, 5, gold);
        }

        box(32, 70, 47, 7, '#e35456');

        for (const x of [37, 69]) {
            box(x, 50, 5, 20, wood);
        }

        for (let i = 0; i < 20; i++) {
            r(54 - i * 1.4, 31 + i, Math.round(3 + i * 2.8), 2, '#be485d');
            r(54 - i * 1.4, 31 + i, Math.round(2 + i), 1, '#f98064');
        }

        box(26, 50, 59, 5, '#f75859');
        spark(55, 39, cream);

        for (let i = 0; i <= 74; i++) {
            const y = 72 + Math.round((81 * (1 - Math.cos((pi * i) / 74))) / 2);
            r(56 + i, y, 1, 9, ink);
            r(56 + i, y + 1, 1, 7, '#d45639');
            r(56 + i, y, 1, 4, gold);
            r(56 + i, y, 1, 1, cream);
        }

        ctx.restore();
        ctx.save();
        ctx.translate(swingX - 192, 0);
        oval(192, 146, 50, 6, '#80bf70');

        for (const s of [-1, 1]) {
            line(190 + s * 29, 48, 190 + s * 44, 144, ink, 5);
            line(191 + s * 29, 48, 191 + s * 44, 144, wood, 3);
        }

        box(151, 44, 82, 8, wood);
        r(153, 45, 78, 2, '#f2a754');

        for (let i = 0; i < 7; i++) {
            for (let j = 0; j < 6; j++) {
                r(
                    155 + i * 11 + j,
                    51 + j,
                    11 - 2 * j,
                    1,
                    ['#fb6470', gold, '#55bccc'][i % 3],
                );
            }
        }

        ctx.restore();
        ctx.save();
        ctx.translate(bounceX - 309, 0);
        oval(309, 151, 43, 6, '#77bb68');

        for (const x of [279, 303, 332]) {
            box(x, 139, 5, 18, '#4e789f');
        }

        oval(309, 143, 40, 11, ink);
        oval(309, 142, 39, 10, '#4880ab');
        oval(309, 139, 39, 10, '#66e5e7');
        oval(309, 139, 33, 7, '#38415e');
        oval(309, 139, 24, 4, '#54597c');
        spark(309, 139, gold);
        ctx.restore();
    }

    return { sky, breeze, scenery, ropes, art };
}
