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
  // === Marka (wspólny komponent <Logo>) ===
  brand: {
    name: "Prosto z Pola",
    tagline: "skup po stronie rolnika",
  },

  // === Nawigacja publiczna (nagłówek <Layout>) ===
  nav: {
    offers: "Oferty",
    events: "Wydarzenia",
    favorites: "Ulubione",
    account: "Moje konto",
  },

  // === Stopka stron publicznych ===
  footer: {
    copyright: "© {{year}} · Polskie warzywa i owoce prosto od rolnika.",
  },

  // === Moduł Login (logowanie + rejestracja) ===
  login: {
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
      forgot: "Nie pamiętam hasła",
      submit: "Zaloguj się",
      legal: "Logując się, akceptujesz <terms>Regulamin</terms> i <privacy>Politykę prywatności</privacy>.",
      // walidacja po stronie frontu + tytuł powiadomień o błędzie logowania
      errors: {
        emailInvalid: "Podaj poprawny adres e‑mail",
        passwordRequired: "Podaj hasło",
        title: "Nie udało się zalogować",
      },
      // akcja dla kont niezweryfikowanych — link prowadzi na /verify
      resend: "Mail weryfikacyjny nie dotarł? <lnk>Wyślij ponownie</lnk>",
    },

    // ekran przypomnienia hasła
    forgotPassword: {
      eyebrow: "Nic straconego",
      title: "Zresetuj hasło",
      description:
        "Podaj adres e‑mail powiązany z kontem — wyślemy Ci link do ustawienia nowego hasła.",
      submit: "Wyślij link",
      backToLogin: "Wróć do <lnk>logowania</lnk>",
      errors: {
        emailInvalid: "Podaj poprawny adres e‑mail",
        title: "Nie udało się wysłać linku",
      },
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
      // walidacja po stronie frontu (natychmiastowa, przy polach)
      errors: {
        emailInvalid: "Podaj poprawny adres e‑mail",
        displayNameMin: "Nazwa musi mieć min. 2 znaki",
        passwordMin: "Hasło musi mieć min. 8 znaków",
        passwordDigit: "Hasło musi zawierać cyfrę",
        passwordSpecial: "Hasło musi zawierać znak specjalny",
        passwordsMismatch: "Hasła nie są takie same",
        termsRequired: "Musisz zaakceptować regulamin",
        title: "Nie udało się założyć konta",
      },
    },
  },

  // === Moduł Verify (strona /verify — potwierdzenie e‑maila + ponowna wysyłka linku) ===
  verify: {
    // wariant z tokenem w URL — trwa wywołanie API
    checking: {
      eyebrow: "Chwila…",
      title: "Trwa weryfikacja",
      description: "Sprawdzamy Twój link. To potrwa moment.",
    },
    // sukces — za chwilę przeniesiemy na logowanie
    success: {
      eyebrow: "Gotowe",
      title: "Adres potwierdzony",
      description: "Twoje konto jest aktywne. Przenosimy Cię do logowania…",
      goToLogin: "Przejdź do logowania",
    },
    // błąd weryfikacji (token zły/użyty lub wygasły) — pokazujemy formularz „wyślij ponownie"
    error: {
      eyebrow: "Coś nie gra",
      titleInvalid: "Link jest nieprawidłowy",
      titleExpired: "Link wygasł",
      description: "Podaj swój adres e‑mail, a wyślemy nowy link weryfikacyjny.",
    },
    // wariant bez tokenu (wejście np. z zablokowanego logowania) — od razu formularz
    resend: {
      eyebrow: "Potwierdź adres",
      title: "Wyślij link ponownie",
      description: "Podaj adres e‑mail użyty przy rejestracji — wyślemy nowy link weryfikacyjny.",
    },
    emailLabel: "Adres e‑mail",
    emailPlaceholder: "jan.kowalski@gospodarstwo.pl",
    resendSubmit: "Wyślij link",
    backToLogin: "Wróć do <lnk>logowania</lnk>",
  },

  // === Strona skanu kodu QR rezerwacji (publiczna, /r/:token) ===
  reservationScan: {
    heading: "Rezerwacja",
    notFound: "Nie znaleziono rezerwacji dla tego kodu.",
    customer: "Klient",
    reservedOn: "Zarezerwowano",
    confirmPickup: "Potwierdź odbiór",
    alreadyPickedUp: "Odbiór już potwierdzony",
    notCollectible: "Ta rezerwacja nie jest już aktywna.",
  },

  // === Moduł Account (panel rolnika /konto/* — faza szkieletu) ===
  account: {
    logout: "Wyloguj się",
    comingSoon: "Ta sekcja jest w budowie — wkrótce ją uruchomimy.",
    menu: {
      toggle: "Otwórz / zamknij menu",
    },
    nav: {
      overview: "Przegląd",
      offers: "Oferty",
      reservations: "Rezerwacje",
      events: "Wydarzenia",
      reviews: "Opinie",
      location: "Lokalizacja",
      settings: "Ustawienia",
      browse: "Przeglądaj oferty",
      announcements: "Ogłoszenia",
    },
    bottomBar: {
      add: "Dodaj",
      reservations: "Rezerwacje",
      overview: "Przegląd",
      browse: "Przeglądaj",
    },
    profile: {
      farmerBadge: "Rolnik",
      customerBadge: "Klient",
      noFarmName: "Twoje gospodarstwo",
      noDisplayName: "Twoje konto",
    },
    overview: {
      title: "Przegląd",
      lead: "Najważniejsze informacje o Twoim koncie w jednym miejscu.",
      cards: {
        offers: "Aktywne oferty",
        reservations: "Rezerwacje do potwierdzenia",
        reputation: "Reputacja",
      },
      reputationEmpty: "brak opinii",
      recentReservations: "Najnowsze rezerwacje",
      seeMore: "Zobacz więcej",
    },
    addOffer: {
      title: "Dodaj ofertę",
      lead: "Wystaw nowe ogłoszenie: co sprzedajesz, gdzie, w jakiej cenie i jak odbierze klient.",
    },
    reservations: {
      title: "Rezerwacje",
      lead: "Zgłoszenia od klientów — potwierdzasz lub odrzucasz, odbiór przez kod QR.",
      leadCustomer: "Twoje rezerwacje u rolników — pokaż kod QR przy odbiorze.",
      tabs: {
        incoming: "Przychodzące",
        purchases: "Moje zakupy",
      },
      map: {
        title: "Lokalizacja odbioru",
        close: "Zamknij",
      },
      filter: {
        all: "Pokaż wszystkie",
        pending: "Oczekujące",
        confirmed: "Potwierdzone",
        fulfilled: "Odebrane",
        rejected: "Odrzucone",
      },
      status: {
        pending: "Oczekuje",
        confirmed: "Potwierdzona",
        fulfilled: "Odebrana",
        cancelled: "Anulowana",
        rejected: "Odrzucona",
      },
      lastOp: {
        pending: "Zarezerwowano",
        confirmed: "Potwierdzono",
        fulfilled: "Odebrano",
        cancelled: "Anulowano",
        rejected: "Odrzucono",
      },
      total: "Razem",
      pickup: {
        crate: "gotowe do odbioru",
        selfHarvest: "samozbiór",
      },
      actions: {
        showQr: "Pokaż kod QR",
        showMap: "Pokaż na mapie",
        confirm: "Potwierdź",
        reject: "Odrzuć",
        cancel: "Wycofaj",
        markPickedUp: "Oznacz odebrane",
        review: "Wystaw opinię",
      },
      qr: {
        title: "Kod odbioru",
        hint: "Pokaż ten kod rolnikowi przy odbiorze — zeskanuje go i potwierdzi wydanie.",
      },
      confirmModal: {
        dismiss: "Anuluj",
        reject: {
          title: "Odrzucić rezerwację?",
          body: "Na pewno odrzucić rezerwację {{qty}} — „{{offer}}” od {{customer}}? Tej operacji nie można cofnąć.",
          confirm: "Odrzuć rezerwację",
        },
        cancel: {
          title: "Wycofać rezerwację?",
          body: "Na pewno wycofać rezerwację {{qty}} — „{{offer}}” ({{farm}})? Tej operacji nie można cofnąć.",
          confirm: "Wycofaj rezerwację",
        },
      },
      empty: {
        farmer: "Nie masz jeszcze żadnych rezerwacji od klientów.",
        customer: "Nie masz jeszcze żadnych rezerwacji.",
      },
      blocked: {
        title: 'Użytkownik zablokowany',
        body: 'Ten użytkownik został zablokowany. Odradzamy odbiór zarezerwowanego produktu.',
      },
      offerHidden: {
        farmer: {
          title: 'Oferta ukryta przez rolnika',
          body: 'Oferta została ukryta przez rolnika. Potwierdź rezerwację w wiadomości.',
        },
        admin: {
          title: 'Oferta ukryta przez administrację',
          body: 'Oferta została ukryta przez administrację z powodu naruszenia regulaminu.',
        },
        messageFarmer: 'Napisz do rolnika',
      },
      loadMore: "Pokaż więcej",
    },
    events: {
      title: "Wydarzenia",
      lead: "Dni otwarte, zbiory i targi — to, co dzieje się w gospodarstwach.",
      organizerLabel: "Organizator",
      tabs: {
        organized: "Organizuję",
        attending: "Biorę udział",
      },
      status: {
        ongoing: "Trwające",
        upcoming: "Nadchodzące",
        ended: "Zakończone",
      },
      attendeeCount_one: "{{count}} osoba weźmie udział",
      attendeeCount_few: "{{count}} osoby wezmą udział",
      attendeeCount_many: "{{count}} osób weźmie udział",
      filter: {
        all: "Wszystkie",
        ongoing: "Obecne",
        upcoming: "Nadchodzące",
        ended: "Zakończone",
      },
      loadMore: "Pokaż więcej",
      empty: {
        organized: "Nie organizujesz jeszcze żadnego wydarzenia.",
        attending: "Nie zapisałeś się jeszcze na żadne wydarzenie.",
      },
      list: {
        preview: "Podgląd",
        viewEvent: "Zobacz wydarzenie",
        leave: "Zrezygnuj",
        leaveError: "Nie udało się zrezygnować z udziału.",
        edit: "Edytuj",
        hide: "Ukryj",
        show: "Pokaż",
        delete: "Usuń",
        cancel: "Anuluj",
        hiddenBadge: "Ukryte",
        hideConfirm: {
          title: "Ukryć wydarzenie?",
          body: "Ukryte wydarzenie zniknie z publicznej listy, ale zostanie w Twoim panelu. Możesz je później pokazać.",
          confirm: "Ukryj",
        },
        deleteConfirm: {
          title: "Usunąć wydarzenie?",
          body: "Tej operacji nie można cofnąć — wydarzenie zostanie trwale usunięte.",
          confirm: "Usuń",
        },
        moderatedBanner: 'To wydarzenie zostało zablokowane przez administrację. Możesz je edytować, ale nie odkryjesz go ponownie — w razie pytań napisz do administracji.',
      },
      addCta: "Dodaj wydarzenie",
      form: {
        eyebrow: "Nowe wydarzenie",
        titleHtml: "Zaproś sąsiadów na <em>wydarzenie</em>",
        lead: "Dzień otwarty, zbiory, targ — opisz, co się wydarzy w gospodarstwie.",
        sections: {
          basics: "Podstawy",
          photo: "Zdjęcie",
          when: "Termin",
          schedule: "Harmonogram",
        },
        photo: {
          cta: "Przeciągnij zdjęcie lub kliknij, aby wybrać",
          hint: "Jedno zdjęcie wydarzenia, do 10 MB.",
        },
        fields: {
          name: "Nazwa wydarzenia",
          namePlaceholder: "np. Dzień otwarty w sadzie",
          description: "Opis wydarzenia",
          date: "Data wydarzenia",
          datePlaceholder: "Wybierz datę",
          timeFrom: "Godzina od",
          timeTo: "Godzina do",
        },
        schedule: {
          modeTimed: "Godzinowy",
          modeLoose: "Luźny",
          add: "Dodaj pozycję",
          itemPlaceholder: "np. Kiełbasa z ogniska",
          // Różne podpowiedzi dla kolejnych pól harmonogramu (cyklują, gdy pozycji > liczba przykładów).
          examples: [
            "np. Powitanie gości",
            "np. Zwiedzanie sadu",
            "np. Pokaz tłoczenia soku",
            "np. Degustacja produktów",
            "np. Warsztaty dla dzieci",
            "np. Wspólne ognisko",
            "np. Zbiór owoców z pola",
            "np. Poczęstunek",
            "np. Konkurs z nagrodami",
            "np. Zakończenie i pożegnanie",
          ],
          timeAria: "Godzina pozycji",
          remove: "Usuń pozycję",
        },
        save: "Zapisz wydarzenie",
        cancel: "Anuluj",
      },
    },
    reviews: {
      title: "Opinie",
      lead: "Oceny kciukiem w górę / w dół i komentarze.",
      noComment: "Bez komentarza",
      deletedAuthor: "Użytkownik usunięty",
      tabs: {
        aboutMe: "O mnie",
        byMe: "Napisane przeze mnie",
      },
      empty: {
        aboutMe: "Nikt jeszcze nie wystawił Ci opinii.",
        byMe: "Nie napisałeś jeszcze żadnej opinii.",
      },
      loadMore: "Pokaż więcej",
      stats: {
        positivePercent: "{{percent}}% pozytywnych",
        noReviews: "Brak opinii",
      },
      filter: {
        all: "Pokaż wszystkie",
        positive: "Pokaż tylko pozytywne",
        negative: "Pokaż tylko negatywne",
      },
      moderatedTitle: 'Ukryta do poprawy',
      moderatedBody: 'Administracja ukryła tę opinię. Możesz poprawić jej treść — o przywróceniu decyduje administracja.',
      editButton: 'Edytuj opinię',
      modal: {
        title: "Wystaw opinię",
        editTitle: "Edytuj opinię",
        subtitle: "Jak oceniasz gospodarstwo {{farm}}?",
        up: "Polecam",
        down: "Nie polecam",
        commentLabel: "Komentarz (opcjonalnie)",
        commentPlaceholder: "Napisz krótko, jak poszło…",
        cancel: "Anuluj",
        submit: "Zapisz opinię",
      },
    },
    location: {
      title: "Lokalizacja",
      lead: "Wskaż położenie gospodarstwa na mapie, żeby klienci znaleźli Cię w okolicy.",
      search: "Adres",
      searchPlaceholder: "np. Lipowa 5, Mazury",
      searchBtn: "Szukaj",
      directions: "Dojazd (opcjonalnie)",
      directionsPlaceholder: "np. wjazd od strony lasu, przy lipie",
      coords: "Pinezka: {{lat}}, {{lng}}",
      noPin: "Kliknij na mapie lub wyszukaj adres, aby postawić pinezkę.",
      savedTitle: "Zapisana lokalizacja",
      saveDirections: "Zapisz dojazd",
      pickTitle: "Wybierz lokalizację",
      changeTitle: "Zmień lokalizację",
      addressParts: {
        locality: "Miejscowość",
        commune: "Gmina",
        county: "Powiat",
        voivodeship: "Województwo",
        postcode: "Kod pocztowy",
        country: "Kraj",
      },
      save: "Zapisz lokalizację",
    },
    settings: {
      title: "Ustawienia",
      lead: "Zarządzaj swoim kontem i profilem.",
      profile: {
        title: "Profil",
        email: "E-mail",
        displayName: "Nick (widoczny publicznie)",
        farmName: "Nazwa gospodarstwa",
        bio: "O gospodarstwie",
        avatarCta: "Dodaj / zmień zdjęcie",
        avatarRemove: "Usuń zdjęcie",
        save: "Zapisz profil",
      },
      password: {
        title: "Zmiana hasła",
        current: "Obecne hasło",
        new: "Nowe hasło",
        confirm: "Powtórz nowe hasło",
        mismatch: "Hasła nie są takie same",
        save: "Zmień hasło",
      },
      danger: {
        title: "Usuń konto",
        lead: "Trwałe usunięcie konta i wszystkich ofert. Tej operacji nie można cofnąć.",
        delete: "Usuń konto",
        confirmTitle: "Na pewno usunąć konto?",
        confirmBody: "Usuniemy Twoje konto, oferty i zdjęcia bezpowrotnie. Potwierdź hasłem.",
        passwordLabel: "Twoje hasło",
        cancel: "Anuluj",
        confirm: "Usuń konto na zawsze",
      },
    },
  },

  // === Moduł Offers (panel rolnika — lista ofert) ===
  offers: {
    title: "Oferty",
    lead: "Twoje ogłoszenia — szkice, aktywne i zarchiwizowane.",
    addCta: "Dodaj ofertę",
    empty: "Nie masz jeszcze żadnych ofert. Dodaj pierwszą, żeby zacząć sprzedawać prosto z pola.",
    status: {
      draft: "Szkic",
      scheduled: "Zaplanowana",
      active: "Aktywna",
      archived: "Zarchiwizowana",
      finished: "Zakończona",
    },
    list: {
      priceCrate: "Do odbioru: {{price}} zł",
      priceSelfHarvest: "Zbiór sam.: {{price}} zł",
      quantity: "Dostępne: {{qty}}",
      preview: "Podgląd",
      edit: "Edytuj",
      hide: "Ukryj",
      restore: "Przywróć",
      delete: "Usuń",
      cancel: "Anuluj",
      moderatedBanner: "Zablokowane przez administrację — popraw treść; o przywróceniu decyduje administracja.",
      autoClosed: "Automatyczne zamknięcie",
      autoCloseAt: "Zamknie się automatycznie: {{date}}",
      previewTitle: "Podgląd oferty",
      hideConfirm: {
        title: "Ukryć ofertę?",
        body: "Oferta zniknie z katalogu dla klientów. Możesz ją później przywrócić.",
        confirm: "Ukryj ofertę",
      },
      deleteConfirm: {
        title: "Usunąć ofertę?",
        body: "Tej operacji nie da się cofnąć — oferta wraz ze wszystkimi powiązaniami (zdjęcia, rezerwacje) zostanie trwale usunięta z bazy.",
        confirm: "Usuń trwale",
      },
    },
    form: {
      title: "Wystaw towar prosto z pola",
      titleHtml: "Wystaw towar <em>prosto z pola</em>",
      editTitle: "Edytuj ofertę",
      eyebrow: { new: "Nowe ogłoszenie", edit: "Edycja oferty" },
      lead: "Wypełnij kilka pól — klienci w Twojej okolicy zobaczą ofertę od ręki.",
      sections: { what: "Co oferujesz?", photos: "Zdjęcia", price: "Cena i odbiór", duration: "Czas trwania oferty" },
      hints: {
        description: "Im konkretniej (odmiana, kiedy zbierane), tym więcej zaufania u klienta.",
        duration: "Po tym czasie lub gdy ilość spadnie do 0 oferta sama się ukryje (możesz ją przywrócić).",
      },
      photos: {
        cta: "Przeciągnij zdjęcia lub kliknij (aparat / galeria)",
        hint: "Możesz dodać jeszcze {{remaining}} (z 3). Pierwsze jest główne.",
        setMain: "Ustaw jako główne",
        remove: "Usuń zdjęcie",
      },
      durationOptions: { 7: "7 dni", 14: "14 dni", 30: "30 dni" },
      pickup: {
        question: "W jakiej formie klient odbiera towar?",
        crate: { label: "Gotowe do odbioru", sub: "zebrane przez rolnika" },
        selfHarvest: { label: "Zbiór samodzielny", sub: "klient zbiera z pola" },
      },
      // Karta podglądu „jak u klienta" używa teraz wspólnego komponentu OfferCard
      // (klucze browse.card.*); tu zostają tylko etykiety samego modala podglądu.
      preview: {
        cta: "Podgląd na żywo",
        title: "Podgląd oferty",
        note: "Tak Twoją ofertę zobaczy klient na liście i mapie.",
      },
      fields: {
        title: "Nazwa produktu",
        titlePlaceholder: "np. Jabłka Szampion",
        category: "Kategoria",
        categoryPlaceholder: "Wybierz kategorię",
        description: "Opis",
        unit: "Jednostka",
        unitPlaceholder: "Wybierz jednostkę",
        packageUnit: "Opakowanie liczone w",
        packageUnitPlaceholder: "kg czy sztuki?",
        packageAmount: "Ile w opakowaniu",
        pickupCrate: "Gotowe do odbioru",
        // {{unit}} = nazwa jednostki z bazy, np. „za kilogram" → „Cena za kilogram".
        // Wspólna baza etykiety obu cen; sposób odbioru doklejamy jako sufiks w jednej linii.
        price: "Cena {{unit}}",
        priceFallback: "Cena",
        priceCrateSuffix: "gotowe do odbioru",
        pickupSelfHarvest: "Zbiór samodzielny z pola",
        priceSelfHarvestSuffix: "samozbiór",
        quantity: "Dostępna ilość",
        minPurchase: "Minimalny zakup",
      },
      packageUnits: { kg: "kilogramy", piece: "sztuki" },
      saveDraft: "Zapisz szkic",
      publish: "Opublikuj ofertę",
      lockedByReservations: "Oferta ma rezerwacje bez zatwierdzonego odbioru — nie można jej teraz edytować.",
      locationRequired: "Aby opublikować ofertę, najpierw ustaw lokalizację gospodarstwa.",
      locationRequiredLink: "Ustaw lokalizację",
      save: "Zapisz zmiany",
      errors: {
        titleMin: "Nazwa musi mieć min. 2 znaki",
        titleMax: "Nazwa może mieć maksymalnie 40 znaków",
        categoryRequired: "Wybierz kategorię",
        unitRequired: "Wybierz jednostkę",
        pickupRequired: "Zaznacz przynajmniej jeden sposób odbioru",
        priceRequired: "Podaj cenę",
      },
    },
  },

  // === Moduł Farmer (publiczna strona gospodarstwa /rolnik/:slug) ===
  farmer: {
    hero: {
      eyebrow: "Gospodarstwo",
      titleHtml: "Oferty gospodarstwa <em>{{farm}}</em>",
    },
    message: "Napisz wiadomość",
    messageHint: "Napisz wiadomość do {{name}}",
    tabs: { offers: "Oferty", events: "Wydarzenia" },
    results: {
      countSuffix: "ofert tego gospodarstwa",
      eventsCountSuffix: "wydarzeń tego gospodarstwa",
      sort: { newest: "Najnowsze", cheapest: "Najtańsze" },
    },
    empty: "To gospodarstwo nie ma teraz aktywnych ofert.",
    emptyEvents: "To gospodarstwo nie ma jeszcze żadnych wydarzeń.",
    notFound: "Nie znaleziono takiego gospodarstwa.",
    backToCatalog: "Wróć do katalogu",
  },

  // === Moduł Browse (publiczny katalog ofert — strona główna) ===
  browse: {
    hero: {
      eyebrow: "Świeże zbiory w Twojej okolicy",
      titleHtml: "Co dziś <em>dojrzało</em> blisko Ciebie?",
      searchPlaceholder: "Czego szukasz? np. ziemniaki, jabłka, miód",
      locationPlaceholder: "Twoja miejscowość",
      searchCta: "Szukaj",
      clearSearch: "Wyczyść wyszukiwanie",
      clearLocation: "Wyczyść miejscowość",
      useMyLocation: "Użyj mojej lokalizacji",
      myLocationLabel: "Twoja lokalizacja",
      locationNotFound: "Nie znaleziono takiej miejscowości.",
      locationSearching: "Szukam miejscowości…",
      locationEmpty: "Brak podpowiedzi",
      locationHint: "Wpisz pełną nazwę miejscowości, aby lepiej dopasować podpowiedzi.",
      geocodeFailed: "Nie udało się ustalić lokalizacji. Spróbuj ponownie.",
      gpsFailed: "Nie udało się pobrać Twojej lokalizacji.",
    },
    filters: {
      title: "Filtry",
      clear: "Wyczyść",
      open: "Filtry",
      apply: "Filtruj",
      pickup: {
        label: "Sposób odbioru",
        crate: "Gotowe do odbioru",
        selfHarvest: "Zbiór samodzielny",
      },
      categories: { label: "Kategorie" },
      distance: {
        label: "Odległość",
        options: { 10: "10 km", 25: "25 km", 50: "50 km", 100: "100+" },
        needLocation: "Podaj miejscowość, aby filtrować po odległości",
      },
    },
    results: {
      // Liczba ofert renderowana osobno (pogrubiona) — tu sam sufiks, bez odmiany (MVP).
      countSuffix: "ofert w katalogu",
      sort: {
        nearest: "Najbliżej mnie",
        cheapest: "Najtaniej",
        newest: "Najnowsze",
      },
    },
    card: {
      favAdd: "Dodaj do ulubionych",
      favRemove: "Usuń z ulubionych",
      photoDot: "Pokaż zdjęcie {{n}}",
      untitled: "Twój produkt",
      reserve: "Zarezerwuj odbiór",
      pickupCrate: "do odbioru",
      pickupSelfHarvest: "z pola",
      or: "lub",
      // jednostka ceny, np. „/ kg”; gdy brak ceny w danym wariancie — placeholder
      noPrice: "cena u rolnika",
      showMore: "Rozwiń",
      showLess: "Zwiń",
    },
    reserve: {
      title: "Zarezerwuj odbiór",
      crate: "Gotowe do odbioru",
      selfHarvest: "Samodzielny zbiór",
      bothHint: "Możesz odebrać część gotową, a część zebrać sam — zaznacz oba sposoby i podaj ilości.",
      hint: "To luźna rezerwacja — rolnik ją potwierdzi. Płatność i odbiór ustalacie na miejscu.",
      cancel: "Anuluj",
      submit: "Rezerwuj",
      loginRequired: "Zaloguj się, aby zarezerwować odbiór.",
    },
    loading: "Ładowanie ofert…",
    error: "Nie udało się pobrać ofert. Spróbuj odświeżyć stronę.",
    empty: "Brak ofert w katalogu. Zajrzyj później — rolnicy dodają nowe zbiory każdego dnia.",
    emptyFiltered: "Brak ofert dla wybranych filtrów — poluzuj kryteria.",
    loadMore: "Pokaż więcej",
  },

  // === Moduł Offer (strona szczegółów oferty /oferty/:id) ===
  offer: {
    loading: "Ładowanie oferty…",
    notFound: "Nie znaleziono takiej oferty.",
    backToCatalog: "Wróć do ofert",
    close: "Zamknij",
    by: "Gospodarstwo",
    reserve: "Zarezerwuj odbiór",
    sections: {
      about: "O tej ofercie",
      where: "Gdzie odebrać",
      seller: "O sprzedawcy",
    },
    facts: {
      minPurchase: "Min. zakup",
      available: "Dostępność",
      package: "Opakowanie",
    },
    seller: {
      verified: "Sprzedawca",
      activeOffers: "Aktywnych ofert: {{count}}",
      message: "Napisz wiadomość",
      viewProfile: "Zobacz profil",
      farm: "O gospodarstwie",
      address: "Adres gospodarstwa",
      reputation: "Reputacja",
      reviews: "Opinii: {{count}}",
      readReviews: "Czytaj opinie",
      noReviews: "Brak opinii",
    },
    reviews: {
      title: "Opinie o {{name}}",
      empty: "Brak opinii",
    },
  },

  // === Moduł Messages (czaty klient ↔ rolnik; panel /konto/wiadomosci + modal z oferty) ===
  messages: {
    nav: "Wiadomości",
    list: {
      title: "Wiadomości",
      lead: "Twoje rozmowy z rolnikami i klientami.",
      empty: "Nie masz jeszcze żadnych rozmów.",
      withFarmer: "Czat z rolnikiem {{name}}",
      withCustomer: "Czat z klientem {{name}}",
      withDeleted: "Czat z usuniętym użytkownikiem",
      you: "Ty: ",
      noMessages: "Brak wiadomości",
      deletedUser: "Użytkownik usunięty",
      pickHint: "Wybierz rozmowę z listy, aby zobaczyć wiadomości.",
    },
    thread: {
      back: "Wróć do listy",
      placeholder: "Napisz wiadomość… (wpisz @, aby odwołać się do oferty rolnika)",
      nudge: "Nie podawaj numeru telefonu ani adresu — odbiór potwierdzasz kodem QR.",
      deletedMessage: "Wiadomość usunięta",
      send: "Wyślij",
      empty: "To początek Waszej rozmowy.",
      loadOlder: "Pokaż starsze",
    },
    mention: {
      unavailable: "oferta niedostępna",
    },
    compose: {
      title: "Do: {{name}}",
      offerHint: "Link do tej oferty zostanie dodany automatycznie.",
      placeholder: "Treść wiadomości…",
      send: "Wyślij",
      cancel: "Zamknij",
    },
    admin: {
      label: 'Administracja',
      lead: 'Wiadomości od administracji serwisu.',
      composer: { placeholder: 'Napisz odpowiedź…', send: 'Wyślij' },
    },
  },

  // === Moduł Announcements (zakładka /konto/ogloszenia — ogłoszenia systemowe dla usera) ===
  announcements: {
    title: 'Ogłoszenia',
    lead: 'Komunikaty od administracji serwisu.',
    empty: 'Brak ogłoszeń.',
    newBadge: 'Nowe',
    loadMore: 'Pokaż więcej',
  },

  // === Wspólny modal „Nie jesteś zalogowany" (rezerwacja, wiadomość) ===
  authRequired: {
    title: "Nie jesteś zalogowany",
    body: "Aby skorzystać z tej funkcji, zaloguj się lub załóż konto.",
    login: "Zaloguj",
    register: "Załóż konto",
    cancel: "Anuluj",
  },

  // === Wspólne etykiety jednostek (używane w katalogu i na stronie oferty) ===
  units: {
    // Krótka jednostka zawartości opakowania — do nawiasu „za opakowanie (0,9 kg)".
    packageShort: { kg: "kg", piece: "szt." },
  },

  // === Moduł Events (publiczna strona /wydarzenia) ===
  events: {
    hero: {
      eyebrow: "Spotkania prosto z pola",
      titleHtml: "Targi, dni otwarte i <em>wydarzenia</em> u rolników",
      searchPlaceholder: "Szukaj wydarzeń — np. dni otwarte, targi, zbiory",
      locationPlaceholder: "Twoja miejscowość",
    },
    filters: {
      title: "Filtry",
      open: "Filtry",
      apply: "Filtruj",
      clear: "Wyczyść",
      status: { label: "Status wydarzenia" },
      dateRange: {
        label: "Termin",
        placeholder: "Wybierz zakres dat",
        presets: { today: "Dziś", next7: "Najbliższe 7 dni" },
      },
      distance: {
        label: "Odległość",
        options: { 10: "10 km", 25: "25 km", 50: "50 km", 100: "100+" },
        needLocation: "Podaj miejscowość, aby filtrować po odległości",
      },
    },
    results: {
      countSuffix: "wydarzeń",
    },
    loading: "Ładowanie wydarzeń…",
    error: "Nie udało się pobrać wydarzeń. Spróbuj odświeżyć stronę.",
    empty: "Wkrótce znajdziesz tu lokalne wydarzenia — targi, dni otwarte i zbiory na żywo. Zajrzyj później.",
    emptyFiltered: "Brak wydarzeń dla wybranych filtrów — poluzuj kryteria lub zmień termin.",
  },

  // === Moduł ResetPassword (strona /reset-hasla — ustawienie nowego hasła) ===
  resetPassword: {
    eyebrow: "Nowe hasło",
    title: "Ustaw nowe hasło",
    description: "Wpisz nowe hasło do swojego konta.",
    password: { label: "Nowe hasło", placeholder: "••••••••" },
    confirmPassword: { label: "Powtórz hasło", placeholder: "wpisz hasło ponownie" },
    passwordDescription: "min. 8 znaków, cyfra i znak specjalny",
    submit: "Zmień hasło",
    backToLogin: "Wróć do <lnk>logowania</lnk>",
    // wejście bez tokenu w URL (niekompletny link)
    noToken: {
      eyebrow: "Coś nie gra",
      title: "Niekompletny link",
      description: "Brakuje tokenu w adresie. Poproś o nowy link do zmiany hasła.",
    },
    requestNew: "<lnk>Poproś o nowy link</lnk>",
    errors: {
      passwordMin: "Hasło musi mieć min. 8 znaków",
      passwordDigit: "Hasło musi zawierać cyfrę",
      passwordSpecial: "Hasło musi zawierać znak specjalny",
      passwordsMismatch: "Hasła nie są takie same",
      brokenLink: "Link wygląda na uszkodzony. Poproś o nowy link do zmiany hasła.",
      title: "Nie udało się zmienić hasła",
    },
  },

  // === Klucze zwracane przez backend (koperta { error, message, data }) ===
  api: {
    network: "Brak połączenia z serwerem. Sprawdź internet i spróbuj ponownie.",
    server: { error: "Coś poszło nie tak. Spróbuj ponownie za chwilę." },
    upload: {
      success: "Zdjęcie dodane.",
      failed: "Nie udało się przetworzyć zdjęcia. Spróbuj inne.",
      tooLarge: "Zdjęcie jest za duże (max 10 MB).",
      unsupportedType: "Nieobsługiwany format zdjęcia.",
    },
    auth: {
      registerSuccess:
        "Konto utworzone. Sprawdź skrzynkę i potwierdź adres — jeśli mail nie dotarł, użyj „wyślij link ponownie”.",
      emailTaken: "Ten adres e‑mail jest już zajęty.",
      displayNameTaken: "Ta nazwa jest już zajęta. Wybierz inną, żeby nie pomylono Cię z kimś innym.",
      // logowanie
      loginSuccess: "Zalogowano.",
      invalidCredentials: "Nieprawidłowy e‑mail lub hasło.",
      emailNotVerified: "Najpierw potwierdź adres e‑mail. Sprawdź skrzynkę lub wyślij link ponownie.",
      accountBlocked: 'To konto zostało zablokowane. Skontaktuj się z administracją.',
      sessionExpired: "Sesja wygasła. Zaloguj się ponownie.",
      logoutSuccess: "Wylogowano.",
      // weryfikacja adresu (zwracane przez /verify i /resend-verification)
      verifySuccess: "Adres e‑mail potwierdzony.",
      verifyInvalid: "Link weryfikacyjny jest nieprawidłowy lub został już użyty.",
      verifyExpired: "Link weryfikacyjny wygasł. Wyślij nowy.",
      resendSuccess: "Jeśli konto istnieje, wysłaliśmy nowy link weryfikacyjny.",
      unauthorized: "Zaloguj się, aby kontynuować.",
      forbidden: "Brak uprawnień do tej operacji.",
      // reset hasła
      forgotPasswordSuccess: "Jeśli konto istnieje, wysłaliśmy link do zmiany hasła.",
      resetSuccess: "Hasło zmienione. Możesz się teraz zalogować.",
      resetInvalid: "Link do zmiany hasła jest nieprawidłowy lub został już użyty.",
      resetExpired: "Link do zmiany hasła wygasł. Poproś o nowy.",
    },
    offers: {
      notFound: "Nie znaleziono oferty.",
      lockedByReservations: "Oferta ma rezerwacje bez zatwierdzonego odbioru — nie można jej teraz edytować.",
      invalidTransition: "Nie można zmienić statusu w ten sposób.",
      saved: "Zapisano ofertę.",
      published: "Oferta opublikowana.",
      archived: "Ofertę ukryto (zarchiwizowano).",
      restored: "Ofertę przywrócono.",
      deleted: "Ofertę usunięto.",
      photosFailed: "Ofertę zapisano, ale nie udało się zapisać zdjęć. Spróbuj dodać je ponownie w edycji.",
      locationRequired: "Najpierw ustaw lokalizację gospodarstwa, aby opublikować ofertę.",
    },
    offer: { notFound: "Nie znaleziono oferty." },
    farmer: { notFound: "Nie znaleziono gospodarstwa." },
    events: {
      created: "Wydarzenie zostało zapisane.",
      updated: "Zmiany zostały zapisane.",
      hidden: "Wydarzenie ukryte.",
      shown: "Wydarzenie znów widoczne.",
      deleted: "Wydarzenie zostało usunięte.",
      notFound: "Nie znaleziono wydarzenia.",
    },
    account: {
      profileSaved: "Zapisano profil.",
      passwordChanged: "Hasło zmienione. Inne urządzenia zostały wylogowane.",
      deleted: "Konto zostało usunięte.",
      wrongPassword: "Nieprawidłowe hasło.",
      displayNameTaken: "Ten nick jest już zajęty.",
      photoOwnership: "Nieprawidłowe zdjęcie.",
      photoInvalid: "Nieprawidłowe zdjęcie.",
      notFound: "Nie znaleziono konta.",
    },
    location: {
      saved: "Zapisano lokalizację.",
      geocodeFailed: "Nie udało się wyszukać adresu. Spróbuj ponownie.",
      geocodeQuery: "Podaj adres do wyszukania.",
      notFound: "Nie znaleziono lokalizacji.",
    },
    reservations: {
      created: "Zarezerwowano! Sprawdź szczegóły w panelu, w zakładce Rezerwacje.",
      offerUnavailable: "Ta oferta jest już niedostępna.",
      ownOffer: "Nie możesz zarezerwować własnej oferty.",
      methodUnavailable: "Ten sposób odbioru nie jest dostępny dla tej oferty.",
      notFound: "Nie znaleziono rezerwacji.",
      invalidState: "Nie można wykonać tej operacji dla tego statusu rezerwacji.",
      confirmed: "Rezerwacja potwierdzona.",
      rejected: "Rezerwacja odrzucona.",
      cancelled: "Rezerwacja wycofana.",
      fulfilled: "Potwierdzono odbiór.",
    },
    messages: {
      sent: "Wiadomość wysłana.",
      offerUnavailable: "Ta oferta jest niedostępna.",
      ownOffer: "Nie możesz napisać wiadomości do samego siebie.",
      conversationNotFound: "Nie znaleziono rozmowy.",
    },
    reviews: {
      created: "Dziękujemy! Opinia została zapisana.",
      updated: "Opinia zaktualizowana.",
      notEligible: "Opinię możesz wystawić dopiero po potwierdzonej rezerwacji u tego rolnika.",
      selfReview: "Nie możesz ocenić samego siebie.",
      notFound: "Nie znaleziono opinii.",
    },
    reports: {
      created: 'Dziękujemy — zgłoszenie przyjęte.',
      alreadyReported: 'Już zgłosiłeś tę treść.',
      ownContent: 'Nie możesz zgłosić własnej treści.',
      contentNotFound: 'Nie znaleziono treści.',
      closed: 'Zgłoszenia domknięte.',
    },
    broadcasts: {
      sent: 'Wysłano ogłoszenie do {{count}} odbiorców.',
      deleted: 'Ogłoszenie usunięte.',
      notFound: 'Nie znaleziono ogłoszenia.',
    },
    moderation: {
      hidden: 'Treść ukryta.',
      restored: 'Treść przywrócona.',
      deleted: 'Treść usunięta.',
    },
    admin: {
      notFound: "Nie znaleziono konta.",
      cannotActOnSelf: 'Nie możesz wykonać tej akcji na własnym koncie.',
      lastAdmin: 'To ostatni administrator — nie można go zdegradować ani usunąć.',
      promoteOnlyCustomer: 'Adminem można uczynić tylko konto klienta.',
      cannotBlockAdmin: 'Nie można zablokować administratora. Najpierw odbierz rolę admina.',
      userNotFound: 'Nie znaleziono użytkownika.',
      userBlocked: 'Konto zostało zablokowane.',
      userUnblocked: 'Konto zostało odblokowane.',
      userPromoted: 'Użytkownik został administratorem.',
      userDemoted: 'Odebrano rolę administratora.',
      userDeleted: 'Konto zostało usunięte.',
      cannotMessageAdmin: 'Nie można wysłać wiadomości do administratora.',
      messageSent: 'Wiadomość wysłana.',
    },
    validation: {
      failed: "Popraw zaznaczone pola.",
      event: {
        nameMin: "Nazwa musi mieć min. 2 znaki.",
        nameMax: "Nazwa może mieć maksymalnie 120 znaków.",
        dateRequired: "Podaj datę wydarzenia.",
        dateInvalid: "Podaj poprawną datę.",
        timeFormat: "Podaj godzinę w formacie GG:MM.",
        timeOrder: "Godzina „do” musi być późniejsza niż „od”.",
        timeFromRequired: "Podaj godzinę rozpoczęcia.",
        descriptionMax: "Opis jest za długi.",
        descriptionRequired: "Dodaj opis wydarzenia.",
        photo: "Nieprawidłowy adres zdjęcia.",
        photoRequired: "Dodaj zdjęcie wydarzenia.",
        photosMax: "Można dodać tylko jedno zdjęcie.",
        photoOwnership: "Zdjęcie nie należy do Ciebie.",
        scheduleMode: "Wybierz tryb harmonogramu.",
        scheduleMax: "Harmonogram może mieć maksymalnie 10 pozycji.",
      },
      email: { invalid: "Podaj poprawny adres e‑mail.", max: "Adres e‑mail jest za długi." },
      password: {
        required: "Podaj hasło.",
        min: "Hasło musi mieć min. 8 znaków.",
        max: "Hasło może mieć maksymalnie 72 znaki.",
        digit: "Hasło musi zawierać cyfrę.",
        special: "Hasło musi zawierać znak specjalny.",
      },
      token: {
        required: "Brak tokenu weryfikacyjnego.",
        max: "Token weryfikacyjny jest nieprawidłowy.",
      },
      displayName: {
        min: "Nazwa musi mieć min. 2 znaki.",
        max: "Nazwa może mieć maksymalnie 80 znaków.",
      },
      farmName: { max: "Nazwa gospodarstwa może mieć maksymalnie 160 znaków." },
      bio: { max: "Opis jest za długi." },
      role: { invalid: "Nieprawidłowa rola." },
      reservation: {
        offerRequired: "Wybierz ofertę do rezerwacji.",
        qtyRequired: "Podaj ilość przynajmniej dla jednego sposobu odbioru.",
        qtyPositive: "Ilość musi być dodatnia.",
        qtyMax: "Podana ilość jest zbyt duża.",
        messageMax: "Wiadomość jest za długa.",
      },
      message: {
        required: "Treść wiadomości nie może być pusta.",
        max: "Wiadomość może mieć maksymalnie 500 znaków.",
        targetRequired: "Brak adresata wiadomości.",
      },
      review: {
        farmerRequired: "Wybierz rolnika do oceny.",
        verdictRequired: "Wybierz ocenę: łapka w górę lub w dół.",
        commentMax: "Komentarz jest za długi.",
      },
      offer: {
        titleMin: "Nazwa musi mieć min. 2 znaki.",
        titleMax: "Nazwa może mieć maksymalnie 40 znaków.",
        categoryRequired: "Wybierz poprawną kategorię.",
        unitRequired: "Wybierz poprawną jednostkę.",
        descriptionMax: "Opis jest za długi.",
        packageRequired: "Dla „opakowania” podaj zawartość (kg/sztuki) i ilość.",
        packageAmount: "Podaj poprawną ilość w opakowaniu.",
        price: "Cena musi być dodatnia.",
        priceCrateRequired: "Podaj cenę dla odbioru gotowego.",
        priceSelfHarvestRequired: "Podaj cenę za zbiór samodzielny.",
        pickupRequired: "Zaznacz przynajmniej jeden sposób odbioru.",
        nonNegative: "Wartość nie może być ujemna.",
        duration: "Wybierz czas trwania oferty (7, 14 lub 30 dni).",
        photosMax: "Możesz dodać maksymalnie 3 zdjęcia.",
        photo: "Nieprawidłowe zdjęcie.",
      },
      location: {
        lat: "Nieprawidłowa szerokość geograficzna.",
        lng: "Nieprawidłowa długość geograficzna.",
        addressMax: "Adres jest za długi.",
        directionsMax: "Opis dojazdu jest za długi.",
        coordsRequired: "Ustaw pinezkę na mapie.",
      },
      report: {
        contentType: 'Nieprawidłowy typ treści.',
        contentId: 'Nieprawidłowa treść.',
        reason: 'Wybierz powód zgłoszenia.',
        commentMax: 'Komentarz może mieć maksymalnie 500 znaków.',
        status: 'Nieprawidłowy status domknięcia.',
      },
      broadcast: {
        audience: 'Wybierz odbiorców.',
        subject: 'Podaj temat.',
        subjectMax: 'Temat może mieć maksymalnie 160 znaków.',
        body: 'Podaj treść.',
        bodyMax: 'Treść może mieć maksymalnie 2000 znaków.',
      },
    },
  },

  // === Wspólny boks lokalizacji (oferta + wydarzenie) ===
  location: {
    where: "Gdzie",
    route: "Wyznacz trasę",
  },

  // === Moduł Favorites (strona /ulubione) ===
  favorites: {
    title: "Ulubione",
    intro: "Twoje zapisane oferty i wydarzenia.",
    empty: "Nie masz jeszcze ulubionych. Kliknij serce na ofercie lub wydarzeniu, aby je tu zapisać.",
    error: "Nie udało się pobrać ulubionych.",
    sections: {
      offers: "Oferty",
      events: "Wydarzenia",
    },
    overlay: {
      offerWithdrawn: "Oferta wycofana",
      eventHidden: "Wydarzenie ukryte",
      eventEnded: "Wydarzenie zakończone",
      remove: "Usuń z ulubionych",
    },
    deleted: {
      offer: "Ta oferta została usunięta.",
      event: "To wydarzenie zostało usunięte.",
      dismiss: "Usuń z ulubionych",
    },
  },

  // === Moduł Reports (zgłaszanie treści) ===
  reports: {
    button: 'Zgłoś',
    reasons: {
      spam: 'Spam',
      fraud: 'Oszustwo',
      offensive: 'Treści obraźliwe',
      misleading: 'Wprowadza w błąd / nieaktualne',
      other: 'Inne',
    },
    modal: {
      title: 'Zgłoś treść',
      reasonLabel: 'Powód',
      reasonPlaceholder: 'Wybierz powód',
      commentLabel: 'Komentarz (opcjonalnie)',
      commentPlaceholder: 'Opisz krótko problem…',
      submit: 'Wyślij zgłoszenie',
    },
  },

  // === Moduł Admin (panel administratora /admin/*) ===
  admin: {
    soon: 'Wkrótce',
    logout: 'Wyloguj się',
    roleBadge: 'Administrator',
    openMenu: 'Otwórz menu',
    nav: {
      overview: 'Przegląd',
      users: 'Użytkownicy',
      moderation: 'Moderacja',
      messages: 'Wiadomości',
      reports: 'Zgłoszenia',
      broadcasts: 'Ogłoszenia',
      audit: 'Audit log',
      stats: 'Statystyki',
      browse: 'Przeglądaj oferty',
    },
    overview: {
      title: 'Panel administratora',
      lead: 'Stąd zarządzasz użytkownikami, treściami i komunikacją w aplikacji. Kolejne moduły pojawią się wkrótce.',
    },
    users: {
      title: 'Użytkownicy',
      lead: 'Zarządzaj kontami: blokuj, usuwaj i nadawaj uprawnienia administratora.',
      search: 'Szukaj po nicku lub e-mailu',
      filter: { all: 'Wszyscy', farmer: 'Rolnicy', customer: 'Klienci', admin: 'Administratorzy', blocked: 'Zablokowani' },
      role: { farmer: 'Rolnik', customer: 'Klient', admin: 'Administrator' },
      status: { active: 'Aktywne', blocked: 'Zablokowane' },
      empty: 'Brak użytkowników dla wybranych kryteriów.',
      loadMore: 'Pokaż więcej',
      actions: { block: 'Zablokuj', unblock: 'Odblokuj', promote: 'Nadaj admina', demote: 'Odbierz admina', remove: 'Usuń konto', more: 'Więcej akcji', menuLabel: 'Zarządzaj kontem', message: 'Napisz wiadomość' },
      reputation: { up: 'Łapki w górę: {{count}}', down: 'Łapki w dół: {{count}}' },
      confirm: {
        block: { title: 'Zablokować konto?', body: 'Użytkownik nie zaloguje się, a jego oferty i wydarzenia znikną z katalogu. Akcja jest odwracalna.', confirm: 'Zablokuj' },
        unblock: { title: 'Odblokować konto?', body: 'Użytkownik odzyska dostęp, a jego treści wrócą do katalogu.', confirm: 'Odblokuj' },
        promote: { title: 'Nadać rolę administratora?', body: 'Konto stanie się systemowe: jego rezerwacje, opinie i wiadomości zostaną usunięte/zanonimizowane. Tej operacji nie da się cofnąć automatycznie.', confirm: 'Nadaj admina' },
        demote: { title: 'Odebrać rolę administratora?', body: 'Konto wróci do roli klienta.', confirm: 'Odbierz admina' },
        remove: { title: 'Usunąć konto na stałe?', body: 'Konto i jego dane zostaną trwale usunięte (zgodnie z RODO). Tej operacji nie można cofnąć.', confirm: 'Usuń konto' },
      },
    },
    moderation: {
      title: 'Moderacja treści',
      lead: 'Przeglądaj, edytuj i moderuj oferty oraz wydarzenia.',
      tabs: { offers: 'Oferty', events: 'Wydarzenia', reviews: 'Opinie' },
      search: 'Szukaj po tytule',
      status: { all: 'Wszystkie', draft: 'Szkice', scheduled: 'Zaplanowane', active: 'Aktywne', archived: 'Ukryte', finished: 'Zakończone' },
      empty: 'Brak treści dla wybranych kryteriów.',
      loadMore: 'Pokaż więcej',
      moderated: 'Zamoderowane',
      actions: { edit: 'Edytuj', hide: 'Ukryj', restore: 'Przywróć', remove: 'Usuń', menuLabel: 'Otwórz menu akcji' },
      reason: { label: 'Powód (opcjonalny)', placeholder: 'np. nieodpowiednie zdjęcie' },
      confirm: {
        hide: { title: 'Ukryć i zablokować?', body: 'Treść zniknie z katalogu. Właściciel będzie mógł ją poprawić, ale nie przywróci — o przywróceniu decydujesz Ty.', confirm: 'Ukryj' },
        restore: { title: 'Przywrócić treść?', body: 'Treść wróci do katalogu i pod kontrolę właściciela.', confirm: 'Przywróć' },
        remove: { title: 'Usunąć trwale?', body: 'Treść zostanie usunięta nieodwracalnie.', confirm: 'Usuń' },
      },
      eventsList: {
        hiddenBadge: 'Ukryte',
        visibility: {
          all: 'Wszystkie',
          visible: 'Widoczne',
          hidden: 'Ukryte',
          moderated: 'Zablokowane przez admina',
        },
      },
      reviews: {
        visibility: { all: 'Wszystkie', visible: 'Widoczne', hidden: 'Ukryte' },
        search: 'Szukaj: autor, rolnik lub treść',
        empty: 'Brak opinii.',
        state: { visible: 'Widoczna', hidden: 'Ukryta' },
        noComment: '— brak komentarza —',
        actions: { hide: 'Ukryj', restore: 'Przywróć', remove: 'Usuń' },
        selectAll: 'Zaznacz wszystkie na stronie',
        bulkDelete: 'Usuń zaznaczone ({{count}})',
        bulkConfirm: {
          title: 'Usunąć zaznaczone opinie?',
          body: 'Usuniesz {{count}} opinii(e) na stałe (kciuk + komentarz). Tej operacji nie można cofnąć.',
          confirm: 'Usuń zaznaczone',
        },
      },
    },
    messages: {
      title: 'Wiadomości',
      lead: 'Rozmowy administracji z użytkownikami.',
      empty: 'Brak rozmów.',
      pickConversation: 'Wybierz rozmowę z listy.',
      loadMore: 'Pokaż więcej',
      withUser: 'Czat z {{name}}',
      thread: 'Rozmowa',
      threadEmpty: 'Brak wiadomości — napisz pierwszą.',
      back: 'Wróć do rozmów',
      composer: { placeholder: 'Napisz wiadomość…', send: 'Wyślij' },
      youAs: 'Administracja ({{name}})',
      from: { admin: 'Administracja', user: 'Użytkownik' },
    },
    reports: {
      title: 'Zgłoszenia',
      lead: 'Treści zgłoszone przez użytkowników. Reaguj i domykaj zgłoszenia.',
      empty: 'Brak zgłoszeń.',
      status: { open: 'Otwarte', resolved: 'Rozpatrzone', dismissed: 'Odrzucone', all: 'Wszystkie' },
      type: { offer: 'Oferta', event: 'Wydarzenie', review: 'Opinia' },
      reportedCount: 'Zgłoszono {{count}}×',
      contentUnavailable: 'Treść niedostępna',
      expand: 'Pokaż zgłoszenia',
      collapse: 'Ukryj zgłoszenia',
      actions: { resolve: 'Rozpatrzone', dismiss: 'Odrzucone', hide: 'Ukryj', restore: 'Przywróć', remove: 'Usuń', edit: 'Edytuj' },
      loadMore: 'Pokaż więcej',
    },
    broadcasts: {
      title: 'Ogłoszenia',
      lead: 'Rozsyłaj komunikaty systemowe do użytkowników. Ogłoszenia są jednokierunkowe.',
      compose: {
        audienceLabel: 'Odbiorcy',
        audience: { all: 'Wszyscy', farmers: 'Rolnicy', customers: 'Klienci' },
        subjectLabel: 'Temat',
        subjectPlaceholder: 'Krótki tytuł ogłoszenia',
        bodyLabel: 'Treść',
        bodyPlaceholder: 'Treść ogłoszenia…',
        submit: 'Wyślij ogłoszenie',
      },
      historyTitle: 'Wysłane ogłoszenia',
      empty: 'Nie wysłano jeszcze żadnego ogłoszenia.',
      audienceBadge: { all: 'Wszyscy', farmers: 'Rolnicy', customers: 'Klienci' },
      author: 'Autor: {{name}}',
      delete: 'Usuń',
      confirmDelete: { title: 'Usuń ogłoszenie', body: 'Na pewno usunąć to ogłoszenie? Zniknie też z list użytkowników.', confirm: 'Usuń' },
      loadMore: 'Pokaż więcej',
    },
    audit: {
      title: 'Audit log',
      lead: 'Historia zdarzeń systemu — do diagnostyki i śledzenia nadużyć.',
      empty: 'Brak wpisów dla wybranych filtrów.',
      loadMore: 'Pokaż więcej',
      anonymized: '— (systemowe / konto usunięte)',
      filters: {
        action: 'Akcja',
        entityType: 'Typ',
        allActions: 'Wszystkie akcje',
        allEntities: 'Wszystkie typy',
        search: 'Szukaj po e-mailu',
        dateRange: 'Zakres dat',
        datePlaceholder: 'Od – do',
      },
      show: 'Pokaż',
      expand: 'Szczegóły',
      collapse: 'Zwiń',
      before: 'Przed',
      after: 'Po',
      noData: '—',
      ip: 'IP',
      userAgent: 'Przeglądarka',
      actions: {
        create: 'Utworzenie', update: 'Edycja', archive: 'Archiwizacja', restore: 'Przywrócenie',
        publish: 'Publikacja', hard_delete: 'Trwałe usunięcie', login: 'Logowanie', logout: 'Wylogowanie',
        register: 'Rejestracja', email_verify_sent: 'Wysłano link weryfikacyjny', email_verified: 'Potwierdzono e-mail',
        email_verify_resent: 'Ponowny link weryfikacyjny', password_reset_requested: 'Prośba o reset hasła',
        password_reset: 'Reset hasła', password_change: 'Zmiana hasła', account_delete: 'Usunięcie konta',
        block_user: 'Blokada konta', unblock_user: 'Odblokowanie konta', promote_to_admin: 'Nadanie admina',
        demote_from_admin: 'Odebranie admina', admin_message: 'Wiadomość administracji', moderate_hide: 'Ukrycie (moderacja)',
        moderate_restore: 'Przywrócenie (moderacja)', admin_edit: 'Edycja przez admina', broadcast: 'Ogłoszenie systemowe',
      },
      entities: {
        offer: 'Oferta', event: 'Wydarzenie', review: 'Opinia', user: 'Użytkownik',
        broadcast: 'Ogłoszenie', message: 'Wiadomość', reservation: 'Rezerwacja', photo: 'Zdjęcie',
      },
    },
  },

  // === Moduł EventDetail (publiczna strona wydarzenia) ===
  eventDetail: {
    byFarm: "{{name}}",
    sections: {
      about: "O wydarzeniu",
      program: "Program",
      offers: "Oferty na to wydarzenie",
    },
    offersEyebrow: "Kupisz na miejscu",
    attend: {
      count_one: "osoba bierze udział",
      count_few: "osoby biorą udział",
      count_many: "osób bierze udział",
      cta: "Biorę udział →",
      ctaJoined: "Bierzesz udział ✓ — Zrezygnuj",
      note: "Wstęp wolny · przyjdź o dowolnej porze w godzinach wydarzenia.",
    },
    notFound: "Nie znaleziono wydarzenia.",
    back: "Wróć do przeglądania",
  },
} as const;

export type PlResources = typeof pl;
