/** Exact savings, based on the prices actually displayed, without rounding percentages. */
export function getSaleSavings(originalPrice: number, salePrice: number | null): number {
  if (salePrice === null || !Number.isFinite(originalPrice) || !Number.isFinite(salePrice)) return 0;
  return Math.max(0, originalPrice - salePrice);
}

/** Prefer an available size, then an available colour; never invent stock. */
export function getInitialVariantId(variants: readonly { id: string; stock_quantity: number; variant_type?: string | null }[]): string {
  return (variants.find((v) => v.stock_quantity > 0 && v.variant_type !== "fabric_color")
    ?? variants.find((v) => v.stock_quantity > 0)
    ?? variants[0])?.id ?? "";
}
