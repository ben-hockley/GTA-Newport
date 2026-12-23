import { readGamepads } from './gamepad.ts';
import type { Input } from './input.ts';

export interface DeviceHandlers {
  /** The canvas was clicked while the mouse was free. */
  clicked(): void;
  /** The mouse became free: the player pressed Esc or left the window. */
  lockLost(): void;
}

function isTyping(event: KeyboardEvent): boolean {
  return event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement;
}

/** Listens to the keyboard, mouse and gamepads. */
export class InputDevices {
  readonly #input: Input;
  readonly #canvas: HTMLCanvasElement;
  readonly #listeners = new AbortController();
  #padSeen = false;

  constructor(input: Input, canvas: HTMLCanvasElement, handlers: DeviceHandlers) {
    this.#input = input;
    this.#canvas = canvas;
    const options = { signal: this.#listeners.signal };

    window.addEventListener(
      'keydown',
      (event) => {
        // Leave browser shortcuts such as Ctrl+R alone.
        if (isTyping(event) || event.ctrlKey || event.metaKey || event.altKey) return;
        if (!input.isBound(event.code)) return;
        event.preventDefault();
        if (!event.repeat) input.set(event.code, 1);
      },
      options,
    );
    window.addEventListener(
      'keyup',
      (event) => {
        if (input.isBound(event.code)) input.set(event.code, 0);
      },
      options,
    );

    canvas.addEventListener(
      'mousedown',
      (event) => {
        // Stops the middle button from scrolling and the back button from leaving the page.
        event.preventDefault();
        if (this.locked) {
          input.set(`Mouse${String(event.button)}`, 1);
          return;
        }
        // This click only takes hold of the mouse, so it must not fire a weapon. Without the
        // default, a text field would keep the keyboard.
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        handlers.clicked();
      },
      options,
    );
    window.addEventListener(
      'mouseup',
      (event) => {
        if (this.locked) event.preventDefault();
        input.set(`Mouse${String(event.button)}`, 0);
      },
      options,
    );
    window.addEventListener(
      'mousemove',
      (event) => {
        if (this.locked) input.look(event.movementX, event.movementY);
      },
      options,
    );
    canvas.addEventListener(
      'contextmenu',
      (event) => {
        event.preventDefault();
      },
      options,
    );

    document.addEventListener(
      'pointerlockchange',
      () => {
        if (!this.locked) handlers.lockLost();
      },
      options,
    );
    window.addEventListener(
      'blur',
      () => {
        input.releaseAll();
      },
      options,
    );
    // Asking the browser for gamepads creates garbage, so wait until there is one.
    window.addEventListener(
      'gamepadconnected',
      () => {
        this.#padSeen = true;
      },
      options,
    );
  }

  get locked(): boolean {
    return document.pointerLockElement === this.#canvas;
  }

  /** Hides the mouse pointer and lets the mouse turn the camera. */
  lock(): void {
    if (this.locked) return;
    // Refused without a recent click, or just after Esc. The next click on the canvas tries again.
    this.#canvas.requestPointerLock().catch(() => undefined);
  }

  unlock(): void {
    if (this.locked) document.exitPointerLock();
  }

  /** Gamepads send no events for buttons, so call this every frame. */
  poll(): void {
    if (this.#padSeen) readGamepads(navigator.getGamepads(), this.#input);
  }

  dispose(): void {
    this.#listeners.abort();
    this.unlock();
    this.#input.releaseAll();
  }
}
