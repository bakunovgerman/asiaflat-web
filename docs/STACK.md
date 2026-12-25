# ThaiNest Web — стек и архитектура

> Статус: зафиксировано для старта проекта (24.12.2026). Обновлять вместе с кодом.
> Бриф бэкенда: [BACKEND_BRIEF.md](./BACKEND_BRIEF.md). Контракт: [openapi/fazwaz-api.yaml](../openapi/fazwaz-api.yaml).

## 1. Продукт и рамки MVP

Публичный сайт-каталог аренды жилья на Пхукете на данных `fazwaz-api`: русский язык, цены в ₽/мес, фото, районы, заявка менеджеру.

В MVP входит:

- главная страница;
- каталог/поиск с фильтрами в URL и пагинацией;
- карточка объявления (галерея, характеристики, описание, nearby, CTA «Оставить заявку»);
- форма заявки по объекту и общая заявка на подбор;
- события воронки (`search`, `listing_open`, `contact_manager`, `request_submitted`).

Вне MVP: личный кабинет, оплата и бронирование, админка, мультиязычность. Закладываем возможность добавить их позже, но не строим заранее.

## 2. Архитектура

```text
Браузер ──HTTPS──> Caddy/Nginx (TLS)
                     ├─ /              → Next.js 16 (Node, standalone, systemd) :3000
                     │                    ├─ Server Components → fazwaz-api 127.0.0.1:8080
                     │                    └─ Route Handlers /api/* (BFF) → fazwaz-api
                     ├─ /media/*       → /srv/fazwaz/images (alias) либо media-эндпоинт backend
                     └─ /api/*         → тот же Next.js (BFF)
```

- **Next.js — единственный публичный веб-процесс.** Он же BFF: браузер ходит только на same-origin `/api/*`, а не в `fazwaz-api`.
- **Go-API не публикуем наружу** (loopback, без авторизации, CORS и rate-limit).
- **Next.js не читает SQLite напрямую.** Все данные — через `fazwaz-api`; запись событий/заявок — через BFF и (после доработки backend) веб-эндпоинты.
- **Деплой — на тот же VPS, что backend и фото**, за Caddy/Nginx. Не Vercel: там недоступны `127.0.0.1:8080` и локальные файлы `/srv/fazwaz/images`, а публиковать loopback-API наружу нельзя.
- `output: "standalone"` уже включён в `next.config.ts` — прод-сборка запускается как `node .next/standalone/server.js` (либо `npm start` при обычной сборке).

### Что должен добавить backend (согласовать до интеграции записи)

1. **Медиа.** Публичный URL `/media/{unit_id}/{idx}`: либо nginx/Caddy alias на `/srv/fazwaz/images` (если `rel_path` всегда соответствует `{unit_id}/{idx}`), либо endpoint backend, резолвящий `rel_path` из каталога. Наружу не отдавать `photos[].path`.
2. **Веб-идентичность и события.** Сейчас `/clients/start` и `/events` требуют `telegram_user_id` зарегистрированного клиента. Нужны веб-сессии/анонимный `session_id` (cookie, ставится BFF) и веб-эндпоинты событий (или расширение существующих с `source_channel=web`) + `request_submitted`.
3. **Заявка с сайта.** Endpoint (или адаптер в BFF → существующий `/requests`), который принимает данные веб-формы без Telegram-клиента, сам подставляет `manager_ids` из серверной конфигурации и генерирует/принимает `submission_key`. Нужно согласовать обязательные поля (имя, телефон, Telegram, даты/срок, согласия) и антиспам.
4. **Кэш каталога.** На старте — time-based кэш в Next.js. Позже — secret-protected hook/revalidate при пересборке каталога, если нужна мгновенная инвалидация.

Пока этих доработок нет, каталог (`GET /listings`, `/listings/{id}`, `/filters`) можно интегрировать полностью; запись заявок и событий — только после согласования контракта.

## 3. Стек

Версии проверены в `package.json` на 24.12.2026.

| Слой              | Решение                                                                      | Версия                    |
| ----------------- | ---------------------------------------------------------------------------- | ------------------------- |
| Фреймворк         | Next.js App Router, React Server Components, Turbopack, Cache Components     | 16.5.3 / React 19.3.1     |
| Язык              | TypeScript strict, алиас `@/*` → `src/*`                                     | 5.x                       |
| Стили             | Tailwind CSS v4 через `@tailwindcss/turbopack`                               | 4.3.3                     |
| UI-кит            | shadcn/ui (стиль `base-nova`, Base UI, CSS-переменные), lucide-react, sonner | CLI 4.24.1                |
| Формы             | react-hook-form + zod + `@hookform/resolvers`, компоненты `Field`            | 7.94 / 4.6.7              |
| URL-состояние     | nuqs (`NuqsAdapter` в layout, общие парсеры server/client)                   | 2.10.3                    |
| API-клиент        | `openapi-typescript` + `openapi-fetch`, `server-only`                        | 7.13 / 0.17               |
| Тесты             | Vitest + Testing Library + jsdom + jest-dom; Playwright                      | 5.1 / 16.3 / 29 / 8; 1.66 |
| Линт/формат       | ESLint 10 (`eslint-config-next`), Prettier                                   | 10.x / 3.10               |
| Пакетный менеджер | npm (lock-файл в git)                                                        | 11.x                      |

### Почему так

- **App Router + RSC** — каталог хорошо кэшируется и SEO-индексируется, интерактивность остаётся в клиентских листьях.
- **Cache Components включены** (`cacheComponents: true`, `partialPrefetching: true` — дефолт `create-next-app` 16.5). Это новая модель: данные читаются в `<Suspense>`, кэшируемые функции помечаются `'use cache'`. Перед кодом читать локальные доки `node_modules/next/dist/docs/` (см. `AGENTS.md`).
- **URL — единственный источник истины для фильтров** (nuqs). Это даёт шаринг ссылок, SSR и SEO без клиентского стора.
- **Без глобального state-менеджера.** Redux/Zustand в MVP не нужны. TanStack Query подключаем только при появлении клиент-тяжёлых сценариев (карта, бесконечная лента) и с обоснованием.
- **Без next-intl в MVP.** Каталог backend существует только в русской сборке, UI — `lang="ru"`. Тексты держим в одном месте (`src/content/` или модули рядом с компонентами), чтобы позже добавить локали.
- **shadcn/ui (Base UI)** — компоненты лежат в репозитории (`src/components/ui`), их можно править под дизайн. Новые компоненты добавлять через `npx shadcn@latest add <name>`.

## 4. Данные, кэширование и рендеринг

- **RSC по умолчанию.** `"use client"` — только для интерактива (фильтры, галерея, форма, тосты).
- **Каталог read-only.** Функции чтения каталога оборачиваем в `'use cache'` с `cacheTag("catalog")` и `cacheLife(...)` (стартово 5–15 минут; точное значение подобрать по частоте пересборки каталога). Не кэшировать персональные данные, сессии и ответы форм.
- **Динамические данные** (`searchParams`, `params`, `cookies`, `headers`) читаются только внутри компонентов под `<Suspense>` — иначе сборка с `cacheComponents` упадёт с `blocking-prerender-runtime`.
- **Поиск**: страница получает `searchParams` промисом, парсит через общие nuqs-парсеры и валидирует (zod); запросы `GET /listings` и `GET /filters` идут параллельно с одинаковыми фильтрами. Названия query-параметров совпадают с backend: `district_id`, `subdistrict_id`, `property_type`, `bedrooms`, `price_min`, `price_max`, `sort`, `page`, `page_size`.
- **Пагинация**: `page` с 1, `page_size` 1–100 (дефолт 20). Любое изменение фильтров/сортировки сбрасывает `page` на 1.
- **Фасеты зависимые**: `/filters` считает счётчики по текущей выборке, включая собственное измерение. Переданные фильтры не убирать; для «сбросить X» следующий запрос строится без X.
- **Ошибки upstream** (`{"error":{"code","message"}}`) маппим в понятные состояния UI; `404 listing_not_found` → `notFound()`. Технические детали и тела ошибок с потенциальными данными не показываем пользователю.
- **Карточка объявления** — `generateMetadata`, canonical, при необходимости JSON-LD; для отсутствующих характеристик (`null`) показываем «—»/скрываем, не придумываем значения. Депозит показываем только если пришёл `deposit_amount` (RUB).
- **Медиа**: в браузер отдаём только `/media/{unit_id}/{idx}`. `photos[].path` — внутренняя деталь; преобразование путей выполняем на сервере. Для `/media/*` в проде — alias на Caddy/Nginx; для локальной разработки — route handler/заглушка (по согласованию).

## 5. BFF, формы и безопасность

- Все внешние вызовы — из `src/lib/api/client.ts` (`server-only`) или route handlers. `FAZWAZ_API_URL` никогда не имеет префикса `NEXT_PUBLIC_`.
- **BFF-эндпоинты** — Route Handlers в `src/app/api/**/route.ts`. Для мутаций из браузера используем их, а не Server Actions (единый паттерн: zod-валидация, лимиты, коды ошибок, идемпотентность).
- **Валидация дважды**: zod-схема в клиентской форме (react-hook-form) и та же схема на сервере в route handler. Схемы — в `src/lib/validation/` (общие, без `server-only`).
- **Заявка**: `submission_key` (32 hex) генерируется на сервере (`crypto.randomBytes(16).toString("hex")`); при повторной отправке того же черновика ключ переиспользуется, чтобы сработала идемпотентность backend. `manager_ids` — только из серверного окружения/конфига. `telegram_contact` — опциональное поле формы/BFF (`src/lib/validation/lead.ts`): trim, ≤256 символов, username 5–32 `[A-Za-z0-9_]` с `@` или без либо ссылка `t.me`/`telegram.me`; пустое значение в payload не отправляется, в аналитику/события и логи не попадает. `telegram_user_id` и прочие telegram-поля не подставлять фиктивно — для веба нужен отдельный контракт (см. раздел 2). Фронт с `telegram_contact` выкатывать только после backend, принимающего поле.
- **Антиспам**: honeypot-поле + rate-limit (на прокси и в BFF), при необходимости капча. Проверка `Origin`/`Sec-Fetch-Site` для POST.
- **ПДн**: телефон, имена, username не логировать и не класть в query/аналитику; в событиях только `unit_id` и фильтры.
- **Секреты** — только в `.env.local`/серверном окружении, `.env*` в gitignore (кроме `.env.example`). Не читать и не печатать значения секретов.
- **Заголовки безопасности** — настроить в `next.config.ts`/`proxy.ts` (CSP обсудить отдельно, т.к. нужен nonce-подход).
- **Прокси** — в Next 16 файл `proxy.ts` (не `middleware.ts`).

## 6. Структура проекта

```text
openapi/fazwaz-api.yaml        снимок контракта backend (источник для генерации типов)
src/app/                       маршруты App Router, layout, страницы, route handlers
  api/                         BFF Route Handlers (/api/leads, /api/events, ...)
src/components/ui/             сгенерированные shadcn/ui компоненты
src/components/<feature>/      компоненты фич (listings, filters, lead-form, ...)
src/content/                   тексты интерфейса
src/lib/api/                   schema.d.ts (generated) + client.ts (server-only)
src/lib/validation/            zod-схемы (общие для клиента и сервера)
src/lib/                       утилиты (format, search-params, env)
src/test/                      setup для Vitest
e2e/                           Playwright-тесты
docs/                          STACK.md, BACKEND_BRIEF.md
.opencode/                     агенты и команды OpenCode
```

Правила размещения:

- фича-компоненты — в `src/components/<feature>/`, не в `src/app`;
- общие чистые функции — в `src/lib/*`; серверные модули помечать `import "server-only"`;
- `src/lib/api/schema.d.ts` не редактировать руками — только `npm run gen:api` / `npm run sync:api`.

## 7. Окружение

`.env.example`:

| Переменная             | Назначение                                                                    |
| ---------------------- | ----------------------------------------------------------------------------- |
| `FAZWAZ_API_URL`       | Внутренний адрес Go-API, по умолчанию `http://127.0.0.1:8080`. Только сервер. |
| `NEXT_PUBLIC_SITE_URL` | Публичный URL сайта для метаданных/canonical/sitemap.                         |

Локальный запуск: `npm run dev`. Проверки: `npm run check` (lint + typecheck + unit), `npm run build`, `npm run test:e2e` (перед первым запуском — `npx playwright install chromium`).

## 8. Деплой (российский VPS, Москва)

- Целевой VPS: `root@147.45.143.20`, публичный домен `https://asiaflat.ru` (nginx + Let's Encrypt).
- На VPS установлены Node.js LTS (`/opt/node`), сервис `thainest-web.service`, приложение в `/srv/thainest-web/app`, предыдущая версия в `/srv/thainest-web/app-prev`.
- Секреты и серверное окружение — только в `/etc/thainest-web/web.env` (`root:thainest`, 640); в репозиторий и rsync не попадают.
- Деплой: `npm run deploy` (или `./deploy/deploy.sh root@147.45.143.20`). Скрипт запускает `npm run check`, копирует исходники без `node_modules`/`.next`/`.env*`, собирает standalone на VPS, атомарно меняет каталог и перезапускает сервис с откатом при неудачном health-check. При неизменном `package-lock.json` переиспользуются `node_modules` и кэш `.next/cache` с VPS, поэтому повторный деплой занимает ~40–60 секунд.
- Вручную копировать `.next/standalone` с macOS нельзя: сборка идёт на Linux-VPS, затем `public` и `.next/static` копируются внутрь standalone.
- `output: "standalone"` → запуск `node server.js` под systemd рядом с сервисом `fazwaz-api`.
- Caddy/Nginx: TLS, reverse proxy на Next.js `127.0.0.1:3000`; доступ к `fazwaz-api` остаётся только на loopback `127.0.0.1:8080`.
- Секреты — в `/etc/thainest-web/web.env`; health-check — через отдельный route handler (не проксировать `/health` upstream напрямую).

## 9. Открытые вопросы

- Домен, бренд (ThaiNest — рабочее название?), логотип и дизайн-макеты.
- Финальный набор фильтров в UI (бюджетные корзины как в боте или произвольные `price_min/price_max`; нужны ли карта и гео-поиск).
- Сроки/доступность: заявка — лид; календарь и бронирование не обещать.
- Обязательные поля и согласия формы заявки; антиспам.
- Нужны ли английский/тайский языки (потребует данных и next-intl).
- Контракт веб-аналитики и заявок с backend (см. раздел 2).
- Политика кэша каталога и способ инвалидации при пересборке.

## 10. Реализация веб-MVP (24.12.2026)

Зафиксированные решения и контракты, реализованные в `thainest-web`:

### Маршруты

| Маршрут                      | Назначение                                                               |
| ---------------------------- | ------------------------------------------------------------------------ |
| `/`                          | Редирект 307 на `/catalog` (`next.config.ts → redirects`)                |
| `/catalog`                   | Каталог: RSC-выдача, ИИ-поиск, фильтры/сортировка/пагинация в URL (nuqs) |
| `/catalog/[unit_id]`         | Карточка объявления, галерея, CTA «Уточнить доступность», форма заявки   |
| `GET /media/[unit_id]/[idx]` | Same-origin прокси фото в `fazwaz-api` (`/media/...`), кэш 1 день        |
| `POST /api/ai/search`        | BFF ИИ-поиска: DeepSeek → нормализация/merge с текущими фильтрами        |
| `POST /api/leads`            | BFF заявки: zod, Origin, rate-limit, honeypot, `manager_ids` из env      |
| `POST /api/events`           | BFF веб-аналитики: cookie `thainest_sid`/`thainest_attr` → `/web/events` |

### URL-фильтры и справочник локаций

- Параметры URL: `area` (повторяемый), `property_type`, `bedrooms`, `price_min`, `price_max`, `sort`, `page`, `page_size`, `check_in`, `check_out`, `fallback`. Мультивыбор — повторяющиеся параметры (nuqs `parseAsNativeArrayOf`), сброс `page=1` при любом изменении фильтра.
- Справочник в `src/lib/locations.ts` покрывает все 17 подрайонов и 3 района из БД каталога (`/srv/fazwaz/db/fazwaz.db`): `kamala`→1, `kathu`→2, `patong`→3, `wichit`→4, `kata`/`karon`→5 («Ката / Карон»), `ko-kaew`→6, `rawai`→7, `ratsada`→8, `talat-nuea`→9, `talat-yai`→10, `chalong`→11, `mai-khao`→12, `pa-klok`→13, `sakhu`→14, `si-sunthon`→15, `thep-krasattri`→16, `surin`/`bangtao`/`cherngtalay`→17 («Чернгтале»). У каждого слага есть русские/английские алиасы, транслит и названия пляжей/ориентиров (Най Харн, Чоенг Тале, Лагуна и т.п.). Административные районы `kathu-district`→[1,2,3], `phuket-town`→[4..11], `thalang`→[12..17] скрыты из ручного списка фильтров (`showInFilters: false`), но доступны ИИ-поиску и прямым ссылкам. Дубли схлопываются в запросе к API (`subdistrict_id=5&subdistrict_id=17` и т.п.).
- Даты — мягкое условие: в запрос к каталогу не уходят, показываются чипом «срок и доступность уточнит менеджер», сохраняются в ссылке карточки и уходят в заявку. Прошлые/перевёрнутые даты отбрасываются с пояснением.
- Fallback C: если основная выдача непуста, Патонг не запрашивается и не показывается. Если основная пуста и есть `fallback=patong`, выполняется второй запрос с добавленным `subdistrict_id=3`; при непустом результате показывается сообщение «Показываем Патонг — запасной вариант» и снимаемый пассивный чип. Ручные фильтры `fallback` не создают.

### ИИ-поиск

- `POST /api/ai/search` (server-only, rate-limit 20/мин) вызывает `POST {DEEPSEEK_BASE_URL}/chat/completions` с `DEEPSEEK_MODEL` (по умолчанию `deepseek-flash`), `temperature: 0`, `response_format` JSON Schema (fallback на `json_object` при 400/422). Таймаут попытки 8 с, общий бюджет 12 с; при `invalid_response` (пустой/битый JSON, ответ не прошёл нормализацию) делается один ретрай. Ключ, текст фразы и сырой ответ модели не логируются и не сохраняются; в URL/события уходят только нормализованные фильтры.
- Системный промпт и описания JSON Schema — на английском (экономия токенов), русские ключевые слова оставлены только как триггеры для маппинга. Модель извлекает: `property_types` («квартира/апартаменты» → `apartment+condo`, «дом» → `house`, «вилла» → `villa`, и т.д.), `bedrooms` (`0` — студия), `areas_primary`/`areas_fallback` (Патонг «в крайнем случае»), `excluded_areas` («Патонг не нужен», «кроме Патонга»), бюджет в ₽/мес (`price_min/price_max`, `currency`), даты заезда/выезда. Гости, животные и срок аренды игнорируются; все районы Пхукета из справочника (включая алиасы и ориентиры) маппятся в слаги, неизвестные не-пхукетские локации и нефильтруемые условия уходят в `unsupported_conditions`.
- Сервер валидирует ответ (allowlist типов/слагов, целые `0..20` для спален, целые > 0 для цен, даты не в прошлом и выезд > заезда), отбрасывает неизвестные поля, затем детерминированно мержит с текущими фильтрами: упомянутое измерение переопределяется, незатронутые сохраняются, `null`/`[]` очищают измерение, `excluded_areas` удаляет район из выбранных и снимает `fallback=patong` (если основных районов не осталось — notice, что исключить район из общего списка нельзя). Пример: `/catalog?area=kata` + «до 80 тысяч» → `area=kata&price_max=80000`.
- Даты: при отсутствии года выбирается ближайший будущий год относительно даты Пхукета (UTC+7). Явно указанные прошлые/несуществующие/перевёрнутые даты модель возвращает как есть, а сервер отбрасывает их с notice («в прошлом», «не распознаны», «выезд должен быть позже заезда»); если указана только одна дата — notice «Указан только заезд/выезд». Бюджет не в рублях не конвертируется: модель возвращает `currency` (USD/EUR/THB…), цены не применяются, показывается notice «Бюджет указан не в рублях — цена не применена.».
- Ошибки валидации запроса различаются: пустая фраза → «Опишите, какое жильё ищете.», слишком длинная → «Опишите запрос короче и попробуйте ещё раз.», прочие/лишние поля → «Некорректный запрос.». При ошибке/таймауте/невалидном JSON/5xx выдача и URL сохраняются, показывается нетревожное сообщение; ручные фильтры продолжают работать. Эталонная фраза и ожидания — `e2e/fixtures/ai-golden.json`, ручной чек-лист — `docs/AI_SEARCH_QA.md`.

### Медиа, заявки, аналитика

- `photos[].path` не покидает сервер: маппинг в `src/lib/catalog/map.ts` оставляет только `/media/{unit_id}/{idx}`; в клиентские пропсы/RSC не попадают абсолютные пути.
- Заявка: `submission_key` (32 hex) генерируется сервером при рендере карточки и обновляется сервером же после успеха (`next_submission_key`); при ошибке повтор идёт с тем же ключом. Телефон нормализуется к `^\+?[0-9]{5,20}$`. `telegram_contact` — опциональное поле формы («Telegram (необязательно)»): username 5–32 символов с `@` или без либо ссылка `t.me`/`telegram.me`, trim, ≤256; пустое не уходит в payload, в события/логи не попадает. `manager_ids` берутся только из `FAZWAZ_MANAGER_IDS`. Ошибки upstream маппятся в понятные сообщения (400/404/409/503), сырые тела не показываются.
- Аналитика: httpOnly-cookie `thainest_sid` (32 hex, SameSite=Lax, Secure на HTTPS, 1 год) и first-touch `thainest_attr` (landing_path/referrer/utm_*/yclid) ставятся в `src/proxy.ts` (и резервно в `/api/events`). События: `search` (`search_mode: manual|ai|deeplink`, `filters`, `result_count`, `check_in/check_out`, `fallback`, `page`, `page_size`), `ai_search` (`ai_outcome: applied|partial|failed`, итоговые `filters` + состояние каталога, `ai_recognized` — нормализованный разбор модели до merge, `ai_applied` — реально изменённые измерения, `ai_unsupported_conditions` — что нельзя учесть фильтрами, `ai_notice_codes` — машинные причины ограничений/отказов, `ai_error_code` — код ошибки при `failed`), `ui_click` (`ui_element` из allowlist + опциональные `ui_detail`/`unit_id`: клики по карточке, мессенджерам, фильтрам, сортировке, пагинации, карусели, навигации), `listing_open`, `contact_manager`, `request_submitted`. Схема события strict-allowlist: ПДн/фраза/имя/телефон в события не попадают (фраза ИИ не хранится; только нормализованный разбор и коды). Клиентский `track()` — fire-and-forget с keepalive и стабильным `event_id` при ретрае; `trackUiClick()` — хелпер для `ui_click`.

### Кэширование и окружение

- RSC-функции каталога (`src/lib/catalog/data.ts`) помечены `'use cache'`, `cacheTag("catalog")`, `cacheLife({ stale: 300, revalidate: 600, expire: 3600 })`; `searchParams`/`params` читаются внутри `<Suspense>`, перед `new Date()`/`crypto` вызывается `await io()` (Cache Components / Instant Navigations).
- Новые переменные окружения (см. `.env.example`): `FAZWAZ_MANAGER_IDS` (ID через запятую/пробел, только сервер), `DEEPSEEK_API_KEY`, `DEEPSEEK_MODEL` (`deepseek-flash`), `DEEPSEEK_BASE_URL` (`https://api.deepseek.com/v1`), `NEXT_PUBLIC_SITE_URL` (используется как `SITE_URL` для metadata/canonical).

### Дизайн-система (редизайн 24.12.2026)

- Палитра: солнечный жёлтый `#F8C846` (primary/CTA, активные акценты), тропический зелёный `#143A32` (текст, логотип), песочный фон `#FAF8F3` (background), белый `#FFFFFF` (card). Производные: `--brand-yellow-hover #EEB834`, `--brand-yellow-soft #FCEFC9` (accent), `--brand-cream #F2EDE1` (secondary/muted), `--border #E8E2D6`, `--muted-foreground #63706B`. Токены — в `src/app/globals.css`; `primary` — жёлтый с тёмно-зелёным `primary-foreground`, поэтому текст на жёлтом всегда `#143A32`. Текстовые ссылки — `foreground` с жёлтым подчёркиванием (не `text-primary`).
- Бренд: `src/components/brand/logo.tsx` (`BrandMark` — дома AsiaFlat `currentColor` с вырезанными окнами + солнце `--brand-yellow`), шапка `src/components/layout/site-header.tsx` (sticky, логотип AsiaFlat, «Каталог жилья», «Пхукет · цены в ₽/мес»).
- Каталог: full-bleed hero (`src/components/catalog/catalog-hero.tsx`) с фоном-панелью `/images/hero-pool.png` (`public/images/hero-pool.png`), прибитой к правому краю и растянутой на всю высоту hero (`absolute inset-y-0 right-0 aspect-[1672/941]`; `next/image` fill + `object-cover`: на десктопе 604×340px, на мобильном 384×216px — без вертикального кропа). Высота hero: 216px на мобильном, 320px на `sm`, 340px на `md+`; карточка поиска наезжает на hero (`-mt-[18px]` на мобильном и сильнее на планшете/десктопе). У hero скруглены правые углы на `sm+` (`sm:rounded-r-[16px]`: верхний и нижний по 16px, левые прямые), на мобильной версии скруглений нет; `overflow-hidden` обрезает фото и градиент по скруглению. Слой градиента идёт от левого края hero одинаково на всех экранах: сплошной `#FAF8F3` 0–60% ширины, ровно с 60% начинается плавный переход к фото до 84%: `linear-gradient(90deg, #FAF8F3 0%, #FAF8F3 60%, transparent 84%)`; для стыковки левого края панели фото используется короткий fade. Заголовок «Аренда недвижимости на Пхукете» и подзаголовок «Квартиры, дома и виллы в аренду». Ниже — белая карточка «ИИ-поиск жилья» с описанием «Опишите, что ищете, в свободной форме.», textarea с примером-подсказкой, жёлтой кнопкой «Найти жильё» и кнопками «Район»/«Бюджет»/«Все фильтры»; карточка наезжает на hero (`-mt-20 sm:-mt-24`). Дальше — строка результатов с сортировкой и сетка карточек 1/2/3/4 колонки.
- Карточка объявления: хлебные крошки «К каталогу», бейдж типа, галерея с миниатюрами (активная — жёлтая рамка), липкая справа карточка с ценой, характеристиками, CTA «Уточнить доступность» и примечанием; секции «Описание», «Удобства», «Виды», «Инфраструктура проекта», «Рядом» в белых карточках. В форме заявки над полями — кнопки «Оставить заявку в Telegram» (фирменный синий `#0088CC`, ссылка на `https://t.me/nztztn` с предзаполненным текстом `?text=` — название жилья, цена и даты, в новой вкладке) и «Оставить заявку в Max» (фирменный градиент `#471AFF → #9500FF`, пока без действия), затем разделитель «или» и поля формы. Тексты и `aria-label` для e2e сохранены; заголовок h1 каталога — «Аренда недвижимости на Пхукете» (e2e обновлены).
- Диалоги/шиты (`responsive-sheet`) и поля — на токенах темы; фокус — `--ring #143A32`, чекбоксы — жёлтые с тёмно-зелёной галочкой. Тёмная тема (`dark`) переопределяет токены в зелёно-песочной гамме.

### Отклонения / ожидания по backend

- В `openapi/fazwaz-api.yaml` снимок синхронизирован с `../fazwaz-backend/openapi.yaml` (`npm run sync:api`), включая `GET /media/{unit_id}/{idx}`, `POST /api/v1/web/requests`, `POST /api/v1/web/events` и расширенную схему веб-аналитики; `src/lib/api/schema.d.ts` пересобран. Веб-эндпоинты по-прежнему работают через локальные zod-схемы и адаптеры (`src/lib/validation/*`, `src/lib/api/upstream.ts`) по тому же контракту.
- Контракт `POST /api/v1/web/events` принимает `session_key` в теле и атрибуцию из cookie; `POST /api/v1/web/requests` — `name`, `phone`, `unit_id`, `submission_key`, `manager_ids`, опциональные `telegram_contact` (username 5–32 с `@`/без или ссылка `t.me`/`telegram.me`, trim, ≤256), даты и `filters`. Backend валидирует `telegram_contact` по тому же контракту; поле уже отправляется из BFF/UI, поэтому **backend с поддержкой `telegram_contact` должен быть выкачен раньше фронта** (иначе strict-валидация backend вернёт 400).
- Веб-аналитика: backend поддерживает расширенный контракт (`check_in/check_out/fallback/page/page_size`, `ai_recognized/ai_applied/ai_unsupported_conditions/ai_notice_codes/ai_error_code`, `ui_click` с `ui_element/ui_detail`); фронт отправляет новые поля. Описание контракта и хранения — в `docs/BACKEND_BRIEF.md` §10.1.
- E2E (`npm run test:e2e`) работает на локальных стабах `e2e/stubs/server.mjs` (`fazwaz-api` + DeepSeek с JSON по golden-фразе), без реальных сервисов. Живой smoke — опционально: `SITE_URL=... npm run smoke:live` (не в CI; можно `SMOKE_SKIP_AI=1`).
