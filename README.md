# ThaiNest Web

Публичный сайт-каталог аренды жилья на Пхукете (русский язык, цены в ₽/мес) на Next.js 16. Next.js здесь одновременно фронтенд и BFF: браузер обращается только к same-origin `/api/*`, сервер — к внутреннему Go-API `fazwaz-api`.

## Быстрый старт

Нужен Node.js LTS и запущенный `fazwaz-api` на `127.0.0.1:8080` (см. `../fazwaz-backend/README.md`).

```sh
cp .env.example .env.local
npm install
npm run dev
```

Откройте [http://localhost:3000](http://localhost:3000).

С телефона в той же Wi-Fi сети открывайте Network URL из вывода `npm run dev` (например `http://192.168.x.x:3000`). LAN-IPv4-адреса машины и mDNS-имена `*.local` автоматически добавляются в `allowedDevOrigins` в `next.config.ts`, иначе Next dev отвечает 403 на `/_next/*`, React не гидратируется и кнопки не работают. Эти настройки действуют только в dev. Список LAN-адресов фиксируется при старте `npm run dev`: при смене Wi-Fi/IP перезапустите dev-сервер.

### Локальный бэкенд и сайт (два терминала)

Каталог не загрузится, если `fazwaz-api` не запущен: сайт будет показывать «Каталог временно недоступен». Для локальной разработки запустите бэкенд на данных `../fazwaz-parser` и сайт в отдельных терминалах.

**Терминал 1 — бэкенд** (из корня `thainest-web`):

```sh
mkdir -p ~/thainest-local
cd ../fazwaz-backend

FAZWAZ_DB="$PWD/../fazwaz-parser/output/fazwaz.ru.db" \
FAZWAZ_IMAGES_ROOT="$PWD/../fazwaz-parser/output/full.images" \
FAZWAZ_ANALYTICS_DB="$HOME/thainest-local/analytics.db" \
FAZWAZ_ADDR=127.0.0.1:8080 \
go run ./cmd/api
```

Дождитесь в логе `API listening addr=127.0.0.1:8080`. Проверка:

```sh
curl http://127.0.0.1:8080/health
# {"status":"ok"}
```

**Терминал 2 — сайт** (из корня `thainest-web`):

```sh
npm run dev
```

В `.env.local` должно быть `FAZWAZ_API_URL=http://127.0.0.1:8080` (как в `.env.example`). Открыть: [http://localhost:3000/catalog](http://localhost:3000/catalog).

Остановка: `Ctrl+C` в терминале каждого процесса. Если процесс завис:

```sh
lsof -tiTCP:3000 -sTCP:LISTEN | xargs kill   # сайт
lsof -tiTCP:8080 -sTCP:LISTEN | xargs kill   # локальный бэкенд
```

Вместо локального бэкенда можно ходить в `fazwaz-api` на VPS через SSH-туннель (API слушает только loopback на VPS, наружу его публиковать нельзя):

```sh
ssh -N -L 8080:127.0.0.1:8080 user@your-vps
```

При этом `FAZWAZ_API_URL` остаётся `http://127.0.0.1:8080` — туннель пробрасывает порт VPS на локальный loopback.

## Команды

| Команда                                   | Что делает                                                                                                         |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `npm run dev`                             | Dev-сервер Next.js (Turbopack)                                                                                     |
| `npm run check`                           | lint + typecheck + unit-тесты                                                                                      |
| `npm run test` / `npm run test:watch`     | Vitest                                                                                                             |
| `npm run test:e2e`                        | Playwright (сначала `npx playwright install chromium`)                                                             |
| `npm run build` / `npm start`             | Прод-сборка (`output: "standalone"`) и запуск                                                                      |
| `npm run gen:api`                         | Перегенерировать `src/lib/api/schema.d.ts` из `openapi/fazwaz-api.yaml`                                            |
| `npm run sync:api`                        | Скопировать `../fazwaz-backend/openapi.yaml` и перегенерировать типы                                               |
| `npm run format` / `npm run format:check` | Prettier                                                                                                           |
| `npm run smoke:live`                      | Опциональный живой smoke против запущенного сайта (реальные backend/DeepSeek; не в CI; `SMOKE_SKIP_AI=1` — без ИИ) |

## Маршруты и окружение

- `/catalog` — каталог (фильтры/сортировка/пагинация в URL, ИИ-поиск, fallback Патонг);
- `/catalog/[unit_id]` — карточка объявления и форма заявки «Уточнить доступность»;
- `/` → редирект на `/catalog`;
- BFF: `POST /api/ai/search`, `POST /api/leads`, `POST /api/events`, `GET /media/[unit_id]/[idx]`.

Переменные окружения — в `.env.example`: `FAZWAZ_API_URL`, `NEXT_PUBLIC_SITE_URL`, `FAZWAZ_MANAGER_IDS` (ID менеджеров через запятую), `DEEPSEEK_API_KEY`, `DEEPSEEK_MODEL`, `DEEPSEEK_BASE_URL`. Секреты храните только в `.env.local` (не коммитить).

E2E (`npm run test:e2e`) запускает Next dev на порту `3100` со стабами `e2e/stubs/server.mjs` (backend `4010`, DeepSeek `4011`) и фикстурами из `e2e/fixtures/`; реальные DeepSeek и `fazwaz-api` не нужны. Живой smoke: `SITE_URL=http://127.0.0.1:3000 npm run smoke:live` (опционально, после запуска сайта с реальными ключами/бэкендом).

## Документация

- [`docs/STACK.md`](docs/STACK.md) — стек, архитектура, кэширование, план деплоя и открытые вопросы.
- [`docs/BACKEND_BRIEF.md`](docs/BACKEND_BRIEF.md) — что умеет `fazwaz-api`, ограничения и необходимые доработки бэкенда.
- [`openapi/fazwaz-api.yaml`](openapi/fazwaz-api.yaml) — снимок контракта API.
- [`AGENTS.md`](AGENTS.md) — правила для разработчиков и AI-агентов (обязательны к прочтению).
- `.opencode/agents/`, `.opencode/commands/` — проектные субагенты и команды OpenCode (`/check`, `/review`, `/audit-security`, `/gen-api`, `/api-audit`).

## Деплой

Целевая площадка — российский VPS в Москве (`root@147.45.143.20`), тот же сервер, где работают `fazwaz-api` и фото, домен `https://asiaflat.ru`, nginx + systemd (`thainest-web.service`). Vercel не подходит: upstream слушает loopback, а фотографии лежат на локальном диске. Подробности — в `docs/STACK.md`.

Запуск: `npm run deploy` (скрипт `deploy/deploy.sh`). Он проверяет проект, собирает standalone на VPS, сохраняет предыдущую версию в `/srv/thainest-web/app-prev` и перезапускает сервис с health-check и откатом. Секреты остаются в `/etc/thainest-web/web.env`.
