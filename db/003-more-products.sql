-- Seed adicional: catálogo extendido para `listings`
BEGIN;

WITH seller_source AS (
  SELECT id
  FROM users
  ORDER BY CASE WHEN role = 'admin' THEN 0 ELSE 1 END, created_at
  LIMIT 1
)
INSERT INTO listings (
  seller_id,
  title,
  description,
  price_clp,
  category,
  delivery_time_hours,
  stock,
  is_active,
  status
)
SELECT
  s.id,
  data.title,
  data.description,
  data.price_clp,
  data.category,
  data.delivery_time_hours,
  data.stock,
  TRUE,
  'published'
FROM seller_source s
CROSS JOIN (
  VALUES
    ('Cuenta Valorant LVL 20', 'Cuenta con rango Plata, lista para ranked', 18000, 'Cuentas', 0, 2),
    ('Skin AK-47 (CS2)', 'Diseño épico, condición Minimal Wear', 25000, 'Diseños', 0, 1),
    ('Coaching LoL 1 hora', 'Sesión individual con análisis de replays', 7000, 'Coaching', 0, 10),
    ('Boost Dota 2 Herald->Guardian', 'Entrega en 48 horas aprox.', 22000, 'Servicios', 48, 2),
    ('Cuenta Minecraft Premium', 'Java Edition con acceso completo', 12000, 'Cuentas', 0, 5),
    ('Servicio Config OBS', 'Seteo profesional para streaming', 15000, 'Servicios Creativos', 24, 3),
    ('Tarjeta PSN $10', 'Código digital PSN USA', 11500, 'Gift Cards', 0, 15),
    ('Gems Clash of Clans', 'Recarga 1200 gemas (entrega 24h)', 9000, 'Ítems', 24, 20),
    ('Cuenta Fortnite con Skins', 'Incluye set OG y bailes clásicos', 30000, 'Cuentas', 0, 1),
    ('Boost Overwatch Bronce->Plata', 'Entrega en 24-36 horas', 19000, 'Servicios', 36, 2),
    ('Diseño Banner Twitch', 'Banner estático personalizado', 8000, 'Servicios Creativos', 72, 5),
    ('Tarjeta Steam $20', 'Código digital global', 19000, 'Gift Cards', 0, 10),
    ('Cuenta GTA V PC', 'Acceso Social Club', 14000, 'Cuentas', 0, 4),
    ('Coaching Aim FPS 1h', 'Rutina y análisis de aim', 9000, 'Coaching', 0, 6),
    ('Skin Knife (CS2)', 'Knife Doppler, condición Field-Tested', 150000, 'Diseños', 0, 1),
    ('Ítems PoE Bundle', 'Paquete de currency variada', 11000, 'Ítems', 0, 8),
    ('Boost TFT Plat->Diamante', 'Subida de elo en 72h', 26000, 'Servicios', 72, 2),
    ('Cuenta Rocket League', 'Incluye DLCs básicos', 13000, 'Cuentas', 0, 3),
    ('Edición de Clips', 'Edición de 5 clips con subtítulos', 20000, 'Servicios Creativos', 96, 2),
    ('Tarjeta Xbox $15', 'Código digital global', 14500, 'Gift Cards', 0, 10),
    ('Skin Phantom Valorant', 'Skin Prime, condición nueva', 18000, 'Diseños', 0, 2),
    ('Gemas Brawl Stars', 'Paquete 170 gemas', 7500, 'Ítems', 24, 25),
    ('Coaching Dota 2 2h', 'Macrojuego y rotaciones', 16000, 'Coaching', 0, 4),
    ('Setup Overlay Stream', 'Overlay animado para OBS', 35000, 'Servicios Creativos', 120, 2)
) AS data(title, description, price_clp, category, delivery_time_hours, stock)
WHERE s.id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM listings l
    WHERE l.title = data.title
  );

COMMIT;
