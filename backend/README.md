## Backend (API)

Servidor Express (ES Modules) con PostgreSQL.

## Requisitos (modo host)
- Node.js 20.x y npm
- Base de datos disponible (local o vía Docker Compose)

## Variables de entorno
Archivo: `.env`
- `PORT=3001`
- `DATABASE_URL=postgres://projectg:projectg@localhost:5432/projectg`
- `JWT_SECRET=...`

En Docker Compose, el backend usa `DATABASE_URL=postgres://projectg:projectg@db:5432/projectg` (hostname interno `db`).

## Comandos
```bash
# instalar dependencias
npm install

# desarrollo (host)
npm run dev

# producción (host)
npm start
```
El servidor escucha en `http://localhost:3001`.

## Endpoints
- Salud: `GET /`
- Usuarios: `POST /api/users/register`, `POST /api/users/login`
- Productos: `GET /api/products`, `GET /api/products/:id`, `POST /api/products` (requiere JWT)

## Base de datos
- El esquema inicial se carga desde `schema.sql` cuando la base parte vacía y se levanta con `docker compose up db`.

## Pruebas rápidas
```bash
curl http://localhost:3001/
```

## Problemas comunes
- La API no conecta a DB en Docker: confirma que el host en `DATABASE_URL` es `db` (no `localhost`).
- Puerto 3001 ocupado: cambia el mapeo en `docker-compose.yml` o detén el proceso en conflicto.

