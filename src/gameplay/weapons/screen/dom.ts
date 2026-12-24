/** Adds a new element to `parent`. */
export function add<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, name: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const created = document.createElement(name);
  if (className) created.className = className;
  if (text) created.textContent = text;
  parent.append(created);
  return created;
}
