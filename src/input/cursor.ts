/**
 * Emberwick's own mouse pointer. Free, it is the system cursor wearing our art. Locked, the browser hides
 * that cursor altogether, so we draw it ourselves and pass its clicks on to whatever lies beneath.
 */

// A short sword, point to the upper left. k outline, w and s blade, g gold, l leather.
const ART = [
  'kkk.............',
  'kwwk............',
  'kwwsk...........',
  '.kwwsk..........',
  '..kwwsk.........',
  '...kwwsk...kk...',
  '....kwwsk.kggk..',
  '.....kwwskggk...',
  '......kwwggk....',
  '.......kggk.....',
  '......kggklk....',
  '.....kggk.klk...',
  '......kk...klk..',
  '............kggk',
  '............kggk',
  '.............kk.',
];
/** Where on the picture the point is, in pixels. */
const TIP = 1;

const image = (ink: Record<string, string>) => {
  const dots = ART.flatMap((row, y) => [...row].map((c, x) => (ink[c] ? `<rect x='${x}' y='${y}' width='1' height='1' fill='${ink[c]}'/>` : ''))).join('');
  return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 16 16' shape-rendering='crispEdges'>${dots}</svg>`)}")`;
};
const PLAIN = image({ k: '#1b1b2f', w: '#f4f1e8', s: '#9aa3b5', g: '#f6bf26', l: '#8a5a36' });
/** Over something that can be pressed, the blade turns gold. */
const OVER = image({ k: '#1b1b2f', w: '#ffe9a0', s: '#f6bf26', g: '#c8641e', l: '#8a5a36' });

const PRESSABLE = 'button:not(:disabled), label, input, [data-item], .corner canvas, .card.map canvas';

export class Cursor {
  x = innerWidth / 2; y = innerHeight / 2;
  private el = document.createElement('div');

  constructor() {
    const root = document.documentElement.style;
    root.setProperty('--cursor', `${PLAIN} ${TIP} ${TIP}`);
    root.setProperty('--cursor-over', `${OVER} ${TIP} ${TIP}`);
    this.el.id = 'cursor'; this.el.hidden = true;
    document.body.append(this.el);
    this.draw();
  }

  place(x: number, y: number) { this.x = Math.max(0, Math.min(innerWidth - 1, x)); this.y = Math.max(0, Math.min(innerHeight - 1, y)); this.draw(); }
  move(dx: number, dy: number) { this.place(this.x + dx, this.y + dy); }
  show(on: boolean) { this.el.hidden = !on; if (on) this.place(this.x, this.y); }
  /** What the drawn pointer is over. It never counts itself. */
  under() { return document.elementFromPoint(this.x, this.y) as HTMLElement | null; }

  private draw() {
    this.el.style.transform = `translate(${this.x - TIP}px, ${this.y - TIP}px)`;
    if (!this.el.hidden) this.el.style.backgroundImage = this.under()?.closest(PRESSABLE) ? OVER : PLAIN;
  }
}
