import { describe, it, expect } from 'vitest';
import { brandHashtag, buildChannelLink, channelLength } from '../channels';
import { finalizePostText, parseJsonArray, postMessages } from '../prompts';

describe('kanały i prompty', () => {
  it('link z UTM zależnym od kanału, z zachowaniem istniejącego query', () => {
    expect(buildChannelLink('https://targowo.pl', '/sprzedawaj?dla=ogrodek', 'facebook_group', 'lato-2027')).toBe(
      'https://targowo.pl/sprzedawaj?dla=ogrodek&utm_source=facebook-group&utm_medium=social&utm_campaign=lato-2027',
    );
    expect(buildChannelLink('http://localhost:5175', '/kupuj', 'x', null)).toBe(
      'http://localhost:5175/kupuj?utm_source=x&utm_medium=social',
    );
  });

  it('ścieżka „//obca.pl” nie zbuduje linku do obcej domeny', () => {
    expect(() => buildChannelLink('https://targowo.pl', '//evil.example/x', 'x', null)).toThrow();
  });

  it('długość na X liczy link jako 23 znaki', () => {
    expect(channelLength('x', 'abc https://example.com/bardzo/dlugi/adres')).toBe(4 + 23);
    expect(channelLength('instagram', 'zażółć')).toBe(6);
  });

  it('hashtag marki bez polskich znaków i spacji', () => {
    expect(brandHashtag('Targowo')).toBe('#targowo');
    expect(brandHashtag('Prosto z Pola')).toBe('#prostozpola');
    expect(brandHashtag('Zielona Miedza')).toBe('#zielonamiedza');
    expect(brandHashtag('Łąka Żółta')).toBe('#lakazolta');
  });

  it('prompt Instagrama nie każe wstawiać linku; Facebooka — tak', () => {
    const ig = postMessages({ brand: 'X', channel: 'instagram', title: 't', brief: 'b', hasLink: true });
    const fb = postMessages({ brand: 'X', channel: 'facebook_page', title: 't', brief: 'b', hasLink: true });
    expect(ig[1].content).toContain('Nie wstawiaj żadnego adresu');
    expect(ig[1].content).toContain('link w profilu');
    expect(ig[1].content).not.toContain('link w bio');
    expect(fb[1].content).toContain('{{link}}');
    expect(ig[0].content).toContain('eko, bio');
  });

  it('parseJsonArray wyciąga tablicę z odpowiedzi z wstępem i blokiem ```json', () => {
    expect(parseJsonArray('Oto propozycje:\n```json\n["a", "b"]\n```')).toEqual(['a', 'b']);
    expect(parseJsonArray('brak')).toBeNull();
    expect(parseJsonArray('[nie json')).toBeNull();
  });

  it('finalizePostText podmienia {{link}} i zdejmuje cudzysłowy', () => {
    expect(finalizePostText('„Zajrzyj: {{link}}”', 'https://a.pl/x')).toBe('Zajrzyj: https://a.pl/x');
    expect(finalizePostText('Tekst {{link}}', null)).toBe('Tekst');
  });
});
