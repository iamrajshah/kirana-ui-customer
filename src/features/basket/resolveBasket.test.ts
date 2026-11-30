import { describe, expect, it, vi } from 'vitest';
import { resolveBasketLine, reviewBasket } from './resolveBasket';

const reference = { product_id: '1', variant_id: '2', quantity: 4, product_name: 'Tea' };
const product = {
  id: '1',
  name: 'Current tea',
  product_variants: [{ id: '2', selling_price: 70, inventory: { in_stock: true, quantity: 2 } }],
};

describe('reviewing a previous basket', () => {
  it('uses current prices and clamps quantities only when the shop shares stock', () => {
    expect(resolveBasketLine(reference, product)).toMatchObject({ price: 70, quantity: 2 });
    expect(resolveBasketLine(reference, {
      ...product, product_variants: [{ id: '2', selling_price: 80, inventory: { in_stock: true } }],
    })).toMatchObject({ price: 80, quantity: 4 });
  });

  it('does not substitute another variant or another product silently', () => {
    expect(resolveBasketLine({ ...reference, variant_id: 'missing' }, product)).toBeNull();
    expect(resolveBasketLine({ ...reference, product_id: 'different' }, product)).toBeNull();
    expect(resolveBasketLine(reference, {
      ...product, product_variants: [{ id: '2', selling_price: 70, inventory: { in_stock: false } }],
    })).toBeNull();
  });

  it('uses a single lookup per product and retains unavailable rows', async () => {
    const lookup = vi.fn(async () => product);
    const rows = await reviewBasket([reference, { ...reference, variant_id: 'missing' }], lookup);
    expect(lookup).toHaveBeenCalledTimes(1);
    expect(rows[0].item?.variant_id).toBe('2');
    expect(rows[1].item).toBeNull();
  });
});
