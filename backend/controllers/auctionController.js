import { pool } from "../config/db.js";

import { logAudit } from "../utils/audit.js";

import { notifyAuction, notifyUsers, cacheAuctionChatMessage } from "../services/ws.js";

import { notify } from "../services/notifications.js";

import { insertSystemMessage } from "../services/orderMessages.js";
import { creditPlatform } from "../services/platformWalletService.js";

// INICIO CAMBIO INTEGRACION SUBASTA -> COMPRA/VENTA
import { calculateOrderPricing } from "../utils/pricing.js";
// FIN CAMBIO INTEGRACION SUBASTA -> COMPRA/VENTA



// INICIO CAMBIO PUJAS ANONIMAS (ENMASCARAR USUARIO)

const maskIdentity = (value = "") => {

  const raw = String(value || "").trim();

  if (!raw) return "##";

  const visible = raw.slice(0, 2);

  const masked = "#".repeat(Math.max(raw.length - 2, 2));

  return `${visible}${masked}`;

};

// FIN CAMBIO PUJAS ANONIMAS (ENMASCARAR USUARIO)



const parseAmount = (value, { min = 0, allowZero = false } = {}) => {

  const num = Number(value);

  if (!Number.isFinite(num)) return null;

  if (!allowZero && num <= min) return null;

  if (allowZero && num < min) return null;

  return Math.round(num * 100) / 100;

};



const mapAuctionRow = (row) =>

  row

    ? {

        ...row,

        title: row.title || null,

        start_amount: row.start_amount != null ? Number(row.start_amount) : 0,

        increment: row.increment != null ? Number(row.increment) : 0,

        current_bid: row.current_bid != null ? Number(row.current_bid) : 0,

        winner_amount: row.winner_amount != null ? Number(row.winner_amount) : null,

        viewer_count: row.viewer_count != null ? Number(row.viewer_count) : 0,

        preview_image: row.preview_image || null,

      }

    : null;



export async function listLiveAuctions(_req, res, next) {

  try {

    const { rows } = await pool.query(

      `SELECT *

       FROM auctions

       WHERE status = 'LIVE' AND (ends_at IS NULL OR ends_at > now())

       ORDER BY created_at DESC

       LIMIT 50`

    );

    return res.json(rows.map(mapAuctionRow));

  } catch (err) {

    return next(err);

  }

}



export async function getAuction(req, res, next) {

  const { id } = req.params || {};

  try {

    const { rows } = await pool.query(`SELECT * FROM auctions WHERE id=$1`, [id]);

    if (rows.length === 0) return res.status(404).json({ message: "Subasta no encontrada" });

    const auction = mapAuctionRow(rows[0]);

    const { rows: bids } = await pool.query(

      `SELECT id, bidder_id, bidder_name, amount, created_at

       FROM auction_bids

       WHERE auction_id=$1

       ORDER BY amount DESC, created_at ASC

       LIMIT 200`,

      [id]

    );

    const parsedBids = bids.map((bid) => ({

      ...bid,

      amount: Number(bid.amount),

      // INICIO CAMBIO PUJAS ANONIMAS (ENMASCARAR USUARIO)

      bidder_masked: maskIdentity(bid.bidder_name || ""),

      // FIN CAMBIO PUJAS ANONIMAS (ENMASCARAR USUARIO)

    }));

    return res.json({ auction, bids: parsedBids });

  } catch (err) {

    return next(err);

  }

}



// INICIO CAMBIO CHAT SUBASTA (REUTILIZAR LOGICA VENDEDOR-COMPRADOR)

export async function listAuctionMessages(req, res, next) {

  const auctionId = req.params?.id;

  try {

    const { rows: auctionRows } = await pool.query(`SELECT id FROM auctions WHERE id=$1 LIMIT 1`, [auctionId]);

    if (auctionRows.length === 0) return res.status(404).json({ message: "Subasta no encontrada" });

    const { rows } = await pool.query(

      `SELECT m.id,

              m.auction_id,

              m.sender_id,

              COALESCE(m.sender_name, u.nombre, u.username, u.email) AS sender_name,

              m.message,

              m.created_at

       FROM auction_messages m

       LEFT JOIN users u ON u.id = m.sender_id

       WHERE m.auction_id = $1

       ORDER BY m.created_at ASC

       LIMIT 300`,

      [auctionId]

    );



    return res.json(rows);

  } catch (err) {

    return next(err);

  }

}



export async function postAuctionMessage(req, res, next) {

  const auctionId = req.params?.id;

  const userId = req.user?.id || null;

  const displayName = req.user?.nombre || req.user?.username || req.user?.email || "Participante";

  const text = (req.body?.message ?? req.body?.body ?? "").toString().trim();



  if (!text) {

    return res.status(400).json({ message: "Mensaje vacío" });

  }



  const safeText = text.slice(0, 500);



  try {

    const { rows: auctionRows } = await pool.query(`SELECT id FROM auctions WHERE id=$1 LIMIT 1`, [auctionId]);

    if (auctionRows.length === 0) return res.status(404).json({ message: "Subasta no encontrada" });

    console.info("[auction-chat] POST mensaje", { auctionId, userId, len: safeText.length });



    const { rows } = await pool.query(

      `INSERT INTO auction_messages (auction_id, sender_id, sender_name, message)

       VALUES ($1,$2,$3,$4)

       RETURNING id, auction_id, sender_id, sender_name, message, created_at`,

      [auctionId, userId, displayName, safeText]

    );



    const saved = rows?.[0];

    if (saved) {

      const payload = {

        type: "auction:chat",

        auctionId,

        id: saved.id,

        clientId: null,

        userId: saved.sender_id ? String(saved.sender_id) : null,

        author: saved.sender_name || displayName,

        message: saved.message,

        timestamp: saved.created_at,

      };

      cacheAuctionChatMessage(payload);

      notifyAuction(auctionId, payload);

    }



    return res.status(201).json(saved);

  } catch (err) {

    return next(err);

  }

}

// FIN CAMBIO CHAT SUBASTA (REUTILIZAR LOGICA VENDEDOR-COMPRADOR)



export async function startAuction(req, res, next) {

  const hostId = req.user?.id;

  const {

    title = null,

    start_amount,

    increment,

    duration_hours = 1,

    stream_mode = "screen",

    preview_image = null,

  } = req.body || {};

  const normalizedTitle =

    typeof title === "string" && title.trim() ? title.trim().slice(0, 120) : null;

  const parsedStart = parseAmount(start_amount, { allowZero: true, min: 0 });

  const parsedInc = parseAmount(increment, { min: 0, allowZero: false });

  const duration = Number(duration_hours);



  if (!parsedStart && parsedStart !== 0) {

    return res.status(422).json({ message: "start_amount inválido" });

  }

  if (!parsedInc) {

    return res.status(422).json({ message: "increment inválido" });

  }

  if (!Number.isFinite(duration) || duration <= 0 || duration > 8) {

    return res.status(422).json({ message: "duration_hours inválido" });

  }



  const endsAt = new Date(Date.now() + duration * 60 * 60 * 1000);



  try {

    await pool.query("BEGIN");

    const { rows: existing } = await pool.query(

      `SELECT id FROM auctions

       WHERE host_id=$1 AND status='LIVE' AND (ends_at IS NULL OR ends_at > now())

       LIMIT 1`,

      [hostId]

    );

    if (existing.length > 0) {

      await pool.query("ROLLBACK");

      return res

        .status(409)

        .json({ message: "Ya tienes una subasta activa. Cierra esta antes de crear otra." });

    }



    // nombre visible del subastador (preferir nombre/username, luego parte del email, evitar texto genérico)
    const emailLocal = (req.user?.email || "").split("@")[0] || null;
    const displayName = req.user?.nombre || req.user?.username || emailLocal || `Usuario-${String(hostId).slice(0, 6)}`;

    const attempts = [

      {

        sql: `INSERT INTO auctions

              (host_id, host_name, title, start_amount, increment, current_bid, status, stream_mode, ends_at, preview_image)

              VALUES ($1,$2,$3,$4,$5,$6,'LIVE',$7,$8,$9)

              RETURNING *`,

        params: [

          hostId,

          displayName,

          normalizedTitle,

          parsedStart,

          parsedInc,

          parsedStart,

          stream_mode,

          endsAt.toISOString(),

          preview_image,

        ],

      },

      {

        sql: `INSERT INTO auctions

              (host_id, host_name, title, start_amount, increment, current_bid, status, stream_mode, ends_at)

              VALUES ($1,$2,$3,$4,$5,$6,'LIVE',$7,$8)

              RETURNING *`,

        params: [

          hostId,

          displayName,

          normalizedTitle,

          parsedStart,

          parsedInc,

          parsedStart,

          stream_mode,

          endsAt.toISOString(),

        ],

      },

      {

        sql: `INSERT INTO auctions

              (host_id, host_name, start_amount, increment, current_bid, status, stream_mode, ends_at)

              VALUES ($1,$2,$3,$4,$5,'LIVE',$6,$7)

              RETURNING *`,

        params: [hostId, displayName, parsedStart, parsedInc, parsedStart, stream_mode, endsAt.toISOString()],

      },

    ];

    let rows;

    let lastError = null;

    for (const attempt of attempts) {

      try {

        ({ rows } = await pool.query(attempt.sql, attempt.params));

        if (rows) break;

      } catch (err) {

        lastError = err;

        if (err?.code !== "42703") throw err;

      }

    }

    if (!rows) throw lastError || new Error("No se pudo crear la subasta");

    const auction = mapAuctionRow(rows[0]);

    await logAudit(hostId, "AUCTION_START", "auction", auction.id, {

      start_amount: parsedStart,

      increment: parsedInc,

      title: normalizedTitle || null,

    });

    await pool.query("COMMIT");

    return res.status(201).json({ auction });

  } catch (err) {

    await pool.query("ROLLBACK");

    return next(err);

  }

}



export async function placeBid(req, res, next) {

  const auctionId = req.params?.id;

  const bidderId = req.user?.id || null;

  // INICIO CAMBIO PUJAS ANONIMAS (ENMASCARAR NOMBRE, OCULTAR CORREO)

  const rawName = req.user?.nombre || req.user?.username || req.user?.email || "Invitado";

  const bidder_name = rawName;

  const bidder_masked = maskIdentity(rawName);

  // FIN CAMBIO PUJAS ANONIMAS (ENMASCARAR NOMBRE, OCULTAR CORREO)

  const amount = parseAmount(req.body?.amount, { min: 0, allowZero: false });



  if (!amount) {

    return res.status(422).json({ message: "Monto de puja inválido" });

  }



  try {

    await pool.query("BEGIN");

    const { rows } = await pool.query(`SELECT * FROM auctions WHERE id=$1 FOR UPDATE`, [auctionId]);

    if (rows.length === 0) {

      await pool.query("ROLLBACK");

      return res.status(404).json({ message: "Subasta no encontrada" });

    }

    const auction = rows[0];

    const now = Date.now();

    if (auction.status !== "LIVE" || (auction.ends_at && new Date(auction.ends_at).getTime() <= now)) {

      await pool.query("ROLLBACK");

      return res.status(409).json({ message: "La subasta no está activa" });

    }



    const minBid = Number(auction.current_bid) + Number(auction.increment);

    if (amount < minBid) {

      await pool.query("ROLLBACK");

      return res.status(409).json({ message: `La puja mi­nima actual es ${minBid}` });

    }



    // INICIO CAMBIO LÓGICA SALDO EN PUJAS / SALDO RETENIDO

    const { rows: topRows } = await pool.query(

      `SELECT bidder_id, amount

       FROM auction_bids

       WHERE auction_id=$1

       ORDER BY amount DESC, created_at ASC

       LIMIT 1`,

      [auctionId]

    );

    const topBidRow = topRows[0] || null;

    const bidderIsCurrentLeader =

      topBidRow && bidderId && String(topBidRow["bidder_id"]) === String(bidderId);

    const requiredBalance = bidderIsCurrentLeader

      ? Math.max(0, amount - Number(topBidRow["amount"] || 0))

      : amount;

    // FIN CAMBIO LÓGICA SALDO EN PUJAS / SALDO RETENIDO



    if (bidderId) {

      const { rows: balanceRows } = await pool.query(

        `SELECT wallet_balance_clp FROM users WHERE id=$1 FOR UPDATE`,

        [bidderId]

      );

      if (balanceRows.length > 0) {

        const balance = Number(balanceRows[0].wallet_balance_clp || 0);

        // INICIO CAMBIO LÓGICA SALDO EN PUJAS / SALDO RETENIDO

        if (balance < requiredBalance) {

          await pool.query("ROLLBACK");

          return res.status(409).json({ message: "No tienes saldo suficiente" });

        }

        // FIN CAMBIO LÓGICA SALDO EN PUJAS / SALDO RETENIDO

      }

    }



    const { rows: bidRows } = await pool.query(

      `INSERT INTO auction_bids (auction_id, bidder_id, bidder_name, amount)

       VALUES ($1,$2,$3,$4)

       RETURNING id, auction_id, bidder_id, bidder_name, amount, created_at`,

      [auctionId, bidderId, bidder_name, amount]

    );



    await pool.query(

      `UPDATE auctions

       SET current_bid = $2,

           updated_at = now()

       WHERE id = $1`,

      [auctionId, amount]

    );



    await pool.query("COMMIT");



    // INICIO CAMBIO PUJAS ANONIMAS (ENMASCARAR NOMBRE, OCULTAR CORREO)

    const maskedBid = {

      ...bidRows[0],

      amount: Number(bidRows[0].amount),

      bidder_masked,

    };

    notifyAuction(auctionId, {

      type: "auction:bid",

      auctionId,

      bid: maskedBid,

      current_bid: amount,

    });

    return res.status(201).json({

      bid: maskedBid,

      current_bid: amount,

    });

    // FIN CAMBIO PUJAS ANONIMAS (ENMASCARAR NOMBRE, OCULTAR CORREO)

  } catch (err) {

    await pool.query("ROLLBACK");

    return next(err);

  }

}





export async function closeAuction(req, res, next) {

  const auctionId = req.params?.id;

  const userId = req.user?.id;

  const isModerator =

    req.user?.role === "admin" || req.user?.role === "moderator" || req.user?.isSuperadmin;



  // INICIO CAMBIO INTEGRACION SUBASTA -> COMPRA/VENTA

  const client = await pool.connect();

  let auction = null;

  let winner = null;

  let closedAuctionRow = null;

  let createdOrder = null;

  let systemMessage = null;

  let holdAmount = null;

  let totals = null;

  let hasWinner = false;



  try {

    await client.query("BEGIN");

    const { rows } = await client.query(

      `SELECT * FROM auctions WHERE id=$1 FOR UPDATE`,

      [auctionId]

    );

    if (rows.length === 0) {

      await client.query("ROLLBACK");

      return res.status(404).json({ message: "Subasta no encontrada" });

    }

    auction = rows[0];

    if (!isModerator && String(auction.host_id) !== String(userId)) {

      await client.query("ROLLBACK");

      return res.status(403).json({ message: "No autorizado para cerrar esta subasta" });

    }

    if (auction.status === "CLOSED") {

      await client.query("ROLLBACK");

      return res.json(mapAuctionRow(auction));

    }



    const { rows: topBid } = await client.query(

      `SELECT id, bidder_id, bidder_name, amount

       FROM auction_bids

       WHERE auction_id=$1

       ORDER BY amount DESC, created_at ASC

       LIMIT 1`,

      [auctionId]

    );

    winner = topBid[0] || null;

    const winnerAmount = winner ? Number(winner.amount) : null;

    totals = winnerAmount ? calculateOrderPricing(winnerAmount, 1) : null;

    hasWinner = Boolean(winner && winnerAmount && winner.bidder_id);



    const { rows: updated } = await client.query(

      `UPDATE auctions

       SET status='CLOSED',

           ends_at = COALESCE(ends_at, now()),

           winner_bid_id = $2,

           winner_amount = $3,

           winner_name = $4,

           updated_at = now()

       WHERE id=$1

       RETURNING *`,

      [auctionId, winner?.id || null, winnerAmount, winner?.bidder_name || null]

    );

    closedAuctionRow = updated[0];



    // Si hubo ganador, debitar saldo del ganador, crear listing y orden en flujo de compra/venta

    if (hasWinner) {

      totals = totals || calculateOrderPricing(winnerAmount, 1);
      holdAmount = totals?.buyer_total ?? totals?.total ?? winnerAmount ?? 0;



      // Validar y debitar saldo del ganador (fondos retenidos)

      const { rows: balRows } = await client.query(

        `SELECT wallet_balance_clp FROM users WHERE id=$1 FOR UPDATE`,

        [winner.bidder_id]

      );

      const balance = balRows.length ? Number(balRows[0].wallet_balance_clp || 0) : 0;

      if (balance < holdAmount) {

        await client.query("ROLLBACK");

        return res

          .status(409)

          .json({ message: "El ganador no tiene saldo suficiente para la subasta" });

      }



      const listingTitle = auction.title || `Subasta ${auctionId}`;

      const listingDesc =

        auction.title || winner?.bidder_name

          ? `Subasta ganada por ${winner.bidder_name || "postor"}`

          : "Subasta finalizada";

      // Insertar listing reutilizando el modelo de catalogo; si no existe thumbnail_url, cae al intento sin ella.

      const listingAttempts = [

        {

          sql: `INSERT INTO listings (seller_id, title, description, price_clp, stock, is_active, status, auction_id, thumbnail_url)

                 VALUES ($1,$2,$3,$4,1,FALSE,'archived',$5,$6)

                 RETURNING id`,

          params: [auction.host_id, listingTitle, listingDesc.slice(0, 500), winnerAmount, auctionId, auction.preview_image || null],

        },

        {

          sql: `INSERT INTO listings (seller_id, title, description, price_clp, stock, is_active, status, auction_id)

                 VALUES ($1,$2,$3,$4,1,FALSE,'archived',$5)

                 RETURNING id`,

          params: [auction.host_id, listingTitle, listingDesc.slice(0, 500), winnerAmount, auctionId],

        },

      ];

      let listingId = null;

      let lastErr = null;

      for (const attempt of listingAttempts) {

        try {

          const { rows: listingRows } = await client.query(attempt.sql, attempt.params);

          listingId = listingRows[0]?.id;

          if (listingId) break;

        } catch (err) {

          lastErr = err;

          if (err?.code !== "42703") throw err;

        }

      }

      if (!listingId) throw lastErr || new Error("No se pudo crear listing de subasta");



      // Ajustar fee_pct para reflejar comision+IVA (5% + 19% IVA sobre comision ~= 5.95%)

      // CAMBIO: DESCUENTO SALDO + COMISIÓN EN SUBASTA (5%)
      const feePct = 5;
      const pricing = totals || calculateOrderPricing(winnerAmount, 1);

      const orderAttempts = [

        {

          sql: `INSERT INTO orders(
                  listing_id, buyer_id, seller_id, quantity, unit_price_clp,
                  price_base, buyer_fee, buyer_fee_vat, seller_fee, seller_fee_vat,
                  payment_gateway_fee, buyer_total, seller_amount, seller_net_amount,
                  commission_fee, commission_vat, status, auction_id, fee_pct
                )
                VALUES ($1,$2,$3,1,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'PAID_HELD',$16,$17)
                RETURNING *`,

          params: [
            listingId,
            winner.bidder_id,
            auction.host_id,
            winnerAmount,
            pricing.price_base,
            pricing.buyer_fee,
            pricing.buyer_fee_vat,
            pricing.seller_fee,
            pricing.seller_fee_vat,
            pricing.payment_gateway_fee,
            pricing.buyer_total,
            pricing.seller_net_amount,
            pricing.seller_net_amount,
            pricing.commission_fee,
            pricing.commission_vat,
            auctionId,
            feePct,
          ],

        },

        {

          // Fallback si la columna auction_id no existe en la BD

          sql: `INSERT INTO orders(
                  listing_id, buyer_id, seller_id, quantity, unit_price_clp,
                  price_base, commission_fee, commission_vat, buyer_total, seller_amount,
                  status, fee_pct
                )
                VALUES ($1,$2,$3,1,$4,$5,$6,$7,$8,$9,'PAID_HELD',$10)
                RETURNING *`,
          params: [
            listingId,
            winner.bidder_id,
            auction.host_id,
            winnerAmount,
            pricing.price_base,
            pricing.buyer_fee,
            pricing.buyer_fee_vat,
            pricing.buyer_total,
            pricing.seller_net_amount,
            feePct,
          ],

        },

        {

          sql: `INSERT INTO orders(listing_id, buyer_id, seller_id, quantity, unit_price_clp, status, fee_pct)
                VALUES ($1,$2,$3,1,$4,'PAID_HELD',$5)
                RETURNING *`,
          params: [listingId, winner.bidder_id, auction.host_id, winnerAmount, feePct],

        },

      ];

      let orderRow = null;

      let orderErr = null;

      for (const attempt of orderAttempts) {

        try {

          const { rows: orderRows } = await client.query(attempt.sql, attempt.params);

          if (orderRows?.[0]) {

            orderRow = orderRows[0];

            break;

          }

        } catch (err) {

          orderErr = err;

          if (err?.code !== "42703") throw err;

        }

      }

      if (!orderRow) throw orderErr || new Error("No se pudo crear la orden de subasta");



      createdOrder = orderRow;

      const orderTotal =
        createdOrder?.buyer_total != null
          ? Number(createdOrder.buyer_total)
          : createdOrder?.total_clp != null
          ? Number(createdOrder.total_clp)
          : totals?.buyer_total ?? totals?.total ?? 0;

      holdAmount = Math.max(holdAmount || 0, Number(orderTotal) || 0);



      if (balance < holdAmount) {

        await client.query("ROLLBACK");

        return res

          .status(409)

          .json({ message: "El ganador no tiene saldo suficiente para la subasta" });

      }



      await client.query(

        `UPDATE users

         SET wallet_balance_clp = wallet_balance_clp - $1,

             updated_at = now()

         WHERE id=$2`,

        [holdAmount, winner.bidder_id]

      );

      await client.query(

        `INSERT INTO wallet_transactions (user_id, type, amount_clp, reference, note)

         VALUES ($1,'AUCTION_HOLD',(-1 * $2::numeric),$3,$4)`,

        [winner.bidder_id, holdAmount, createdOrder.id, `Retencion subasta ${auctionId}`]

      );

      await creditPlatform({
        client,
        amount: holdAmount,
        type: "PLATFORM_ORDER_CHARGE",
        reference: `order:${createdOrder.id}`,
        note: "Retencion por subasta",
      });



      systemMessage = await insertSystemMessage(

        client,

        createdOrder.id,

        auction.host_id,

        `Subasta finalizada. ${winner.bidder_name || "Comprador"} gano con ${winnerAmount} CLP.`

      );

    }



    await logAudit(userId, "AUCTION_CLOSE", "auction", auctionId, {

      winner: winner?.bidder_id || null,

      amount: winnerAmount || null,

      order_id: createdOrder?.id || null,

    });

    await client.query("COMMIT");

  } catch (err) {

    try {

      await client.query("ROLLBACK");

    } catch {}

    // Devuelve 409 o 400 segun corresponda para evitar 500 generico

    if (err?.status) return res.status(err.status).json({ message: err.message || "No se pudo cerrar la subasta" });

    console.error("closeAuction_error", err?.message || err);

    return res.status(500).json({ message: "No se pudo cerrar la subasta" });

  } finally {

    client.release();

  }



  if (createdOrder && winner) {

    try {

      await notify(winner.bidder_id, "ORDER_CREATE", { order_id: createdOrder.id, source: "auction" });

      await notify(auction.host_id, "ORDER_CREATE", { order_id: createdOrder.id, source: "auction" });

      if (systemMessage) {

        notifyUsers([winner.bidder_id, auction.host_id], {

          type: "ORDER_MESSAGE",

          order_id: createdOrder.id,

          message: systemMessage,

        });

      }

      notifyAuction(auctionId, {

        type: "auction:order_created",

        auctionId,

        order_id: createdOrder.id,

      });

    } catch {}

  }



  notifyAuction(auctionId, {

    type: "auction:closed",

    auctionId,

    winner: winner?.bidder_id || null,

    winner_name: winner?.bidder_name || null,

    amount: winner ? Number(winner.amount) : null,

    status: "CLOSED",

  });

  // Responder con el estado final + orden si se genera

  const response = { auction: mapAuctionRow(closedAuctionRow || auction) };

  if (createdOrder) response.order = createdOrder;

  return res.json(response);

  // FIN CAMBIO INTEGRACION SUBASTA -> COMPRA/VENTA

}





export async function updateAuctionPreview(req, res, next) {

  const auctionId = req.params?.id;

  const userId = req.user?.id;

  const { preview_image = null } = req.body || {};



  if (!preview_image) {

    return res.status(422).json({ message: "preview_image requerido" });

  }



  try {

    await pool.query("BEGIN");

    const { rows } = await pool.query(

      `SELECT host_id FROM auctions WHERE id=$1 FOR UPDATE`,

      [auctionId]

    );

    if (rows.length === 0) {

      await pool.query("ROLLBACK");

      return res.status(404).json({ message: "Subasta no encontrada" });

    }

    if (String(rows[0].host_id) !== String(userId)) {

      await pool.query("ROLLBACK");

      return res.status(403).json({ message: "Solo el anfitrión puede actualizar la previsualización" });

    }



    const { rows: updated } = await pool.query(

      `UPDATE auctions

       SET preview_image=$2,

           updated_at = now()

       WHERE id=$1

       RETURNING *`,

      [auctionId, preview_image]

    );

    await logAudit(userId, "AUCTION_PREVIEW", "auction", auctionId, { preview_image: true });

    await pool.query("COMMIT");

    return res.json(mapAuctionRow(updated[0]));

  } catch (err) {

    await pool.query("ROLLBACK");

    return next(err);

  }

}



export async function enterAuctionView(_req, res, next) {

  const auctionId = _req.params?.id;

  try {

    const { rows } = await pool.query(

      `UPDATE auctions

       SET viewer_count = viewer_count + 1,

           updated_at = now()

       WHERE id=$1

       RETURNING viewer_count`,

      [auctionId]

    );

    if (rows.length === 0) return res.status(404).json({ message: "Subasta no encontrada" });

    return res.json({ viewer_count: Number(rows[0].viewer_count || 0) });

  } catch (err) {

    return next(err);

  }

}



export async function leaveAuctionView(_req, res, next) {

  const auctionId = _req.params?.id;

  try {

    const { rows } = await pool.query(

      `UPDATE auctions

       SET viewer_count = GREATEST(viewer_count - 1, 0),

           updated_at = now()

       WHERE id=$1

       RETURNING viewer_count`,

      [auctionId]

    );

    if (rows.length === 0) return res.status(404).json({ message: "Subasta no encontrada" });

    return res.json({ viewer_count: Number(rows[0].viewer_count || 0) });

  } catch (err) {

    return next(err);

  }

}



export default {

  listLiveAuctions,

  getAuction,

  // INICIO CAMBIO CHAT SUBASTA (REUTILIZAR LOGICA VENDEDOR-COMPRADOR)

  listAuctionMessages,

  postAuctionMessage,

  // FIN CAMBIO CHAT SUBASTA (REUTILIZAR LOGICA VENDEDOR-COMPRADOR)

  startAuction,

  placeBid,

  closeAuction,

  updateAuctionPreview,

  enterAuctionView,

  leaveAuctionView,

};


