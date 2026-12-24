import http from "node:http";
import { readFileSync } from "node:fs";

const BACKEND_PORT = Number(process.env.E2E_BACKEND_PORT ?? 4010);
const DEEPSEEK_PORT = Number(process.env.E2E_DEEPSEEK_PORT ?? 4011);

const listings = JSON.parse(
  readFileSync(new URL("../fixtures/listings.json", import.meta.url), "utf8"),
);
const detailExtras = JSON.parse(
  readFileSync(new URL("../fixtures/detail.json", import.meta.url), "utf8"),
);
const golden = JSON.parse(
  readFileSync(new URL("../fixtures/ai-golden.json", import.meta.url), "utf8"),
);

const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lP3J0wAAAABJRU5ErkJggg==",
  "base64",
);

const TELEGRAM_CONTACT_RE =
  /^(?:@?[A-Za-z0-9_]{5,32}|(?:https?:\/\/)?(?:t\.me|telegram\.me)\/[A-Za-z0-9_+\-/]+)$/i;

function isValidTelegramContact(value) {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  return (
    trimmed.length > 0 &&
    trimmed.length <= 256 &&
    TELEGRAM_CONTACT_RE.test(trimmed)
  );
}

let log = [];
let submissions = new Map();
let events = new Map();
let leadCounter = 1;
let eventCounter = 1;

function resetState() {
  log = [];
  submissions = new Map();
  events = new Map();
  leadCounter = 1;
  eventCounter = 1;
}

function record(server, req, url, body) {
  log.push({
    server,
    method: req.method,
    path: url.pathname,
    query: Object.fromEntries(url.searchParams.entries()),
    queryAll: Object.fromEntries(
      [...new Set(url.searchParams.keys())].map((key) => [
        key,
        url.searchParams.getAll(key),
      ]),
    ),
    body,
  });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > 64 * 1024) {
        reject(new Error("too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!raw) return resolve(null);
      try {
        resolve(JSON.parse(raw));
      } catch {
        resolve(raw);
      }
    });
    req.on("error", reject);
  });
}

function sendJson(res, status, data) {
  const payload = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(payload),
    "Cache-Control": "no-store",
  });
  res.end(payload);
}

function sendError(res, status, code, message = code) {
  sendJson(res, status, { error: { code, message } });
}

function filterListings(searchParams) {
  const subdistricts = searchParams
    .getAll("subdistrict_id")
    .map(Number)
    .filter(Number.isFinite);
  const types = searchParams.getAll("property_type");
  const bedrooms = searchParams.getAll("bedrooms").map(Number);
  const priceMin = searchParams.get("price_min");
  const priceMax = searchParams.get("price_max");
  const sort =
    searchParams.get("sort") === "price_desc" ? "price_desc" : "price_asc";

  let result = listings.filter((item) => {
    if (
      subdistricts.length > 0 &&
      !subdistricts.includes(item.subdistrict_id)
    ) {
      return false;
    }
    if (types.length > 0 && !types.includes(item.property_type)) return false;
    if (bedrooms.length > 0 && !bedrooms.includes(item.bedrooms)) return false;
    if (priceMin !== null && item.price < Number(priceMin)) return false;
    if (priceMax !== null && item.price > Number(priceMax)) return false;
    return true;
  });

  result = [...result].sort((a, b) =>
    sort === "price_desc"
      ? b.price - a.price || a.unit_id - b.unit_id
      : a.price - b.price || a.unit_id - b.unit_id,
  );
  return result;
}

function bedroomLabel(value) {
  if (value === 0) return "Студия";
  return `${value} спальн${value === 1 ? "я" : value < 5 ? "и" : "ен"}`;
}

function buildFilters(searchParams) {
  const filtered = filterListings(searchParams);
  const countBy = (items, keyFn) => {
    const map = new Map();
    for (const item of items) {
      const key = keyFn(item);
      if (!key) continue;
      const existing = map.get(key.id);
      if (existing) existing.count += 1;
      else map.set(key.id, { ...key, count: 1 });
    }
    return [...map.values()];
  };
  const districts = countBy(filtered, (item) => ({
    id: item.district_id,
    value: item.district_id,
    label: item.district,
  })).map(({ value, label, count }) => ({ value, label, count }));
  const subdistricts = countBy(filtered, (item) => ({
    id: item.subdistrict_id,
    value: item.subdistrict_id,
    label: item.subdistrict,
    district_id: item.district_id,
  }));
  const property_types = countBy(filtered, (item) => ({
    id: item.property_type,
    value: item.property_type,
    label: item.property_type_label,
  }));
  const bedrooms = countBy(filtered, (item) => ({
    id: item.bedrooms,
    value: item.bedrooms,
    label: item.bedrooms === 0 ? "Студия" : bedroomLabel(item.bedrooms),
  })).sort((a, b) => a.value - b.value);
  return { districts, subdistricts, property_types, bedrooms };
}

function detailFor(unitId) {
  const card = listings.find((item) => item.unit_id === unitId);
  if (!card) return null;
  const extras = detailExtras[String(unitId)] ?? {
    description: null,
    land_area: null,
    floor_number: null,
    total_floors: null,
    furnishing: null,
    construction_year: null,
    project: null,
    min_lease_months: null,
    pet_policy: "unknown",
    availability_status: "unknown",
    availability_date: null,
    deposit_amount: null,
    deposit_currency: null,
    address: null,
    latitude: 7.8,
    longitude: 98.3,
    amenities: [],
    views: [],
    project_amenities: [],
    nearby: [],
  };
  const allPhotos = Array.from({ length: card.photo_count }, (_, idx) => ({
    idx,
    path: `/srv/fazwaz/images/${unitId}/${idx}.webp`,
  }));
  return { ...card, ...extras, photos: allPhotos };
}

async function handleBackend(req, res, url) {
  const body = req.method === "POST" ? await readBody(req) : null;
  if (url.pathname !== "/health") {
    record("backend", req, url, body);
  }

  if (url.pathname === "/health") return sendJson(res, 200, { status: "ok" });
  if (url.pathname === "/__reset" && req.method === "POST") {
    resetState();
    return sendJson(res, 200, { ok: true });
  }
  if (url.pathname === "/__log" && req.method === "GET") {
    return sendJson(res, 200, { requests: log });
  }

  if (url.pathname === "/api/v1/listings" && req.method === "GET") {
    const filtered = filterListings(url.searchParams);
    const page = Math.max(1, Number(url.searchParams.get("page") ?? 1) || 1);
    const pageSize = Math.min(
      100,
      Math.max(1, Number(url.searchParams.get("page_size") ?? 20) || 20),
    );
    const start = (page - 1) * pageSize;
    return sendJson(res, 200, {
      items: filtered.slice(start, start + pageSize),
      total: filtered.length,
      page,
      page_size: pageSize,
    });
  }

  if (url.pathname === "/api/v1/filters" && req.method === "GET") {
    return sendJson(res, 200, buildFilters(url.searchParams));
  }

  const detailMatch = /^\/api\/v1\/listings\/(\d+)$/.exec(url.pathname);
  if (detailMatch && req.method === "GET") {
    const detail = detailFor(Number(detailMatch[1]));
    if (!detail) {
      return sendError(res, 404, "listing_not_found", "Listing not found");
    }
    return sendJson(res, 200, detail);
  }

  const mediaMatch = /^\/media\/(\d+)\/(\d+)$/.exec(url.pathname);
  if (mediaMatch && req.method === "GET") {
    const unitId = Number(mediaMatch[1]);
    const idx = Number(mediaMatch[2]);
    const card = listings.find((item) => item.unit_id === unitId);
    if (!card || idx < 0 || idx >= card.photo_count) {
      res.writeHead(404, { "Content-Type": "text/plain" });
      res.end("Not Found");
      return;
    }
    res.writeHead(200, {
      "Content-Type": "image/png",
      "Content-Length": PNG_1X1.length,
      "Cache-Control": "public, max-age=3600",
    });
    res.end(PNG_1X1);
    return;
  }

  if (url.pathname === "/api/v1/web/requests" && req.method === "POST") {
    const payload = body && typeof body === "object" ? body : {};
    if (
      !Array.isArray(payload.manager_ids) ||
      payload.manager_ids.length === 0
    ) {
      return sendError(res, 400, "invalid_body", "manager_ids required");
    }
    if (
      Object.prototype.hasOwnProperty.call(payload, "telegram_contact") &&
      !isValidTelegramContact(payload.telegram_contact)
    ) {
      return sendError(res, 400, "invalid_body", "invalid telegram_contact");
    }
    if (payload.phone === "+79990000000") {
      return sendError(res, 503, "database_unavailable", "db down");
    }
    if (typeof payload.name === "string" && payload.name.includes("Конфликт")) {
      return sendError(res, 409, "submission_conflict", "conflict");
    }
    const key = String(payload.submission_key ?? "");
    const signature = JSON.stringify(payload);
    if (submissions.has(key)) {
      const previous = submissions.get(key);
      if (previous.signature !== signature) {
        return sendError(res, 409, "submission_conflict", "conflict");
      }
      return sendJson(res, 200, previous.receipt);
    }
    const card = listings.find((item) => item.unit_id === payload.unit_id);
    if (!card) {
      return sendError(res, 404, "listing_not_found", "Listing not found");
    }
    const receipt = {
      id: leadCounter++,
      listing_title: card.title,
      monthly_price: card.price,
      address: detailExtras[String(card.unit_id)]?.address ?? card.district,
    };
    submissions.set(key, { signature, receipt });
    return sendJson(res, 200, receipt);
  }

  if (url.pathname === "/api/v1/web/events" && req.method === "POST") {
    const payload = body && typeof body === "object" ? body : {};
    const eventKey = payload.event?.event_id;
    if (events.has(eventKey)) {
      return sendJson(res, 200, { event: events.get(eventKey) });
    }
    const stored = {
      id: eventCounter++,
      ...(payload.event ?? {}),
    };
    events.set(eventKey, stored);
    return sendJson(res, 201, { event: stored });
  }

  return sendError(res, 404, "not_found", "Not found");
}

function deepSeekReply(phrase) {
  if (phrase.includes("ошибка") || phrase.includes("сбой")) {
    return { status: 500, error: true };
  }
  if (phrase.includes("апартаменты") && phrase.includes("200.000")) {
    return { status: 200, content: golden.modelResponse };
  }
  if (phrase.includes("2 спальни") || phrase.includes("2-спальная")) {
    return {
      status: 200,
      content: { bedrooms: [2], areas_primary: ["kata"] },
    };
  }
  if (phrase.includes("Патонг не нужен") || phrase.includes("кроме Патонга")) {
    return { status: 200, content: { excluded_areas: ["patong"] } };
  }
  if (phrase.includes("1500 долларов")) {
    return {
      status: 200,
      content: { currency: "USD", areas_primary: ["kata"] },
    };
  }
  if (phrase.includes("80")) {
    return { status: 200, content: { price_max: 80000, currency: "RUB" } };
  }
  if (phrase.includes("вид на море")) {
    return {
      status: 200,
      content: {
        areas_primary: ["kata"],
        unsupported_conditions: ["вид на море"],
      },
    };
  }
  if (phrase.includes("снять всё")) {
    return {
      status: 200,
      content: {
        property_types: null,
        bedrooms: null,
        areas_primary: null,
        areas_fallback: null,
        price_min: null,
        price_max: null,
        check_in: null,
        check_out: null,
      },
    };
  }
  return { status: 200, content: {} };
}

async function handleDeepSeek(req, res, url) {
  const body = req.method === "POST" ? await readBody(req) : null;
  record("deepseek", req, url, body);

  if (url.pathname === "/health") return sendJson(res, 200, { status: "ok" });
  if (url.pathname === "/__reset" && req.method === "POST") {
    resetState();
    return sendJson(res, 200, { ok: true });
  }
  if (url.pathname === "/__log" && req.method === "GET") {
    return sendJson(res, 200, { requests: log });
  }

  if (url.pathname === "/v1/chat/completions" && req.method === "POST") {
    const messages = Array.isArray(body?.messages) ? body.messages : [];
    const userMessage =
      messages.find((m) => m && m.role === "user")?.content ?? "";
    let phrase = "";
    try {
      const marker = "instructions): ";
      const index = userMessage.indexOf(marker);
      if (index >= 0) {
        phrase = JSON.parse(userMessage.slice(index + marker.length));
      }
    } catch {
      phrase = "";
    }
    const reply = deepSeekReply(String(phrase));
    if (reply.status !== 200) {
      return sendJson(res, reply.status, { error: "upstream_error" });
    }
    return sendJson(res, 200, {
      id: "stub",
      object: "chat.completion",
      choices: [
        {
          index: 0,
          message: {
            role: "assistant",
            content: JSON.stringify(reply.content),
          },
          finish_reason: "stop",
        },
      ],
    });
  }

  return sendError(res, 404, "not_found", "Not found");
}

const backend = http.createServer((req, res) => {
  const url = new URL(req.url ?? "/", `http://127.0.0.1:${BACKEND_PORT}`);
  handleBackend(req, res, url).catch((error) => {
    sendError(res, 500, "stub_error", String(error?.message ?? error));
  });
});

const deepseek = http.createServer((req, res) => {
  const url = new URL(req.url ?? "/", `http://127.0.0.1:${DEEPSEEK_PORT}`);
  handleDeepSeek(req, res, url).catch((error) => {
    sendError(res, 500, "stub_error", String(error?.message ?? error));
  });
});

backend.listen(BACKEND_PORT, "127.0.0.1");
deepseek.listen(DEEPSEEK_PORT, "127.0.0.1");

console.log(`E2E stubs: backend=${BACKEND_PORT}, deepseek=${DEEPSEEK_PORT}`);
