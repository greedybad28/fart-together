export interface TouchControlElements {
  root: HTMLElement;
  joystickZone: HTMLElement;
  joystickBase: HTMLElement;
  joystickKnob: HTMLElement;
  fartButton: HTMLElement;
  fartFill: HTMLElement;
}

const DEADZONE = 0.12;

export class MultiTouchController {
  private readonly el: TouchControlElements;
  private joystickPointerId: number | null = null;
  private joystickCenterX = 0;
  private joystickCenterY = 0;
  private joystickRadius = 48;

  private readonly fartPointers = new Set<number>();

  private stickX = 0;
  private stickY = 0;
  private visible = false;

  constructor(el: TouchControlElements) {
    this.el = el;
    this.detectInitialVisibility();
    this.bindEvents();
  }

  private detectInitialVisibility(): void {
    const isCoarse =
      window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
    this.setVisible(isCoarse);
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    this.el.root.hidden = !visible;
    if (!visible) {
      this.reset();
    }
  }

  isVisible(): boolean {
    return this.visible;
  }

  reset(): void {
    this.joystickPointerId = null;
    this.stickX = 0;
    this.stickY = 0;
    this.fartPointers.clear();
    this.el.joystickKnob.style.transform = 'translate3d(0px, 0px, 0)';
    this.el.joystickBase.classList.remove('active');
    this.el.fartButton.classList.remove('active');
  }

  updateGasRatio(ratio: number, playerColor?: string): void {
    const clamped = Math.max(0, Math.min(1, ratio));
    this.el.fartFill.style.transform = `scaleY(${clamped.toFixed(3)})`;
    if (playerColor) {
      this.el.joystickBase.style.borderColor =
        this.joystickPointerId !== null ? playerColor : 'rgba(148, 163, 184, 0.45)';
    }
  }

  getInput(): { screenX: number; screenY: number; fart: boolean } {
    const mag = Math.hypot(this.stickX, this.stickY);
    if (mag < DEADZONE) {
      return { screenX: 0, screenY: 0, fart: this.fartPointers.size > 0 };
    }
    const scaled = (mag - DEADZONE) / (1 - DEADZONE);
    return {
      screenX: (this.stickX / mag) * scaled,
      screenY: (this.stickY / mag) * scaled,
      fart: this.fartPointers.size > 0
    };
  }

  private bindEvents(): void {
    window.addEventListener(
      'pointerdown',
      (e) => {
        if (e.pointerType === 'touch' && !this.visible) {
          this.setVisible(true);
        }
      },
      { passive: true }
    );

    const preventGesture = (e: Event) => e.preventDefault();
    document.addEventListener('gesturestart', preventGesture, { passive: false });
    document.addEventListener('gesturechange', preventGesture, { passive: false });
    document.addEventListener('gestureend', preventGesture, { passive: false });

    this.el.root.addEventListener('contextmenu', (e) => e.preventDefault());

    this.el.joystickZone.addEventListener('pointerdown', (e) => {
      if (!this.visible) return;
      e.preventDefault();
      if (this.joystickPointerId !== null) return;

      this.joystickPointerId = e.pointerId;
      try {
        this.el.joystickZone.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if unavailable
      }

      const rect = this.el.joystickBase.getBoundingClientRect();
      this.joystickCenterX = rect.left + rect.width * 0.5;
      this.joystickCenterY = rect.top + rect.height * 0.5;
      this.joystickRadius = Math.max(36, rect.width * 0.44);
      this.el.joystickBase.classList.add('active');
      this.updateStick(e.clientX, e.clientY);
    });

    this.el.joystickZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.joystickPointerId) return;
      e.preventDefault();
      this.updateStick(e.clientX, e.clientY);
    });

    const releaseStick = (e: PointerEvent) => {
      if (e.pointerId !== this.joystickPointerId) return;
      e.preventDefault();
      this.joystickPointerId = null;
      this.stickX = 0;
      this.stickY = 0;
      this.el.joystickKnob.style.transform = 'translate3d(0px, 0px, 0)';
      this.el.joystickBase.classList.remove('active');
    };

    this.el.joystickZone.addEventListener('pointerup', releaseStick);
    this.el.joystickZone.addEventListener('pointercancel', releaseStick);
    this.el.joystickZone.addEventListener('lostpointercapture', releaseStick);

    // Hold-to-fart button
    this.el.fartButton.addEventListener('pointerdown', (e) => {
      if (!this.visible) return;
      e.preventDefault();
      this.fartPointers.add(e.pointerId);
      this.el.fartButton.classList.add('active');
      try {
        this.el.fartButton.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if unavailable
      }
    });

    const releaseFart = (e: PointerEvent) => {
      if (!this.fartPointers.has(e.pointerId)) return;
      e.preventDefault();
      this.fartPointers.delete(e.pointerId);
      if (this.fartPointers.size === 0) {
        this.el.fartButton.classList.remove('active');
      }
    };

    this.el.fartButton.addEventListener('pointerup', releaseFart);
    this.el.fartButton.addEventListener('pointercancel', releaseFart);
    this.el.fartButton.addEventListener('lostpointercapture', releaseFart);
  }

  private updateStick(clientX: number, clientY: number): void {
    const dx = clientX - this.joystickCenterX;
    const dy = clientY - this.joystickCenterY;
    const dist = Math.hypot(dx, dy);
    const maxR = this.joystickRadius;
    const clampedDist = Math.min(dist, maxR);
    const angle = dist > 0 ? Math.atan2(dy, dx) : 0;

    const knobX = Math.cos(angle) * clampedDist;
    const knobY = Math.sin(angle) * clampedDist;

    this.stickX = maxR > 0 ? knobX / maxR : 0;
    this.stickY = maxR > 0 ? knobY / maxR : 0;
    this.el.joystickKnob.style.transform = `translate3d(${knobX.toFixed(1)}px, ${knobY.toFixed(1)}px, 0)`;
  }
}
