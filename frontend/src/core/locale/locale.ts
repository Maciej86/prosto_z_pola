/**
 * Słownik tłumaczeń (PL). Jeden wspólny namespace; każdy moduł ma swój
 * KLUCZ GŁÓWNY na najwyższym poziomie (tu: `login`). Kolejne moduły dokładają
 * własny klucz główny obok (np. `offers`, `profile`).
 *
 * Znaczniki w stringach (np. <em>, <br/>, <terms>) mapujemy na komponenty
 * React przez <Trans components={{ ... }} />. Nie używamy nazw znaczników
 * będących pustymi elementami HTML (`link`, `br`…) — stąd `lnk`.
 */
export const pl = {
  // === Moduł Login (logowanie + rejestracja) ===
  login: {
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

    // ekran logowania
    signIn: {
      eyebrow: "Witaj ponownie",
      title: "Zaloguj się do konta",
      noAccount: "Nie masz jeszcze konta? <lnk>Załóż konto</lnk>",
      passwordPlaceholder: "••••••••",
      remember: "Zapamiętaj mnie",
      forgot: "Nie pamiętam hasła",
      submit: "Zaloguj się",
      legal: "Logując się, akceptujesz <terms>Regulamin</terms> i <privacy>Politykę prywatności</privacy>.",
    },

    // ekran przypomnienia hasła
    forgotPassword: {
      eyebrow: "Nic straconego",
      title: "Zresetuj hasło",
      description:
        "Podaj adres e‑mail powiązany z kontem — wyślemy Ci link do ustawienia nowego hasła.",
      submit: "Wyślij link",
      backToLogin: "Wróć do <lnk>logowania</lnk>",
    },

    // ekran rejestracji
    signUp: {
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
      passwordDescription: "min. 8 znaków, cyfra i znak specjalny",
      passwordPlaceholder: "••••••••",
      confirmPassword: {
        label: "Powtórz hasło",
        placeholder: "wpisz hasło ponownie",
      },
      terms: "Akceptuję <terms>Regulamin</terms> i <privacy>Politykę prywatności</privacy>",
      submitFarmer: "Załóż konto rolnika",
      submitCustomer: "Załóż konto klienta",
      success: {
        title: "Konto utworzone",
        message: "Możesz się teraz zalogować.",
      },
      // komunikaty walidacji (spójne z regułami backendu)
      errors: {
        emailInvalid: "Podaj poprawny adres e‑mail",
        displayNameMin: "Nazwa musi mieć min. 2 znaki",
        passwordMin: "Hasło musi mieć min. 8 znaków",
        passwordDigit: "Hasło musi zawierać cyfrę",
        passwordSpecial: "Hasło musi zawierać znak specjalny",
        passwordsMismatch: "Hasła nie są takie same",
        termsRequired: "Musisz zaakceptować regulamin",
        emailTaken: "Ten adres e‑mail jest już zajęty",
        server: "Coś poszło nie tak. Spróbuj ponownie za chwilę.",
        title: "Nie udało się założyć konta",
      },
    },
  },
} as const;

export type PlResources = typeof pl;
