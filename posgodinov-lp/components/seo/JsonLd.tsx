import type { FaqItem, PricingPlan } from "@/lib/content/types";

interface JsonLdProps {
  plans: readonly PricingPlan[];
  faqItems: readonly FaqItem[];
}

export function JsonLd({ plans, faqItems }: JsonLdProps) {
  const offers = plans.map((plan) => {
    const isCustom = Boolean(plan.customPrice || plan.monthlyPrice === null);
    const price = isCustom ? "0" : String(plan.monthlyPrice);
    const offerName =
      !isCustom && plan.monthlyPrice === 0
        ? `${plan.name} (Gratis)`
        : plan.name;
    const description = isCustom
      ? `Custom pricing — ${plan.description}`
      : plan.description;

    return {
      "@type": "Offer",
      name: offerName,
      price,
      priceCurrency: "IDR",
      description,
      url: plan.ctaHref,
      availability: "https://schema.org/InStock",
    };
  });

  const graph = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": "https://godinov.id/#organization",
        name: "Godinov Indonesia",
        url: "https://godinov.id",
        logo: "https://pos.godinov.id/brand/godinov-mark-cobalt.svg",
        email: "hello@godinov.id",
        telephone: "+62-896-7393-5314",
        address: {
          "@type": "PostalAddress",
          streetAddress: "Jl. KH Mursan, Kelurahan Belendung, Kecamatan Benda",
          addressLocality: "Tangerang",
          addressRegion: "Banten",
          postalCode: "15123",
          addressCountry: "ID",
        },
        sameAs: [
          "https://godinov.id",
          "https://www.instagram.com/godinov.id/",
          "https://id.linkedin.com/company/godinov-indonesia",
          "https://github.com/Godinov-Indonesia",
        ],
      },
      {
        "@type": "WebSite",
        "@id": "https://pos.godinov.id/#website",
        url: "https://pos.godinov.id",
        name: "Godinov POS",
        inLanguage: "id-ID",
        publisher: {
          "@id": "https://godinov.id/#organization",
        },
      },
      {
        "@type": "SoftwareApplication",
        "@id": "https://pos.godinov.id/#software",
        name: "Godinov POS",
        url: "https://pos.godinov.id",
        description:
          "Aplikasi kasir (POS) Android offline-first, dual-stock otomatis, stock opname mobile, dan QR menu meja untuk kafe, resto, & retail Indonesia.",
        applicationCategory: "BusinessApplication",
        operatingSystem: "Android, Web",
        inLanguage: "id-ID",
        image: "https://pos.godinov.id/og-godinov-pos.png",
        publisher: {
          "@id": "https://godinov.id/#organization",
        },
        offers,
      },
      {
        "@type": "FAQPage",
        "@id": "https://pos.godinov.id/#faq",
        url: "https://pos.godinov.id/#faq",
        inLanguage: "id-ID",
        mainEntity: faqItems.map((item) => ({
          "@type": "Question",
          name: item.question,
          acceptedAnswer: {
            "@type": "Answer",
            text: item.answer,
          },
        })),
      },
    ],
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(graph).replace(/</g, "\\u003c"),
      }}
    />
  );
}
