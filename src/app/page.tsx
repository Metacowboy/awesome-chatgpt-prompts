import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { DiscoveryPrompts } from "@/components/prompts/discovery-prompts";
import { HeroCategories } from "@/components/prompts/hero-categories";
import { WebsiteStructuredData } from "@/components/seo/structured-data";
import { buildPageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("seo.home");
  return buildPageMetadata({
    title: t("title"),
    description: t("description"),
    path: "/",
    absoluteTitle: true,
    image: "route",
  });
}

export default async function HomePage() {
  return (
    <div className="flex flex-col">
      <WebsiteStructuredData />

      {/* Search */}
      <section className="py-6 md:py-8 border-b">
        <div className="container flex justify-center">
          <HeroCategories />
        </div>
      </section>

      {/* Prompts */}
      <DiscoveryPrompts isHomepage />
    </div>
  );
}
