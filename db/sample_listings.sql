-- Seed automatizado de publicaciones para el admin principal
-- Ejecutar con: psql "$DATABASE_URL" -f db/sample_listings.sql
-- Reemplaza el correo si tu super admin usa otro email.

WITH admin_user AS (
  SELECT id
  FROM users
  WHERE email = 'soporte.projectg@gmail.com'
  LIMIT 1
)
INSERT INTO listings (
  seller_id,
  title,
  description,
  category,
  price_clp,
  stock,
  delivery_time_hours,
  thumbnail_url,
  is_active
)
SELECT
  admin_user.id,
  data.title,
  data.description,
  data.category,
  data.price_clp,
  data.stock,
  data.delivery_time_hours,
  data.thumbnail_url,
  TRUE
FROM admin_user,
LATERAL (
  VALUES
    ('Cuenta ultimate WoW', 'Cuenta con raids completadas y monturas exclusivas. Incluye soporte para cambio de correo.', 'Cuentas', 75000, 1, 12, 'https://source.unsplash.com/featured/1200x800?warcraft'),
    ('Boost Valorant Inmortal', 'Coaching + boost a rango Inmortal con reporte de partidas y tracker.', 'Servicios Creativos', 55000, 3, 24, 'https://source.unsplash.com/featured/1200x800?valorant'),
    ('Paquete skins Fortnite', 'Colección de skins OG listas para entrega inmediata. Incluye instrucciones de transferencia.', 'Items', 32000, 2, 6, 'https://source.unsplash.com/featured/1200x800?fortnite'),
    ('Arte para stream en Twitch', 'Overlay animado + paneles + alertas. Personalizado en base a tu identidad visual.', 'Diseños', 68000, 5, 72, 'https://source.unsplash.com/featured/1200x800?graphic-design'),
    ('Coaching League of Legends', 'Sesiones 1:1 de 90 min. VOD review, plan personalizado y seguimiento semanal.', 'Coaching', 28000, 10, 24, 'https://source.unsplash.com/featured/1200x800?league-of-legends'),
    ('Diseño de logo esports', 'Logo vectorizado con variantes para redes sociales y merch. Incluye 2 rondas de cambios.', 'Servicios Creativos', 45000, 4, 96, 'https://source.unsplash.com/featured/1200x800?e-sports'),
    ('Cuenta Steam con AAA recientes', 'Cuenta secundaria con juegos AAA 2025, entregada con correo y respaldo.', 'Cuentas', 120000, 1, 24, 'https://source.unsplash.com/featured/1200x800?steam'),
    ('Edición de highlight Apex', 'Video highlight 4K 60fps de hasta 5 minutos. Incluye subtítulos y efectos.', 'Servicios Creativos', 26000, 6, 48, 'https://source.unsplash.com/featured/1200x800?video-editing'),
    ('Coaching CS2 AimLabs', 'Entrenamiento de aim avanzado con rutinas y plan de práctica semanal.', 'Coaching', 24000, 8, 24, 'https://source.unsplash.com/featured/1200x800?csgo'),
    ('Banner animado para TikTok', 'Animación vertical optimizada para TikTok y Reels, entrega en MP4 + proyecto.', 'Diseños', 38000, 5, 48, 'https://source.unsplash.com/featured/1200x800?motion-graphics'),
    ('Gift card Battle.net CLP 20k', 'Código digital validado. Entrega instantánea con comprobante.', 'Items', 20000, 15, 1, 'https://source.unsplash.com/featured/1200x800?gift-card'),
    ('Macro set stream deck', 'Perfil completo para Elgato Stream Deck listo para OBS y atajos.', 'Servicios Creativos', 15000, 9, 12, 'https://source.unsplash.com/featured/1200x800?streaming'),
    ('Coaching Rocket League SSL', 'Sesión intensiva 120 min con análisis en vivo y plan técnico.', 'Coaching', 36000, 4, 24, 'https://source.unsplash.com/featured/1200x800?rocket-league'),
    ('Diseño de emotes estilo chibi', 'Pack de 6 emotes chibi listos para Twitch/Discord. Incluye archivos fuente.', 'Diseños', 52000, 7, 72, 'https://source.unsplash.com/featured/1200x800?chibi'),
    ('Cuenta Genshin AR55', 'Roster meta actualizado, armas 5*. Incluye captura y soporte postventa.', 'Cuentas', 98000, 1, 48, 'https://source.unsplash.com/featured/1200x800?genshin'),
    ('Editor thumbnails YouTube', 'Paquete mensual de 8 thumbnails optimizados CTR + ajustes ilimitados.', 'Servicios Creativos', 70000, 3, 168, 'https://source.unsplash.com/featured/1200x800?youtube'),
    ('Lote 100M monedas FC24', 'Monedas verificadas para FC24. Entrega segura vía trade protegido.', 'Items', 45000, 20, 4, 'https://source.unsplash.com/featured/1200x800?fifa'),
    ('Paquete alertas OBS premium', 'Alertas personalizadas animadas con audio exclusivo.', 'Diseños', 60000, 5, 120, 'https://source.unsplash.com/featured/1200x800?obs'),
    ('Coaching Dota2 Immortal', 'Evaluación + 3 entrenamientos con seguimiento en Dotabuff.', 'Coaching', 33000, 6, 24, 'https://source.unsplash.com/featured/1200x800?dota'),
    ('Cuenta Apex Predator', 'Cuenta con skins exclusivas y badges Predator. Se entrega con autenticación.', 'Cuentas', 110000, 1, 36, 'https://source.unsplash.com/featured/1200x800?apex-legends'),
    ('NFT banner animado', 'Diseño animado en formato MP4/GIF ideal para promociones Web3.', 'Diseños', 39000, 4, 72, 'https://source.unsplash.com/featured/1200x800?nft'),
    ('Guía automatización Discord', 'Setup de bots + scripts para moderación y roles.', 'Servicios Creativos', 25000, 5, 24, 'https://source.unsplash.com/featured/1200x800?discord'),
    ('Pack overlays torneo', 'Kit completo de overlays para torneos (brackets, vs, scoreboard).', 'Diseños', 78000, 3, 120, 'https://source.unsplash.com/featured/1200x800?overlay'),
    ('Macros MMO personalizadas', 'Configuración de macros y keybinds para MMO populares.', 'Servicios Creativos', 18000, 10, 24, 'https://source.unsplash.com/featured/1200x800?mmo'),
    ('Boost Overwatch Top500', 'Servicio acompañado con streaming y reporte diario.', 'Coaching', 64000, 2, 72, 'https://source.unsplash.com/featured/1200x800?overwatch'),
    ('Set stickers telegram', 'Paquete de 15 stickers vectoriales con estilo kawaii.', 'Diseños', 34000, 6, 72, 'https://source.unsplash.com/featured/1200x800?stickers'),
    ('Cuenta Roblox devex', 'Cuenta lista para DevEx con experiencias monetizadas.', 'Cuentas', 56000, 1, 36, 'https://source.unsplash.com/featured/1200x800?roblox'),
    ('Edición montajes Warzone', 'Montaje 3 min con sync musical + efectos.', 'Servicios Creativos', 42000, 5, 72, 'https://source.unsplash.com/featured/1200x800?warzone'),
    ('Diagramación tienda Etsy', 'Configuración de mockups y listado optimizado SEO.', 'Servicios Creativos', 31000, 4, 48, 'https://source.unsplash.com/featured/1200x800?etsy'),
    ('Paquete miniaturas shorts', '10 miniaturas formato vertical optimizadas para Shorts/Reels.', 'Diseños', 37000, 6, 96, 'https://source.unsplash.com/featured/1200x800?shorts'),
    ('Coaching PUBG competitivo', 'Entrenamiento táctico + revisión de scrims con planilla táctica.', 'Coaching', 29000, 4, 24, 'https://source.unsplash.com/featured/1200x800?pubg'),
    ('Cuenta osu! top regional', 'Cuenta con scores top regional y skins exclusivas.', 'Cuentas', 65000, 1, 48, 'https://source.unsplash.com/featured/1200x800?osu'),
    ('Traducción guías gaming', 'Traducción ENG-ESP de hasta 6k palabras con terminología gamer.', 'Servicios Creativos', 52000, 5, 120, 'https://source.unsplash.com/featured/1200x800?translation'),
    ('Pack alertas VTuber', 'Diseño inspirado anime + sonidos SFX únicos.', 'Diseños', 61000, 4, 96, 'https://source.unsplash.com/featured/1200x800?vtuber'),
    ('Edición podcasts gaming', 'Edición + masterización de episodio 60 min con intro/outro.', 'Servicios Creativos', 27000, 8, 72, 'https://source.unsplash.com/featured/1200x800?podcast'),
    ('Consultoría monetización Twitch', 'Análisis de métricas + plan de membresías y donaciones.', 'Servicios Creativos', 38000, 5, 48, 'https://source.unsplash.com/featured/1200x800?twitch'),
    ('Cuenta Destiny 2 full DLCs', 'Cuenta con todas las expansiones y raid clears. Entrega segura.', 'Cuentas', 102000, 1, 48, 'https://source.unsplash.com/featured/1200x800?destiny-2'),
    ('Diseño banner Spotify', 'Diseño de banner y portada para artistas en Spotify.', 'Diseños', 26000, 7, 72, 'https://source.unsplash.com/featured/1200x800?spotify'),
    ('Scripts automatización OBS', 'Scripts Lua y Python para automatizar escenas.', 'Servicios Creativos', 33000, 4, 24, 'https://source.unsplash.com/featured/1200x800?python'),
    ('Paquete assets stream Navidad', 'Colección festiva de alertas, overlays y sonidos.', 'Diseños', 50000, 6, 72, 'https://source.unsplash.com/featured/1200x800?christmas'),
    ('Coaching Fortnite building', 'Sesiones enfocadas en mecánicas de construcción competitiva.', 'Coaching', 31000, 5, 24, 'https://source.unsplash.com/featured/1200x800?fortnite-building'),
    ('Optimización perfiles Fiverr', 'Análisis + redacción de gig para servicios gamer/creativos.', 'Servicios Creativos', 24000, 6, 48, 'https://source.unsplash.com/featured/1200x800?freelance'),
    ('Diseño intro anime estilo', 'Intro 10 segundos estilo anime con sonido personalizado.', 'Diseños', 41000, 4, 96, 'https://source.unsplash.com/featured/1200x800?anime'),
    ('Paquete escena IRL streaming', 'Setup completo para streams IRL (alerts, overlays, chat) responsive.', 'Diseños', 59000, 3, 120, 'https://source.unsplash.com/featured/1200x800?irl'),
    ('Cuenta Lost Ark 1520 ilvl', 'Cuenta full geared con materiales T3. Incluye guía de traspaso.', 'Cuentas', 115000, 1, 48, 'https://source.unsplash.com/featured/1200x800?lost-ark')
) AS data (title, description, category, price_clp, stock, delivery_time_hours, thumbnail_url);
