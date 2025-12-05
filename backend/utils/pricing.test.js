import assert from "assert";
import { calculateOrderPricing } from "./pricing.js";

const sample = calculateOrderPricing(10000, 1);

assert.strictEqual(sample.price_base, 10000, "base price");
assert.strictEqual(sample.buyer_fee, 500, "buyer fee 5%");
assert.strictEqual(sample.buyer_fee_vat, 95, "buyer fee VAT 19%");
assert.strictEqual(sample.seller_fee, 500, "seller fee 5%");
assert.strictEqual(sample.seller_fee_vat, 95, "seller fee VAT 19%");
assert.strictEqual(sample.payment_gateway_fee, 318, "gateway fee 3% sobre subtotal comprador");
assert.strictEqual(sample.buyer_total, 10913, "buyer total");
assert.strictEqual(sample.seller_net_amount, 9405, "seller net");

console.log("pricing.test.js ok");
