import { pool } from "../config/db.js";
import { logAudit } from "../utils/audit.js";
import { notifyAuction, notifyUsers } from "../services/ws.js";
import { notify } from "../services/notifications.js";
import { insertSystemMessage } from "../services/orderMessages.js";
// INICIO CAMBIO INTEGRACION SUBASTA -> COMPRA/VENTA
import { computeOrderAmounts } from "../utils/pricing.js";
// FIN CAMBIO INTEGRACION SUBASTA -> COMPRA/VENTA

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
    }));
    return res.json({ auction, bids: parsedBids });
  } catch (err) {
    return next(err);
  }
}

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
    return res.status(422).json({ message: "start_amount invalido" });
  }
  if (!parsedInc) {
    return res.status(422).json({ message: "increment invalido" });
  }
  if (!Number.isFinite(duration) || duration <= 0 || duration > 8) {
    return res.status(422).json({ message: "duration_hours invalido" });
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

    const displayName = req.user?.nombre || req.user?.username || "Anfitrion";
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
  const bidder_name = req.user?.nombre || req.user?.username || req.user?.email || "Invitado";
  const amount = parseAmount(req.body?.amount, { min: 0, allowZero: false });

  if (!amount) {
    return res.status(422).json({ message: "Monto de puja invalido" });
  }

  try {
    await pool.query("BEGIN");
    const { rows } = await pool.query(
      `SELECT * FROM auctions WHERE id=$1 FOR UPDATE`,
      [auctionId]
    );
    if (rows.length === 0) {
      await pool.query("ROLLBACK");
      return res.status(404).json({ message: "Subasta no encontrada" });
    }
    const auction = rows[0];
    const now = Date.now();
    if (auction.status !== "LIVE" || (auction.ends_at && new Date(auction.ends_at).getTime() <= now)) {
      await pool.query("ROLLBACK");
      return res.status(409).json({ message: "La subasta no esta activa" });
    }

    const minBid = Number(auction.current_bid) + Number(auction.increment);
    if (amount < minBid) {
      await pool.query("ROLLBACK");
      return res
        .status(409)
        .json({ message: `La puja minima actual es ${minBid}` });
    }

    if (bidderId) {
      const { rows: balanceRows } = await pool.query(
        `SELECT wallet_balance_clp FROM users WHERE id=$1 FOR UPDATE`,
        [bidderId]
      );
      if (balanceRows.length > 0) {
        const balance = Number(balanceRows[0].wallet_balance_clp || 0);
        if (balance < amount) {
          await pool.query("ROLLBACK");
          return res.status(409).json({ message: "No tienes saldo suficiente" });
        }
      }
    }

    const { rows: bidRows } = await pool.query(
      `INSERT INTO auction_bids (auction_id, bidder_id, bidder_name, amount)
       VALUES ($1,$2,$3,$4)
       RETURNING id, bidder_id, bidder_name, amount, created_at`,
      [auctionId, bidderId, bidder_name, amount]
    );

    await pool.query(
      `UPDATE auctions
       SET current_bid = $1,
           updated_at = now()
       WHERE id = $2`,
      [amount, auctionId]
    );

    await logAudit(bidderId, "AUCTION_BID", "auction", auctionId, { amount });
    await pool.query("COMMIT");
    notifyAuction(auctionId, {
      type: "auction:bid",
      auctionId,
      bid: { ...bidRows[0], amount: Number(bidRows[0].amount), bidder_name },
      current_bid: amount,
    });
    return res.status(201).json({
      bid: { ...bidRows[0], amount: Number(bidRows[0].amount) },
      current_bid: amount,
    });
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
    totals = winnerAmount ? computeOrderAmounts(winnerAmount, 1) : null;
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
      totals = totals || computeOrderAmounts(winnerAmount, 1);
      holdAmount = totals.total;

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
      // Insertar listing reutilizando el modelo de cat�logo; si no existe thumbnail_url, cae al intento sin ella.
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

      // Ajustar fee_pct para reflejar comisi�n+IVA (5% + 19% IVA sobre comisi�n ~= 5.95%)
      const feePct = 5.95;
      const orderAttempts = [
        {
          sql: `INSERT INTO orders(listing_id, buyer_id, seller_id, quantity, unit_price_clp, status, auction_id, fee_pct)
                VALUES ($1,$2,$3,1,$4,'PAID_HELD',$5,$6)
                RETURNING *`,
          params: [listingId, winner.bidder_id, auction.host_id, winnerAmount, auctionId, feePct],
        },
        {
          // Fallback si la columna auction_id no existe en la BD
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
      const orderTotal = createdOrder?.total_clp != null ? Number(createdOrder.total_clp) : totals.total;
      holdAmount = Math.max(holdAmount || 0, orderTotal || 0);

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
    // Devuelve 409 o 400 seg�n corresponda para evitar 500 gen��rico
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
  // Responder con el estado final + orden si se gener��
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
      return res.status(403).json({ message: "Solo el anfitrion puede actualizar la previsualizacion" });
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
  startAuction,
  placeBid,
  closeAuction,
  updateAuctionPreview,
  enterAuctionView,
  leaveAuctionView,
};
