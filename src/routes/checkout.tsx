import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Layout } from "@/components/site/Layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useCart } from "@/lib/cart";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { useServerFn } from "@tanstack/react-start";
import { sendCheckoutPendingEmail } from "@/lib/checkout-emails.functions";
import { notifyOwnerNewOrder } from "@/lib/owner-notifications.functions";
import { uploadPaymentProof } from "@/lib/payment-proof.functions";
import { saveAbandonedCheckout, clearAbandonedCheckout } from "@/lib/abandoned-checkouts.functions";
import { toast } from "sonner";
import qrImageFallback from "@/assets/instapay-qr.jpeg";
import { Upload, Check, Tag, MessageCircle } from "lucide-react";
import { resolveImage } from "@/lib/images";
import { DELIVERY_AREAS, getAreaLabel, getDeliveryFee, isSmallOrder, isPickupEligible, type DeliveryAreaKey } from "@/lib/delivery";
import { useI18n } from "@/lib/i18n";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { areAllItemsOrderable } from "@/lib/store-hold";

export const Route = createFileRoute("/checkout")({
  head: () => ({
    meta: [
      { title: "Secure Checkout — Suzy Wood" },
      { name: "description", content: "Complete your Suzy Wood order with InstaPay or bank transfer and choose delivery across Cairo and Egypt." },
      { property: "og:title", content: "Secure Checkout — Suzy Wood" },
      { property: "og:description", content: "Finalise your Suzy Wood order with secure payment options." },
      { property: "og:url", content: "https://suzywoodofficial.com/checkout" },
      { name: "robots", content: "noindex" },
    ],
    links: [{ rel: "canonical", href: "https://suzywoodofficial.com/checkout" }],
  }),
  component: Checkout,
});

const INSTAPAY_NUMBER = "01096313532";
const INSTAPAY_HANDLE = "axady@instapay";
const ADMIN_WHATSAPP = "201096313532";
const UPFRONT_RATE = 0.75;
const REMAINING_RATE = 0.25;
const UPFRONT_PERCENT = Math.round(UPFRONT_RATE * 100);
const REMAINING_PERCENT = Math.round(REMAINING_RATE * 100);

type Details = {
  name: string; email: string; phone: string;
  address: string; city: string; governorate: string; notes: string;
  deliveryArea: DeliveryAreaKey;
};

function Checkout() {
  const { items, subtotal, clear } = useCart();
  const { user } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const sendPendingEmail = useServerFn(sendCheckoutPendingEmail);
  const notifyOwner = useServerFn(notifyOwnerNewOrder);
  const uploadProof = useServerFn(uploadPaymentProof);
  const saveAbandoned = useServerFn(saveAbandonedCheckout);
  const clearAbandoned = useServerFn(clearAbandonedCheckout);

  const [step, setStep] = useState<"details" | "pay">("details");
  const [details, setDetails] = useState<Details | null>(null);
  const [reference, setReference] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [promoCode, setPromoCode] = useState("");
  const [promoApplying, setPromoApplying] = useState(false);
  const [promo, setPromo] = useState<{ id: string; code: string; discount: number } | null>(null);
  const [deliveryArea, setDeliveryArea] = useState<DeliveryAreaKey | "">("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [qrLoadFailed, setQrLoadFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from("site_content")
        .select("value")
        .eq("key", "instapay_qr_url")
        .maybeSingle();
      if (cancelled) return;
      const v = (data?.value ?? "").trim();
      setQrUrl(v ? resolveImage(v) : null);
    })();
    return () => { cancelled = true; };
  }, []);
  const sizeType = isSmallOrder(items) ? "small" : "big";
  const allItemsOrderable = areAllItemsOrderable(items);
  const pickupEligible = isPickupEligible(items);
  const isPickup = deliveryArea === "pickup-maadi";
  useEffect(() => {
    if (isPickup && !pickupEligible) setDeliveryArea("");
  }, [isPickup, pickupEligible]);
  const isOther = deliveryArea === "other";
  const shipping = deliveryArea ? getDeliveryFee(deliveryArea, sizeType) : 0;
  const discount = promo?.discount ?? 0;
  const subtotalAfter = Math.max(0, subtotal - discount);
  const total = subtotalAfter + shipping;
  const upfront = Math.round(subtotalAfter * UPFRONT_RATE);
  const remainingProduct = Math.max(0, subtotalAfter - upfront);
  const remainingOnDelivery = remainingProduct + shipping;

  const applyPromo = async () => {
    const code = promoCode.trim().toUpperCase();
    if (!code) return;
    setPromoApplying(true);
    const { data, error } = await supabase
      .rpc("validate_promo_code", { _code: code, _subtotal: subtotal })
      .maybeSingle();
    setPromoApplying(false);
    if (error || !data) { toast.error(t("checkout.invalidPromoCode", "Invalid or expired promo code")); return; }
    const d = Number(data.discount_amount ?? 0);
    setPromo({ id: data.id, code: data.code, discount: d });
    toast.success(t("checkout.promoAppliedToast", "Code {code} applied — {amount} off").replace("{code}", data.code).replace("{amount}", `EGP ${d.toLocaleString()}`));
  };

  const onDetailsSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (items.length === 0) return;
    if (!deliveryArea) {
      toast.error(t("checkout.selectDeliveryArea", "Please select your delivery area"));
      return;
    }
    const fd = new FormData(e.currentTarget);
    const d = {
      name: String(fd.get("name") ?? ""),
      email: String(fd.get("email") ?? ""),
      phone: String(fd.get("phone") ?? ""),
      address: String(fd.get("address") ?? ""),
      city: String(fd.get("city") ?? ""),
      governorate: getAreaLabel(deliveryArea),
      notes: String(fd.get("notes") ?? ""),
      deliveryArea,
    };
    setDetails(d);
    // Record the abandoned checkout in case they never finish payment.
    saveAbandoned({
      data: {
        name: d.name,
        email: d.email,
        phone: d.phone,
        items: items.map((it) => ({ name: it.name, quantity: it.quantity, unitPrice: it.unitPrice })),
        cartTotal: total,
        stage: "checkout_started",
      },
    }).catch((e) => console.error("Abandoned capture failed", e));
    setStep("pay");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const onConfirmPaid = async () => {
    if (!details) return;
    if (!reference.trim()) {
      toast.error(t("checkout.enterInstapayId", "Please enter your InstaPay transaction ID"));
      return;
    }
    setSubmitting(true);

    let proofPath: string | null = null;
    if (proofFile) {
      if (proofFile.size > 10 * 1024 * 1024) {
        setSubmitting(false);
        toast.error(t("checkout.uploadFailed", "Couldn't upload screenshot"), {
          description: "Max file size is 10MB.",
        });
        return;
      }
      try {
        const buf = new Uint8Array(await proofFile.arrayBuffer());
        let bin = "";
        for (let i = 0; i < buf.length; i += 8192) {
          bin += String.fromCharCode(...buf.subarray(i, i + 8192));
        }
        const res = await uploadProof({
          data: {
            filename: proofFile.name,
            mime: proofFile.type || "image/jpeg",
            base64: btoa(bin),
          },
        });
        if (!res.ok) {
          setSubmitting(false);
          toast.error(t("checkout.uploadFailed", "Couldn't upload screenshot"), { description: res.error });
          return;
        }
        proofPath = res.path;
      } catch (e: any) {
        setSubmitting(false);
        toast.error(t("checkout.uploadFailed", "Couldn't upload screenshot"), { description: e?.message });
        return;
      }
    }


    const { data: rpc, error } = await supabase.rpc("create_order_with_items", {
      _details: {
        name: details.name, email: details.email, phone: details.phone,
        address: details.address, city: details.city,
        governorate: details.governorate, notes: details.notes,
      },
      _items: items.map((it) => ({
        product_id: it.productId,
        product_name: it.name,
        size: it.sizeLabel,
        finish: it.finishLabel,
        engraving: it.engraving || "",
        unit_price: it.unitPrice,
        quantity: it.quantity,
        custom_width_cm: it.customSize?.widthCm ?? "",
        custom_length_cm: it.customSize?.lengthCm ?? "",
        custom_surcharge: it.customSize?.surcharge ?? "",
        bed_rails: !!it.bedRails,
        bed_rails_price: it.bedRailsPrice ?? 0,
        mattress: !!it.mattress,
        mattress_price: it.mattressPrice ?? 0,
      })),
      _upfront_rate: UPFRONT_RATE,
      _promo_code: promo?.code ?? "",
      _instapay_reference: reference.trim(),
      _payment_proof_path: proofPath ?? "",
      _delivery_area: details.deliveryArea,
      _order_size_type: sizeType,
    } as never);

    setSubmitting(false);
    const order = Array.isArray(rpc) ? rpc[0] : rpc;
    if (error || !order) {
      // Mark the abandoned checkout as a failed payment attempt.
      saveAbandoned({
        data: {
          name: details.name,
          email: details.email,
          phone: details.phone,
          items: items.map((it) => ({ name: it.name, quantity: it.quantity, unitPrice: it.unitPrice })),
          cartTotal: total,
          stage: "payment_failed",
        },
      }).catch((e) => console.error("Abandoned capture failed", e));
      toast.error(t("checkout.orderPlaceFailed", "Couldn't place your order"), { description: error?.message });
      return;
    }
    clear();
    // Successful order — remove any abandoned-checkout record.
    clearAbandoned({ data: { email: details.email, phone: details.phone } }).catch(() => {});
    // Fire-and-forget confirmation email
    sendPendingEmail({
      data: { orderId: order.id, instapayReference: reference.trim() },
    }).catch((e) => console.error("Pending email failed", e));
    notifyOwner({ data: { orderId: order.id } }).catch((e) =>
      console.error("Owner notify failed", e),
    );
    toast.success(t("checkout.orderSubmitted", "Order {number} submitted").replace("{number}", order.order_number), {
      description: t("checkout.orderSubmittedDesc", "We'll verify your payment and email you once confirmed."),
    });
    navigate({ to: "/thank-you", search: { order: order.order_number } });
  };

  if (items.length === 0) {
    return (
      <Layout>
        <section className="container mx-auto px-6 py-24 text-center">
          <p className="text-muted-foreground">{t("checkout.cartEmpty", "Your cart is empty.")}</p>
          <Button asChild className="mt-6"><Link to="/shop">{t("checkout.browseCollection", "Browse the Collection")}</Link></Button>
        </section>
      </Layout>
    );
  }

  if (!allItemsOrderable) {
    return (
      <Layout>
        <section className="container mx-auto px-6 py-24 max-w-2xl text-center">
          <h1 className="font-serif text-4xl">{t("checkout.pausedCartTitle", "Some items in your cart are paused")}</h1>
          <p className="mt-4 text-muted-foreground">{t("checkout.removePausedItems", "Remove paused items to check out with the tent, bundle, swing, or rocking chair.")}</p>
          <Button asChild className="mt-6"><Link to="/cart">{t("checkout.returnToCart", "Return to cart")}</Link></Button>
        </section>
      </Layout>
    );
  }

  return (
    <Layout>
      <section className="container mx-auto px-6 lg:px-10 py-16 max-w-5xl">
        <h1 className="font-serif text-5xl mb-2">{t("checkout.checkoutTitle", "Checkout")}</h1>
        <p className="text-sm text-muted-foreground mb-10">
          {t("checkout.stepOf", "Step {current} of {total} — {label}")
            .replace("{current}", step === "details" ? "1" : "2")
            .replace("{total}", "2")
            .replace("{label}", step === "details" ? t("checkout.stepDetails", "Your details") : t("checkout.stepPayment", "InstaPay payment"))}
        </p>
        <div className="grid lg:grid-cols-3 gap-10">
          {step === "details" ? (
          <form onSubmit={onDetailsSubmit} className="lg:col-span-2 space-y-5 bg-card border border-border rounded-2xl p-8">
            <div className="grid sm:grid-cols-2 gap-5">
              <div className="space-y-1"><Label htmlFor="name">{t("checkout.fullName", "Full name")}</Label><Input id="name" name="name" required maxLength={100} defaultValue={details?.name ?? user?.user_metadata?.full_name ?? ""} /></div>
              <div className="space-y-1"><Label htmlFor="phone">{t("checkout.phone", "Phone")}</Label><Input id="phone" name="phone" type="tel" required maxLength={20} defaultValue={details?.phone ?? user?.user_metadata?.phone ?? ""} /></div>
            </div>
            <div className="space-y-1"><Label htmlFor="email">{t("checkout.email", "Email")}</Label><Input id="email" type="email" name="email" required defaultValue={details?.email ?? user?.email ?? ""} /></div>
            <div className="space-y-1"><Label htmlFor="address">{t("checkout.address", "Address")}</Label><Textarea id="address" name="address" required maxLength={500} rows={2} defaultValue={details?.address ?? ""} /></div>
            <div className="grid sm:grid-cols-2 gap-5">
              <div className="space-y-1">
                <Label htmlFor="delivery-area">{t("checkout.deliveryArea", "Delivery area *")}</Label>
                <Select value={deliveryArea} onValueChange={(v) => setDeliveryArea(v as DeliveryAreaKey)}>
                  <SelectTrigger id="delivery-area"><SelectValue placeholder={t("checkout.selectYourArea", "Select your area")} /></SelectTrigger>
                  <SelectContent>
                    {DELIVERY_AREAS.filter((a) => a.value !== "pickup-maadi" || pickupEligible).map((a) => (
                      <SelectItem key={a.value} value={a.value}>
                        {a.value === "pickup-maadi" ? t("checkout.pickupMaadi", "Pickup from Maadi (Free)") : a.label}
                        {!!areAllItemsOrderable(items) && a.value !== "other" && a.value !== "pickup-maadi" && (
                          <span className="text-muted-foreground"> — EGP {a.fees[sizeType].toLocaleString()}</span>
                        )}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  {t("checkout.orderType", "Order type:")} <strong>{sizeType === "small" ? t("checkout.orderTypeSmall", "Small") : t("checkout.orderTypeBig", "Big")}</strong> {t("checkout.orderTypeFeesNote", "— fees depend on area + size.")}
                </p>
              </div>
              <div className="space-y-1"><Label htmlFor="city">{t("checkout.neighborhoodStreet", "Neighborhood / street")}</Label><Input id="city" name="city" required maxLength={100} placeholder={t("checkout.neighborhoodPlaceholder", "e.g. Street 9, Building 12")} defaultValue={details?.city ?? ""} /></div>
            </div>
            {isPickup && (
              <div className="rounded-xl bg-muted/50 border border-border p-3 text-sm">
                {t("checkout.pickupNote", "Free pickup from our Maadi workshop. We'll contact you on WhatsApp to arrange the pickup time. The remaining balance is paid at pickup.")}
              </div>
            )}
            {isOther && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 text-amber-900 p-3 text-sm">
                {t("checkout.otherAreaNote", "Delivery fee will be confirmed via WhatsApp after your order is placed.")}
              </div>
            )}
            <div className="space-y-1"><Label htmlFor="notes">{t("checkout.deliveryNotesOptional", "Delivery notes (optional)")}</Label><Textarea id="notes" name="notes" maxLength={500} rows={2} defaultValue={details?.notes ?? ""} /></div>

            <div className="rounded-xl bg-muted/50 border border-border p-4 text-sm text-muted-foreground">
              {!areAllItemsOrderable(items)
                ? t("checkout.paymentShownNextStep", "Continue to the next step to see the required InstaPay amount and payment details.")
                : t("checkout.nextStepNote", "Next step: pay {upfront} upfront via {instapay} — this is {percent}% of the furniture total after discounts. Pay {remaining} on delivery: {remainingPercent}% furniture balance ({remainingProduct}) + delivery {delivery}.")
                  .replace("{upfront}", `EGP ${upfront.toLocaleString()}`)
                  .replace("{instapay}", t("checkout.instapayBrand", "InstaPay"))
                  .replace("{percent}", String(UPFRONT_PERCENT))
                  .replace("{remaining}", `EGP ${remainingOnDelivery.toLocaleString()}`)
                  .replace("{remainingPercent}", String(REMAINING_PERCENT))
                  .replace("{remainingProduct}", `EGP ${remainingProduct.toLocaleString()}`)
                  .replace("{delivery}", isOther ? "(TBD)" : `(EGP ${shipping.toLocaleString()})`)}
            </div>

            <Button type="submit" size="lg" className="w-full" disabled={!deliveryArea}>
              {!areAllItemsOrderable(items)
                ? t("checkout.continueToPaymentShort", "Continue to payment")
                : t("checkout.continueToPayment", "Continue to payment — Pay {percent}% now ({amount})")
                  .replace("{percent}", String(UPFRONT_PERCENT))
                  .replace("{amount}", `EGP ${upfront.toLocaleString()}`)}
            </Button>
          </form>
          ) : (
          <div className="lg:col-span-2 space-y-5 bg-card border border-border rounded-2xl p-8">
            <div>
              <h2 className="font-serif text-2xl mb-1">{t("checkout.payWithInstapay", "Pay with InstaPay")}</h2>
              <p className="text-sm text-muted-foreground">
                {t("checkout.payExactlyNote", "Send exactly {amount} using the QR below to confirm your order. This is {percent}% of the furniture total after discounts. On delivery, pay {remaining}: {remainingPercent}% furniture balance ({remainingProduct}) + delivery {delivery}.")
                  .replace("{amount}", `EGP ${upfront.toLocaleString()}`)
                  .replace("{percent}", String(UPFRONT_PERCENT))
                  .replace("{remaining}", `EGP ${remainingOnDelivery.toLocaleString()}`)
                  .replace("{remainingPercent}", String(REMAINING_PERCENT))
                  .replace("{remainingProduct}", `EGP ${remainingProduct.toLocaleString()}`)
                  .replace("{delivery}", isOther ? "(TBD)" : `(EGP ${shipping.toLocaleString()})`)}
              </p>
            </div>

            <div className="grid sm:grid-cols-[200px_1fr] gap-5 items-start bg-muted/40 border border-border rounded-xl p-5">
              {qrLoadFailed || qrUrl === null ? (
                qrUrl === null ? (
                  <img
                    src={qrImageFallback}
                    alt={t("checkout.qrAlt", "Suzy Wood InstaPay QR code")}
                    className="w-full max-w-[200px] rounded-lg"
                  />
                ) : (
                  <div className="w-full max-w-[200px] rounded-lg border border-dashed border-border bg-muted/40 p-4 text-center">
                    <p className="text-sm text-foreground mb-3">
                      {t("checkout.qrUnavailable", "Payment QR code temporarily unavailable. Please contact us on WhatsApp.")}
                    </p>
                    <a
                      href={`https://wa.me/${ADMIN_WHATSAPP}?text=${encodeURIComponent(t("checkout.whatsappQrMessage", "Hi Suzy Wood, the InstaPay QR is not loading on checkout."))}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-md bg-[oklch(0.38_0.055_50)] px-3 py-2 text-xs text-white hover:opacity-90"
                    >
                      <MessageCircle className="h-3.5 w-3.5" /> {t("checkout.whatsappUs", "WhatsApp us")}
                    </a>
                  </div>
                )
              ) : (
                <img
                  src={qrUrl}
                  alt={t("checkout.qrAlt", "Suzy Wood InstaPay QR code")}
                  className="w-full max-w-[200px] rounded-lg"
                  onError={() => setQrLoadFailed(true)}
                  referrerPolicy="no-referrer"
                />
              )}
              <div className="space-y-3 text-sm">
                <div>
                  <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">{t("checkout.payNowPercent", "Pay now ({percent}%)").replace("{percent}", String(UPFRONT_PERCENT))}</p>
                  <p className="font-serif text-2xl text-primary">EGP {upfront.toLocaleString()}</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {t("checkout.furnitureTotalAfterDiscounts", "Furniture total after discounts {subtotal} · On delivery {remaining}")
                      .replace("{subtotal}", `EGP ${subtotalAfter.toLocaleString()}`)
                      .replace("{remaining}", `EGP ${remainingOnDelivery.toLocaleString()}`)}
                  </p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">{t("checkout.instapayNumber", "InstaPay number")}</p>
                  <p className="font-medium">{INSTAPAY_NUMBER}</p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">{t("checkout.instapayHandle", "InstaPay handle")}</p>
                  <p className="font-medium">{INSTAPAY_HANDLE}</p>
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="reference">{t("checkout.transactionIdLabel", "InstaPay transaction ID for the {percent}% payment *").replace("{percent}", String(UPFRONT_PERCENT))}</Label>
              <Input
                id="reference"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder={t("checkout.transactionIdPlaceholder", "e.g. 1234567890")}
                maxLength={100}
                required
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="proof">{t("checkout.screenshotLabel", "Screenshot of the {percent}% payment (optional but recommended)").replace("{percent}", String(UPFRONT_PERCENT))}</Label>
              <input
                ref={fileInputRef}
                id="proof"
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null;
                  if (f && f.size > 3 * 1024 * 1024) {
                    toast.error(t("checkout.screenshotTooLarge", "Screenshot is too large"), {
                      description: t("checkout.screenshotTooLargeDesc", "Please upload an image under 3MB."),
                    });
                    e.target.value = "";
                    return;
                  }
                  setProofFile(f);
                }}
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => fileInputRef.current?.click()}
                className="w-full justify-start"
              >
                {proofFile ? (
                  <><Check className="h-4 w-4 mr-2" />{proofFile.name}</>
                ) : (
                  <><Upload className="h-4 w-4 mr-2" />{t("checkout.uploadScreenshot", "Upload screenshot")}</>
                )}
              </Button>
            </div>

            <div className="flex gap-3 pt-2">
              <Button type="button" variant="outline" onClick={() => setStep("details")} disabled={submitting}>
                {t("checkout.back", "Back")}
              </Button>
              <Button
                type="button"
                size="lg"
                onClick={onConfirmPaid}
                disabled={submitting || !reference.trim()}
                className="flex-1"
              >
                {submitting ? t("checkout.submitting", "Submitting…") : t("checkout.havePaidPlaceOrder", "I Have Paid - Place Order")}
              </Button>
            </div>
          </div>
          )}

          <aside className="bg-muted/40 border border-border rounded-2xl p-6 h-fit space-y-4">
            <h2 className="font-serif text-xl">{t("checkout.orderSummary", "Order summary")}</h2>
            <div className="space-y-3">
              {items.map((it, i) => (
                <div key={i} className="flex justify-between gap-3 text-sm">
                  <span>{it.name} × {it.quantity}</span>
                  {!!areAllItemsOrderable(items) && <span>EGP {(it.unitPrice * it.quantity).toLocaleString()}</span>}
                </div>
              ))}
            </div>
            {!!areAllItemsOrderable(items) && (
              <div className="border-t border-border pt-3 space-y-1 text-sm">
                <div className="flex justify-between"><span>{t("common.subtotal", "Subtotal")}</span><span>EGP {subtotal.toLocaleString()}</span></div>
                {promo && (
                  <div className="flex justify-between text-primary">
                    <span>{t("checkout.promoLabel", "Promo ({code})").replace("{code}", promo.code)}</span>
                    <span>− EGP {promo.discount.toLocaleString()}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>{t("checkout.deliveryLabel", "Delivery{area}").replace("{area}", deliveryArea ? ` — ${getAreaLabel(deliveryArea)}` : "")}</span>
                  <span>{isOther ? t("checkout.deliveryTBD", "TBD") : `EGP ${shipping.toLocaleString()}`}</span>
                </div>
                <div className="flex justify-between font-serif text-lg pt-2"><span>{t("common.total", "Total")}</span><span className="text-primary">EGP {total.toLocaleString()}</span></div>
              </div>
            )}

            {!!areAllItemsOrderable(items) && (
            <div className="border-t border-border pt-3">
              {promo ? (
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 text-primary"><Tag className="h-3 w-3" />{t("checkout.promoApplied", "{code} applied").replace("{code}", promo.code)}</span>
                  <button type="button" className="underline text-muted-foreground" onClick={() => { setPromo(null); setPromoCode(""); }}>{t("checkout.remove", "Remove")}</button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <Input
                    placeholder={t("checkout.promoCodePlaceholder", "Promo code")}
                    value={promoCode}
                    onChange={(e) => setPromoCode(e.target.value)}
                    className="h-9 text-xs uppercase"
                  />
                  <Button type="button" variant="outline" size="sm" onClick={applyPromo} disabled={promoApplying || !promoCode.trim()}>
                    {promoApplying ? t("checkout.applying", "…") : t("checkout.apply", "Apply")}
                  </Button>
                </div>
              )}
            </div>
            )}

            {step === "pay" ? (
            <div className="border-t border-border pt-3 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t("checkout.payNowFurniture", "Pay now ({percent}% furniture)").replace("{percent}", String(UPFRONT_PERCENT))}</span>
                <span className="font-medium text-primary">EGP {upfront.toLocaleString()}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t("checkout.furnitureBalance", "Furniture balance ({percent}%)").replace("{percent}", String(REMAINING_PERCENT))}</span>
                <span className="font-medium">EGP {remainingProduct.toLocaleString()}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t("checkout.delivery", "Delivery")}</span>
                <span className="font-medium">{isOther ? t("checkout.deliveryTBD", "TBD") : `EGP ${shipping.toLocaleString()}`}</span>
              </div>
              <div className="flex justify-between border-t border-border pt-2">
                <span className="text-muted-foreground">{t("checkout.dueOnDelivery", "Due on delivery")}</span>
                <span className="font-medium">EGP {remainingOnDelivery.toLocaleString()}</span>
              </div>
            </div>
            ) : (
              <div className="border-t border-border pt-3 text-sm text-muted-foreground">
                {t("checkout.paymentShownAtPaymentStep", "Payment amounts are shown on the payment step.")}
              </div>
            )}
          </aside>
        </div>
      </section>
    </Layout>
  );
}
