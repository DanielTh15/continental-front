import { TestBed } from '@angular/core/testing';
import { MAX_TOASTS, ToastService } from './toast';

describe('avisos', () => {
  it('muestra como mucho 3: el más viejo sale primero', () => {
    const toasts = TestBed.inject(ToastService);
    for (let i = 1; i <= 5; i++) toasts.show(`aviso ${i}`);
    expect(toasts.toasts().map((t) => t.text)).toEqual(['aviso 3', 'aviso 4', 'aviso 5']);
    expect(MAX_TOASTS).toBe(3);
  });

  it('se va solo después del tiempo', () => {
    vi.useFakeTimers();
    try {
      const toasts = TestBed.inject(ToastService);
      toasts.show('listo', 'ok', 1000);
      expect(toasts.toasts()).toHaveLength(1);
      vi.advanceTimersByTime(1000);
      expect(toasts.toasts()).toHaveLength(0);
    } finally {
      vi.useRealTimers();
    }
  });
});
