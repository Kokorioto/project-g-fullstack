-- Marca usuarios de sistema y crea usuario plataforma Project G
ALTER TABLE IF EXISTS users
  ADD COLUMN IF NOT EXISTS is_system BOOLEAN NOT NULL DEFAULT FALSE;

DO $$
DECLARE
  existing_id UUID;
BEGIN
  SELECT id INTO existing_id FROM users WHERE email = 'platform@projectg.local' LIMIT 1;

  IF existing_id IS NULL THEN
    INSERT INTO users(
      email, username, nombre, role, is_verified, is_system, wallet_balance_clp, password_hash, status
    )
    VALUES (
      'platform@projectg.local',
      'Project G Platform',
      'Project G Platform',
      'admin',
      TRUE,
      TRUE,
      0,
      -- hash dummy irrelevante (nadie inicia sesión con este usuario)
      '$2b$10$1cF1y4o8nS6DKxL7Bz.vGe4V/5z9pjbLlOR99tONBZ1F1CZoSba3G',
      'active'
    );
  ELSE
    UPDATE users
       SET is_system = TRUE,
           is_verified = TRUE,
           status = 'active'
     WHERE id = existing_id;
  END IF;
END $$;
