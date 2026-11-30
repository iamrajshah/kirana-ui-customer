import type { CartItem } from '@store/cart.store';

export type BasketReference = Pick<CartItem, 'variant_id' | 'product_id' | 'quantity' | 'product_name'>;

type CurrentVariant = {
  id: string;
  brand?: string;
  size?: string;
  image_url?: string;
  selling_price: number | null;
  inventory?: { in_stock?: boolean; quantity?: number };
};

type CurrentProduct = {
  id: string;
  name: string;
  image_url?: string;
  product_variants: CurrentVariant[];
};

export function resolveBasketLine(reference: BasketReference, product: CurrentProduct): CartItem | null {
  const variant = product.product_variants.find((entry) => entry.id === reference.variant_id);
  if (!variant || product.id !== reference.product_id || !variant.inventory?.in_stock ||
      typeof variant.selling_price !== 'number' || !Number.isFinite(variant.selling_price) ||
      variant.selling_price < 0 || !Number.isSafeInteger(reference.quantity) || reference.quantity < 1) return null;

  const max = variant.inventory.quantity;
  const quantity = Math.min(reference.quantity, max ?? reference.quantity);
  if (quantity < 1) return null;
  return {
    variant_id: variant.id,
    product_id: product.id,
    product_name: product.name,
    brand: variant.brand,
    unit: variant.size,
    image_url: variant.image_url || product.image_url,
    price: variant.selling_price,
    quantity,
    max_quantity: max,
  };
}

export async function reviewBasket(
  entries: BasketReference[],
  load: (id: string) => Promise<CurrentProduct | null>,
): Promise<{ reference: BasketReference; item: CartItem | null }[]> {
  const results: { reference: BasketReference; item: CartItem | null }[] = [];
  const cache = new Map<string, Promise<CurrentProduct | null>>();
  for (let index = 0; index < entries.length; index += 5) {
    const chunk = await Promise.all(entries.slice(index, index + 5).map(async (reference) => {
      const promise = cache.get(reference.product_id) ?? load(reference.product_id);
      cache.set(reference.product_id, promise);
      const product = await promise;
      return { reference, item: product ? resolveBasketLine(reference, product) : null };
    }));
    results.push(...chunk);
  }
  return results;
}
