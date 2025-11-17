# Project G

Monorepo con Frontend (Vite/React), Backend (Node/Express + PostgreSQL) y orquestación con Docker Compose para desarrollo local.

## Requisitos
- Docker Desktop (Compose v2)
- Opcional para correr en host: Node.js 20.x y npm

## Servicios y Puertos
- Base de datos (PostgreSQL 16): `localhost:5432`
- API Backend: `http://localhost:3001`
- Frontend (Vite): `http://localhost:5173`

## Arranque Rápido (Docker)
```bash
docker compose up -d --build
```
- Ver estado: `docker compose ps`
- Logs backend: `docker compose logs -f backend`
- Logs frontend: `docker compose logs -f frontend`

Abre en el navegador:
- Frontend: http://localhost:5173/
- Salud API: http://localhost:3001/

## Variables de Entorno
Backend (`backend/.env`):
- `PORT=3001`
- `DATABASE_URL=postgres://projectg:projectg@localhost:5432/projectg`
- `CORS_ORIGIN=http://localhost:5173`
- `JWT_SECRET=...`
- `JWT_EXPIRES_IN=15m`
- `REFRESH_EXPIRES_IN=7d`

En Docker, `docker-compose.yml` sobreescribe `DATABASE_URL` a `postgres://projectg:projectg@db:5432/projectg` para usar el hostname interno `db`.

Frontend (`frontend/.env` opcional):
- `VITE_API_URL=http://localhost:3001/api` (si no lo defines, el frontend detecta protocolo/host actual y asume el backend en el puerto 3001; especifica un dominio/IP explícito si accedes desde otra red o dispositivo).

## API (Resumen)
Base: `http://localhost:3001/api`

Usuarios
- `POST /users/register` — registra usuario
  - Body JSON: `{ "nombre": string, "email": string, "password": string }`
  - Respuesta 201: `{ user: { id, nombre, email }, token }`
- `POST /users/login` — autentica usuario
  - Body JSON: `{ "email": string, "password": string }`
  - Respuesta 200: `{ user: { id, nombre, email }, token }`

Productos
- `GET /products` — listado con filtros y paginación
  - Query: `search`, `categories`, `minPrice`, `maxPrice`, `sort`, `limit`, `page`
  - Respuesta 200: `{ items: [...], meta: { page, limit, totalItems, totalPages, hasMore } }`
- `GET /products/:id` — detalle
- `POST /products` — crear (requiere `Authorization: Bearer <token>`)

Ejemplos rápidos (curl)
```bash
# Salud
curl -i http://localhost:3001/

# Registro
curl -s -X POST http://localhost:3001/api/users/register \
  -H 'Content-Type: application/json' \
  -d '{"nombre":"Demo","email":"demo@example.com","password":"123456"}'

# Login
curl -s -X POST http://localhost:3001/api/users/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"demo@example.com","password":"123456"}'

# Listado de productos
curl -s 'http://localhost:3001/api/products?search=cuenta&limit=12&page=1'
```

## Desarrollo (Modos Alternativos)

Solo DB en Docker + Backend en Host
```bash
docker compose up -d db
cd backend
npm install
npm run dev
```
La `DATABASE_URL` en `backend/.env` debe apuntar a `localhost` (ya viene así).

Solo Frontend en Host
```bash
cd frontend
npm install
npm run dev
```
Asegura que `VITE_API_URL` apunte a `http://localhost:3001/api` (default).

## Estructura del Proyecto
- `docker-compose.yml` — orquesta db, backend y frontend
- `backend/` — API (Express, ES Modules)
  - `server.js` — punto de entrada
  - `config/db.js` — conexión PostgreSQL (`DATABASE_URL`)
  - `routes/` — `products.js`, `users.js`
  - `controllers/` — lógica de negocio
- `frontend/` — Vite + React + Tailwind
  - `src/services/api.js` — cliente HTTP (Axios)
- `schema.sql` — esquema y seed inicial para desarrollo

## Base de Datos
- Al primer arranque de `db` (vacía), `schema.sql` se aplica automáticamente.
- Datos de ejemplo mínimos se insertan para facilitar pruebas.

## Comandos Útiles
- Parar todo: `docker compose down`
- Parar y borrar datos de DB: `docker compose down -v`
- Reconstruir imágenes: `docker compose build --no-cache`
- Reiniciar un servicio: `docker compose restart backend` | `frontend`

## Solución de Problemas
- Puertos ocupados (5432/3001/5173): libera el puerto o ajusta mapeos en `docker-compose.yml`.
- DB no llega a healthy: `docker compose logs -f db`. Para reinicio limpio: `docker compose down -v` y vuelve a levantar.
- Frontend no llega a la API: valida `VITE_API_URL` y que el backend responda en `http://localhost:3001`.
- CORS: revisa `CORS_ORIGIN` en `backend/.env`.
