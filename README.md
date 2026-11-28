# SaaS Bootstrap / StackSharp

Szablon wspólnych funkcji SaaS. StackSharp jest pierwszą konfiguracją. Account to przestrzeń robocza, nie tożsamość logowania. Funkcje specyficzne dla produktu (w tym jego model danych) nie są częścią tego repozytorium.

## Uruchomienie lokalne

Wymagania: Docker z Compose v2 i `make`. Node.js 22+ jest potrzebny tylko do poleceń npm wykonywanych poza kontenerem.

```sh
make dev
# Otwórz http://localhost:5173
```

Compose uruchamia PostgreSQL, Firebase Auth Emulator, jednorazowy kontener migracji i seedu oraz Vite i Express z hot reloadem. Kliknij **Zaloguj się → Wejdź jako użytkownik demo**. `demo@example.test` jest `owner` w **Account demo** i `viewer` w **Zespół demo**. Opcja **Kontynuuj z Google** w emulatorze otwiera symulowane logowanie – można założyć lokalne tożsamości i sprawdzić zaproszenia bez prawdziwych kont Google. Produkcyjny build nie zawiera konfiguracji emulatora ani przycisku demo.

- Jeśli port jest zajęty: `cp .env.example .env` i zmień `WEB_DEV_PORT` lub `FIREBASE_DEV_PORT`. Domyślnie publiczne porty dev są przypięte do `127.0.0.1`.
- Przy zmianie zależności uruchom ponownie `make dev` (przebudowanie obrazów). Nowe migracje uruchom przez `docker compose -f compose.dev.yaml run --rm setup`.
- `make down` zatrzymuje środowisko i zachowuje bazę. `docker compose -f compose.dev.yaml down -v` **usuwa** lokalną bazę. Niestandardowe tożsamości emulatora są ulotne; seed przywraca stałe UID dla użytkowników demo. Aby zacząć całkowicie od nowa, usuń również wolumen bazy.

## Jak działa szablon

- `web/product.ts` zawiera nazwę, logo, kontakt, tekst strony głównej i politykę prywatności. Podmień SVG w `public/`, ustaw domenę w konfiguracji i uzupełnij politykę przed publikacją: tekst jest punktem wyjścia, nie kompletną informacją prawną.
- `web/consent.tsx` przechowuje wersjonowane preferencje w przeglądarce. Nie ma domyślnych trackerów. Opcjonalny skrypt lub dynamiczny import rejestruj w `integrations` pod odpowiednią kategorią i zapewnij funkcję zatrzymującą integrację i usuwającą jej opcjonalne dane. Nie dodawaj go do HTML ani importów wykonywanych bez zgody. Logowanie i zapis preferencji są funkcjami niezbędnymi. Podbij `consentVersion`, jeśli zmieniają się cele zgód.
- `POST /api/session` weryfikuje token Firebase i atomowo inicjuje użytkownika, jego osobisty account i członkostwo `owner`. Konflikt unikalnego UID czeka na zakończenie trwającej rejestracji; po rollbacku kolejna próba może ją ukończyć. `GET /api/me` zwraca profil, bieżące członkostwa, zaproszenia i domyślny account, ale tylko jeśli nadal można go otworzyć (w przeciwnym razie wybiera inny dostępny account lub profil).
- Jedno oczekujące zaproszenie przy pierwszym logowaniu jest przyjmowane automatycznie na podstawie zweryfikowanego e-maila. Przy kilku panel proponuje wybór; pozostałe i późniejsze zaproszenia można przyjmować w **Moje zaproszenia**. Nie wysyłamy wiadomości. Zaproszenie do roli `owner` jest niedozwolone; owner awansuje istniejącego członka w panelu.
- `server/permissions.ts` jest źródłem reguł ról (także dla przyszłych operacji na danych produktu). `scoped` w `server/app.ts` sprawdza aktualne członkostwo dla ścieżek `/api/accounts/:accountId/...`. Wyjątkiem jest przyjęcie zaproszenia: wymaga zweryfikowanego e-maila i pary account/ID zaproszenia, zanim istnieje członkostwo. Przy zapisie blokada wiersza accounta poprzedza odczyt uprawnień. Chroni zarówno ostatniego ownera, jak i wyścig przyjęcia z cofnięciem zaproszenia.
- Migracje: kolejne pliki `db/migrations/NNN_opis.sql`, bez edytowania już zastosowanych plików. Migrator stosuje brakujące wersje w transakcji i serializuje konkurencyjne uruchomienia. `server/seed.ts` działa tylko z projektem demo i Auth Emulatorem.

## Testy i walidacja

```sh
make test                             # izolowany PostgreSQL 16; baza znika po wykonaniu
npm ci
npm run typecheck
npm run build:web
npm run build:api

docker compose -f compose.dev.yaml config --quiet
docker compose -f compose.test.yaml config --quiet
docker compose --env-file .env.prod.example -f compose.prod.yaml config --quiet
terraform -chdir=infra fmt -check
terraform -chdir=infra init -backend=false
terraform -chdir=infra validate
```

Testy HTTP przechodzą przez Express i prawdziwe migracje PostgreSQL. Podmieniają tylko weryfikator zewnętrznych tokenów Firebase: testowane są roszczenia zwracane przez niego, nie ich podpis kryptograficzny. Integrację z Firebase Admin SDK można lokalnie sprawdzić logując się w uruchomionym `make dev`; realny provider Google wymaga projektu Firebase. Można też uruchomić `DATABASE_URL=... npm test` na osobnej, przeznaczonej do testów bazie – testy dodają rekordy, nie używaj bazy produkcyjnej.

## Pierwsze wdrożenie na GCP

1. **Firebase**: utwórz projekt, dodaj aplikację Web, w Authentication włącz dostawcę Google i ustaw e-mail wsparcia. W **Settings → Authorized domains** dodaj docelową domenę. Skopiuj `projectId`, `authDomain` (zwykle `<project>.firebaseapp.com`) oraz `apiKey` do konfiguracji. Klucz Web SDK znajduje się w bundlu i nie jest kluczem service accounta. Express weryfikuje podpis i projekt tokena za pomocą Firebase Admin SDK; w tym przepływie nie potrzebuje klucza prywatnego ani uprawnień do zarządzania użytkownikami. Produkcji nie uruchamiaj z emulatorem.
2. **GCP**: włącz billing. Uwierzytelnij operatora (`gcloud auth login` i `gcloud auth application-default login`). Włącz API poleceniem `gcloud services enable compute.googleapis.com iam.googleapis.com iap.googleapis.com oslogin.googleapis.com --project PROJECT_ID`. Operator Terraform potrzebuje praw tworzenia zasobów Compute, sieci i dedykowanego service accounta oraz prawa przypięcia go do VM. Operator wdrożeń potrzebuje dostępu IAP (`roles/iap.tunnelResourceAccessor`), OS Admin Login (`roles/compute.osAdminLogin`), odczytu instancji Compute i `roles/iam.serviceAccountUser` na service accouncie VM. Jeśli VM i użytkownik są w różnych organizacjach, sprawdź również wymagania OS Login dotyczące użytkowników zewnętrznych.
3. **VM i DNS**:
   ```sh
   cp infra/terraform.tfvars.example infra/terraform.tfvars
   # Ustaw project_id, zone, domain i opcjonalnie name, machine_type, postgres_disk_gb.
   terraform -chdir=infra init
   terraform -chdir=infra plan
   terraform -chdir=infra apply
   terraform -chdir=infra output dns_record
   ```
   Ustaw wskazany rekord **A** w DNS; usuń ewentualny rekord AAAA kierujący gdzie indziej. VM ma publiczny statyczny IPv4; SSH jest dostępne tylko przez IAP. Caddy korzysta z publicznego DNS i portów 80/443, aby uzyskać certyfikat. Zaczekaj na zakończenie skryptu startowego (na VM: `sudo journalctl -u google-startup-scripts.service`). Skrypt montuje oddzielny dysk na `/mnt/saas-data`, tworzy katalog PostgreSQL i instaluje Docker/Compose. Zabezpieczenie `prevent_destroy` blokuje przypadkowe usunięcie dysku przez Terraform. Zabezpiecz także stan Terraform, którego repozytorium nie przechowuje.
4. **Konfiguracja i wersja**:
   ```sh
   umask 077
   cp .env.prod.example .env.prod
   openssl rand -hex 32
   # Uzupełnij .env.prod (m.in. zapisz wygenerowane hasło PostgreSQL).
   make deploy VERSION=v0.1.0  # użyj istniejącego tagu lub SHA zapisanego commita
   ```
   Wartości `GCP_PROJECT_ID`, `GCP_ZONE`, `GCP_VM_NAME` i `DOMAIN` muszą odpowiadać Terraform i DNS. `FIREBASE_PROJECT_ID`, `FIREBASE_AUTH_DOMAIN`, `FIREBASE_WEB_API_KEY` pochodzą z projektu Firebase (nie muszą być w tym samym projekcie co VM). `POSTGRES_PASSWORD` ma 64 znaki hex; zachowaj to samo hasło przy kolejnych wdrożeniach. Zmiana zmiennej po inicjalizacji bazy nie rotuje hasła w PostgreSQL. `DEPLOY_ENV_FILE` pozwala wskazać inny plik lokalny; ma to być zaufana konfiguracja zgodna ze składnią Bash i Compose. Nigdy nie commituj `.env.prod`.

Wdrożenie używa wyłącznie plików ze wskazanego commita Git. Docker Engine 28+ z Compose i Buildx buduje na laptopie obrazy `linux/amd64` (na ARM wymagane wsparcie emulacji), po czym `gcloud compute scp` przesyła je przez IAP. Na VM operacje wykonuje `sudo`, a konfiguracje wydań są chronione pod `/opt/saas-bootstrap/releases`. Skrypt sprawdza, czy dysk jest zamontowany, uruchamia PostgreSQL, migruje schemat i aktualizuje usługi. Ostatnia kontrola to odpowiedź `{"ready":true}` z `https://<domena>/api/ready` z laptopa. Caddy serwuje frontend i kieruje `/api` do Expressa; PostgreSQL nie ma publikowanego portu i jest tylko w wewnętrznej sieci Compose. Nie ma wymogu CI ani rejestru obrazów.

To wdrożenie na jedną VM, bez HA i bez gwarancji braku przerwy. Przed migracją rób i testuj kopie PostgreSQL poza VM (np. `pg_dump` oraz odtwarzanie); trwały dysk nie jest kopią zapasową. Przy błędzie najpierw sprawdź logi Compose i migracji. Powrót przez `make deploy VERSION=<poprzednie-wydanie>` ma sens tylko przy zgodności poprzedniej aplikacji z nowym schematem; skrypt nie cofa SQL. Regularnie usuwaj niepotrzebne obrazy/wydania po potwierdzeniu nowej wersji. Po pierwszym wdrożeniu wykonaj ręczny test rzeczywistego logowania Google, rejestracji i powrotu do panelu.
