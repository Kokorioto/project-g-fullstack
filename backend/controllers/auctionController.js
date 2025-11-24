import { pool } from "../config/db.js";
import { logAudit } from "../utils/audit.js";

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
    start_amount,
    increment,
    duration_hours = 1,
    stream_mode = "screen",
    preview_image = null,
  } = req.body || {};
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
    let rows;
    try {
      ({ rows } = await pool.query(
        `INSERT INTO auctions
         (host_id, host_name, start_amount, increment, current_bid, status, stream_mode, ends_at, preview_image)
         VALUES ($1,$2,$3,$4,$5,'LIVE',$6,$7,$8)
         RETURNING *`,
        [
          hostId,
          displayName,
          parsedStart,
          parsedInc,
          parsedStart,
          stream_mode,
          endsAt.toISOString(),
          preview_image,
        ]
      ));
    } catch (err) {
      // Si la columna preview_image no existe aún, reintentamos sin ese campo para no bloquear.
      const isMissingColumn = err?.code === "42703";
      if (!isMissingColumn) {
        throw err;
      }
      ({ rows } = await pool.query(
        `INSERT INTO auctions
         (host_id, host_name, start_amount, increment, current_bid, status, stream_mode, ends_at)
         VALUES ($1,$2,$3,$4,$5,'LIVE',$6,$7)
         RETURNING *`,
        [hostId, displayName, parsedStart, parsedInc, parsedStart, stream_mode, endsAt.toISOString()]
      ));
    }
    const auction = mapAuctionRow(rows[0]);
    await logAudit(hostId, "AUCTION_START", "auction", auction.id, {
      start_amount: parsedStart,
      increment: parsedInc,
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
    if (!isModerator && String(auction.host_id) !== String(userId)) {
      await pool.query("ROLLBACK");
      return res.status(403).json({ message: "No autorizado para cerrar esta subasta" });
    }
    if (auction.status === "CLOSED") {
      await pool.query("ROLLBACK");
      return res.json(mapAuctionRow(auction));
    }

    const { rows: topBid } = await pool.query(
      `SELECT id, bidder_id, bidder_name, amount
       FROM auction_bids
       WHERE auction_id=$1
       ORDER BY amount DESC, created_at ASC
       LIMIT 1`,
      [auctionId]
    );
    const winner = topBid[0] || null;

    const { rows: updated } = await pool.query(
      `UPDATE auctions
       SET status='CLOSED',
           ends_at = COALESCE(ends_at, now()),
           winner_bid_id = $2,
           winner_amount = $3,
           winner_name = $4,
           updated_at = now()
       WHERE id=$1
       RETURNING *`,
      [
        auctionId,
        winner?.id || null,
        winner ? Number(winner.amount) : null,
        winner?.bidder_name || null,
      ]
    );

    // Acreditar al anfitrión si hubo puja ganadora
    if (winner && winner.amount) {
      await pool.query(
        `UPDATE users
         SET wallet_balance_clp = wallet_balance_clp + $1,
             updated_at = now()
         WHERE id=$2`,
        [Number(winner.amount), auction.host_id]
      );
      await pool.query(
        `INSERT INTO wallet_transactions (user_id, type, amount_clp, reference, note)
         VALUES ($1,'AUCTION_WIN',$2,$3,$4)`,
        [auction.host_id, Number(winner.amount), auctionId, `Subasta ${auctionId}`]
      );
    }

    await logAudit(userId, "AUCTION_CLOSE", "auction", auctionId, {
      winner: winner?.bidder_id || null,
      amount: winner ? Number(winner.amount) : null,
    });
    await pool.query("COMMIT");
    return res.json(mapAuctionRow(updated[0]));
  } catch (err) {
    await pool.query("ROLLBACK");
    return next(err);
  }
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
