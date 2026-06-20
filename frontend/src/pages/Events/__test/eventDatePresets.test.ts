import { describe, expect, it } from 'vitest';
import dayjs from 'dayjs';
import { presetRange, matchPreset } from '../eventDatePresets';

const today = dayjs('2026-06-20'); // sobota

describe('presetRange', () => {
  it('today → od=do=dziś', () => {
    expect(presetRange('today', today)).toEqual({ from: '2026-06-20', to: '2026-06-20' });
  });

  it('next7 → dziś .. dziś+6', () => {
    expect(presetRange('next7', today)).toEqual({ from: '2026-06-20', to: '2026-06-26' });
  });
});

describe('matchPreset', () => {
  it('trafia preset gdy zakres dokładnie pasuje', () => {
    expect(matchPreset('2026-06-20', '2026-06-20', today)).toBe('today');
    expect(matchPreset('2026-06-20', '2026-06-26', today)).toBe('next7');
  });

  it('null gdy zakres nie pasuje do żadnego presetu', () => {
    expect(matchPreset('2026-06-20', '2026-06-25', today)).toBeNull();
    expect(matchPreset('', '', today)).toBeNull();
  });
});
