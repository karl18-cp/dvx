<?php

return [
    'daily' => 5,
    'full_at' => 90,
    'per_appointment' => 10,
    'species' => [
        'cat' => 'Ginger cat', 'pup' => 'Cocoa pup', 'bunny' => 'Snow bunny', 'frog' => 'Tree frog',
        'fox' => 'Red fox', 'panda' => 'Panda', 'bear' => 'Honey bear', 'penguin' => 'Penguin',
        'axolotl' => 'Axolotl', 'koala' => 'Koala', 'chick' => 'Chick', 'dragon' => 'Sky dragon',
        'hamster' => 'Hamster', 'raccoon' => 'Raccoon', 'cow' => 'Milk cow', 'seal' => 'Harp seal',
    ],
    // Each item has a display name, coin price and (for furniture) a starting position.
    'shop' => [
        'Hats' => [
            'sprout' => ['Sprout', 0], 'bow' => ['Berry bow', 10], 'cap' => ['Ball cap', 15],
            'beret' => ['Plum beret', 20], 'crown' => ['Royal crown', 50], 'witch' => ['Moon mage', 35],
            'flower' => ['Daisy', 10], 'beanie' => ['Winter pom', 25], 'chef' => ['Pastry chef', 30],
            'party' => ['Confetti', 20], 'halo' => ['Halo', 40], 'straw' => ['Sun hat', 25],
        ],
        'Clothes' => [
            'scarf' => ['Red scarf', 0], 'hoodie' => ['Mint hoodie', 15], 'sailor' => ['Sailor suit', 25],
            'dress' => ['Tulip dress', 25], 'overalls' => ['Denim bibs', 20], 'tux' => ['Tuxedo', 40],
            'stripe' => ['Bee sweater', 15], 'cape' => ['Star cape', 35], 'tie' => ['Office tie', 10],
            'jersey' => ['Team jersey', 20],
        ],
        'Glasses' => [
            'round' => ['Round specs', 10], 'shades' => ['Midnight', 25], 'pink' => ['Rose tint', 15], 'gold' => ['Sunburst', 30],
        ],
        'Furniture' => [
            'bed' => ['Cloud bed', 0, 38, 109], 'sofa' => ['Peach sofa', 35, 186, 112],
            'chair' => ['Mint armchair', 20, 171, 127], 'desk' => ['Writing desk', 30, 42, 107],
            'pc' => ['Gaming PC', 45, 42, 107], 'shelf' => ['Bookcase', 25, 197, 100],
            'dresser' => ['Oak drawers', 20, 36, 100], 'lamp' => ['Floor lamp', 15, 68, 104],
            'aquarium' => ['Fish tank', 40, 185, 110], 'piano' => ['Piano', 50, 39, 106],
            'tent' => ['Sleepover tent', 35, 42, 111], 'stool' => ['Mushroom seat', 15, 68, 130],
        ],
        'Balls' => [
            'ball' => ['Beach ball', 5], 'tennis' => ['Tennis ball', 5],
            'soccer' => ['Soccer ball', 10], 'basketball' => ['Basketball', 10],
            'melonball' => ['Watermelon ball', 15], 'candyball' => ['Candy swirl', 15],
            'galaxyball' => ['Galaxy ball', 20],
        ],
        'Decor' => [
            'fern' => ['House fern', 0, 188, 106], 'mat' => ['Peach rug', 0, 112, 136],
            'cactus' => ['Cactus', 10, 65, 118], 'flowers' => ['Tulip pot', 15, 157, 112],
            'bonsai' => ['Bonsai', 25, 172, 109], 'rug' => ['Ocean rug', 20, 112, 136],
            'books' => ['Book stack', 5, 169, 121],
            'cake' => ['Birthday cake', 15, 57, 138], 'gift' => ['Gift box', 10, 175, 136],
            'duck' => ['Rubber duck', 10, 76, 141], 'star' => ['Star cushion', 20, 46, 132],
            'bowl' => ['Snack bowl', 5, 143, 127], 'rocket' => ['Toy rocket', 25, 197, 134],
        ],
        'Wall art' => [
            'print' => ['Mountain print', 0, 176, 56], 'clock' => ['Wall clock', 10, 42, 54],
            'bunting' => ['Party flags', 15, 39, 28], 'rainbow' => ['Rainbow', 20, 177, 48],
            'shelves' => ['Floating books', 15, 40, 68], 'heart' => ['Neon heart', 25, 175, 62],
            'vine' => ['Trailing ivy', 10, 195, 37], 'moon' => ['Moon light', 20, 42, 52],
        ],
        'Rooms' => [
            'peach' => ['Peach cottage', 0], 'forest' => ['Fern cabin', 25], 'lilac' => ['Lilac dusk', 30],
            'ocean' => ['Sea breeze', 30], 'night' => ['Starlight', 45], 'rose' => ['Rose garden', 25],
        ],
    ],
];
