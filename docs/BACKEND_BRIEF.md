# Бриф по бэкенду для сайта ThaiNest

> Сводка технического аудита `fazwaz-tg-bot`, `../fazwaz-backend` и `../fazwaz-parser` на декабрь 2026.
> Источник истины по HTTP-контракту — [`openapi/fazwaz-api.yaml`](../openapi/fazwaz-api.yaml) (снимок `../fazwaz-backend/openapi.yaml`).

## 1. Что уже есть

```text
Telegram (client bot) ──long polling──> fazwaz-tg-bot ──HTTP 127.0.0.1:8080──> fazwaz-api (Go)
Telegram (manager bot) <──уведомления──      │                                   │
                                             │ локальная очередь                 ├─ catalog.db (read-only) ← fazwaz-parser
                                             └─ bot-state.db (SQLite)            ├─ analytics.db (чтение/запись)
                                                                                 └─ /srv/fazwaz/images (фото на диске)
```

- `fazwaz-api` (`fazwaz-backend/cmd/api`) — Go HTTP API, слушает `127.0.0.1:8080`, **без авторизации**, рассчитан только на loopback.
- Каталог — SQLite `fazwaz.db` (`mode=ro, query_only`); при обновлении файл подменяется при остановленном API.
- Аналитика — отдельная SQLite `analytics.db` (миграции при старте backend).
- `fazwaz-tg-bot` — клиентский и менеджерский боты; локальная очередь заявок `bot-state.db`.
- Ограничение: параллельно может работать только один экземпляр бота (важно, если сайт и бот делят очередь уведомлений).

Переменные backend (`/etc/fazwaz/api.env`):

| Переменная            | По умолчанию                  | Смысл         |
| --------------------- | ----------------------------- | ------------- |
| `FAZWAZ_ADDR`         | `127.0.0.1:8080`              | адрес HTTP    |
| `FAZWAZ_DB`           | `/srv/fazwaz/db/fazwaz.db`    | база каталога |
| `FAZWAZ_IMAGES_ROOT`  | `/srv/fazwaz/images`          | корень фото   |
| `FAZWAZ_ANALYTICS_DB` | `/srv/fazwaz/db/analytics.db` | аналитика     |

При старте backend проверяет русскую сборку каталога: `runs.notes` последней записи содержит `(lang=ru)`.

## 2. Каталог (`fazwaz.ru.db`)

Источник: `../fazwaz-parser/output/fazwaz.ru.db`, фото: `../fazwaz-parser/output/full.images` (на VPS `/srv/fazwaz/images`).
На момент аудита: **1000 объявлений, 18 614 фото, 3 района, 17 подрайонов, 384 проекта, 168 удобств, 28 видов, 6 887 nearby-мест**. Цены уже в **RUB/мес**, `currency='RUB'`, русские названия и описания.

Ключевые таблицы (полная схема — `../fazwaz-parser/schema.sql`):

- `listings` — `unit_id` (PK), `title`, `description`, `property_type` (`condo|villa|house|apartment|townhouse|penthouse`), `monthly_price`, `currency`, `price_thb`, `price_thb_currency`, `bedrooms` (0 = студия), `bathrooms` (шаг 0.5), `floor_area`, `land_area`, `floor_number`, `total_floors`, `furnishing` (`fully_furnished|partly_furnished|unfurnished`), `construction_year`, `project_id`, `min_lease_months`, `pet_policy` (`not_allowed|all_pets|dogs_allowed|cats_allowed|unknown`), `availability_status` (`available_now|from_date|check_availability|unknown`), `availability_date`, `deposit_amount`, `deposit_currency` (`RUB|THB`), `district_id`, `subdistrict_id`, `address`, `latitude`, `longitude`, `url`, `cover_photo_id`, `run_id`, `field_sources`, `quality_flags`.
- `districts` (`id, slug, name`), `subdistricts` (`id, district_id, name`), `projects` (`id, name`).
- `photos` (`id, unit_id, idx, rel_path, url, bytes, content_type, sha256`); на диске `FAZWAZ_IMAGES_ROOT + rel_path`, обычно `{unit_id}/{n}.webp`.
- `amenities` + `listing_amenities`, `views` + `listing_views`, `project_amenities` + `project_amenity_links`.
- `listing_nearby` — `name, distance_m, travel_minutes, travel_mode (walk|drive), latitude, longitude, position`.
- `runs` — метаданные сборки каталога.

Важные ограничения:

- API **не отдаёт** `url` объявления, исходные ссылки, `price_thb`, `field_sources`, `quality_flags`.
- Депозит приходит только при `deposit_currency='RUB'`, иначе `null`.
- Тексты в API очищены от URL и обрезаны (`cleanText`), источник объявления недоступен.
- Фильтры API: `district_id`, `subdistrict_id`, `property_type`, `price_min`, `price_max`, `bedrooms`. Геопоиска по координатам пока нет (координаты есть в детальной карточке).
- Каталог заменяемый: `unit_id` — единственный стабильный ключ ссылок. Ссылки на фото — только `/media/{unit_id}/{idx}`, не физический путь.
- В API попадают только объявления русской сборки.

## 3. HTTP API (`fazwaz-api`)

Ошибки всегда: `{"error":{"code":"...","message":"..."}}`.

HTTP-особенности:

- `Content-Type: application/json; charset=utf-8`, `Cache-Control: no-store` у API.
- JSON-тело: обязателен `Content-Type: application/json`, максимум **16 КиБ**, только описанные поля (лишние → 400), ровно один JSON-объект.
- Заголовки ≤16 КиБ; контекст запроса 10 с; сервер: ReadHeader 5s, Read 10s, Write 20s, Idle 60s.
- Неизвестный маршрут → `404 not_found`; неподдерживаемый метод → `405 method_not_allowed` + `Allow`.
- Query: `district_id`, `subdistrict_id`, `property_type`, `bedrooms` можно повторять (до 100 значений, внутри параметра «ИЛИ», между параметрами «И»). Остальные параметры — только одним непустым значением. Неизвестные параметры → `400 invalid_parameters`.
- Ошибки БД → `503 database_unavailable`, внутренние → `500 internal_error`.

### Эндпоинты

| Метод и путь                      | Назначение                                          |
| --------------------------------- | --------------------------------------------------- |
| `GET /health`                     | Проверка обеих БД → `{"status":"ok"}` или 503       |
| `GET /api/v1/listings`            | Поиск/список объявлений                             |
| `GET /api/v1/listings/{unit_id}`  | Детальная карточка + все фото                       |
| `GET /api/v1/filters`             | Значения фильтров и счётчики для текущей выборки    |
| `POST /api/v1/clients/start`      | Регистрация/обновление клиента + событие `start`    |
| `POST /api/v1/events`             | События `search`, `listing_open`, `contact_manager` |
| `POST /api/v1/requests`           | Заявка на аренду + задания уведомлений              |
| `GET /api/v1/notifications/next`  | Бот менеджеров забирает задание (или `null`)        |
| `POST /api/v1/notifications/{id}` | Бот фиксирует результат доставки                    |

### `GET /api/v1/listings`

Query:

- фильтры: `district_id` (повторяемый, >0), `subdistrict_id` (повторяемый, >0), `property_type` (повторяемый, enum), `bedrooms` (повторяемый, ≥0, 0 = студия), `price_min` (≥0, RUB/мес), `price_max` (≥0, `price_min <= price_max`);
- пагинация: `page` 1–1 000 000 (по умолчанию 1), `page_size` 1–100 (по умолчанию 20);
- сортировка: `sort=price_asc|price_desc` (по умолчанию `price_asc`), при равной цене — `unit_id ASC`.

Ответ `200`:

```json
{
  "items": [
    {
      "unit_id": 12345,
      "title": "...",
      "description_excerpt": "... или null, до 280 символов",
      "property_type": "condo",
      "property_type_label": "Кондо",
      "price": 75000,
      "currency": "RUB",
      "district_id": 1,
      "district": "Район",
      "subdistrict_id": 2,
      "subdistrict": "Подрайон",
      "bedrooms": 1,
      "bathrooms": 1,
      "floor_area": 40,
      "photo_count": 8,
      "photos": [{ "idx": 0, "path": "/srv/fazwaz/images/12345/0.webp" }]
    }
  ],
  "total": 1,
  "page": 1,
  "page_size": 5
}
```

- `photos` — до 5 штук, главное фото первым; **`path` — абсолютный локальный путь, наружу его отдавать нельзя**.
- `description_excerpt` — до 280 символов, `null` если пусто.
- `photos[].idx` — исходный индекс позиции.

### `GET /api/v1/listings/{unit_id}`

`unit_id` — положительный int64, query-параметры запрещены. Ответ `200`:
`unit_id, title, description` (nullable), `property_type, property_type_label, price, currency, bedrooms, bathrooms, floor_area, land_area` (nullable), `floor_number`, `total_floors`, `furnishing`, `construction_year`, `project`, `min_lease_months`, `pet_policy`, `availability_status`, `availability_date`, `deposit_amount`, `deposit_currency`, `district_id, district, subdistrict_id, subdistrict`, `address`, `latitude, longitude`, `photo_count`, `photos` (все фото), `amenities[]`, `views[]`, `project_amenities[]`, `nearby[]{name, distance_m, travel_minutes, travel_mode, latitude, longitude}`.

Ошибки: `404 listing_not_found`, `400 invalid_unit_id` / `invalid_parameters`.

### `GET /api/v1/filters`

Принимает те же фильтры, без пагинации/сортировки. Ответ:

```json
{
  "districts": [{ "value": 1, "label": "Район", "count": 100 }],
  "subdistricts": [
    { "value": 2, "label": "Подрайон", "count": 50, "district_id": 1 }
  ],
  "property_types": [{ "value": "condo", "label": "Кондо", "count": 70 }],
  "bedrooms": [
    { "value": 0, "label": "Студия", "count": 10 },
    { "value": 1, "label": "1 спальня", "count": 40 }
  ]
}
```

**Важно:** переданные фильтры применяются ко всем измерениям, включая само измерение. Это счётчики текущей выборки, а не независимые фасеты: чтобы снять выбранный фильтр, следующий запрос шлют без него. Нулевые варианты не возвращаются.

### `POST /api/v1/clients/start`

```json
{
  "telegram_user_id": 123456789,
  "username": "guest",
  "first_name": "Иван",
  "last_name": null,
  "update_id": 55,
  "source": "source1"
}
```

- `telegram_user_id` обязателен, >0.
- `username/first_name/last_name` — строки ≤256 рун или `null`; отсутствие/`null` сохраняет старое значение, пустая строка обновляет.
- `source` — `^[A-Za-z0-9_-]{1,64}$` (deep-link Telegram).
- `update_id` >0 — идемпотентность: повтор для того же клиента возвращает исходное событие `start`.

Ответ `200`: `{"client": {...}, "event": {...}}`. `client`: `id, telegram_user_id, username, first_name, last_name, created_at, updated_at` (RFC3339Nano UTC). `event`: `id, client_id, event_type, unit_id (null), occurred_at, source?`.

### `POST /api/v1/events`

Тело: `telegram_user_id`, `event_type`, опционально `update_id`, `result_count`, `filters`, `unit_id`.

- `search` — обязательны `filters` (`SearchFilters`), `unit_id` нельзя, `result_count` ≥0 опционален;
- `listing_open | contact_manager` — обязателен `unit_id` >0, `filters` и `result_count` нельзя.
- Клиент должен быть зарегистрирован через `/clients/start`, иначе `404 unknown_client`.
- Повтор `update_id` для пары `(client, event_type)` возвращает исходное событие.
- Ответ `201 {"event": {...}}`.

`SearchFilters` (JSON): `district_id`, `subdistrict_id`, `district_ids[]`, `subdistrict_ids[]`, `property_type`, `property_types[]`, `price_min`, `price_max`, `bedrooms`, `bedroom_counts[]`, `sort`.

### `POST /api/v1/requests`

Тело — `RentalRequest` + `manager_ids[]`:

```json
{
  "telegram_user_id": 123456789,
  "submission_key": "32 hex-символа",
  "manager_ids": [111, 222],
  "unit_id": 12345,
  "username": "guest",
  "first_name": "Иван",
  "last_name": "...",
  "phone": "+79990000000",
  "filters": {
    "price_min": 65000,
    "price_max": 110000,
    "bedrooms": 1,
    "sort": "price_asc"
  },
  "check_in": "2027-01-10",
  "check_out": "2027-02-10",
  "rental_term": "1 год"
}
```

Правила:

- `filters` обязателен и валидируется как поиск.
- `unit_id` опционален: без него — общая заявка на подбор; с ним сервис сохраняет snapshot (`listing_title`, `monthly_price`, `address`). Если объявление не найдено — `404 listing_not_found`.
- `phone` опционален, regex `^\+?[0-9]{5,20}$`; имя/фамилия/username ≤256 рун.
- Даты: либо обе `check_in`/`check_out` (`YYYY-MM-DD`, выезд > заезда), либо `rental_term` (≤120 символов), либо ничего. Комбинации запрещены. При первой записи `check_in` не раньше сегодняшней даты по Пхукету (UTC+7), иначе `400 past_check_in`. При повторе существующей заявки дата не перепроверяется.
- `submission_key` — `^[a-f0-9]{32}$`. Для новой заявки обязательны уникальные положительные `manager_ids`.
- Идемпотентность: тот же `telegram_user_id` + `submission_key` и те же данные → `200` с прежней квитанцией; изменённые данные → `409 submission_conflict`.
- В транзакции: создаётся `rental_requests`, обновляются поля клиента (username/имя/фамилия/`phone`) и создаётся по строке `request_notifications` на каждого `manager_id`.
- Ответ `200`: `{"id": 1, "listing_title": "...|null", "monthly_price": 75000|null, "address": "...|null"}`.
- Ошибки: `400 invalid_body`, `400 past_check_in`, `404 unknown_client`, `404 listing_not_found`, `409 submission_conflict`.

### Уведомления менеджерам

- `GET /api/v1/notifications/next` → `{"id":5,"recipient_id":111,"attempts":0,"request":{...RentalRequest...},"receipt":{...}}` или `null`.
- Выбираются `status='pending'`, `next_attempt_ns <= now`, с учётом rate-limit получателя (`telegram_429`).
- `POST /api/v1/notifications/{id}` — тело `{attempts, status: pending|delivered|failed, delay_seconds, error?}`; обновление только при совпадении `attempts`. Для `pending` `delay_seconds > 0`.
- Отправку в Telegram делает бот (`notifications.go`); backend только хранит очередь. Для сайта это паттерн: заявка → задания уведомлений → воркер.

## 4. База аналитики (`analytics.db`)

Создаётся backend’ом, миграции встроены (`migrations/0001…0004_*.sql`), WAL, `synchronous=FULL`, `foreign_keys=ON`, `busy_timeout=5000`, один коннект (`SetMaxOpenConns(1)`), `BEGIN IMMEDIATE`. Время — Unix-ns UTC, в JSON RFC3339Nano UTC.

- `clients`: `id, telegram_user_id INTEGER NOT NULL UNIQUE, username, first_name, last_name, phone, created_at_ns, updated_at_ns`.
- `events`: `id, client_id, event_type IN ('start','search','listing_open','contact_manager'), unit_id, occurred_at_ns, source, filters (JSON SearchFilters), update_id, result_count`; частичный уникальный индекс `(client_id, event_type, update_id) WHERE update_id IS NOT NULL`.
- `rental_requests`: `id, client_id, submission_key, unit_id, listing_title, monthly_price, address, username, first_name, last_name, phone, filters, check_in, check_out, rental_term, created_at_ns, UNIQUE(client_id, submission_key)` + CHECK на даты.
- `request_notifications`: `id, request_id, recipient_id, status IN ('pending','delivered','failed'), attempts, next_attempt_ns, updated_at_ns, last_error, UNIQUE(request_id, recipient_id)`.

Для сайта нужна отдельная веб-аналитика/сессии (см. раздел 7).

## 5. Локальная очередь бота (`bot-state.db`)

Не часть сайта, но важно для модели надёжности: `submissions(key PK, telegram_id, payload, state draft|pending|done, attempts, next_attempt_ns, updated_at_ns, notice)`. Бот сначала пишет `pending` в SQLite, потом подтверждает update Telegram; фоновый воркер шлёт `POST /api/v1/requests`, ретраит временные ошибки с backoff (до 60 с). **Работать может только один экземпляр бота.**

## 6. Что умеет бот (что сайт должен повторить)

1. `/start` → регистрация через `/clients/start`, источник из deep-link `?start=source` попадает в `events.source`.
2. Поиск: корзины бюджета до 65к, 65–110к, 110–225к, 225к+ ₽/мес или «любой»; спальни (включая студию), тип жилья, районы и зависимые подрайоны; сортировка по цене; пагинация.
3. Карточка списка: до 5 фото; детальная: все фото и полное описание.
4. События: `search` (после успешного GET списка, с фильтрами и `result_count`), `listing_open` (после GET детальной), `contact_manager` (при нажатии заявки по объекту).
5. Заявка: `telegram_user_id`, `submission_key` (32 hex), `filters`, опционально `unit_id`, контакты, `manager_ids` из конфига. Даты/телефон/срок бот не спрашивает, но backend их принимает.
6. Уведомления менеджерам — через очередь backend.
7. Фото: бот сам читает локальные файлы, конвертирует WebP→JPEG. Сайту нужна публичная раздача медиа.

## 7. Чего для сайта сейчас нет

1. **Публичной раздачи фото.** API отдаёт только абсолютные локальные пути (`photos[].path`), бинарных данных/URL нет. Варианты: nginx/Caddy `alias /srv/fazwaz/images` + URL `/media/{unit_id}/{idx}`, либо новый endpoint API, резолвящий `rel_path` и отдающий файл (с ресайзом/кэшем). Не светить `/srv/...` наружу.
2. **Авторизации и пользователей сайта.** `clients.telegram_user_id` — `NOT NULL UNIQUE`; нужна отдельная модель веб-пользователей/сессий (или Telegram Login Widget) и анонимные сессии для аналитики. Для веб-аналитики нужны новые таблицы (`web_clients`/`web_sessions`/`web_events`) или расширение существующих.
3. **Публичного API для сайта.** Текущий API без аутентификации/CORS/rate-limit, слушает loopback. Правильно: браузер → BFF в Next.js (Route Handlers) на том же VPS → `fazwaz-api`. Не публиковать `fazwaz-api` в интернет без reverse-proxy с rate-limit и хотя бы сервисного токена.
4. **Форм заявки для веба.** Решить обязательные поля (имя/телефон/Telegram/даты/срок), согласия, антиспам (капча/honeypot/rate-limit). `submission_key` — на сервере; `manager_ids` подставляет сервер из конфига, не клиент.
5. **Кабинета/админки и чтения аналитики.** Backend только пишет события/заявки; read-API и роли (менеджер/админ) отсутствуют. Возможно, нужны статусы заявки.
6. **Бизнес-логики доступности.** Backend не проверяет занятость/доступность на даты; заявка — это лид, не бронь. Календарь/бронирование — отдельный сервис.
7. **Расширений поиска:** гео-фильтр (bbox/radius), текстовый поиск, сортировки кроме цены, фильтры по удобствам/мебели/питомцам/сроку аренды, «похожие». Сейчас этого нет.
8. **Инфраструктуры:** HTTPS, CORS под домен сайта, кэширование каталога (read-only), мониторинг, бэкапы `analytics.db` через SQLite backup API, отдельное хранение веб-сессий/заявок.

## 8. Рекомендуемая схема для сайта

```text
Браузер ──HTTPS──> Nginx/Caddy ──> Next.js (BFF + SSR)
                                     ├─ Server Components → fazwaz-api (127.0.0.1:8080)
                                     ├─ Route Handlers /api/* (веб-сессии, события, заявки)
                                     ├─ /media/{unit_id}/{idx} → /srv/fazwaz/images (alias или route handler)
                                     └─ уведомления менеджерам → существующая очередь backend
```

- Каталог переиспользуем как есть: `GET /listings`, `/listings/{id}`, `/filters` покрывают поиск, карточку, фасеты, пагинацию.
- Аналитика сайта: сохранить схему `events` для бота; для сайта добавить origin/channel/session_id и события `request_submitted`, `request_status_changed` (по мере развития).
- Заявки: переиспользовать `rental_requests` + `request_notifications`; добавить `source_channel` (`web`/`telegram`), контактные поля, статус. `manager_ids` — из серверного конфига. Идемпотентность — по `submission_key`.
- БД: при небольшом трафике можно остаться на SQLite, но при росте/нескольких инстансах веб-данные вынести в PostgreSQL; каталог оставить read-only SQLite.
- Безопасность: не отдавать `fazwaz-api` наружу; CORS/CSRF/лимиты, валидация, серверные секреты, не логировать ПДн.

## 9. Где смотреть детали

| Что                          | Где                                                                                                |
| ---------------------------- | -------------------------------------------------------------------------------------------------- |
| Контракт API                 | `../fazwaz-backend/openapi.yaml`, снимок в `openapi/fazwaz-api.yaml`                               |
| HTTP-обработчики и валидация | `../fazwaz-backend/internal/httpapi/{api.go,requests.go,notifications.go}`                         |
| Чтение каталога              | `../fazwaz-backend/internal/catalog/catalog.go`                                                    |
| Схема аналитики              | `../fazwaz-backend/internal/analytics/*.go`, `../fazwaz-backend/migrations/`                       |
| Схема исходного каталога     | `../fazwaz-parser/schema.sql`                                                                      |
| Описание backend             | `../fazwaz-backend/README.md`                                                                      |
| Логика бота                  | `../fazwaz-tg-bot/{flow.go,filters.go,listings.go,requests.go,submissions.go,notifications.go}.go` |
| Аудит ограничений            | `../fazwaz-tg-bot/audit/REPORT.md`                                                                 |

## 10. Веб-MVP: что уже реализовано на фронте (24.12.2026)

Фронтенд `thainest-web` реализовал BFF-контракт из раздела 7/8 по согласованной спецификации:

- `GET /media/{unit_id}/{idx}` — прокси в `fazwaz-api` (`/media/{unit_id}/{idx}`), наружу только same-origin `/media/...`;
- `POST /api/v1/web/requests` — веб-заявка без Telegram-клиента (`name`, `phone`, `unit_id`, `submission_key`, `manager_ids`, опциональные `telegram_contact`, `check_in/check_out`, `filters`);
  - `telegram_contact` (string, optional): trim, ≤256 символов, `^(?:@?[A-Za-z0-9_]{5,32}|(?:https?:\/\/)?(?:t\.me|telegram\.me)\/[A-Za-z0-9_+\-/]+)$` (case-insensitive); пустое значение не отправляется, в события/аналитику и логи не попадает. Участвует в подписи идемпотентности заявки. **Backend с поддержкой `telegram_contact` нужно выкатить раньше фронта**: BFF/UI уже отправляют поле, а strict-валидация backend без него вернёт 400;
- `POST /api/v1/web/events` — веб-аналитика (`session_key`, `session` с first-touch атрибуцией, `event` с allowlist-полями: `search`, `ai_search`, `listing_open`, `contact_manager`, `request_submitted`, `ui_click`).

В `../fazwaz-backend/openapi.yaml` (снимок `openapi/fazwaz-api.yaml`) эти эндпоинты описаны; `schema.d.ts` пересобран через `npm run sync:api`.

### 10.1. Расширенный контракт веб-аналитики (25.12.2026)

Backend (миграция `0009_web_analytics_details.sql`, `POST /api/v1/web/events`) принимает и хранит в `web_events`:

- `search`: `search_mode`, `filters`, `result_count`, а также состояние каталога `check_in/check_out` (только парой, `check_out > check_in`), `fallback` (`patong`), `page` (`1..1000000`), `page_size` (`1..100`). `ai_*` и `ui_*` поля запрещены.
- `ai_search`: `ai_outcome`, итоговые `filters` и состояние каталога; опционально `ai_recognized` (нормализованный разбор модели до merge: `property_types`, `bedrooms`, `areas_primary`, `areas_fallback` (только `patong`), `excluded_areas`, `price_min`, `price_max`, `currency`, `check_in/check_out` — без сырой фразы и ПДн), `ai_applied` (измерения, реально изменённые ИИ: `subdistrict_ids`, `property_types`, `bedroom_counts`, `price_min`, `price_max`, `check_in`, `check_out`, `fallback`), `ai_unsupported_conditions` (до 10 условий, ≤200 рун, без управляющих символов и дубликатов), `ai_notice_codes` (`budget_non_rub`, `price_min_gt_max`, `dates_unrecognized`, `dates_only_check_in`, `dates_only_check_out`, `dates_past`, `dates_order`, `excluded_all_areas`, `no_conditions`), `ai_error_code` (`invalid_request`, `rate_limited`, `ai_invalid_response`, `ai_unavailable`, `forbidden`, `network`; только при `failed`). При `failed` `ai_applied` отсутствует или пуст.
- `ui_click`: новый тип события для кликов: обязательный `ui_element` из allowlist (`listing_card`, `listing_back`, `messenger_telegram`, `messenger_max`, `filter_open`, `filter_apply`, `filter_reset`, `chip_remove`, `sort_change`, `pagination`, `carousel_next`, `carousel_prev`, `header_logo`, `header_catalog`), опциональные `ui_detail` (≤64, `^[A-Za-z0-9_.:=,-]{1,64}$`, например `sort=price_desc`, `page=2`, `chip=area:kata`) и `unit_id > 0`.
- `listing_open`/`contact_manager` — только `unit_id`; `request_submitted` — `request_id` (+ опционально `unit_id`). Новые поля для них запрещены; неизвестные поля по-прежнему дают `400 invalid_body`.

Фронт (`thainest-web`) отправляет все перечисленные поля: `POST /api/ai/search` возвращает `ai_recognized`, `ai_applied`, `ai_notice_codes`; `CatalogShell` шлёт `search`/`ai_search` с состоянием каталога и разбором ИИ; клики отправляются через `ui_click` (`trackUiClick`). Сырая поисковая фраза ИИ намеренно не передаётся и не хранится (приватность). Read-API/админки для `web_events`/`web_sessions` по-прежнему нет — аналитику смотрят SQL-запросами к `analytics.db`.
