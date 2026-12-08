export function calculateOrderTotals(lines, shippingFee, freeShippingThreshold) {
  if (!Array.isArray(lines) || lines.length === 0) throw new RangeError('An order must contain at least one product.');
  if (!Number.isFinite(shippingFee) || shippingFee < 0 || !Number.isFinite(freeShippingThreshold) || freeShippingThreshold < 0) {
    throw new RangeError('Shipping configuration is invalid.');
  }
  const rawSubtotal = lines.reduce((sum, line) => {
    if (!Number.isFinite(line.unitPrice) || line.unitPrice < 0 || !Number.isInteger(line.quantity) || line.quantity < 1) {
      throw new RangeError('Order line price or quantity is invalid.');
    }
    return sum + line.unitPrice * line.quantity;
  }, 0);
  const subtotal = Math.round((rawSubtotal + Number.EPSILON) * 100) / 100;
  const delivery = subtotal >= freeShippingThreshold ? 0 : shippingFee;
  return {
    subtotal,
    shippingFee: delivery,
    totalAmount: Math.round((subtotal + delivery + Number.EPSILON) * 100) / 100
  };
}
