// The collection is open. Safety gates use measurement bookings, not the cart.
// Product activity and stock are checked by the product/order flows.
export const PUBLIC_PRICES_HIDDEN = false;

export function isOrderingAllowed(slug: string | null | undefined): boolean {
  return !!slug && slug !== "safetygate";
}

export function areAllItemsOrderable(items: ReadonlyArray<{ slug?: string | null }>): boolean {
  return items.length > 0 && items.every((item) => isOrderingAllowed(item.slug));
}

export function isPriceHidden(_slug: string | null | undefined): boolean {
  return PUBLIC_PRICES_HIDDEN;
}
