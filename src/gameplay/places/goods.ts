/** What the shops sell, and for how much. Whole pounds. */
import type { Garment } from '../../engine/wardrobe.ts';
import type { WeaponId } from '../weapons/catalogue.ts';

export interface Food {
  readonly name: string;
  readonly note: string;
  readonly price: number;
  /** Health points, of the player's 200. */
  readonly heals: number;
}

export interface Clothing extends Garment {
  readonly id: string;
  readonly name: string;
  readonly price: number;
  readonly group: 'Tops' | 'Jeans' | 'Shoes' | 'Hats';
}

export interface Arm {
  readonly weapon: WeaponId;
  readonly price: number;
  /** For a gun, which comes with one box. */
  readonly box?: { readonly rounds: number; readonly price: number };
}

export type FoodShelf = 'bakery' | 'chicken' | 'kebabs' | 'chips';
export type ShelfId = 'weapons' | 'clothes' | FoodShelf;

export const FOOD: Readonly<Record<FoodShelf, readonly Food[]>> = {
  bakery: [
    { name: 'Welsh cake', note: 'Warm from the griddle', price: 1, heals: 15 },
    { name: 'Corned beef pasty', note: 'Mind, it is hot inside', price: 3, heals: 60 },
    { name: 'Bara brith and a tea', note: 'As good as a sleep', price: 5, heals: 110 },
  ],
  chicken: [
    { name: 'Hot wings', note: 'Three of them', price: 2, heals: 35 },
    { name: 'Chicken burger', note: 'With something green in it', price: 4, heals: 75 },
    { name: 'Family bucket', note: 'No family needed', price: 11, heals: 200 },
  ],
  kebabs: [
    { name: 'Garlic bread', note: 'Keeps people away', price: 3, heals: 50 },
    { name: 'Chicken shish', note: 'Practically a salad', price: 7, heals: 120 },
    { name: 'Large mixed kebab', note: 'Never seen by daylight', price: 10, heals: 200 },
  ],
  chips: [
    { name: 'Half and half', note: 'Chips and rice', price: 3, heals: 55 },
    { name: 'Chips, cheese and gravy', note: 'One fork', price: 5, heals: 90 },
    { name: 'Cod and chips', note: 'Fresh, as far as anyone knows', price: 9, heals: 190 },
  ],
};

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

export const CLOTHES: readonly Clothing[] = [
  { group: 'Tops', id: 'jacket-ink', name: 'Field jacket, ink', piece: 'field-jacket', colours: [0x2c3036, 0x6b3a34], price: 0 },
  { group: 'Tops', id: 'jacket-olive', name: 'Field jacket, olive', piece: 'field-jacket', colours: [0x4d5236, 0x2a2b2e], price: 65 },
  { group: 'Tops', id: 'jacket-tan', name: 'Field jacket, tan', piece: 'field-jacket', colours: [0x8a6b45, 0xd9d7d0], price: 70 },
  { group: 'Tops', id: 'hoodie-black', name: 'Hoodie, black', piece: 'hoodie', colours: [0x1d1e21, 0xc8c8c4], price: 30 },
  { group: 'Tops', id: 'hoodie-red', name: 'Hoodie, dragon red', piece: 'hoodie', colours: [0x9c1f22, 0xe6e2d6], price: 35 },
  { group: 'Tops', id: 'hoodie-amber', name: 'Hoodie, amber', piece: 'hoodie', colours: [0xc8871a, 0x1c1c1f], price: 35 },
  { group: 'Tops', id: 'hoodie-grey', name: 'Hoodie, grey', piece: 'hoodie', colours: [0x7f858a, 0xe0ded6], price: 30 },
  { group: 'Jeans', id: 'jeans-blue', name: 'Jeans, blue', piece: 'washed-jeans', colours: [0x34415c, 0x808080], price: 0 },
  { group: 'Jeans', id: 'jeans-black', name: 'Jeans, black', piece: 'washed-jeans', colours: [0x1b1c20, 0x808080], price: 32 },
  { group: 'Jeans', id: 'jeans-pale', name: 'Jeans, pale', piece: 'washed-jeans', colours: [0x8296b0, 0x808080], price: 32 },
  { group: 'Shoes', id: 'boots-brown', name: 'Boots, brown', piece: 'boots', colours: [0x3a2618, 0x808080], price: 0 },
  { group: 'Shoes', id: 'boots-black', name: 'Boots, black', piece: 'boots', colours: [0x17130f, 0x808080], price: 55 },
  { group: 'Shoes', id: 'trainers-white', name: 'Trainers, white', piece: 'trainers', colours: [0xdededa, 0x9a9a98], price: 45 },
  { group: 'Shoes', id: 'trainers-red', name: 'Trainers, black and red', piece: 'trainers', colours: [0x26272a, 0xb3262c], price: 48 },
  { group: 'Hats', id: 'beanie-black', name: 'Beanie, black', piece: 'beanie', colours: [0x1b1c1f, 0x808080], price: 10 },
  { group: 'Hats', id: 'beanie-red', name: 'Beanie, red', piece: 'beanie', colours: [0x8f2024, 0x808080], price: 10 },
];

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
  { name: 'Gwent amber', colour: 0xc98a12, metallic: 0, price: 90 },
  { name: 'Daffodil', colour: 0xd9b81c, metallic: 0, price: 90 },
  { name: 'Steelworks silver', colour: 0xa9adb0, metallic: 1, price: 140 },
  { name: 'Usk green', colour: 0x0f3a26, metallic: 1, price: 140 },
  { name: 'Severn dusk', colour: 0x3a2350, metallic: 1, price: 140 },
];
