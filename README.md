# ApproveFlow

Система последовательного согласования заявок (2 этапа) с версионированием, оптимистичной блокировкой в транзакциях MongoDB, real-time уведомлениями через Socket.IO, GraphQL, потоковым CSV-экспортом и вспомогательным микросервисом отчетов.

## Структура монорепозитория

- `api/` — основной Backend: NestJS (`@nestjs/platform-express`), TypeScript, Mongoose, `@nestjs/swagger`, `@nestjs/graphql` (`@nestjs/apollo`), Socket.IO (`@nestjs/websockets`).
- `web/` — Frontend: Next.js (App Router), TypeScript, CSS Modules. Строгое разделение Server Components (`layout.tsx`, `page.tsx`) и Client Components (`src/components/*`).
- `report-service/` — вспомогательный микросервис на чистом Node.js + Express + TypeScript (без БД).
- `scripts/prisma-read/` — изолированный read-only скрипт на Prisma для чтения коллекции `categories` из MongoDB и сравнения результатов с Mongoose.
- `docker-compose.yml` — MongoDB 7 в режиме Replica Set (`--replSet rs0`).
- `.env.example` — шаблон переменных окружения.

## Быстрый старт

### 1. Подготовка переменных окружения
```bash
cp .env.example .env
```

### 2. Запуск MongoDB (Replica Set `rs0`)
```bash
docker compose up -d
```
Healthcheck автоматически инициализирует Replica Set `rs0` (требуется для многодокументных транзакций MongoDB).

### 3. Установка зависимостей
```bash
cd api && npm install && cd ..
cd report-service && npm install && cd ..
cd web && npm install && cd ..
cd scripts/prisma-read && npm install && npm run generate && cd ../..
```

### 4. Заполнение базы (seed)
```bash
cd api
npm run seed
```

Создаются учетные записи и стартовые категории:
| Роль | Email | Пароль | Примечание |
|---|---|---|---|
| `admin` | `admin@approveflow.local` | `AdminPass123!` | Управление категориями, отчеты, просмотр всех заявок |
| `reviewer` | `reviewer1@approveflow.local` | `Reviewer1Pass!` | Проверяющий Этапа 1 |
| `reviewer` | `reviewer2@approveflow.local` | `Reviewer2Pass!` | Проверяющий Этапа 2 |
| `author` | `author@approveflow.local` | `AuthorPass123!` | Создание и отправка заявок |

### 5. Запуск сервисов
В отдельных терминалах:
```bash
# 1. Основной API (http://localhost:3001)
cd api && npm run dev

# 2. Сервис отчетов (http://localhost:3002)
cd report-service && npm run dev

# 3. Frontend (http://localhost:3000)
cd web && npm run dev
```

Полезные адреса:
- Web UI: `http://localhost:3000`
- REST API: `http://localhost:3001/api/v1`
- Swagger UI: `http://localhost:3001/api/docs`
- GraphQL: `http://localhost:3001/graphql`
- Report Service health: `http://localhost:3002/health`

### 6. Запуск Prisma read-only сравнения категорий
```bash
cd scripts/prisma-read
npm run run
```

## Ключевые архитектурные правила

1. **Единый формат ошибок REST (`/api/v1`)**:
   ```json
   {
     "error": {
       "code": "STRING_CODE",
       "message": "Человекочитаемое описание",
       "fields": { "field": "ошибка" }
     }
   }
   ```
   - `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })`.
   - Mongo duplicate key (`11000`) -> `409 Conflict`.
2. **Безопасность и JWT**:
   - `POST /api/v1/auth/register` всегда назначает роль `author`.
   - Пароль: от 10 символов, проверка лимита `bcrypt` (не более 72 байт UTF-8).
   - JWT живет 60 минут; на клиенте хранится строго в памяти (React state).
   - Guards: без токена -> `401`, запрещенная роль -> `403`, чужой приватный объект -> `404`.
3. **Транзакции и оптимистичная блокировка**:
   - `submit`, `approve`, `reject`, `return`, `updateDraft`, `createVersion` выполняются внутри `connection.startSession()` + `session.withTransaction()`.
   - Проверяются `guardVersion`, активная версия и этап, с атомарным `$inc: { guardVersion: 1 }`; при конфликте возвращается `409 Conflict`.
   - После возврата (`returned`) прошлые версии иммутабельны (`isImmutable: true`); автор создает новую версию (`POST /api/v1/requests/:id/versions`) и при повторном `submit` согласование стартует заново с Этапа 1.
4. **Real-time (Socket.IO)**:
   - Авторизация по JWT при подключении; события `request.changed` и `approval.pending` отправляются строго в персональные комнаты `user:${userId}` после коммита в БД.
5. **GraphQL (`/graphql`)**:
   - Ровно 2 Query: `myRequests(status, page, limit)` и `request(id)`.
   - Те же сервисы и проверки прав, ограничение глубины запроса (`maxDepth = 5`) и `limit <= 50`.
6. **Отчеты и кеш**:
   - Справочник категорий кешируется в `Map` (TTL 60 сек, лимит 100 ключей, сброс при изменении категорий).
   - `GET /api/v1/reports/export.csv`: потоковый экспорт через `cursor()` + `stream.pipeline` + экранирование CSV-инъекций (`=`, `+`, `-`, `@`).
   - `GET /api/v1/reports/approvals`: до 5000 обезличенных `{ group, value }` отправляются в `report-service` (`POST /summary`, `x-internal-key`, таймаут `3000ms`), при падении возвращается `503` только для этого эндпоинта.
