import type { Vec3 } from './contracts.ts';

type TeleportHandler = (position: Readonly<Vec3>) => void;

const handlers = new Set<TeleportHandler>();

/** For the systems that own the player's body. Returns a function that unsubscribes. */
export function onTeleport(handler: TeleportHandler): () => void {
  handlers.add(handler);
  return () => {
    handlers.delete(handler);
  };
}

/** Moves the player at once. Returns false if there is no player to move yet. */
export function teleportPlayer(position: Readonly<Vec3>): boolean {
  for (const handler of handlers) handler(position);
  return handlers.size > 0;
}
