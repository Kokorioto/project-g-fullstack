import { withFeeBreakdown } from "../utils/pricing.js";
import { creditPlatform, debitPlatform } from "./platformWalletService.js";

export async function releaseToSeller({
  client,
  order,
  actorId,
  status = "RELEASED",
  walletTxType = "RELEASE_PAYOUT",
  sellerNote = "Liberación de pago",
  confirmationFlag = null,
}) {
  const amounts = withFeeBreakdown(order);
  const sellerAmount = Number(order.seller_amount ?? amounts?.seller_amount ?? amounts?.base_amount ?? 0);
  const commissionTotal = Number(amounts?.commission_fee ?? 0) + Number(amounts?.commission_vat ?? 0);

  const params = [order.id, status, actorId];
  const updateQuery =
    confirmationFlag === null
      ? `UPDATE orders
           SET status=$2,
               released_at=now(),
               released_by=$3,
               updated_at=now()
         WHERE id=$1
         RETURNING *`
      : `UPDATE orders
           SET status=$2,
               released_at=now(),
               released_by=$3,
               confirmation_without_evidence = confirmation_without_evidence OR $4,
               updated_at=now()
         WHERE id=$1
         RETURNING *`;
  if (confirmationFlag !== null) params.push(confirmationFlag);

  const { rows: updatedRows } = await client.query(updateQuery, params);
  const updatedOrder = updatedRows[0];

  if (sellerAmount > 0) {
    await client.query(
      `UPDATE users SET wallet_balance_clp = wallet_balance_clp + $1, updated_at=now() WHERE id=$2`,
      [sellerAmount, order.seller_id]
    );
    await client.query(
      `INSERT INTO wallet_transactions (user_id, type, amount_clp, reference, note)
       VALUES ($1,$2,$3,$4,$5)`,
      [order.seller_id, walletTxType, sellerAmount, order.id, sellerNote]
    );
    await debitPlatform({
      client,
      amount: sellerAmount,
      type: "PLATFORM_PAYOUT_SELLER",
      reference: `order:${order.id}`,
      note: sellerNote,
    });
    if (commissionTotal > 0) {
      await creditPlatform({
        client,
        amount: commissionTotal,
        type: "PLATFORM_PLATFORM_FEE",
        reference: `order:${order.id}`,
        note: "Comisión plataforma",
      });
    }
  }

  return { updatedOrder, sellerAmount, commissionTotal };
}

export default { releaseToSeller };
