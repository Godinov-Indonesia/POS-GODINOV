import { getLandingPageData, getMergedLandingContent } from "@/lib/api/landing";
import { JsonLd } from "@/components/seo/JsonLd";
import { HeroSection } from "@/components/sections/HeroSection";
import { BusinessSelector } from "@/components/sections/BusinessSelector";
import { HighlightsSection } from "@/components/sections/HighlightsSection";
import { FeaturesAccordion } from "@/components/sections/FeaturesAccordion";
import { HardwareShowcase } from "@/components/sections/HardwareShowcase";
import { PricingSection } from "@/components/sections/PricingSection";
import { FaqSection } from "@/components/sections/FaqSection";

export const revalidate = 60;

export default async function HomePage() {
  const apiData = await getLandingPageData();
  const content = getMergedLandingContent(apiData);

  return (
    <>
      <JsonLd plans={content.pricing.plans} faqItems={content.faq.items} />
      <HeroSection />
      <BusinessSelector />
      <HighlightsSection />
      <FeaturesAccordion />
      <HardwareShowcase />
      <PricingSection
        plans={content.pricing.plans}
        heading={content.pricing.heading}
        subheading={content.pricing.subheading}
        yearlyDiscountNote={content.pricing.yearlyDiscountNote}
      />
      <FaqSection
        items={content.faq.items}
        heading={content.faq.heading}
        subheading={content.faq.subheading}
      />
    </>
  );
}
