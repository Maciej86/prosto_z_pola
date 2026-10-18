import { describe, it, expect } from 'vitest';
import { checkCompliance, hasBlockingIssues } from '../compliance';

const codes = (channel: Parameters<typeof checkCompliance>[0], text: string) =>
  checkCompliance(channel, text, 'Prosto z Pola').map((i) => `${i.code}:${i.severity}`);

describe('checkCompliance', () => {
  it('blokuje eko/bio i alkohol, ale nie „bioróżnorodność” ani „ekonomię”', () => {
    expect(codes('facebook_page', 'Nasze eko jabłka')).toContain('eco:block');
    expect(codes('facebook_page', 'Miód BIO z pasieki')).toContain('eco:block');
    expect(codes('facebook_page', 'Produkty ekologiczne prosto z pola')).toContain('eco:block');
    expect(codes('facebook_page', 'Domowa nalewka z wiśni')).toContain('alcohol:block');
    expect(codes('facebook_page', 'Miedze wspierają bioróżnorodność i ekonomię wsi')).toEqual([]);
  });

  it('„wino/wina” tylko ostrzega (bywa „winą”)', () => {
    expect(codes('facebook_page', 'To nie Twoja wina, że skup płaci mało')).toEqual(['alcoholMaybe:warn']);
  });

  it('blokuje „najtaniej”, ostrzega o liczbach, wykrzyknikach i korpomowie', () => {
    expect(codes('facebook_page', 'Najtaniej w okolicy')).toContain('cheapest:block');
    expect(codes('facebook_page', 'Aż 38% taniej!')).toEqual(expect.arrayContaining(['numbers:warn', 'exclamation:warn']));
    expect(codes('linkedin', 'Nasza platforma to rewolucja')).toContain('jargon:warn');
  });

  it('X: limit 280 znaków (link liczony jako 23)', () => {
    const longText = 'a'.repeat(270) + ' https://zielonamiedza.pl/kupuj?utm_source=x&utm_medium=social';
    expect(codes('x', longText)).toContain('length:block');
    expect(codes('x', 'a'.repeat(250) + ' https://bardzo-dlugi-adres.pl/' + 'x'.repeat(80))).not.toContain('length:block');
  });

  it('post w grupie bez ujawnienia marki → ostrzeżenie; ROD + „sprzedam” → ostrzeżenie', () => {
    expect(codes('facebook_group', 'Mam dużo papierówek, chętnie oddam')).toContain('disclosure:warn');
    expect(codes('facebook_group', 'Robię Prosto z Pola. Na ROD sprzedam maliny')).toEqual(['rodSale:warn']);
  });

  it('pusty tekst blokuje akceptację', () => {
    expect(hasBlockingIssues(checkCompliance('instagram', '  ', 'X'))).toBe(true);
    expect(hasBlockingIssues(checkCompliance('instagram', 'Truskawki dojrzały.', 'X'))).toBe(false);
  });
});
