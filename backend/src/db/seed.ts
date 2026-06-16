/**
 * Seed przykładowych danych dla świeżej bazy (`npm run db:seed`, z katalogu backend/).
 *
 * Wgrywa 4 rolników z pełnym profilem (gospodarstwo, opis, geolokalizacja k. Nowego Tomyśla)
 * i jednym aktywnym ogłoszeniem ze zdjęciami, oraz 5 klientów. Hasło wszystkich kont: !Q2w3e4r
 * (hashowane bcryptem z `BCRYPT_ROUNDS`). Idempotentny — najpierw kasuje wcześniejsze konta seeda
 * po e‑mailu (kaskada usuwa ich oferty/zdjęcia), więc można uruchamiać wielokrotnie.
 *
 * Zdjęcia: pliki źródłowe leżą w repo (`db/seed-assets/`, WebP pełny + miniatura `_thumb`) i są
 * kopiowane do katalogu uploadów pod STAŁĄ ścieżką `upload/seed/` — niezależną od ID użytkownika,
 * dzięki czemu URL‑e w bazie są przenośne między instalacjami.
 */
import path from 'node:path';
import { promises as fs } from 'node:fs';
import bcrypt from 'bcrypt';
import type { ResultSetHeader } from 'mysql2';
import { pool } from './pool.js';
import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';
import { normalizeDisplayName } from '../lib/display-name.js';

const PASSWORD = '!Q2w3e4r';
const SEED_ASSETS = path.resolve('db/seed-assets'); // źródłowe WebP w repo
const UPLOAD_SEED = path.resolve(env.uploadDir, 'seed'); // docelowa, stała ścieżka serwowana pod /upload/seed

const APPLE_DESC =
  'Chrupiące jabłka prosto z sadu, zrywane ręcznie w pełni dojrzałości. Odbiór w skrzynkach lub ' +
  'samodzielny zbiór z drzew po niższej cenie. Nasz sad rośnie na piaszczysto-gliniastej glebie, ' +
  'którą od pokoleń pielęgnujemy z największą starannością, a każde drzewo ma swoją historię i imię ' +
  'nadane przez dzieci. Rankiem nad sadem unosi się mgła, w której jabłka błyszczą jak małe latarnie, ' +
  'a pszczoły odwiedzają ostatnie kwiaty koniczyny rosnącej między rzędami. Polecamy te jabłka na ' +
  'szarlotkę, na sok tłoczony na zimno, na suszenie w piekarniku, do sałatek, do pieczenia z cynamonem ' +
  'oraz po prostu do chrupania prosto z ręki w drodze przez pole. W tle słychać szum wiatraka i daleki ' +
  'dzwon kościoła w Sątopach, a kot gospodarski drzemie na ciepłym kamieniu przy wejściu do sadu. ' +
  'Zapraszamy serdecznie o każdej porze dnia, najlepiej z własnym koszem, dobrym humorem i odrobiną ' +
  'czasu na rozmowę o pogodzie, tegorocznych zbiorach i przepisach babci na powidła.';

interface FarmerSeed {
  email: string;
  displayName: string;
  farmName: string;
  bio: string;
  lat: number;
  lng: number;
  address: string;
  directions: string;
  offer: {
    title: string;
    description: string;
    variety: string | null;
    categoryId: number;
    unitId: number;
    packageUnit: 'kg' | 'piece' | null;
    packageAmount: number | null;
    pickupCrate: boolean;
    priceCrate: number | null;
    pickupSelfHarvest: boolean;
    priceSelfHarvest: number | null;
    quantityAvailable: number;
    minPurchase: number;
    pesticideFree: boolean;
  };
  photos: string[]; // stałe nazwy z db/seed-assets/ (bez .webp), kolejność = sort_order
}

const FARMERS: FarmerSeed[] = [
  {
    email: 'truskawki@prostozpola.local',
    displayName: 'TruskawkowePole',
    farmName: 'Gospodarstwo Truskawkowe Pole',
    bio: 'Rodzinne pole truskawek pod Nowym Tomyślem. Zbieramy codziennie o świcie, można też zbierać samemu prosto z zagonu.',
    lat: 52.352, lng: 16.185,
    address: 'Wytomyśl 42, 64-300 Nowy Tomyśl',
    directions: 'Wjazd od strony lasu, przy czerwonej stodole',
    offer: {
      title: 'Truskawki prosto z pola — odmiana Honeoye',
      description: 'Słodkie, w pełni dojrzałe truskawki. Do odbioru gotowe w skrzynkach albo zbierane samodzielnie z pola (taniej).',
      variety: 'Honeoye',
      categoryId: 1, unitId: 1, packageUnit: null, packageAmount: null,
      pickupCrate: true, priceCrate: 12.0,
      pickupSelfHarvest: true, priceSelfHarvest: 8.0,
      quantityAvailable: 300, minPurchase: 2, pesticideFree: true,
    },
    photos: ['truskawki-1', 'truskawki-2'],
  },
  {
    email: 'czeresnia@prostozpola.local',
    displayName: 'SadBurlat',
    farmName: 'Sad Czereśniowy Burlat',
    bio: 'Mały sad czereśniowy w powiecie nowotomyskim. Odmiana Burlat — wczesna, soczysta, ciemnoczerwona.',
    lat: 52.268, lng: 16.055,
    address: 'Boruja Kościelna 18, 64-300 Nowy Tomyśl',
    directions: 'Sad za kościołem, kierować się na wieżę',
    offer: {
      title: 'Czereśnie Burlat z sadu',
      description: 'Pierwsze czereśnie sezonu, zrywane tego samego dnia. Pakowane w skrzynki po odbiór na miejscu.',
      variety: 'Burlat',
      categoryId: 1, unitId: 1, packageUnit: null, packageAmount: null,
      pickupCrate: true, priceCrate: 18.0,
      pickupSelfHarvest: false, priceSelfHarvest: null,
      quantityAvailable: 150, minPurchase: 1, pesticideFree: false,
    },
    photos: ['czeresnia-1', 'czeresnia-2'],
  },
  {
    email: 'jablka@prostozpola.local',
    displayName: 'JablkowySad',
    farmName: 'Sad Jabłkowy Wytomyśl',
    bio: 'Sad jabłoniowy z wieloletnią tradycją. Jabłka jesienne, idealne na przetwory i do bezpośredniego spożycia.',
    lat: 52.37, lng: 16.22,
    address: 'Sątopy 7, 64-300 Nowy Tomyśl',
    directions: 'Drugie gospodarstwo za sklepem',
    offer: {
      title: 'Jabłka jesienne — wprost z sadu',
      description: APPLE_DESC,
      variety: 'Szampion',
      categoryId: 1, unitId: 1, packageUnit: null, packageAmount: null,
      pickupCrate: true, priceCrate: 4.5,
      pickupSelfHarvest: true, priceSelfHarvest: 3.0,
      quantityAvailable: 1000, minPurchase: 5, pesticideFree: false,
    },
    photos: ['jablka-1'],
  },
  {
    email: 'miod@prostozpola.local',
    displayName: 'PasiekaSowa',
    farmName: 'Pasieka Sowa',
    bio: 'Pasieka rodzinna na skraju lasu. Miód wielokwiatowy z własnych uli, bez dogrzewania, prosto z miodarki do słoika.',
    lat: 52.295, lng: 16.145,
    address: 'Cicha Góra 25, 64-300 Nowy Tomyśl',
    directions: 'Pasieka na skraju lasu, biała brama',
    offer: {
      title: 'Miód wielokwiatowy z własnej pasieki',
      description: 'Naturalny miód wielokwiatowy w słoiku 0,9 kg. Odbiór na miejscu w pasiece.',
      variety: null,
      categoryId: 6, unitId: 4, packageUnit: 'kg', packageAmount: 0.9,
      pickupCrate: true, priceCrate: 35.0,
      pickupSelfHarvest: false, priceSelfHarvest: null,
      quantityAvailable: 80, minPurchase: 1, pesticideFree: false,
    },
    photos: ['miod-1', 'miod-2'],
  },
];

const CUSTOMERS = [
  { email: 'klient1@prostozpola.local', displayName: 'KlientAnna' },
  { email: 'klient2@prostozpola.local', displayName: 'KlientMarek' },
  { email: 'klient3@prostozpola.local', displayName: 'KlientZofia' },
  { email: 'klient4@prostozpola.local', displayName: 'KlientPiotr' },
  { email: 'klient5@prostozpola.local', displayName: 'KlientEwa' },
];

/** Kopiuje wszystkie pliki seeda (WebP pełny + miniatury) do `upload/seed/`. */
const copySeedPhotos = async () => {
  await fs.mkdir(UPLOAD_SEED, { recursive: true });
  const files = await fs.readdir(SEED_ASSETS);
  await Promise.all(
    files.map((f) => fs.copyFile(path.join(SEED_ASSETS, f), path.join(UPLOAD_SEED, f))),
  );
  return files.length;
};

// `--fresh`: pełny reset bazy demo (usuwa WSZYSTKIE konta poza adminami — kaskada FK kasuje ich
// oferty, zdjęcia, rezerwacje, opinie i sesje). Bez flagi: tryb bezpieczny/idempotentny (poniżej).
const FRESH = process.argv.includes('--fresh');

const run = async () => {
  const copied = await copySeedPhotos();
  const passwordHash = await bcrypt.hash(PASSWORD, env.bcryptRounds);
  const emails = [...FARMERS.map((f) => f.email), ...CUSTOMERS.map((c) => c.email)];

  if (FRESH) {
    // Czysta baza demo: kasujemy wszystkie konta nie‑admin; FK `ON DELETE CASCADE` sprząta
    // resztę (oferty→zdjęcia/rezerwacje, opinie, refresh_tokens). Słowniki (categories/units)
    // ze `schema.sql` zostają. ID nie kolidują, bo wstawiamy AUTO_INCREMENT, a po resecie i tak czysto.
    await pool.query("DELETE FROM users WHERE role <> 'admin'");
  } else {
    // Tryb domyślny (bezpieczny, idempotentny): usuwa TYLKO konta seeda po e‑mailu — nie rusza
    // innych danych. Konflikt ID niemożliwy: ID są AUTO_INCREMENT, a URL‑e zdjęć są stałe (/upload/seed/).
    await pool.query(`DELETE FROM users WHERE email IN (${emails.map(() => '?').join(',')})`, emails);
  }

  for (const f of FARMERS) {
    const [u] = await pool.execute<ResultSetHeader>(
      `INSERT INTO users
         (email, password_hash, role, display_name, display_name_normalized, farm_name,
          bio, loc_lat, loc_lng, loc_address, loc_directions, email_verified_at, verified)
       VALUES (:email, :hash, 'farmer', :dn, :dnn, :farm, :bio, :lat, :lng, :addr, :dir, NOW(), 1)`,
      {
        email: f.email, hash: passwordHash, dn: f.displayName,
        dnn: normalizeDisplayName(f.displayName), farm: f.farmName, bio: f.bio,
        lat: f.lat, lng: f.lng, addr: f.address, dir: f.directions,
      },
    );
    const sellerId = u.insertId;
    const o = f.offer;
    const [off] = await pool.execute<ResultSetHeader>(
      `INSERT INTO offers
         (seller_id, category_id, title, description, variety, unit_id, package_unit, package_amount,
          pickup_crate, price_crate, pickup_self_harvest, price_self_harvest,
          quantity_available, min_purchase, pesticide_free, duration_days,
          status, published_at, expires_at, address, directions, lat, lng)
       VALUES (:seller, :cat, :title, :desc, :variety, :unit, :pkgU, :pkgA,
          :pc, :prc, :psh, :prsh, :qty, :minp, :pf, 30,
          'active', NOW(), DATE_ADD(NOW(), INTERVAL 30 DAY), :addr, :dir, :lat, :lng)`,
      {
        seller: sellerId, cat: o.categoryId, title: o.title, desc: o.description, variety: o.variety,
        unit: o.unitId, pkgU: o.packageUnit, pkgA: o.packageAmount,
        pc: o.pickupCrate ? 1 : 0, prc: o.priceCrate, psh: o.pickupSelfHarvest ? 1 : 0, prsh: o.priceSelfHarvest,
        qty: o.quantityAvailable, minp: o.minPurchase, pf: o.pesticideFree ? 1 : 0,
        addr: f.address, dir: f.directions, lat: f.lat, lng: f.lng,
      },
    );
    const offerId = off.insertId;
    let sort = 0;
    for (const name of f.photos) {
      await pool.execute(`INSERT INTO photos (offer_id, url, sort_order) VALUES (:o, :u, :s)`, {
        o: offerId, u: `/upload/seed/${name}.webp`, s: sort,
      });
      sort += 1;
    }
  }

  for (const c of CUSTOMERS) {
    await pool.execute(
      `INSERT INTO users (email, password_hash, role, display_name, display_name_normalized, email_verified_at, verified)
       VALUES (:email, :hash, 'customer', :dn, :dnn, NOW(), 1)`,
      { email: c.email, hash: passwordHash, dn: c.displayName, dnn: normalizeDisplayName(c.displayName) },
    );
  }

  logger.info('Seed zakończony', { mode: FRESH ? 'fresh' : 'idempotent', rolnicy: FARMERS.length, klienci: CUSTOMERS.length, zdjecia: copied });
  // eslint-disable-next-line no-console
  console.log(
    `\n✓ Seed (${FRESH ? 'fresh — baza wyczyszczona' : 'idempotentny'}): ` +
      `${FARMERS.length} rolników (z ofertami) + ${CUSTOMERS.length} klientów. ` +
      `Hasło wszystkich: ${PASSWORD}\n  Zdjęcia (${copied} plików) → ${UPLOAD_SEED}`,
  );
  await pool.end();
};

run().catch((e) => {
  logger.error('Seed nieudany', { err: e });
  process.exit(1);
});
