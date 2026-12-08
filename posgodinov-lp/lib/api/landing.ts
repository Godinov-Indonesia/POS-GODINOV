import { siteContent, type PricingPlan, type FaqItem } from "@/lib/content";

export interface ApiLandingBanner {
  id: string;
  title: string;
  subtitle: string;
  tagline?: string;
  image_desktop_url?: string;
  image_mobile_url?: string;
  primary_cta_text?: string;
  primary_cta_url?: string;
  secondary_cta_text?: string;
  secondary_cta_url?: string;
  is_active: boolean;
}

export interface ApiLandingFaq {
  id: string;
  question: string;
  answer: string;
  category?: string;
  sort_order?: number;
  is_active: boolean;
}

export interface ApiLandingAnnouncement {
  id: string;
  title?: string;
  message?: string;
  text?: string;
  action_label?: string;
  action_url?: string;
  is_active: boolean;
}

export interface ApiSaaSFeature {
  key: string;
  name: string;
  description?: string;
  category?: string;
  value_type?: "NUMERIC_LIMIT" | "BOOLEAN_FLAG" | string;
  unit?: string | null;
  sort_order?: number;
  is_active?: boolean;
}

export interface ApiPlanFeature {
  id?: string;
  plan_id?: string;
  feature_key: string;
  is_enabled: boolean;
  limit_value: number;
  feature?: ApiSaaSFeature;
}

export interface ApiPlan {
  id: string;
  code: string;
  name: string;
  description: string;
  price_minor: number;
  billing_cycle: "MONTHLY" | "YEARLY" | "LIFETIME" | string;
  is_public: boolean;
  is_active: boolean;
  sort_order: number;
  features?: ApiPlanFeature[];
}

export interface ApiLandingSettings {
  hero_banner?: {
    tagline?: string;
    title?: string;
    subtitle?: string;
  };
  contacts?: {
    whatsapp?: string;
    email?: string;
  };
  announcement?: {
    text?: string;
    is_active?: boolean;
  };
  apk_pos_url?: string;
  apk_so_url?: string;
}

export interface ApiLandingPageResponse {
  code: number;
  message: string;
  data: {
    hero_banners?: ApiLandingBanner[];
    faqs?: ApiLandingFaq[];
    announcements?: ApiLandingAnnouncement[];
    plans?: ApiPlan[];
    settings?: ApiLandingSettings;
  };
}

const BACKEND_BASE_URL =
  process.env.BACKEND_API_URL ||
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  "http://localhost:8080";

const idNumber = new Intl.NumberFormat("id-ID");

const DISPLAY_FEATURE_KEYS = [
  "max_outlets",
  "max_products",
  "max_raw_materials",
  "max_staff_per_outlet",
  "history_days_limit",
  "dual_stock_auto_unpack",
  "no_ads",
  "stock_opname_collaborative",
  "promo_engine",
  "custom_receipt",
  "export_reports",
  "staff_transfer",
  "api_webhook_access",
] as const;

const HIDDEN_LEGACY_FEATURE_KEYS = new Set([
  "cloud_storage_mb",
  "custom_branding",
]);

const NUMERIC_FEATURE_KEYS = new Set([
  "max_outlets",
  "max_products",
  "max_raw_materials",
  "max_staff_per_outlet",
  "history_days_limit",
  "cloud_storage_mb",
]);

const BOOLEAN_FEATURE_LABELS: Record<string, string> = {
  dual_stock_auto_unpack: "Dual-Stock & Auto-Unpack",
  no_ads: "Bebas Iklan (Ad-Free)",
  stock_opname_collaborative: "Stock Opname Kolaboratif (Mobile SO)",
  promo_engine: "Promo Engine, Kupon & Bundling",
  custom_receipt: "Desain Struk Kustom & Tanpa Watermark",
  custom_branding: "Desain Struk Kustom & Branding",
  export_reports: "Ekspor Laporan Excel / CSV / PDF",
  staff_transfer: "Transfer Staf Antar Outlet",
  api_webhook_access: "Akses REST API & Webhooks",
};

function normalizePlanDisplayName(
  rawName: string | undefined,
  fallbackName: string
): string {
  const trimmed = rawName?.trim();
  if (!trimmed) return fallbackName;
  const cleaned = trimmed
    .replace(/\s+(monthly|yearly|bulanan|tahunan)$/i, "")
    .trim();
  return cleaned || trimmed;
}

export function computeYearlySavingsLabel(
  monthlyPrice: number | null,
  yearlyTotalPrice: number | null
): string | null {
  if (
    monthlyPrice === null ||
    yearlyTotalPrice === null ||
    monthlyPrice <= 0 ||
    yearlyTotalPrice <= 0
  ) {
    return null;
  }

  const annualizedMonthly = monthlyPrice * 12;
  if (yearlyTotalPrice >= annualizedMonthly) {
    return null;
  }

  const savingsAmount = annualizedMonthly - yearlyTotalPrice;
  const savedMonths = savingsAmount / monthlyPrice;
  const roundedMonths = Math.round(savedMonths);

  if (roundedMonths >= 1 && Math.abs(savedMonths - roundedMonths) < 0.05) {
    return `Hemat ${roundedMonths} Bulan`;
  }

  const discountPct = Math.round((savingsAmount / annualizedMonthly) * 100);
  if (discountPct > 0) {
    return `Hemat ${discountPct}%`;
  }

  return null;
}

function formatNumericFeature(pf: ApiPlanFeature): {
  key: string;
  name: string;
  valueLabel: string;
  included: boolean;
} {
  const limit = pf.limit_value;
  const isUnlimited = limit === -1;
  const included = isUnlimited || limit > 0;

  switch (pf.feature_key) {
    case "max_outlets":
      return {
        key: pf.feature_key,
        name: "Maksimal Cabang Outlet",
        valueLabel: isUnlimited ? "Tanpa Batas" : `${idNumber.format(limit)} Outlet`,
        included,
      };
    case "max_products":
      return {
        key: pf.feature_key,
        name: "Maksimal Katalog Produk",
        valueLabel: isUnlimited ? "Tanpa Batas" : `${idNumber.format(limit)} Produk`,
        included,
      };
    case "max_raw_materials":
      return {
        key: pf.feature_key,
        name: "Maksimal Bahan Baku",
        valueLabel: isUnlimited ? "Tanpa Batas" : `${idNumber.format(limit)} Bahan`,
        included,
      };
    case "max_staff_per_outlet":
      return {
        key: pf.feature_key,
        name: "Maksimal Staf Kasir / Outlet",
        valueLabel: isUnlimited ? "Tanpa Batas" : `${idNumber.format(limit)} Staf`,
        included,
      };
    case "history_days_limit":
      return {
        key: pf.feature_key,
        name: "Batas Riwayat Laporan",
        valueLabel: isUnlimited ? "Tanpa Batas" : `${idNumber.format(limit)} Hari`,
        included,
      };
    default: {
      const baseLabel = pf.feature?.name || pf.feature_key;
      const unit = pf.feature?.unit ? ` ${pf.feature.unit}` : "";
      const limitLabel = isUnlimited
        ? "Tanpa Batas"
        : `${idNumber.format(limit)}${unit}`;
      return {
        key: pf.feature_key,
        name: baseLabel,
        valueLabel: limitLabel,
        included,
      };
    }
  }
}

function formatApiPlanFeature(pf: ApiPlanFeature): {
  key: string;
  name: string;
  valueLabel?: string;
  included: boolean;
} {
  const isNumeric =
    pf.feature?.value_type === "NUMERIC_LIMIT" ||
    NUMERIC_FEATURE_KEYS.has(pf.feature_key);

  if (isNumeric) {
    return formatNumericFeature(pf);
  }

  return {
    key: pf.feature_key,
    name:
      BOOLEAN_FEATURE_LABELS[pf.feature_key] ||
      pf.feature?.name ||
      pf.feature_key,
    included: Boolean(pf.is_enabled),
  };
}

function buildPlanHighlights(
  code: "FREE" | "PRO" | "ENTERPRISE",
  apiFeatures: ApiPlanFeature[] | undefined,
  fallbackHighlights: string[]
): string[] {
  if (!apiFeatures || apiFeatures.length === 0) {
    return fallbackHighlights;
  }

  const byKey = new Map<string, ApiPlanFeature>();
  for (const pf of apiFeatures) {
    byKey.set(pf.feature_key, pf);
  }

  const getLimit = (key: string): number | null => {
    const pf = byKey.get(key);
    return pf ? pf.limit_value : null;
  };
  const isOn = (key: string): boolean => Boolean(byKey.get(key)?.is_enabled);

  if (code === "FREE") {
    const outlets = getLimit("max_outlets") ?? 1;
    const products = getLimit("max_products") ?? 50;
    const materials = getLimit("max_raw_materials") ?? 50;
    const staff = getLimit("max_staff_per_outlet") ?? 2;
    const history = getLimit("history_days_limit") ?? 30;

    const bullets = [
      outlets === -1
        ? "Cabang Outlet Tanpa Batas"
        : outlets === 1
          ? "1 Cabang Outlet"
          : `Hingga ${idNumber.format(outlets)} Cabang Outlet`,
      products === -1 && materials === -1
        ? "Produk & Bahan Baku Tanpa Batas"
        : `Hingga ${products === -1 ? "∞" : idNumber.format(products)} Produk & ${materials === -1 ? "∞" : idNumber.format(materials)} Bahan Baku`,
      staff === -1
        ? "Staf Kasir Tanpa Batas"
        : `Maks. ${idNumber.format(staff)} Staf Kasir / Outlet`,
      history === -1
        ? "Riwayat Laporan Tanpa Batas"
        : `Riwayat Laporan ${idNumber.format(history)} Hari`,
    ];
    if (isOn("dual_stock_auto_unpack")) {
      bullets.push("Dual-Stock & Auto-Unpack");
    }
    return bullets;
  }

  if (code === "PRO") {
    const outlets = getLimit("max_outlets") ?? 5;
    const products = getLimit("max_products") ?? -1;
    const materials = getLimit("max_raw_materials") ?? -1;
    const staff = getLimit("max_staff_per_outlet") ?? 10;
    const history = getLimit("history_days_limit") ?? -1;

    return [
      outlets === -1
        ? "Cabang Outlet Tanpa Batas"
        : `Hingga ${idNumber.format(outlets)} Cabang Outlet`,
      products === -1 && materials === -1 && history === -1
        ? "Produk, Bahan & Riwayat Tanpa Batas"
        : `Produk ${products === -1 ? "∞" : idNumber.format(products)}, Bahan ${materials === -1 ? "∞" : idNumber.format(materials)} & Riwayat ${history === -1 ? "∞" : `${idNumber.format(history)} Hari`}`,
      staff === -1
        ? "Staf Kasir Tanpa Batas"
        : `Maks. ${idNumber.format(staff)} Staf Kasir / Outlet`,
      "Stock Opname Mobile (godinov SO)",
      "Promo Engine, Bundling & Struk Kustom",
      "Ekspor Excel & Bebas Iklan (Ad-Free)",
    ];
  }

  return fallbackHighlights;
}

function mapPlanFeatures(
  apiFeatures: ApiPlanFeature[] | undefined,
  fallbackFeatures: PricingPlan["features"]
): PricingPlan["features"] {
  if (!apiFeatures || apiFeatures.length === 0) {
    return fallbackFeatures;
  }

  const byKey = new Map<string, ApiPlanFeature>();
  for (const pf of apiFeatures) {
    if (pf.feature?.is_active === false) continue;
    byKey.set(pf.feature_key, pf);
  }

  const mapped: PricingPlan["features"] = [];
  const usedKeys = new Set<string>();

  for (const key of DISPLAY_FEATURE_KEYS) {
    let pf = byKey.get(key);
    if (!pf && key === "custom_receipt") {
      pf = byKey.get("custom_branding");
    }
    if (!pf) continue;

    usedKeys.add(pf.feature_key);
    mapped.push(formatApiPlanFeature(pf));
  }

  const extraFeatures = apiFeatures
    .filter(
      (pf) =>
        pf.feature?.is_active !== false &&
        !usedKeys.has(pf.feature_key) &&
        !HIDDEN_LEGACY_FEATURE_KEYS.has(pf.feature_key)
    )
    .sort((a, b) => (a.feature?.sort_order ?? 999) - (b.feature?.sort_order ?? 999));

  for (const pf of extraFeatures) {
    mapped.push(formatApiPlanFeature(pf));
  }

  return mapped.length > 0 ? mapped : fallbackFeatures;
}

function deriveOutletLimit(
  apiFeatures: ApiPlanFeature[] | undefined,
  fallback: string
): string {
  const pf = apiFeatures?.find((f) => f.feature_key === "max_outlets");
  if (!pf) return fallback;
  if (pf.limit_value === -1) return "Cabang Tak Terbatas";
  if (pf.limit_value === 1) return "1 Cabang";
  if (pf.limit_value > 1) return `Hingga ${idNumber.format(pf.limit_value)} Cabang`;
  return fallback;
}

function deriveStaffLimit(
  apiFeatures: ApiPlanFeature[] | undefined,
  fallback: string
): string {
  const pf = apiFeatures?.find((f) => f.feature_key === "max_staff_per_outlet");
  if (!pf) return fallback;
  if (pf.limit_value === -1) return "Staf Tak Terbatas";
  if (pf.limit_value > 0) {
    return `Maks. ${idNumber.format(pf.limit_value)} Staf / Outlet`;
  }
  return fallback;
}

/**
 * Mengambil data landing page publik dari backend dengan ISR caching (revalidate 60s).
 * Fallback aman ke null jika backend offline/tidak terjangkau.
 */
export async function getLandingPageData(): Promise<
  ApiLandingPageResponse["data"] | null
> {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000);

    const res = await fetch(`${BACKEND_BASE_URL}/v1/public/landing-page`, {
      signal: controller.signal,
      next: {
        revalidate: 60,
        tags: ["landing-page"],
      },
      headers: {
        Accept: "application/json",
      },
    });

    clearTimeout(timeoutId);

    if (!res.ok) {
      console.warn(`[Landing API] Failed with status ${res.status}`);
      return null;
    }

    const json = (await res.json()) as ApiLandingPageResponse;
    return json?.data || null;
  } catch (error) {
    console.warn("[Landing API] Error fetching public landing page data:", error);
    return null;
  }
}

export interface MergedLandingContent {
  announcement: {
    isActive: boolean;
    text: string;
  };
  hero: {
    eyebrow: string;
    headline: string;
    subheadline: string;
    ctaPrimary: { text: string; href: string };
    ctaSecondary: { text: string; href: string };
    microProof: readonly string[];
  };
  pricing: {
    heading: string;
    subheading: string;
    yearlyDiscountNote: string;
    plans: PricingPlan[];
  };
  faq: {
    heading: string;
    subheading: string;
    items: FaqItem[];
  };
  contacts: {
    phone: string;
    whatsapp: string;
    whatsappUrl: string;
    email: string;
  };
  apkUrls: {
    pos: string;
    so: string;
  };
}

/**
 * Menggabungkan static siteContent dengan live API data secara seamless.
 */
export function getMergedLandingContent(
  apiData: ApiLandingPageResponse["data"] | null
): MergedLandingContent {
  const base = siteContent;
  const registerUrl = `${base.brand.appUrl}/register`;

  // 1. Announcement Bar
  const annSetting = apiData?.settings?.announcement;
  const activeAnnItem = apiData?.announcements?.find((a) => a.is_active);
  const annIsActive = Boolean(annSetting?.is_active ?? activeAnnItem?.is_active);
  const annText =
    annSetting?.text ||
    activeAnnItem?.text ||
    activeAnnItem?.message ||
    "";

  // 2. Hero Content
  const heroSetting = apiData?.settings?.hero_banner;
  const heroEyebrow = heroSetting?.tagline || base.hero.eyebrow;
  const heroHeadline = heroSetting?.title || base.hero.headline;
  const heroSubheadline = heroSetting?.subtitle || base.hero.subheadline;

  // 3. Contacts
  const contactsSetting = apiData?.settings?.contacts;
  const waNumber = contactsSetting?.whatsapp || base.brand.contacts.whatsapp;
  const cleanDigits = waNumber.replace(/[^0-9]/g, "");
  const waUrl = cleanDigits
    ? `https://wa.me/${cleanDigits}`
    : base.brand.contacts.whatsappUrl;
  const email = contactsSetting?.email || base.brand.contacts.email;

  // 4. Pricing Plans — 3 Tier Dinamis (FREE, PRO, ENTERPRISE)
  const fallbackByCode = new Map<string, PricingPlan>(
    base.pricing.plans.map((p) => [(p.code || p.id).toUpperCase(), p])
  );

  let plans: PricingPlan[] = base.pricing.plans.map((plan) =>
    plan.id === "enterprise" && plan.customPrice
      ? { ...plan, ctaHref: waUrl }
      : { ...plan }
  );

  if (apiData?.plans && apiData.plans.length > 0) {
    const activePlans = apiData.plans.filter((p) => p.is_active !== false);

    const findPlan = (
      id: string,
      code: string,
      cycle?: "MONTHLY" | "YEARLY" | "LIFETIME"
    ): ApiPlan | undefined => {
      const byId = activePlans.find((p) => p.id === id);
      if (byId) return byId;
      return activePlans.find(
        (p) =>
          p.code?.toUpperCase() === code &&
          (!cycle || p.billing_cycle?.toUpperCase() === cycle)
      );
    };

    const freeApi = findPlan("plan_free", "FREE");
    const proMonthlyApi = findPlan("plan_pro_monthly", "PRO", "MONTHLY");
    const proYearlyApi = findPlan("plan_pro_yearly", "PRO", "YEARLY");
    const entMonthlyApi = findPlan("plan_enterprise", "ENTERPRISE", "MONTHLY");
    const entYearlyApi = findPlan(
      "plan_enterprise_yearly",
      "ENTERPRISE",
      "YEARLY"
    );

    const freeFallback = fallbackByCode.get("FREE")!;
    const proFallback = fallbackByCode.get("PRO")!;
    const entFallback = fallbackByCode.get("ENTERPRISE")!;

    // Tier 1: FREE
    const freeTier: PricingPlan = freeApi
      ? (() => {
          const price = Math.round((freeApi.price_minor ?? 0) / 100);
          return {
            ...freeFallback,
            id: "free",
            code: "FREE",
            name: normalizePlanDisplayName(freeApi.name, freeFallback.name),
            description:
              freeApi.description?.trim() || freeFallback.description,
            monthlyPrice: price,
            yearlyPricePerMonth: price,
            yearlyTotalPrice: price * 12,
            yearlySavingsLabel: null,
            customPrice: false,
            outletLimit: deriveOutletLimit(
              freeApi.features,
              freeFallback.outletLimit
            ),
            deviceLimit: deriveStaffLimit(
              freeApi.features,
              freeFallback.deviceLimit
            ),
            highlights: buildPlanHighlights(
              "FREE",
              freeApi.features,
              freeFallback.highlights
            ),
            features: mapPlanFeatures(freeApi.features, freeFallback.features),
          };
        })()
      : { ...freeFallback };

    // Tier 2: PRO
    const proTier: PricingPlan =
      proMonthlyApi || proYearlyApi
        ? (() => {
            const monthly = proMonthlyApi
              ? Math.round(proMonthlyApi.price_minor / 100)
              : proYearlyApi
                ? Math.round(proYearlyApi.price_minor / 100 / 12)
                : proFallback.monthlyPrice;

            const hasYearly = Boolean(
              proYearlyApi && proYearlyApi.price_minor > 0
            );
            const yearlyTotal = hasYearly
              ? Math.round(proYearlyApi!.price_minor / 100)
              : monthly !== null
                ? monthly * 12
                : (proFallback.yearlyTotalPrice ?? null);
            const yearlyPerMonth = hasYearly
              ? Math.round(proYearlyApi!.price_minor / 100 / 12)
              : monthly;

            const featureSource = proMonthlyApi?.features?.length
              ? proMonthlyApi.features
              : proYearlyApi?.features;

            return {
              ...proFallback,
              id: "pro",
              code: "PRO",
              highlighted: true,
              name: normalizePlanDisplayName(
                proMonthlyApi?.name || proYearlyApi?.name,
                proFallback.name
              ),
              description:
                proMonthlyApi?.description?.trim() ||
                proYearlyApi?.description?.trim() ||
                proFallback.description,
              monthlyPrice: monthly,
              yearlyPricePerMonth: yearlyPerMonth,
              yearlyTotalPrice: yearlyTotal,
              yearlySavingsLabel: computeYearlySavingsLabel(
                monthly,
                yearlyTotal
              ),
              customPrice: false,
              outletLimit: deriveOutletLimit(
                featureSource,
                proFallback.outletLimit
              ),
              deviceLimit: deriveStaffLimit(
                featureSource,
                proFallback.deviceLimit
              ),
              highlights: buildPlanHighlights(
                "PRO",
                featureSource,
                proFallback.highlights
              ),
              features: mapPlanFeatures(featureSource, proFallback.features),
            };
          })()
        : { ...proFallback };

    // Tier 3: ENTERPRISE
    const entTier: PricingPlan =
      entMonthlyApi || entYearlyApi
        ? (() => {
            const hasMonthly = Boolean(
              entMonthlyApi && entMonthlyApi.price_minor > 0
            );
            const hasYearly = Boolean(
              entYearlyApi && entYearlyApi.price_minor > 0
            );
            const isCustom = !(hasMonthly || hasYearly);

            const monthly = isCustom
              ? null
              : hasMonthly
                ? Math.round(entMonthlyApi!.price_minor / 100)
                : Math.round(entYearlyApi!.price_minor / 100 / 12);
            const yearlyTotal = isCustom
              ? null
              : hasYearly
                ? Math.round(entYearlyApi!.price_minor / 100)
                : monthly !== null
                  ? monthly * 12
                  : null;
            const yearlyPerMonth = isCustom
              ? null
              : hasYearly
                ? Math.round(entYearlyApi!.price_minor / 100 / 12)
                : monthly;

            const featureSource = entMonthlyApi?.features?.length
              ? entMonthlyApi.features
              : entYearlyApi?.features;

            return {
              ...entFallback,
              id: "enterprise",
              code: "ENTERPRISE",
              name: normalizePlanDisplayName(
                entMonthlyApi?.name || entYearlyApi?.name,
                entFallback.name
              ),
              description:
                entMonthlyApi?.description?.trim() ||
                entYearlyApi?.description?.trim() ||
                entFallback.description,
              monthlyPrice: monthly,
              yearlyPricePerMonth: yearlyPerMonth,
              yearlyTotalPrice: yearlyTotal,
              yearlySavingsLabel: isCustom
                ? null
                : computeYearlySavingsLabel(monthly, yearlyTotal),
              customPrice: isCustom,
              ctaText: isCustom ? entFallback.ctaText : "Pilih Enterprise",
              ctaHref: isCustom ? waUrl : registerUrl,
              outletLimit: deriveOutletLimit(
                featureSource,
                entFallback.outletLimit
              ),
              deviceLimit: deriveStaffLimit(
                featureSource,
                entFallback.deviceLimit
              ),
              highlights: buildPlanHighlights(
                "ENTERPRISE",
                featureSource,
                entFallback.highlights
              ),
              features: mapPlanFeatures(featureSource, entFallback.features),
            };
          })()
        : { ...entFallback, ctaHref: waUrl };

    plans = [freeTier, proTier, entTier];
  }

  const dynamicYearlySavingsNote =
    plans.find((p) => p.highlighted && p.yearlySavingsLabel)
      ?.yearlySavingsLabel ||
    plans.find((p) => p.yearlySavingsLabel)?.yearlySavingsLabel ||
    "";

  // 5. FAQs
  let faqItems: FaqItem[] = [...base.faq.items];
  if (apiData?.faqs && apiData.faqs.length > 0) {
    const activeFaqs = apiData.faqs
      .filter((f) => f.is_active)
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
      .map((f) => ({
        id: f.id,
        question: f.question,
        answer: f.answer,
      }));

    if (activeFaqs.length > 0) {
      faqItems = activeFaqs;
    }
  }

  return {
    announcement: {
      isActive: annIsActive && Boolean(annText.trim()),
      text: annText,
    },
    hero: {
      eyebrow: heroEyebrow,
      headline: heroHeadline,
      subheadline: heroSubheadline,
      ctaPrimary: base.hero.ctaPrimary,
      ctaSecondary: base.hero.ctaSecondary,
      microProof: base.hero.microProof,
    },
    pricing: {
      heading: base.pricing.heading,
      subheading: base.pricing.subheading,
      yearlyDiscountNote: dynamicYearlySavingsNote,
      plans,
    },
    faq: {
      heading: base.faq.heading,
      subheading: base.faq.subheading,
      items: faqItems,
    },
    contacts: {
      phone: base.brand.contacts.phone,
      whatsapp: waNumber,
      whatsappUrl: waUrl,
      email,
    },
    apkUrls: {
      pos: apiData?.settings?.apk_pos_url || "",
      so: apiData?.settings?.apk_so_url || "",
    },
  };
}
