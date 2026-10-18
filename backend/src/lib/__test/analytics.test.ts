import { describe, it, expect } from 'vitest';
import {
  createRateLimiter,
  deviceFromUserAgent,
  isBot,
  ownHostsFrom,
  prefersNoTracking,
  referrerHost,
  visitorHash,
} from '../analytics';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148';
const ANDROID_TAB = 'Mozilla/5.0 (Linux; Android 13; SM-X200) AppleWebKit/537.36 Chrome/120 Safari/537.36';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 Chrome/120 Safari/537.36';

describe('analytics helpers', () => {
  it('rozpoznaje boty, podglądy linków i pusty UA', () => {
    expect(isBot('Googlebot/2.1')).toBe(true);
    expect(isBot('facebookexternalhit/1.1')).toBe(true);
    expect(isBot('')).toBe(true);
    expect(isBot(MAC)).toBe(false);
  });

  it('klasyfikuje urządzenie', () => {
    expect(deviceFromUserAgent(IPHONE)).toBe('mobile');
    expect(deviceFromUserAgent(ANDROID_TAB)).toBe('tablet');
    expect(deviceFromUserAgent(MAC)).toBe('desktop');
  });

  it('z odsyłacza zostawia sam host i pomija własną domenę', () => {
    const own = ownHostsFrom(['http://localhost:5175', 'https://www.zielonamiedza.pl']);
    expect(referrerHost('https://m.facebook.com/groups/123?fbclid=x', own)).toBe('m.facebook.com');
    expect(referrerHost('https://www.google.com/search?q=samozbiory', own)).toBe('google.com');
    expect(referrerHost('https://zielonamiedza.pl/kupuj', own)).toBeNull();
    expect(referrerHost('http://localhost:5175/', own)).toBeNull();
    expect(referrerHost('javascript:alert(1)', own)).toBeNull();
    expect(referrerHost('nie-url', own)).toBeNull();
    expect(referrerHost(undefined, own)).toBeNull();
  });

  it('skrót odwiedzającego: stały w obrębie soli, inny po zmianie soli, 16 znaków', () => {
    const a = visitorHash('salt-1', '1.2.3.4', MAC);
    expect(a).toMatch(/^[0-9a-f]{16}$/);
    expect(visitorHash('salt-1', '1.2.3.4', MAC)).toBe(a);
    expect(visitorHash('salt-2', '1.2.3.4', MAC)).not.toBe(a);
    expect(visitorHash('salt-1', '1.2.3.5', MAC)).not.toBe(a);
  });

  it('respektuje Do Not Track i Global Privacy Control', () => {
    expect(prefersNoTracking({ dnt: '1' })).toBe(true);
    expect(prefersNoTracking({ secGpc: '1' })).toBe(true);
    expect(prefersNoTracking({})).toBe(false);
  });

  it('limiter wpuszcza N zdarzeń na okno i resetuje po czasie', () => {
    const allow = createRateLimiter(2, 1000);
    expect(allow('ip', 0)).toBe(true);
    expect(allow('ip', 10)).toBe(true);
    expect(allow('ip', 20)).toBe(false);
    expect(allow('inne-ip', 20)).toBe(true);
    expect(allow('ip', 1001)).toBe(true);
  });
});
