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
- `BACKEND_BASE_URL=http://localhost:3001` (usado para returnUrl de Webpay)
- `FRONTEND_BASE_URL=http://localhost:5173` (destino del resultado de pago)
- `WEBPAY_ENV=integration` (deja integration para sandbox; sólo cambiar en productivo)
- Opcional: `WEBPAY_COMMERCE_CODE` y `WEBPAY_API_KEY` si Transbank entrega credenciales propias.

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
- Pagos Webpay Plus:
  - `POST /api/payments/webpay/create` (JWT del comprador + Idempotency-Key) → retorna `{ url, token }`.
  - `POST /api/payments/webpay/commit` (callback de Webpay) → realiza el commit y redirige al frontend.

### Flujo Webpay (modo integración)
1. El frontend crea una orden y llama a `/api/payments/webpay/create` con `order_id`.
2. El backend genera `buyOrder`/`sessionId`, invoca al SDK oficial `transbank-sdk` y almacena el token en la tabla `payments`.
3. El frontend construye un formulario POST hacia la URL devuelta por Webpay con `token_ws`.
4. Webpay envía el resultado a `POST /api/payments/webpay/commit` (returnUrl), que confirma la transacción, actualiza `payments`/`orders` y finalmente redirige a `${FRONTEND_BASE_URL}/payment-result?status=...`.
5. La vista `payment-result` muestra al usuario el estado final usando los query params.

## Base de datos
- El esquema inicial se carga desde `schema.sql` cuando la base parte vacía y se levanta con `docker compose up db`.

## Pruebas rápidas
```bash
curl http://localhost:3001/
```

## Problemas comunes
- La API no conecta a DB en Docker: confirma que el host en `DATABASE_URL` es `db` (no `localhost`).
- Puerto 3001 ocupado: cambia el mapeo en `docker-compose.yml` o detén el proceso en conflicto.

