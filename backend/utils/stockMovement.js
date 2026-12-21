"use strict";

function recordStockMovement(db, entry) {
  const before = Number(entry.quantityBefore);
  const delta = Number(entry.quantityDelta);
  const after = Number(entry.quantityAfter);
  if (
    !Number.isSafeInteger(Number(entry.productId)) || Number(entry.productId) <= 0 ||
    !Number.isSafeInteger(Number(entry.branchId)) || Number(entry.branchId) <= 0 ||
    !Number.isFinite(before) || before < 0 ||
    !Number.isFinite(delta) || delta === 0 ||
    !Number.isFinite(after) || after < 0 ||
    Math.abs(before + delta - after) >= 0.000001
  ) {
    throw new Error("Invalid inventory movement");
  }

  const actorId = Number(entry.actor?.id);
  return db.run(
    `INSERT INTO inventory_movements
      (product_id, branch_id, product_name, movement_type, quantity_delta,
       quantity_before, quantity_after, source_type, source_id, actor_id,
       actor_name, note)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      Number(entry.productId),
      Number(entry.branchId),
      String(entry.productName || "").trim(),
      String(entry.movementType || ""),
      delta,
      before,
      after,
      String(entry.sourceType || ""),
      entry.sourceId === undefined || entry.sourceId === null ? null : Number(entry.sourceId),
      Number.isSafeInteger(actorId) && actorId > 0 ? actorId : null,
      String(entry.actor?.username || entry.actor?.name || "").trim() || null,
      String(entry.note || "").trim()
    ]
  );
}

module.exports = { recordStockMovement };
