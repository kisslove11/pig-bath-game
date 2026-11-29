export type WashTool = 'soap' | 'sponge' | 'rinse';

const STATUS: Record<string, string> = {
  intro: '先涂肥皂，再搓掉泥巴，最后冲水！',
  soap: '点在小猪身上涂肥皂…',
  sponge: '按住小猪来回搓泥巴！',
  rinse: '泡沫太多啦，用水冲一冲！',
  nearly: '就差一点点，加油！',
  win: '洗香香啦！',
  fail: '小猪等不及跳走了…',
};

export class Hud {
  private readonly dirtBar = this.getElement('#dirt-bar-fill');
  private readonly dirtLabel = this.getElement('#dirt-label');
  private readonly patienceBar = this.getElement('#patience-bar-fill');
  private readonly timerValue = this.getElement('#timer-value');
  private readonly statusLine = this.getElement('#status-line');
  private readonly toolButtons = Array.from(
    document.querySelectorAll<HTMLButtonElement>('[data-tool]'),
  );
  private readonly stars = Array.from(document.querySelectorAll('#stars .star'));
  private readonly resultTime = this.getElement('#result-time');
  private readonly resultStars = document.getElementById('result-stars');
  private readonly overlay = document.getElementById('overlay') as HTMLElement | null;
  private readonly overlayTitle = document.getElementById('overlay-title');
  private readonly overlaySubtitle = document.getElementById('overlay-subtitle');
  private readonly overlayAction = document.getElementById('overlay-action') as HTMLButtonElement | null;

  private currentTool: WashTool = 'soap';
  private readonly listeners = new Map<string, Set<(tool: WashTool) => void>>();

  constructor() {
    for (const button of this.toolButtons) {
      button.addEventListener('click', () => {
        const tool = button.dataset.tool as WashTool;
        this.selectTool(tool);
        this.emit('tool', tool);
      });
    }
    this.overlayAction?.addEventListener('click', () => {
      this.emit('action', this.currentTool);
    });
  }

  on(event: 'tool' | 'action', handler: (tool: WashTool) => void): void {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event)!.add(handler);
  }

  selectTool(tool: WashTool): void {
    this.currentTool = tool;
    for (const button of this.toolButtons) {
      const active = button.dataset.tool === tool;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    }
    if (this.overlay?.classList.contains('hidden')) {
      this.setStatus(STATUS[tool === 'soap' ? 'soap' : tool === 'sponge' ? 'sponge' : 'rinse']);
    }
  }

  update(dirt: number, patience: number, elapsed: number): void {
    const clean = Math.round((1 - dirt) * 100);
    this.dirtBar.style.width = `${clean}%`;
    this.dirtLabel.textContent = `${clean}%`;
    this.patienceBar.style.width = `${Math.max(0, patience * 100)}%`;
    this.patienceBar.classList.toggle('low', patience < 0.3);
    const minutes = Math.floor(elapsed / 60)
      .toString()
      .padStart(2, '0');
    const seconds = Math.floor(elapsed % 60)
      .toString()
      .padStart(2, '0');
    this.timerValue.textContent = `${minutes}:${seconds}`;

    if (dirt < 0.35 && dirt > 0.02) this.setStatus(STATUS.nearly);
  }

  setStatus(text: string): void {
    if (this.statusLine.textContent !== text) {
      this.statusLine.textContent = text;
      this.statusLine.animate(
        [
          { transform: 'translateY(0)', borderLeftColor: '#ff7d9a' },
          { transform: 'translateY(-3px)', borderLeftColor: '#7fc4b8' },
          { transform: 'translateY(0)', borderLeftColor: '#ff7d9a' },
        ],
        { duration: 240, easing: 'ease-out' },
      );
    }
  }

  flashStatus(): void {
    this.statusLine.animate(
      [{ transform: 'scale(1)' }, { transform: 'scale(1.05)' }, { transform: 'scale(1)' }],
      { duration: 180, easing: 'ease-out' },
    );
  }

  showIntro(): void {
    this.showOverlay('给小猪洗澡', '小猪滚了一身泥，帮它洗香香吧！', '开始洗澡', 0);
    this.setStatus(STATUS.intro);
  }

  showWin(elapsed: number, starCount: number): void {
    const mins = Math.floor(elapsed / 60)
      .toString()
      .padStart(2, '0');
    const secs = Math.floor(elapsed % 60)
      .toString()
      .padStart(2, '0');
    this.showOverlay('洗香香啦！', `用时 ${mins}:${secs}`, '再洗一只', starCount);
    this.setStatus(STATUS.win);
  }

  showFail(): void {
    this.showOverlay('小猪跑掉了', '它等得太久，跳出去玩了…', '再试一次', 0);
    this.setStatus(STATUS.fail);
  }

  hideOverlay(): void {
    this.overlay?.classList.add('hidden');
    const starHost = document.getElementById('stars');
    if (starHost) starHost.style.display = 'none';
  }

  private showOverlay(title: string, subtitle: string, action: string, starCount: number): void {
    if (this.overlayTitle) this.overlayTitle.textContent = title;
    if (this.overlaySubtitle) this.overlaySubtitle.textContent = subtitle;
    if (this.overlayAction) this.overlayAction.textContent = action;
    this.overlay?.classList.remove('hidden');
    const starHost = document.getElementById('stars');
    if (starHost) starHost.style.display = starCount > 0 ? 'flex' : 'none';
    this.stars.forEach((star, i) => {
      star.classList.toggle('lit', i < starCount);
    });
    if (this.resultStars) {
      this.resultStars.textContent = starCount > 0 ? '★'.repeat(starCount) + '☆'.repeat(3 - starCount) : '';
    }
    if (this.resultTime) this.resultTime.textContent = '';
  }

  private emit(event: 'tool' | 'action', tool: WashTool): void {
    for (const handler of this.listeners.get(event) ?? []) handler(tool);
  }

  private getElement(selector: string): HTMLElement {
    const element = document.querySelector<HTMLElement>(selector);
    if (!element) throw new Error(`Missing HUD element: ${selector}`);
    return element;
  }
}
