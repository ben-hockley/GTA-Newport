/** What the shops sell to whom. Nothing is paid for that the player has no use for, and nothing is handed over unpaid. */
import type { EntityId } from '../../engine/contracts.ts';
import { health } from '../../engine/health.ts';
import { wallet } from '../../engine/wallet.ts';
import { armoury } from '../../engine/weapons.ts';
import { weaponOf } from '../weapons/catalogue.ts';
import { closet, type Fitting } from './closet.ts';
import { type Arm, ARMS, type Clothing, CLOTHES, FOOD, type Food, VEST } from './goods.ts';
import { type Body, type Choice, type Outcome, type Page, refuse, type Screen } from './page.ts';
import type { Shop } from './places.ts';

export interface Customer {
  readonly entity: EntityId;
  readonly body: Body;
}

/** Takes the money and hands it over, or does neither. */
export function buy(price: number, deliver: () => void, say: string): Outcome {
  if (!wallet.spend(price)) return refuse(`You are £${(price - wallet.balance).toLocaleString('en-GB')} short.`);
  deliver();
  return { say };
}

export function shopPage(shop: Shop, customer: Customer, fitting: Fitting | undefined, rob: () => Outcome): Screen {
  return (): Page => {
    const choices = stock(shop, customer, fitting);
    if (armoury.carried().some(({ weapon }) => weapon !== 'fists')) choices.push({ group: 'Or', label: 'Rob the till', note: 'They will call the police', choose: rob });
    return { title: shop.name, under: shop.where, choices };
  };
}

function stock({ sells }: Shop, customer: Customer, fitting: Fitting | undefined): Choice[] {
  if (sells === 'weapons') return [...ARMS.map(arm), vest(customer)];
  if (sells === 'clothes') return CLOTHES.filter(({ price }) => price > 0).map((clothing) => clothes(clothing, fitting));
  return FOOD[sells].map((food) => meal(food, customer));
}

function meal({ name, note, price, heals }: Food, { entity, body }: Customer): Choice {
  return {
    label: name,
    note,
    price,
    choose: () => {
      const { health: now = 0, maxHealth: most = 0 } = body() ?? {};
      if (now >= most) return refuse('You could not eat another thing.');
      return buy(price, () => {
        health.heal(entity, heals);
      }, now + heals >= most ? `${name}. You are as fit as ever.` : `${name}. That is better.`);
    },
  };
}

function vest({ entity, body }: Customer): Choice {
  const isWorn = (): boolean => (body()?.armour ?? 0) >= VEST.armour;
  return {
    group: 'Protection',
    label: VEST.name,
    note: 'Takes most of a hit until it is worn out',
    price: VEST.price,
    ...(isWorn() ? { mark: 'Worn' } : {}),
    choose: () =>
      isWorn()
        ? refuse('Yours is as good as new.')
        : buy(VEST.price, () => {
            health.protect(entity, VEST.armour);
          }, 'It fits under a jacket.'),
  };
}

function arm({ weapon, price, box }: Arm): Choice {
  const { name, gun, thrown, kind } = weaponOf(weapon);
  const group = kind === 'gun' ? 'Guns' : 'Hand to hand';
  const own = armoury.carried().find((carried) => carried.weapon === weapon);
  const most = gun?.carried ?? thrown?.carried ?? 0;
  if (!box) {
    const count = own?.spare ?? 0;
    return {
      group,
      label: name,
      price,
      ...(thrown ? { note: count > 0 ? `You have ${String(count)}` : 'One rag, one bottle' } : own ? { mark: 'Yours' } : {}),
      choose: () => {
        if (own && count >= most) return refuse(thrown ? 'You cannot carry any more.' : 'You have one already.');
        return buy(price, () => {
          armoury.give(weapon, 1);
        }, `${name}. No receipt.`);
      },
    };
  }
  if (!own) {
    return {
      group,
      label: name,
      note: `With ${String(box.rounds)} rounds`,
      price,
      choose: () =>
        buy(price, () => {
          armoury.give(weapon, box.rounds);
        }, `${name}. You were never here.`),
    };
  }
  // The last box may not fit in their pockets, and they pay for what does.
  const spare = own.spare ?? 0;
  const rounds = Math.min(box.rounds, Math.max(0, most - spare));
  const cost = Math.ceil((box.price * rounds) / box.rounds);
  return {
    group,
    label: `${name}: ${String(rounds || box.rounds)} rounds`,
    note: `You have ${String((own.loaded ?? 0) + spare)}`,
    ...(rounds > 0 ? { price: cost } : { mark: 'Full' }),
    choose: () =>
      rounds === 0
        ? refuse('You cannot carry any more.')
        : buy(cost, () => {
            armoury.give(weapon, rounds);
          }, `${String(rounds)} rounds.`),
  };
}

/** Bought once, they hang in the wardrobe of every safehouse. */
export function clothes(clothing: Clothing, fitting: Fitting | undefined): Choice {
  const { id, name, price, group, colours } = clothing;
  const [isOwned, isWorn] = [closet.has(id), fitting?.isWorn(clothing) ?? false];
  const wear = (): void => {
    closet.add(id);
    fitting?.keep(clothing);
  };
  return {
    group,
    label: name,
    swatch: colours[0],
    ...(isWorn ? { mark: 'Worn' } : isOwned ? { mark: 'Yours' } : { price }),
    look: () => {
      fitting?.tryOn(clothing);
    },
    choose: () => {
      if (isWorn) {
        if (group !== 'Hats') return refuse('You have it on.');
        fitting?.takeOff(clothing);
        return { say: 'Off it goes.' };
      }
      if (!isOwned) return buy(price, wear, 'It suits you.');
      wear();
      return { say: 'Good choice.' };
    },
  };
}
