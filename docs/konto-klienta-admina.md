# CO MAM
Obecnie w aplikacji już jest rejstracja, logowani i zmiana hasła. Po zalogowaniu jest dostępny panel rolnika.

# CO TRZEBA DOROBIĆ
Trzeba dorobić panel klienta, po zalogowaniu. Będzie on bardzo podobny do tego co posiada panel rolnika. Poniżej przedstawiam kolejne pozycje w nawigacji.

## Przegląd
W panelu rolnika zostawiamy jak jest + dodajemy rezerwacje, które zgłosili klienci. W panelu klienta natomiast wyświetlamy tylko rezerwacje które dokonał. W obu przypadkach na samej górze najnowsze rezerwacje w tej części 5 najnowszych rezerwacji z przyciskiem zobacz więcej. Do zaprojektowania boksu rezerwacji użyj skila frontend-design. Od siebie dodam, że taka rezerwacja powinna zwierać co jest zarezerwowane w jakich ilościach i przycisk do pokazania kodu QR rezerwacji na modalu. Rolnik taki kod QR może sobie zeskanować i na osobnej stronie ma podgląd rezerwacji. Wynika z tego że rezerwacja musi mieć osobną stronę.

## Oferta
Wyświetlana tylko w przypadku konta rolnika, podobnie jak dodaj ofertę. Zwykły klient nie powinien mieć od niej dostępu.

## Wydarzenia
W panelu rolnika trzeba to rozdzielić na dwie zakładki. Wydarzenia któe sam organizuje, oraz na takie w któych sam chce wziąć udział. Natomiast klient widzi tylko wydarzenia (bez zakładek) w któych chce wziąć udział. Sortowania według daty od tych rozpoczynających się najwcześniej do zakończonych. W przypadku dodawnia wydarzenia przez rolnika formularz omówimy później.

## Opinie
Podobnie jak wydarzenia. Rolnik ma dwie zakładki, Opinie napisane o nim samym, opinie któe napisał. Klient opinie tylko które napisał, bez zakładek. Sortowanie najnowsza opinia na samej górze. 

## Lokalizacja
W panelu rolnika zostaje jak jest. W przypadku panelu klienta ukrywamy pole "Dojazd (opcjonalnie)"

## Ustawienia
W panelu rolnika zostaje jak jest. W panelu klienta ukrywamy "Nazwa gospodarstwa" oraz "O gospodarstwie"

## Przegląd oferty
W obu typu kontach pozostaje.

# CEL
Na stronie głównej mam wyświetlanie ofert z bazy. Teraz czas na połączenie klienta z farmerem. W większości panel klienta jak i również panel farmera w większości będą bardzo podobne. A chcę połączyć stronę frontową, głównie akcję rezerwacji i opinie, z panelami. 

## Dylemat
Mam tylko dylemat kiedy klient może wystawić opinię. W aplikacji brak potwierdzenia tranzakcji. Rolnik też nie zawsze musi skanować kod QR. Jedynym moim pomysłem jest, że opinie może wystawić tylko klient posiadający konto oraz taki który dokonał rezerwacji u rolnika. Pytanie teraz jak często klient może dokonywać oceny rolnika?

# CO PROGRAMUJEMY
W tym miejscu chciałbym zaprogramować nawigacje tak aby działały w pełni w każdym panelu. Na obecną chwilę nie wszystko jeszcze działa na froncie, na przykład rezerwacje, więc aby widzieć jak działa panel użytkowników trzeba zrobić mock danych. Później podepniemy API i faktyczne dane. Będziemy robić to wszystko kolejno.

Kolejność kroków podłączania API:
- zarezerwój odbiór ta opcja tylko dla zalogowanych klientów lub rolników, po kliknięciu wyskakuje modal z ilością i przyciskiem rezerwój
- następnie w panelu rezerwacja - wystaw opinię rolnikowi. Opinia to również modal. Krótki tekst plus dwa przyciski Łapka w górę oraz w dół. Tylko należy pamiętać o dylemacie.

# KONTO TESTOWE
Na potrzeby testów stwórz sobie konto klienta a jego dane zapisz w pliku CLAUDE.md, podobnie jak konto testowe rolnika.