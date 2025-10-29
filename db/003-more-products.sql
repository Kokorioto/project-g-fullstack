-- Seed: más productos de ejemplo para catálogo (~24)
BEGIN;

INSERT INTO products (name, description, price, category, delivery_time_hours, stock, status)
VALUES
('Cuenta Valorant LVL 20', 'Cuenta con rango Plata, lista para ranked', 18000, 'Cuentas', 0, 2, 'published'),
('Skin AK-47 (CS2)', 'Diseño épico, condición Minimal Wear', 25000, 'Diseños', 0, 1, 'published'),
('Coaching LoL 1 hora', 'Sesión individual con análisis de replays', 7000, 'Coaching', 0, 10, 'published'),
('Boost Dota 2 Herald->Guardian', 'Entrega en 48 horas aprox.', 22000, 'Servicios', 48, 2, 'published'),
('Cuenta Minecraft Premium', 'Java Edition con acceso completo', 12000, 'Cuentas', 0, 5, 'published'),
('Servicio Config OBS', 'Seteo profesional para streaming', 15000, 'Servicios Creativos', 24, 3, 'published'),
('Tarjeta PSN $10', 'Código digital PSN USA', 11500, 'Gift Cards', 0, 15, 'published'),
('Gems Clash of Clans', 'Recarga 1200 gemas (entrega 24h)', 9000, 'Ítems', 24, 20, 'published'),
('Cuenta Fortnite con Skins', 'Incluye set OG y bailes clásicos', 30000, 'Cuentas', 0, 1, 'published'),
('Boost Overwatch Bronce->Plata', 'Entrega en 24-36 horas', 19000, 'Servicios', 36, 2, 'published'),
('Diseño Banner Twitch', 'Banner estático personalizado', 8000, 'Servicios Creativos', 72, 5, 'published'),
('Tarjeta Steam $20', 'Código digital global', 19000, 'Gift Cards', 0, 10, 'published'),
('Cuenta GTA V PC', 'Acceso Social Club', 14000, 'Cuentas', 0, 4, 'published'),
('Coaching Aim FPS 1h', 'Rutina y análisis de aim', 9000, 'Coaching', 0, 6, 'published'),
('Skin Knife (CS2)', 'Knife Doppler, condición Field-Tested', 150000, 'Diseños', 0, 1, 'published'),
('Ítems PoE Bundle', 'Paquete de currency variada', 11000, 'Ítems', 0, 8, 'published'),
('Boost TFT Plat->Diamante', 'Subida de elo en 72h', 26000, 'Servicios', 72, 2, 'published'),
('Cuenta Rocket League', 'Incluye DLCs básicos', 13000, 'Cuentas', 0, 3, 'published'),
('Edición de Clips', 'Edición de 5 clips con subtítulos', 20000, 'Servicios Creativos', 96, 2, 'published'),
('Tarjeta Xbox $15', 'Código digital global', 14500, 'Gift Cards', 0, 10, 'published'),
('Skin Phantom Valorant', 'Skin Prime, condición nueva', 18000, 'Diseños', 0, 2, 'published'),
('Gemas Brawl Stars', 'Paquete 170 gemas', 7500, 'Ítems', 24, 25, 'published'),
('Coaching Dota 2 2h', 'Macrojuego y rotaciones', 16000, 'Coaching', 0, 4, 'published'),
('Setup Overlay Stream', 'Overlay animado para OBS', 35000, 'Servicios Creativos', 120, 2, 'published');

COMMIT;

