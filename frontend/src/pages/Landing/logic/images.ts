// Rejestr zdjęć i wideo landingów: pliki w `public/landing/img/<key>-<800|1600>.webp` oraz
// `public/landing/video/`. Wszystko z otwartych zbiorów (Wikimedia Commons / Openverse / WordPress
// Photo Directory), licencje dopuszczające użycie komercyjne; zdjęcia po jednakowej obróbce
// („HDR”: lokalny kontrast + nasycenie). Pokazują ŚWIAT produktu (pola, sady, słoiki) — nie są
// przedstawiane jako zdjęcia konkretnych sprzedających z serwisu. Podpisy: <PhotoCredits/>.

export type LandingImageKey =
  | 'truskawki-dlonie'
  | 'jablon'
  | 'dynie-pole'
  | 'samozbior-pole'
  | 'miod-sloik'
  | 'przetwory'
  | 'zbiory-ogrodek'
  | 'pomidory'
  | 'serownia'
  | 'maliny'
  | 'rzepak'
  | 'sad-kwitnie'
  | 'jablka-w-koszu'
  | 'skrzynki-w-sadzie'
  | 'ogorki-w-sloikach'
  | 'ziemniaki';

export interface ImageCredit {
  title: string;
  creator: string;
  license: string;
  page: string;
}

export const IMAGE_CREDITS: Record<LandingImageKey, ImageCredit & { ratio: number }> = {
  'truskawki-dlonie': {
    ratio: 1.509,
    title: 'Fresh strawberries (Unsplash)',
    creator: 'Artur Rutkowski',
    license: 'CC0',
    page: 'https://commons.wikimedia.org/wiki/File:Fresh_strawberries_(Unsplash).jpg',
  },
  'jablon': {
    ratio: 1.5,
    title: 'Tree with red apples in Barkedal 1',
    creator: 'W.carter',
    license: 'CC0',
    page: 'https://commons.wikimedia.org/w/index.php?curid=81330226',
  },
  'dynie-pole': {
    ratio: 1.333,
    title: 'A ground level view of a pumpkin patch with a blue sky and scattered clouds above.',
    creator: 'Jonathan Desrosiers',
    license: 'CC0',
    page: 'https://wordpress.org/photos/photo/237670fe64/',
  },
  'samozbior-pole': {
    ratio: 1.333,
    title: 'Roundstone ’Pick Your Own’ Farm stawberry field 2024-07-21',
    creator: 'Andy Li',
    license: 'CC0',
    page: 'https://commons.wikimedia.org/wiki/File:Roundstone_%27Pick_Your_Own%27_Farm_stawberry_field_2024-07-21.jpg',
  },
  'miod-sloik': {
    ratio: 1.5,
    title: 'Small Honey Jar with Honeycomb',
    creator: 'Alabama Extension',
    license: 'CC0',
    page: 'https://commons.wikimedia.org/w/index.php?curid=128153872',
  },
  'przetwory': {
    ratio: 1.778,
    title: 'Traditional in Russia Summer Preservations Jar of Homemade Pickled in Brine Cucumbers and Wicker Baskets with Сurrant Berries Raspberries',
    creator: 'EgorovaSvetlana',
    license: 'CC BY-SA 4.0',
    page: 'https://commons.wikimedia.org/w/index.php?curid=145935679',
  },
  'zbiory-ogrodek': {
    ratio: 1.257,
    title: 'The harvest basket',
    creator: 'The Green Ark – Bostanie',
    license: 'CC BY 4.0',
    page: 'https://commons.wikimedia.org/wiki/File:The_harvest_basket.jpg',
  },
  'pomidory': {
    ratio: 1.333,
    title: 'Healthy Red Tomatoes with Water Drops',
    creator: 'epSos.de',
    license: 'CC BY 2.0',
    page: 'https://commons.wikimedia.org/w/index.php?curid=27942298',
  },
  'serownia': {
    ratio: 1.506,
    title: 'Cadence Farm Cheese Make 0313 (26595943283)',
    creator: 'Sterling College',
    license: 'CC BY 2.0',
    page: 'https://commons.wikimedia.org/w/index.php?curid=82754543',
  },
  'maliny': {
    ratio: 1.5,
    title: 'Close-up of raspberries on bush',
    creator: 'ulleo on Pixabay',
    license: 'CC0',
    page: 'https://commons.wikimedia.org/wiki/File:Close-up_of_raspberries_on_bush.jpg',
  },
  'rzepak': {
    ratio: 1.5,
    title: 'Rapeseed field kz10',
    creator: 'Krzysztof Ziarnek, Kenraiz',
    license: 'CC BY-SA 4.0',
    page: 'https://commons.wikimedia.org/wiki/File:Rapeseed_field_kz10.jpg',
  },
  'sad-kwitnie': {
    ratio: 1.538,
    title: 'Sad w Sarnakach',
    creator: 'Psonnenburg',
    license: 'CC BY-SA 4.0',
    page: 'https://commons.wikimedia.org/w/index.php?curid=40507151',
  },
  'jablka-w-koszu': {
    ratio: 1.15,
    title: 'Apples in basket 2018 G1',
    creator: 'George Chernilevsky',
    license: 'domena publiczna',
    page: 'https://commons.wikimedia.org/wiki/File:Apples_in_basket_2018_G1.jpg',
  },
  'skrzynki-w-sadzie': {
    ratio: 1.5,
    title: 'Apple crates lined up between rows of apple trees waiting to be picked.',
    creator: 'Michelle Frechette',
    license: 'CC0',
    page: 'https://wordpress.org/photos/photo/8664f9d7ab/',
  },
  'ogorki-w-sloikach': {
    ratio: 1.333,
    title: 'Glasses of pickled cucumbers',
    creator: 'Shisma',
    license: 'CC BY 4.0',
    page: 'https://commons.wikimedia.org/wiki/File:Glasses_of_pickled_cucumbers.jpg',
  },
  'ziemniaki': {
    ratio: 1.333,
    title: 'Potatoes-5785 - Hans Braxmeier',
    creator: 'Hans Braxmeier',
    license: 'CC0',
    page: 'https://commons.wikimedia.org/wiki/File:Potatoes-5785_-_Hans_Braxmeier.jpg',
  },
};

/** Wideo w hero (wyciszona pętla, plakat z tego samego nagrania). */
export const HERO_VIDEO = {
  src: '/landing/video/truskawki.webm',
  poster: '/landing/video/truskawki-poster.jpg',
  credit: {
    title: 'Strawberries by Mikani',
    creator: 'Mikani',
    license: 'CC BY-SA 4.0',
    page: 'https://commons.wikimedia.org/wiki/File:Strawberries_by_Mikani.webm',
  } satisfies ImageCredit,
};

/** Ścieżki pliku w dwóch szerokościach (srcset). */
export const imageSrc = (key: LandingImageKey) => ({
  src: `/landing/img/${key}-1600.webp`,
  srcSet: `/landing/img/${key}-800.webp 800w, /landing/img/${key}-1600.webp 1600w`,
});
