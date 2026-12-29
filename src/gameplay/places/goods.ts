/** What the shops sell, and for how much. Whole pounds. */
import type { Garment } from '../../engine/wardrobe.ts';
import type { WeaponId } from '../weapons/catalogue.ts';

export interface Clothing extends Garment {
  readonly id: string;
  readonly name: string;
  readonly price: number;
  /** The heading it stands under. */
  readonly group: string;
}

export interface Arm {
  readonly weapon: WeaponId;
  readonly price: number;
  /** For a gun, which comes with one box. */
  readonly box?: { readonly rounds: number; readonly price: number };
}

export const VEST = { name: 'Stab vest', price: 180, armour: 100 } as const;

export const ARMS: readonly Arm[] = [
  { weapon: 'knife', price: 15 },
  { weapon: 'bat', price: 25 },
  { weapon: 'petrol-bomb', price: 20 },
  { weapon: 'pistol', price: 220, box: { rounds: 30, price: 15 } },
  { weapon: 'shotgun', price: 480, box: { rounds: 14, price: 20 } },
  { weapon: 'smg', price: 650, box: { rounds: 60, price: 25 } },
  { weapon: 'rifle', price: 1400, box: { rounds: 50, price: 45 } },
];

/** Each shop's own list. Nothing hangs in two of them. */
export const RAILS = {
  // PC Sports. Adidaff and Tyke are its brands.
  sportswear: [
    { group: 'Tops', id: 'track-top-black', name: 'Adidaff track top, black', piece: 'track-jacket', colours: [0x1b1c20, 0xe6e4dc], price: 45 },
    { group: 'Tops', id: 'track-top-red', name: 'Adidaff track top, red', piece: 'track-jacket', colours: [0x9c1f22, 0xe6e4dc], price: 45 },
    { group: 'Tops', id: 'training-tee-blue', name: 'Tyke training top, blue', piece: 'training-tee', colours: [0x1f4f9a, 0x16181d], price: 22 },
    { group: 'Tops', id: 'hoodie-black', name: 'Hoodie, black', piece: 'hoodie', colours: [0x1d1e21, 0xc8c8c4], price: 30 },
    { group: 'Tops', id: 'hoodie-red', name: 'Hoodie, dragon red', piece: 'hoodie', colours: [0x9c1f22, 0xe6e2d6], price: 35 },
    { group: 'Tops', id: 'hoodie-grey', name: 'Hoodie, grey', piece: 'hoodie', colours: [0x7f858a, 0xe0ded6], price: 30 },
    { group: 'Trousers', id: 'track-bottoms-black', name: 'Adidaff track bottoms, black', piece: 'track-bottoms', colours: [0x1b1c20, 0xe6e4dc], price: 35 },
    { group: 'Trousers', id: 'track-bottoms-red', name: 'Adidaff track bottoms, red', piece: 'track-bottoms', colours: [0x9c1f22, 0xe6e4dc], price: 35 },
    { group: 'Shoes', id: 'trainers-white', name: 'Tyke Air Mutts, white', piece: 'tyke-trainers', colours: [0xdededa, 0x1f4f9a], price: 75 },
    { group: 'Shoes', id: 'trainers-red', name: 'Tyke Air Mutts, black and red', piece: 'tyke-trainers', colours: [0x26272a, 0xb3262c], price: 75 },
    { group: 'Shoes', id: 'samosas-black', name: 'Adidaff Samosas, black', piece: 'samosas', colours: [0x1c1d20, 0xe6e4dc], price: 60 },
    { group: 'Shoes', id: 'samosas-white', name: 'Adidaff Samosas, white', piece: 'samosas', colours: [0xe2e0d8, 0x1f5a3c], price: 60 },
    { group: 'Hats', id: 'tyke-cap-black', name: 'Tyke cap, black', piece: 'tyke-cap', colours: [0x1b1c1f, 0x1b1c1f], price: 15 },
    { group: 'Hats', id: 'tyke-cap-red', name: 'Tyke cap, red', piece: 'tyke-cap', colours: [0x9c1f22, 0x1b1c1f], price: 15 },
  ],
  // The Rowdy Parade Club Shop. Rugby and football share the ground.
  'club-shirts': [
    { group: 'Port City Wyverns', id: 'wyverns-home', name: 'Wyverns home shirt', piece: 'wyverns-shirt', colours: [0xd08a14, 0x18181b], price: 55 },
    { group: 'Port City Wyverns', id: 'wyverns-away', name: 'Wyverns away shirt', piece: 'wyverns-shirt', colours: [0xdcdad2, 0xd08a14], price: 55 },
    { group: 'Port City Wyverns', id: 'wyverns-cap-black', name: 'Wyverns cap, black', piece: 'wyverns-cap', colours: [0x1b1c1f, 0xd08a14], price: 16 },
    { group: 'Port City Wyverns', id: 'wyverns-cap-amber', name: 'Wyverns cap, amber', piece: 'wyverns-cap', colours: [0xd08a14, 0x1b1c1f], price: 16 },
    { group: 'Port City Town', id: 'town-home', name: 'Town home shirt', piece: 'town-shirt', colours: [0xd08a14, 0x18181b], price: 50 },
    { group: 'Port City Town', id: 'town-away', name: 'Town away shirt', piece: 'town-shirt', colours: [0xdcdad2, 0x18181b], price: 50 },
    { group: 'Port City Town', id: 'town-cap-black', name: 'Town cap, black', piece: 'town-cap', colours: [0x1b1c1f, 0x1b1c1f], price: 16 },
    { group: 'Port City Town', id: 'town-cap-white', name: 'Town cap, white', piece: 'town-cap', colours: [0xdcdad2, 0xd08a14], price: 16 },
    { group: 'For the terraces', id: 'hoodie-amber', name: 'Supporters’ hoodie, amber', piece: 'hoodie', colours: [0xc8871a, 0x1c1c1f], price: 35 },
    { group: 'For the terraces', id: 'beanie-amber', name: 'Supporters’ beanie, amber', piece: 'beanie', colours: [0xc8871a, 0x808080], price: 12 },
  ],
  // Previous: the high street's idea of dressing well.
  'smart-clothes': [
    { group: 'Tops', id: 'shirt-white', name: 'Striped shirt, white', piece: 'shirt', colours: [0xdedcd6, 0x808080], price: 28 },
    { group: 'Tops', id: 'shirt-blue', name: 'Striped shirt, blue', piece: 'shirt', colours: [0x9fb4cf, 0x808080], price: 28 },
    { group: 'Tops', id: 'jumper-navy', name: 'Jumper, navy', piece: 'crewneck', colours: [0x222c42, 0x808080], price: 36 },
    { group: 'Tops', id: 'jumper-oatmeal', name: 'Jumper, oatmeal', piece: 'crewneck', colours: [0xb5a78c, 0x808080], price: 36 },
    { group: 'Coats and jackets', id: 'parka-navy', name: 'Parka, navy', piece: 'parka', colours: [0x23293a, 0x15171c], price: 95 },
    { group: 'Coats and jackets', id: 'suit-charcoal', name: 'Suit jacket, charcoal', piece: 'suit-jacket', colours: [0x34363b, 0x6a1f2a], price: 120 },
    { group: 'Coats and jackets', id: 'suit-navy', name: 'Suit jacket, navy', piece: 'suit-jacket', colours: [0x1e2536, 0x2f4f7a], price: 120 },
    { group: 'Coats and jackets', id: 'jacket-olive', name: 'Field jacket, olive', piece: 'field-jacket', colours: [0x4d5236, 0x2a2b2e], price: 65 },
    { group: 'Coats and jackets', id: 'jacket-tan', name: 'Field jacket, tan', piece: 'field-jacket', colours: [0x8a6b45, 0xd9d7d0], price: 70 },
    { group: 'Trousers', id: 'chinos-stone', name: 'Chinos, stone', piece: 'trousers', colours: [0x9a8a6c, 0x808080], price: 34 },
    { group: 'Trousers', id: 'trousers-charcoal', name: 'Suit trousers, charcoal', piece: 'trousers', colours: [0x34363b, 0x808080], price: 45 },
    { group: 'Trousers', id: 'trousers-navy', name: 'Suit trousers, navy', piece: 'trousers', colours: [0x1e2536, 0x808080], price: 45 },
    { group: 'Trousers', id: 'jeans-black', name: 'Jeans, black', piece: 'washed-jeans', colours: [0x1b1c20, 0x808080], price: 32 },
    { group: 'Trousers', id: 'jeans-pale', name: 'Jeans, pale', piece: 'washed-jeans', colours: [0x8296b0, 0x808080], price: 32 },
    { group: 'Shoes', id: 'oxfords-black', name: 'Smart shoes, black', piece: 'oxfords', colours: [0x17130f, 0x808080], price: 65 },
    { group: 'Shoes', id: 'oxfords-brown', name: 'Smart shoes, brown', piece: 'oxfords', colours: [0x55361f, 0x808080], price: 65 },
    { group: 'Shoes', id: 'boots-black', name: 'Boots, black', piece: 'boots', colours: [0x17130f, 0x808080], price: 55 },
    { group: 'Hats', id: 'beanie-black', name: 'Beanie, black', piece: 'beanie', colours: [0x1b1c1f, 0x808080], price: 10 },
    { group: 'Hats', id: 'beanie-red', name: 'Beanie, red', piece: 'beanie', colours: [0x8f2024, 0x808080], price: 10 },
  ],
} as const satisfies Readonly<Record<string, readonly Clothing[]>>;

export type RailId = keyof typeof RAILS;
export type ShelfId = 'weapons' | RailId;

/** What the player begins with. Nobody sells it. */
const FIRST: readonly Clothing[] = [
  { group: 'Tops', id: 'jacket-ink', name: 'Field jacket, ink', piece: 'field-jacket', colours: [0x2c3036, 0x6b3a34], price: 0 },
  { group: 'Trousers', id: 'jeans-blue', name: 'Jeans, blue', piece: 'washed-jeans', colours: [0x34415c, 0x808080], price: 0 },
  { group: 'Shoes', id: 'boots-brown', name: 'Boots, brown', piece: 'boots', colours: [0x3a2618, 0x808080], price: 0 },
];

/** Everything that can hang in the player's wardrobe. */
export const CLOTHES: readonly Clothing[] = [...FIRST, ...Object.values(RAILS).flat()];

export interface Coat {
  readonly name: string;
  readonly colour: number;
  readonly metallic: number;
  readonly price: number;
}

/** Repairs are part of the price. */
export const COATS: readonly Coat[] = [
  { name: 'Coal black', colour: 0x0c0c0e, metallic: 0, price: 90 },
  { name: 'Chapel white', colour: 0xdcdcd6, metallic: 0, price: 90 },
  { name: 'Dragon red', colour: 0xa3130f, metallic: 0, price: 90 },
  { name: 'Transporter blue', colour: 0x2a5f9e, metallic: 0, price: 90 },
  { name: 'Wyvern amber', colour: 0xc98a12, metallic: 0, price: 90 },
  { name: 'Daffodil', colour: 0xd9b81c, metallic: 0, price: 90 },
  { name: 'Steelworks silver', colour: 0xa9adb0, metallic: 1, price: 140 },
  { name: 'Usk green', colour: 0x0f3a26, metallic: 1, price: 140 },
  { name: 'Severn dusk', colour: 0x3a2350, metallic: 1, price: 140 },
];
