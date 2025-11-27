# Módulo de disputas (Project G)

## Flujo comprador
1. Crear cuenta comprador y vendedor (panel o registro normal).
2. Publicar un producto y generar una orden hasta estado `PAID_HELD` o `DELIVERY_IN_PROGRESS` (pago retenido o entrega).
3. Iniciar sesión como comprador, abrir `/orden/:id`.
4. Si la orden está en estado permitido y no tiene disputa, aparecerá el botón **Abrir disputa**. Ingresar motivo y confirmar.
5. La orden pasa a `DISPUTED` y aparece la sección “Disputa activa”.

## Flujo administrador / moderador
1. Iniciar sesión como admin o moderator.
2. Entrar a `/admin/disputas` (también disponible en el menú “Centro de disputas”).
3. Ver las disputas abiertas. En cada tarjeta:
   - **Aceptar disputa**: te asigna como moderador a cargo.
   - Botones de resolución (solo con disputa abierta y si eres el asignado o admin): “Reembolso al comprador” (BUYER_WIN / REFUNDED) y “Liberar saldo al vendedor” (SELLER_WIN / RELEASED).
4. Al asignar, abre la orden (botón “Ver orden”) para chatear con comprador/vendedor como moderador.

## Consideraciones de backend
- Rutas principales montadas en `server.js`: `/api/disputes` y `/api/orders/:id/dispute`.
- Roles: comprador/vendedor pueden crear y ver su disputa; admin/moderator listan y asignan; moderador asignado (o superadmin) accede al chat.
- Resolución:
  - `buyer_win` → disputa `BUYER_WIN`, orden `REFUNDED`, wallet comprador se incrementa.
  - `seller_win` → disputa `SELLER_WIN`, orden `RELEASED`, wallet vendedor se incrementa.
- Auditoría/notificaciones: se registran eventos en `dispute_events` y mensajes de sistema en el chat de la orden.

## Pruebas rápidas
- **Crear disputa**: comprador abre disputa en orden entregada/retención → estado orden `DISPUTED`, disputa `OPEN`.
- **Asignar**: admin entra a `/admin/disputas`, pulsa “Aceptar disputa” → tarjeta muestra moderador, chat accesible.
- **Resolver**: desde panel o detalle de orden como moderador asignado, usar botones de resolución → estados de orden y disputa se actualizan, wallets ajustados.
- **Chat**: comprador, vendedor y moderador asignado pueden leer/escribir; usuarios no asignados reciben 403 (y mensaje en UI).
