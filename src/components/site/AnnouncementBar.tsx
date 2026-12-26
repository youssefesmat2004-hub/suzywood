import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Pause, Play } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getActiveSalePrice } from "@/lib/types";
import { useI18n } from "@/lib/i18n";

export function AnnouncementBar() {
  const { t } = useI18n();
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setPlaying(!preference.matches);
    update();
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);
  const [products, setProducts] = useState<Array<{ slug: string; starting_price: number; sale_price: number | null; sale_ends_at: string | null }>>([]);
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const { data, error } = await supabase.from("products")
        .select("slug, starting_price, sale_price, sale_ends_at")
        .in("slug", ["teepetent", "tent-swing-bundle"]).eq("is_active", true);
      if (!error && !cancelled) setProducts(data ?? []);
    };
    void load();
    return () => { cancelled = true; };
  }, []);
  const offers = products.map((product) => {
    const sale = getActiveSalePrice(product);
    const price = Number(sale ?? product.starting_price).toLocaleString("en-US");
    const label = product.slug === "teepetent" ? t("components.annTent", "Teepee Tent") : t("components.annBundle", "Tent + Swing Bundle");
    return `${label} — ${price} ${t("components.annCurrency", "EGP")}${sale !== null ? ` · ${t("components.annWas", "was")} ${Number(product.starting_price).toLocaleString("en-US")} ${t("components.annCurrency", "EGP")}` : ""}`;
  });
  const text = offers.length ? offers.join("   ✦   ") : t("components.annText", "Shop the Teepee Tent and Tent + Swing Bundle");
  return (
    <div className="flex items-center bg-gradient-wood text-cream text-[12px] md:text-[13px] tracking-wide">
      <span className="shrink-0 rounded-full bg-primary text-primary-foreground px-2 py-1 mx-2 text-[10px] uppercase tracking-wider">{t("components.annBadge", "Sale & Bundle")}</span>
      <div className="min-w-0 flex-1 overflow-hidden py-2.5" dir="ltr">
        <div className={playing ? "sw-sale-ticker flex w-max" : "flex justify-center"} style={{ animationPlayState: playing ? "running" : "paused" }}>
          <Link to="/shop" className={playing ? "shrink-0 whitespace-nowrap px-8 font-medium underline-offset-2 hover:underline" : "px-2 text-center font-medium underline-offset-2 hover:underline"}>{text}</Link>
          {playing && <span aria-hidden="true" className="shrink-0 whitespace-nowrap px-8 font-medium">{text}</span>}
        </div>
      </div>
      <button type="button" onClick={() => setPlaying((value) => !value)} aria-label={playing ? t("components.annPause", "Pause sale banner") : t("components.annPlay", "Play sale banner")} className="shrink-0 p-3 focus-visible:outline-2 focus-visible:outline-offset-[-3px]">
        {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
      </button>
    </div>
  );
}
