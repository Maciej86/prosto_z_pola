/**
 * Tłumaczenia modułu Login (logowanie + rejestracja) — namespace `auth`.
 * Każdy moduł trzyma własne tłumaczenia obok kodu; rejestrujemy je w src/i18n.
 *
 * Znaczniki w stringach (np. <em>, <br/>, <link>, <terms>) mapujemy na
 * komponenty React przez <Trans components={{ ... }} />.
 */
export const authPl = {
  brand: {
    name: "Prosto z Pola",
    tagline: "skup po stronie rolnika",
  },

  visual: {
    eyebrow: "Świeże zbiory",
    headline: "Kupuj <em>prosto</em><br/>z pola.<br/>Sprzedawaj <em>bez</em><br/>pośredników.",
    sub: "Rolnicy wystawiają to, co dziś dojrzało. Klienci kupują polskie warzywa i owoce w cenie z pola — nie z półki.",
    stats: {
      offers: { value: "1 240", label: "czynnych ofert" },
      cheaper: { value: "38%", label: "taniej niż w sklepie" },
      middlemen: { value: "0", label: "pośredników" },
    },
  },

  roles: {
    farmer: "Rolnik",
    customer: "Klient",
  },

  // pola wspólne dla obu formularzy
  fields: {
    email: { label: "Adres e‑mail", placeholder: "jan.kowalski@gospodarstwo.pl" },
    password: { label: "Hasło" },
  },

  login: {
    eyebrow: "Witaj ponownie",
    title: "Zaloguj się do konta",
    noAccount: "Jeszcze nie sprzedajesz z nami? <lnk>Załóż konto rolnika</lnk>",
    passwordPlaceholder: "••••••••",
    remember: "Zapamiętaj mnie",
    forgot: "Nie pamiętam hasła",
    submit: "Zaloguj się",
    legal: "Logując się, akceptujesz <terms>Regulamin</terms> i <privacy>Politykę prywatności</privacy>.",
  },

  register: {
    eyebrow: "Dołącz do nas",
    title: "Załóż konto",
    hasAccount: "Masz już konto? <lnk>Zaloguj się</lnk>",
    displayName: {
      label: "Nazwa wyświetlana",
      description: "Twój publiczny nick — widoczny w ofertach i ocenach.",
      placeholder: "np. Jasiek z Mazur",
    },
    farmName: {
      label: "Nazwa gospodarstwa",
      placeholder: "np. Gospodarstwo Pod Lipą",
    },
    passwordPlaceholder: "min. 8 znaków",
    terms: "Akceptuję <terms>Regulamin</terms> i <privacy>Politykę prywatności</privacy>",
    submitFarmer: "Załóż konto rolnika",
    submitCustomer: "Załóż konto klienta",
  },
} as const;

export type AuthResources = typeof authPl;
