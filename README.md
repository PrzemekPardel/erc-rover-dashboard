# ExpANSe i trANSit: dashboardy projektu

Dwie strony statyczne zasilane arkuszem Google z tablicą Kanban projektu łazika ExpANSe (ERC-R27) i drona trANSit (ERC-R27-DRON).

| Strona | Adres | Przeznaczenie |
|---|---|---|
| Dashboard publiczny | `/` | Postęp budowy, podsystemy, etapy i ruchomy model 3D. Ekran uczelniany, udostępnianie. |
| Panel kierownika | `/kierownik/` | Przydzielanie zadań, backlog, zespół, terminy. Wymaga klucza dostępu. |

Źródłem danych jest arkusz. Strony odczytują go i zmieniają przez skrypt `skrypt/Kod.gs`, uruchomiony w arkuszu jako aplikacja internetowa.

## Uruchomienie

### 1. GitHub Pages

Settings > Pages > Build and deployment: źródło „Deploy from a branch”, gałąź `main`, katalog `/ (root)`. Strona jest dostępna po około minucie pod adresem https://expanserover.org (domena zapisana w pliku `CNAME`, wpisy DNS w OVHcloud). Do czasu podłączenia arkusza dashboard publiczny pokazuje stan zapisany w `dane/stan.json`.

### 2. Skrypt w arkuszu

1. W arkuszu otwórz Rozszerzenia > Apps Script.
2. Zastąp zawartość pliku `Kod.gs` treścią [skrypt/Kod.gs](skrypt/Kod.gs) i zapisz.
3. Wybierz Wdróż > Nowe wdrożenie, typ „Aplikacja internetowa”. Ustaw „Wykonaj jako: ja” oraz „Kto ma dostęp: Każdy”. Wariant „Każdy, kto ma konto Google” nie działa, ponieważ skrypt wymaga wtedy logowania.
4. Zatwierdź uprawnienia i skopiuj adres kończący się na `/exec`.
5. Wpisz adres w pliku [js/config.js](js/config.js) jako wartość `API_URL`.

Po zmianie kodu skryptu wybierz Wdróż > Zarządzaj wdrożeniami > Edytuj > Nowa wersja. Adres pozostaje ten sam.

Listę podsystemów i skróty identyfikatorów zadań skrypt czyta z karty Ustawienia (kolumny Podsystemy i Skrót). Nowy podsystem wystarczy dopisać w arkuszu, bez zmiany kodu.

### 3. Dostęp do panelu

Odśwież arkusz. W menu Kanban wybierz „Dodaj koordynatora”, wpisz osobę i przekaż jej wyświetlony klucz. Klucz jest pokazywany jeden raz. Menu pozwala też cofnąć dostęp.

W tym samym menu wybierz „Włącz dzienny zapis postępu”, aby karta Historia była uzupełniana codziennie.

## Kapitanowie i kroki

Karta Kapitanowie zawiera role, ich zakres i przypięte osoby. Kolumna Kapitan w karcie Zadania wskazuje, kto opiekuje się zadaniem, a kolumna Krok numeruje zadania każdego kapitana według kolumny Kolejność. Widok Kapitanowie w panelu pokazuje krok na teraz, dwa następne i całą drogę. Krok na teraz to pierwszy niewykonany, który na nic nie czeka.

## Ekran uczelniany

Otwórz dashboard publiczny w trybie pełnoekranowym (F11). Dane odświeżają się samoczynnie. Jeżeli system ma wyłączone animacje, dopisz do adresu `?ruch=1`.

## Nazwy i logo

Wersja konstrukcji, opiekun naukowy, adres kontaktowy i logotypy partnerów są zapisane w `index.html`. Po zmianie wersji łazika należy poprawić akapit `kody`. Logo kolejnego partnera, w wersji na ciemne tło, umieszcza się w katalogu `grafika/` i dopisuje w elemencie `logotypy`, a pasek sam powiela zestaw i się przesuwa.

## Zakres danych publicznych

Skrypt udostępnia bez klucza: numer, nazwę, status, podsystem, etap i punkty zadań, terminy etapów, datę zawodów, komunikat oraz historię postępu. Nie udostępnia nazwisk, opisów, uwag ani linków do zasobów. Klucze koordynatorów są przechowywane w arkuszu wyłącznie jako skróty SHA-256. Klucza nie należy umieszczać w repozytorium.

Postęp jest równy sumie punktów zadań „Gotowe” podzielonej przez sumę punktów wszystkich zadań.

Widok „Paczki z częściami” odczytuje stan z nazw zadań w postaci „Paczka A: zamówienie części (…)”, „Paczka A: druk 3D (…)”, „Paczka A: pozostałe elementy (…)” i „Paczka A: montaż (…)”, a dla paczek bez wydruków „Paczka F: skompletowanie (…)”. Zmiana początku nazwy usuwa paczkę z widoku.

## Praca nad kodem

```
python3 -m http.server 8000      # podgląd pod adresem http://localhost:8000
node --test testy/*.test.*js        # testy skryptu, stanu paczek i znaczników wersji
node narzedzia/wersja.mjs        # przed publikacją: znaczniki ?v= w adresach plików
```

Model 3D (`model/`) powstaje z dokumentacji w repozytorium `erc-rover`. Po zmianie konstrukcji należy go zbudować ponownie:

```
pip install cadquery trimesh numpy
python3 narzedzia/zbuduj_model.py ../erc-rover
```

Biblioteka three.js r170 (licencja MIT) i krój Barlow Semi Condensed (licencja OFL) są dołączone do repozytorium.
