/** A list of choices over the picture. The arrow keys, a d-pad, a stick and the mouse all work it. */
import type { Input } from './input.ts';

export interface Choice { label: string; does: () => void }

export class Menu {
  private readonly box = document.getElementById('menu')!;
  private readonly title = document.getElementById('menu-title')!;
  private readonly words = document.getElementById('menu-words')!;
  private readonly list = document.getElementById('menu-list')!;
  private choices: readonly Choice[] = [];
  private at = 0;

  get open(): boolean { return !this.box.hidden; }

  show(title: string, words: string, choices: readonly Choice[]): void {
    this.title.textContent = title;
    this.words.textContent = words;
    this.choices = choices;
    this.at = 0;
    this.list.replaceChildren(...choices.map(({ label, does }, i) => {
      const button = document.createElement('button');
      button.textContent = label;
      button.tabIndex = -1;
      button.addEventListener('mouseenter', () => this.go(i));
      button.addEventListener('click', does);
      return button;
    }));
    this.box.hidden = false;
    this.go(0);
  }
  hide(): void { this.box.hidden = true; }

  step(input: Input): void {
    if (!this.open) return;
    const { length } = this.choices;
    if (input.take('up')) this.go((this.at + length - 1) % length);
    if (input.take('down')) this.go((this.at + 1) % length);
    if (input.take('accept')) this.choices[this.at]?.does();
  }

  private go(to: number): void {
    this.at = to;
    [...this.list.children].forEach((button, i) => button.classList.toggle('chosen', i === to));
  }
}
