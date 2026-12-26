# Update product prices while preserving the ordering hold

## Goal
Apply the confirmed EGP increases once to current product prices and every existing size/color price. Keep the current price visibility and ordering restrictions unchanged. These are increases, not replacement prices.

## Pricing rules
Specific product rules take priority over category rules, which take priority over the default increase.

| Products | Increase |
|---|---:|
| All cribs, every size | 375 EGP |
| All Montessori and toddler beds, every existing size, except the exceptions below | 625 EGP |
| The Nest bed | 375 EGP |
| The Haven bed | 875 EGP |
| The Step, both sizes | 875 EGP |
| The Cub, The Pouch, The Basic, every size | 625 EGP |
| The Best Seller drawer | 500 EGP |
| The Mini, all colors | 375 EGP |
| The Classic Drawer | 325 EGP |
| The Wide | 500 EGP |
| All other products not exempted below | 875 EGP |

### Leave unchanged
- All learning towers and The Minimalist.
- Teepee tent, tent + swing bundle, swing, and rocking chair, including their sale prices.
- Safety gate quotation pricing and measurement bookings.
- Extras, mattresses, delivery charges, carpenter costs, stock, and existing order amounts.
- Hidden prices remain hidden; paused products remain unavailable to order. This request does not reopen the shop.

## Expected bed prices
Current saved size prices were checked in Lovable Cloud. A dash means that size does not currently exist; do not add new sizes.

| Bed | 100×200 | 120×200 | 140×200 |
|---|---:|---:|---:|
| The Base | 13,125 | 13,625 | 14,125 |
| The Castle | 15,125 | 15,625 | 16,125 |
| The Haven | 15,375 | 15,875 | 16,625 |
| The Nest | 9,875 | 10,375 | 11,125 |
| The Step | — | 12,125 | 13,375 |
| Twin Bed House | 25,625 | 26,875 | 28,125 |
| The Basic | 10,875 | 11,375 | 11,875 |
| The Cozy Bed | — | 15,125 | 15,625 |
| The Cub | 11,125 | 11,875 | 12,875 |
| The Little Bed | 10,625 | 11,375 | 11,875 |
| The Pouch | 11,125 | 11,625 | 12,125 |

The Pouch currently has a saved starting price of 11,000 EGP but a 100×200 variant of 10,500 EGP. Apply the requested increase to each saved value without silently changing that existing difference: starting price becomes 11,625 EGP and the smallest variant becomes 11,125 EGP.

## Implementation order
1. Re-read all current product and variant prices immediately before applying the changes. Prepare an exact old-to-new list keyed by product and variant IDs.
2. Apply all increases together in Lovable Cloud, with old-value checks so a concurrent admin edit cannot be overwritten. Update each affected starting price and each existing variant price exactly once. Update non-null sale prices on affected products/variants by the same increase; do not create sales or alter exempted products.
3. Verify every affected row against the expected list and verify every exempted product and variant is unchanged. Confirm that existing orders and costs were not modified.
4. Check representative updated products in admin and check the customer shop in English and Arabic: allowed products keep their existing visible prices; other products remain hidden and paused; gate measurement bookings remain available.
5. Run focused pricing-rule tests if a reusable calculation helper is introduced, and check the latest application typecheck result if any app code changes are needed. Report the applied totals and any unresolved verification issue.

## Technical details
- Pricing is stored in `products.starting_price`, `products.sale_price`, `product_variants.price`, and `product_variants.sale_price`.
- Use a single transactional, guarded data update rather than unconditional increments that could be applied twice. A retry must use the recorded original values and fail safely if values no longer match.
- No schema change is needed. Do not modify storefront visibility or ordering logic for this price-only request.
- Confirm success from database readback, not only from the update response. Lovable Cloud data is shared by preview and the published app, so applying these prices changes live stored prices without requiring publication.