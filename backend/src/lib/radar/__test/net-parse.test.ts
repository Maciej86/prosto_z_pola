import { describe, it, expect } from 'vitest';
import { assertPublicUrl, isPrivateIp, robotsAllows } from '../net';
import { feedToText, htmlToText, parseFeed } from '../parse';
import { toRadarItems } from '../run';

describe('radar: sieć', () => {
  it('rozpoznaje adresy prywatne i lokalne', () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.10', '169.254.1.1', '0.0.0.0', '::1', 'fd00::1', '::ffff:127.0.0.1']) {
      expect(isPrivateIp(ip), ip).toBe(true);
    }
    for (const ip of ['8.8.8.8', '185.12.1.1', '2a00:1450::1']) expect(isPrivateIp(ip), ip).toBe(false);
  });

  it('odrzuca adresy wewnętrzne i inne protokoły (SSRF)', async () => {
    await expect(assertPublicUrl('http://127.0.0.1:3306/')).rejects.toThrow('wewnętrzny');
    await expect(assertPublicUrl('http://[::1]/')).rejects.toThrow('wewnętrzny');
    await expect(assertPublicUrl('file:///etc/passwd')).rejects.toThrow('http');
  });

  it('robots.txt: Disallow dla *, dłuższy Allow wygrywa, inne boty nie liczą się', () => {
    const robots = 'User-agent: Googlebot\nDisallow: /\n\nUser-agent: *\nDisallow: /admin\nDisallow: /kalendarz\nAllow: /kalendarz/imprezy\n';
    expect(robotsAllows(robots, '/')).toBe(true);
    expect(robotsAllows(robots, '/admin/x')).toBe(false);
    expect(robotsAllows(robots, '/kalendarz')).toBe(false);
    expect(robotsAllows(robots, '/kalendarz/imprezy/2027')).toBe(true);
    expect(robotsAllows('User-agent: *\nDisallow:\n', '/cokolwiek')).toBe(true);
  });
});

describe('radar: parsowanie', () => {
  it('RSS 2.0 z CDATA i encjami', () => {
    const xml = `<rss><channel><item><title><![CDATA[Jarmark &amp; kiermasz]]></title><link>https://pnt.info.pl/a</link>
      <pubDate>Mon, 03 May 2027 10:00:00 GMT</pubDate><description>&lt;p&gt;Opis&lt;/p&gt;</description></item></channel></rss>`;
    expect(parseFeed(xml)).toEqual([
      { title: 'Jarmark & kiermasz', url: 'https://pnt.info.pl/a', date: 'Mon, 03 May 2027 10:00:00 GMT', summary: 'Opis' },
    ]);
  });

  it('Atom z <link href>', () => {
    const xml = `<feed><entry><title>Dożynki</title><link href="https://gmina.pl/d"/><updated>2027-08-20</updated></entry></feed>`;
    expect(parseFeed(xml)[0]).toMatchObject({ title: 'Dożynki', url: 'https://gmina.pl/d' });
  });

  it('HTML → tekst bez skryptów, z linkami bezwzględnymi', () => {
    const html = '<html><head><title>x</title></head><body><script>alert(1)</script><h2>Imprezy</h2><p>Jarmark <a href="/imprezy/1">szczegóły</a></p></body></html>';
    const text = htmlToText(html, 'https://nowytomysl.pl/kalendarz');
    expect(text).toContain('Imprezy');
    expect(text).toContain('szczegóły (https://nowytomysl.pl/imprezy/1)');
    expect(text).not.toContain('alert');
  });

  it('feedToText skleja elementy do jednego wejścia dla AI', () => {
    expect(feedToText([{ title: 'A', url: 'https://a', date: null, summary: 'S' }])).toBe('- A | https://a\n  S');
  });

  it('toRadarItems: waliduje pola, odrzuca przeszłe i nieistniejące daty, adresy względne zamienia na pełne', () => {
    const items = toRadarItems(
      [
        { title: 'Dożynki gminne', date: '2027-08-29', place: 'Opalenica', url: '/dozynki', summary: null },
        { title: 'Stary festyn', date: '2026-01-01' },
        { title: 'Zła data', date: '2027-02-31' },
        { title: 'Bez daty', date: null },
        { title: '' },
        'nie obiekt',
      ],
      'https://opalenica.pl/kalendarz',
      '2026-10-18',
    );
    expect(items).toEqual([
      { title: 'Dożynki gminne', url: 'https://opalenica.pl/dozynki', eventDate: '2027-08-29', place: 'Opalenica', summary: null },
      { title: 'Bez daty', url: null, eventDate: null, place: null, summary: null },
    ]);
  });
});
