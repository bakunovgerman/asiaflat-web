#!/usr/bin/env bash
set -Eeuo pipefail

# Деплой ThaiNest Web на российский VPS (Москва, asiaflat.ru).
# Usage: ./deploy/deploy.sh [user@host]
# Секреты остаются только в /etc/thainest-web/web.env на VPS и не копируются.

script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
project_dir="$(cd -- "$script_dir/.." && pwd)"
target="${1:-root@147.45.143.20}"

if [[ "$target" != *@* || "$target" == *$'\n'* ]]; then
  echo "Укажите SSH-подключение в формате user@host или передайте SSH-алиас." >&2
  exit 2
fi

command -v rsync >/dev/null || {
  echo "Не найден rsync." >&2
  exit 2
}

app_root="/srv/thainest-web"
service="thainest-web.service"
stage="${app_root}/app-next.$$"
stamp="$(date +%Y%m%d-%H%M%S)"
ssh_opts=(
  -o BatchMode=yes
  -o ConnectTimeout=15
  -o ServerAliveInterval=10
  -o ServerAliveCountMax=3
)

cleanup() {
  ssh "${ssh_opts[@]}" "$target" "rm -rf '$stage'" >/dev/null 2>&1 || true
}
trap cleanup EXIT

echo "Проверяю проект..."
(cd "$project_dir" && npm run check)

echo "Готовлю временный каталог на VPS ($target)..."
ssh "${ssh_opts[@]}" "$target" "rm -rf '$stage' && install -d -o thainest -g thainest -m 700 '$stage'"

echo "Копирую исходники..."
rsync -az --delete \
  -e "ssh -o BatchMode=yes -o ConnectTimeout=15" \
  --exclude='.git/' \
  --exclude='node_modules/' \
  --exclude='.next/' \
  --exclude='test-results/' \
  --exclude='.playwright-mcp/' \
  --exclude='.env*' \
  --exclude='tsconfig.tsbuildinfo' \
  --exclude='.DS_Store' \
  "$project_dir/" "$target:$stage/"

echo "Собираю и перезапускаю сервис на VPS..."
started_at=$SECONDS
ssh "${ssh_opts[@]}" "$target" sudo bash -s -- "$stage" "$stamp" <<'REMOTE'
set -Eeuo pipefail
stage="$1"
stamp="$2"
app_root=/srv/thainest-web
service=thainest-web.service
prev_app="$app_root/app"

chown -R thainest:thainest "$stage"

run_build_cmd() {
  sudo -u thainest env \
    HOME=/srv/thainest-web \
    npm_config_cache=/srv/thainest-web/.npm \
    PATH=/opt/node/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin \
    bash -c 'cd "$1" && shift && "$@"' _ "$stage" "$@"
}

if [[ -d "$prev_app/node_modules" ]] &&
   cmp -s "$prev_app/package-lock.json" "$stage/package-lock.json" &&
   cmp -s "$prev_app/package.json" "$stage/package.json"; then
  echo "Зависимости не менялись: копирую node_modules из текущей версии."
  cp -a "$prev_app/node_modules" "$stage/node_modules"
else
  echo "Устанавливаю зависимости..."
  run_build_cmd npm ci --no-audit --no-fund
fi

if [[ -d "$prev_app/.next/cache" ]]; then
  mkdir -p "$stage/.next"
  cp -a "$prev_app/.next/cache" "$stage/.next/cache"
fi

chown -R thainest:thainest "$stage"
chmod 700 "$stage"

run_build_cmd npm run build

test -f "$stage/.next/standalone/server.js"
rm -rf "$stage/.next/standalone/public" \
       "$stage/.next/standalone/.next/static" \
       "$stage/.next/standalone/.next/cache"
mkdir -p "$stage/.next/standalone/.next"
cp -a "$stage/public" "$stage/.next/standalone/public"
cp -a "$stage/.next/static" "$stage/.next/standalone/.next/static"
mkdir -p "$stage/.next/standalone/.next/cache"
chown -R thainest:thainest "$stage"
chmod 700 "$stage"

systemctl stop "$service" || true
rm -rf "$app_root/app-prev"
if [[ -d "$app_root/app" ]]; then
  mv "$app_root/app" "$app_root/app-prev"
fi
mv "$stage" "$app_root/app"
systemctl start "$service"

healthy=false
for attempt in {1..20}; do
  if curl -fsS http://127.0.0.1:3000/catalog >/dev/null 2>&1; then
    healthy=true
    break
  fi
  sleep 1
done

if [[ "$healthy" != true ]]; then
  echo "Сайт не прошёл health check, откатываю предыдущую версию." >&2
  journalctl -u "$service" -n 40 --no-pager || true
  systemctl stop "$service" || true
  rm -rf "$app_root/app"
  if [[ -d "$app_root/app-prev" ]]; then
    mv "$app_root/app-prev" "$app_root/app"
    systemctl start "$service" || true
  fi
  exit 1
fi

echo "Сервис запущен, предыдущая версия сохранена в $app_root/app-prev (stamp $stamp)."
REMOTE

echo "Проверяю HTTPS..."
for attempt in {1..10}; do
  if curl -fsS https://asiaflat.ru/catalog >/dev/null 2>&1; then
    echo "Деплой завершён: https://asiaflat.ru (за $((SECONDS - started_at)) с)"
    exit 0
  fi
  sleep 1
done

echo "Локальный сервис работает, но HTTPS-проверка не прошла. Проверьте nginx и DNS." >&2
exit 1
