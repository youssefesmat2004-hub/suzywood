# Reopen the shop and show updated prices

## Outcome
Show the updated prices throughout the website and allow customers to order all active, in-stock products again. Keep safety gates on their measurement-booking and quotation process. Do not increase prices again or change existing orders, costs, stock, delivery fees, or payment rules.

## Changes
1. Remove the temporary product allowlist and price-hiding controls across the homepage, shop, product pages, cart, and checkout. Restore price sorting, size/color prices, extra prices, and totals. Keep inactive products and sold-out choices unavailable, and reject empty carts.
2. Remove the temporary restriction from the eight-argument order function in Lovable Cloud. Preserve its existing underlying order validation and processing, including pricing, add-ons, delivery, payment amounts, and free Maadi pickup eligibility. Safety gates remain measurement-based, not ordinary cart purchases.
3. Replace the English and Arabic price-update announcement with an accurate message that the collection is open. Remove pause explanations from customer pages and restore custom-build requests using the existing submission handling. Update the custom-build page description and English/Arabic FAQs so they no longer describe the shop as paused.
4. Correct the AI guidance page links: `/book` is the consultation booking page; safety-gate measurements use `/shop/safetygate`. Keep guidance consistent with reopened ordering, visible prices, and quotation-based gates, in English and Arabic. Do not start a separate SEO audit.
5. Update the five-day checks so all eligible active products are included again, instead of only the four previously allowed products. Replace the paused-product rejection check with appropriate inactive/unavailable-product checks and preserve cleanup of test orders.

## Verification
- Update and run focused tests for visible prices, broad product ordering, mixed carts, empty carts, and the safety-gate exception.
- Check English and Arabic product pages, cart, checkout, price sorting, custom requests, and gate measurement booking in the browser.
- Test representative newly reopened crib and bed orders, including sizes and extras, against the actual order function; remove only the temporary test orders created by these checks.
- Verify that prices, historical orders, costs, and stock have not been changed by reopening.
- Check the latest application typecheck result and fix any introduced errors.

## Technical details
- `src/lib/store-hold.ts` currently controls price visibility and the four-product ordering allowlist. Its tests currently enforce that temporary restriction; both must reflect reopening.
- The eight-argument `create_order_with_items` currently rejects products outside the four-product allowlist and delegates to `create_order_with_items_before_price_hold`. Remove only that rejection while preserving the underlying processing and security settings.
- The announcement and custom-build page currently contain explicit pause messages. The English and Arabic FAQ branches and health-check product filter also reference the temporary controls.
- No new tables or price updates are needed. A function migration is needed to remove the server-side restriction.
- Lovable Cloud function changes affect the shared live service immediately; customer page changes require publication. Until publication, the old live pages may still show the pause even after the server accepts reopened products.