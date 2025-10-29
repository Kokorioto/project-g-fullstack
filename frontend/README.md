## Frontend (Vite/React)

Aplicación React con Vite y Tailwind.

## Requisitos (modo host)
- Node.js 20.x y npm

## Variables de entorno
- `VITE_API_URL` (opcional). Por defecto apunta a `http://localhost:3001/api`.

## Comandos
```bash
# instalar dependencias
npm install

# desarrollo
npm run dev

# build de producción
npm run build

# previsualizar build
npm run preview
```

Servidor de desarrollo en `http://localhost:5173/`.

## Uso con Docker Compose
- `docker compose up -d --build`
- El frontend se expone en `http://localhost:5173/` (con `--host` habilitado).
- Llama a la API en `http://localhost:3001/api`.

## Problemas comunes
- Puerto 5173 ocupado: ajusta el mapping en `docker-compose.yml`.
- No se comunica con la API: revisa `VITE_API_URL` y que el backend esté en `http://localhost:3001`.

