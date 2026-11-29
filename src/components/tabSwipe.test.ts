// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { swipeTarget } from './tabSwipe';
import { handleBack, pushBack } from '@/lib/backStack';

describe('tab swipe', () => {
  it('camera: finger right → chat, finger left → stories; ends stop; slow / vertical / short drags ignored', () => {
    expect(swipeTarget('/', 120, 5, 200)).toBe('/chat');
    expect(swipeTarget('/', -120, 5, 200)).toBe('/stories');
    expect(swipeTarget('/chat', 120, 0, 200)).toBe('/map');
    expect(swipeTarget('/stories', -120, 0, 200)).toBe('/spotlight');
    expect(swipeTarget('/map', 120, 0, 200)).toBeNull();
    expect(swipeTarget('/spotlight', -120, 0, 200)).toBeNull();
    expect(swipeTarget('/', 40, 0, 200)).toBeNull();
    expect(swipeTarget('/', 120, 100, 200)).toBeNull();
    expect(swipeTarget('/', 120, 0, 1200)).toBeNull();
    expect(swipeTarget('/chat/abc', 120, 0, 200)).toBeNull();
  });
});

describe('back stack', () => {
  it('the newest open overlay handles back first; nothing open → not handled', () => {
    const calls: string[] = [];
    const offA = pushBack(() => calls.push('a'));
    pushBack(() => calls.push('b'));
    expect(handleBack()).toBe(true);
    expect(handleBack()).toBe(true);
    expect(calls).toEqual(['b', 'a']);
    expect(handleBack()).toBe(false);
    offA();
    const off = pushBack(() => calls.push('c'));
    off();
    expect(handleBack()).toBe(false);
  });
});
