import React, { useState, useEffect, useRef } from "react";
import {
  IonPage,
  IonContent,
  IonSearchbar,
  IonSpinner,
  IonRefresher,
  IonRefresherContent,
  RefresherEventDetail,
} from "@ionic/react";
import { useTranslation } from "react-i18next";
import { useNavigate, useLocation } from "react-router-dom";
import { apiService } from "@services/api";
import ProductCard from "@components/ProductCard";
import EmptyState from "@components/EmptyState";
import AppHeader from "@components/AppHeader";
import ImageWithFallback from "@components/ImageWithFallback";
import { toast } from "@services/toast";
import { storageService } from "@services/storage";
import { storefrontPath } from "@features/storefront/storefrontPath";
import {
  getOfferImageFallback,
  getOfferImageSource,
} from "@features/catalog/offerMedia";
import CategoryNavigator from "./CategoryNavigator";
import type { StorefrontCategory } from "./categoryNavigation";
import { formatCurrency } from "@utils/currency";

const OfferImage: React.FC<{ source?: string; alt: string }> = ({
  source,
  alt,
}) => {
  const [resolvedSource, setResolvedSource] = useState(
    getOfferImageSource(source),
  );

  useEffect(() => {
    setResolvedSource(getOfferImageSource(source));
  }, [source]);

  return (
    <img
      className="storefront-offer-card__image"
      src={resolvedSource}
      alt={alt}
      onError={() => setResolvedSource(getOfferImageFallback(resolvedSource))}
    />
  );
};

const HomePage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [categories, setCategories] = useState<StorefrontCategory[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [offers, setOffers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [offersOnly, setOffersOnly] = useState(false);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const pageRequest = useRef<number | null>(null);
  const searchSequenceRef = useRef(0);
  const storefront = storageService.getStorefront();

  useEffect(() => {
    void loadCategories();
    void loadOffers();
  }, []);

  const loadOffers = async () => {
    try {
      const response = await apiService.getOffers();
      if (response.success) setOffers(response.data ?? []);
    } catch (error) {
      console.error("Failed to load offers:", error);
    }
  };

  useEffect(() => {
    const sequence = ++searchSequenceRef.current;
    pageRequest.current = null;
    setLoading(true);
    setLoadingMore(false);
    setNextOffset(null);
    setProducts([]);
    const timer = window.setTimeout(
      () => {
        if (sequence === searchSequenceRef.current)
          void loadProducts(sequence, 0);
      },
      searchQuery.trim() ? 350 : 0,
    );
    return () => {
      window.clearTimeout(timer);
      searchSequenceRef.current += 1;
    };
  }, [selectedCategory, searchQuery]);

  const loadCategories = async () => {
    try {
      const response = await apiService.getCategories();
      if (response.success) {
        setCategories(response.data);
      }
    } catch (error) {
      console.error("Failed to load categories:", error);
      toast.error(t("load_categories_failed"));
    }
  };

  const loadProducts = async (sequence: number, offset: number) => {
    if (pageRequest.current === sequence) return;
    pageRequest.current = sequence;
    if (offset > 0) setLoadingMore(true);
    try {
      const response = await apiService.getProducts({
        category_id: selectedCategory === "all" ? undefined : selectedCategory,
        search: searchQuery.trim() || undefined,
        skip: offset,
        take: 50,
      });
      if (sequence !== searchSequenceRef.current) return;
      if (!response.success || !Array.isArray(response.data?.products)) {
        throw new Error("Invalid catalogue response");
      }
      const page: typeof products = response.data.products;
      setProducts((previous) => {
        const byId = new Map(
          (offset ? previous : []).map((item) => [item.id, item]),
        );
        for (const item of page) byId.set(item.id, item);
        return Array.from(byId.values());
      });
      const consumed = offset + page.length;
      setNextOffset(
        page.length > 0 && consumed < response.data.pagination?.total
          ? consumed
          : null,
      );
    } catch (error) {
      if (sequence === searchSequenceRef.current) {
        console.error("Failed to load products:", error);
        toast.error(t("load_products_failed"));
      }
    } finally {
      if (sequence === searchSequenceRef.current) {
        pageRequest.current = null;
        setLoading(false);
        setLoadingMore(false);
      }
    }
  };

  const handleRefresh = async (event: CustomEvent<RefresherEventDetail>) => {
    const sequence = ++searchSequenceRef.current;
    setNextOffset(null);
    setLoading(true);
    try {
      await Promise.all([
        loadCategories(),
        loadOffers(),
        loadProducts(sequence, 0),
      ]);
    } finally {
      event.detail.complete();
    }
  };

  useEffect(() => {
    if (location.hash !== "#catalog" || loading) return;
    const frame = window.requestAnimationFrame(() => {
      document
        .getElementById("catalog")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [loading, location.hash]);

  const handleProductClick = (productId: string) => {
    navigate(storefrontPath(`/product/${productId}`));
  };

  const discountedProducts = products.filter((product) =>
    product.variants?.some(
      (variant: { mrp_price?: number; selling_price?: number }) =>
        Number(variant.mrp_price) > Number(variant.selling_price),
    ),
  );
  const visibleProducts = offersOnly ? discountedProducts : products;
  const featuredProduct = discountedProducts[0] ?? products[0];
  const featuredVariant = featuredProduct?.variants?.[0];

  return (
    <IonPage>
      <AppHeader />
      <IonContent className="bazaar-page">
        <IonRefresher slot="fixed" onIonRefresh={handleRefresh}>
          <IonRefresherContent />
        </IonRefresher>

        <div className="storefront-content">
          <section
            className="bazaar-search-shell"
            aria-label={t("search_products")}
          >
            <IonSearchbar
              className="bazaar-search"
              value={searchQuery}
              onIonInput={(event) => setSearchQuery(event.detail.value || "")}
              placeholder={t("search_products")}
            />
          </section>

          <CategoryNavigator
            categories={categories}
            selectedCategory={selectedCategory}
            onSelect={setSelectedCategory}
          />

          <section className="bazaar-hero-layout">
            <div
              className="storefront-hero"
              style={
                {
                  "--storefront-brand": storefront?.brandColor || "#087F5B",
                } as React.CSSProperties
              }
            >
              <div className="storefront-hero__glow" aria-hidden="true" />
              <span className="storefront-hero__eyebrow">
                {t("your_neighbourhood_bazaar")}
              </span>
              <p>{t("shop_online_from")}</p>
              <h1>{storefront?.name || t("app_name")}</h1>
              <span className="storefront-hero__message">
                {t("storefront_hero_message")}
              </span>
              <button
                type="button"
                onClick={() => setOffersOnly((value) => !value)}
                className="storefront-hero__action"
              >
                {offersOnly
                  ? t("show_all_products")
                  : t("view_offers", { count: discountedProducts.length })}
              </button>
            </div>

            {featuredProduct && featuredVariant && (
              <button
                type="button"
                className="bazaar-featured-deal"
                onClick={() => handleProductClick(String(featuredProduct.id))}
              >
                <span className="bazaar-featured-deal__copy">
                  <small>{t("featured_deal")}</small>
                  <strong>{featuredProduct.name}</strong>
                  <span>
                    {formatCurrency(featuredVariant.selling_price)}
                    {Number(featuredVariant.mrp_price) >
                      Number(featuredVariant.selling_price) && (
                      <del>{formatCurrency(featuredVariant.mrp_price)}</del>
                    )}
                  </span>
                  <b>{t("shop_now")} →</b>
                </span>
                <ImageWithFallback
                  src={featuredProduct.image_url || featuredVariant.image_url}
                  alt={featuredProduct.name}
                />
              </button>
            )}
          </section>

          <section
            className="storefront-benefits"
            aria-label={t("shopping_benefits")}
          >
            <span>
              <b>✓</b>
              {t("benefit_shop_prices")}
            </span>
            <span>
              <b>◷</b>
              {t("benefit_quick_order")}
            </span>
            <span>
              <b>⌂</b>
              {t("benefit_pickup_delivery")}
            </span>
          </section>

          {offers.length > 0 && (
            <section
              aria-label={t("published_offers")}
              className="storefront-offers"
            >
              <h2 className="storefront-offers__heading">
                {t("published_offers")}
              </h2>
              <div className="storefront-offer-grid">
                {offers.map((offer) => {
                  const image =
                    offer.image_url ||
                    offer.product?.image_url ||
                    offer.product?.product_variants?.[0]?.image_url;
                  const offerVariant = offer.product?.product_variants?.[0];
                  const sellingPrice = Number(offerVariant?.selling_price ?? 0);
                  const mrpPrice = Number(offerVariant?.mrp_price ?? 0);
                  const saving = Math.max(0, mrpPrice - sellingPrice);
                  return (
                    <button
                      type="button"
                      key={offer.id}
                      className="storefront-offer-card"
                      onClick={() =>
                        offer.product_id &&
                        handleProductClick(String(offer.product_id))
                      }
                    >
                      <OfferImage source={image} alt={offer.title} />
                      <span className="storefront-offer-card__copy">
                        {offer.badge_text && (
                          <small className="storefront-offer-card__badge">
                            {offer.badge_text}
                          </small>
                        )}
                        <strong className="storefront-offer-card__title">
                          {offer.title}
                        </strong>
                        {offer.description && (
                          <span className="storefront-offer-card__description">
                            {offer.description}
                          </span>
                        )}
                        {saving > 0 && (
                          <span className="storefront-offer-card__saving">
                            {t("offer_save", { amount: saving.toFixed(0) })}
                          </span>
                        )}
                        <span className="storefront-offer-card__action">
                          {t("shop_offer_now")} →
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {loading && (
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                padding: "40px",
              }}
            >
              <IonSpinner />
            </div>
          )}
          {!loading && visibleProducts.length === 0 && (
            <EmptyState
              icon="📦"
              message={
                searchQuery ? t("no_results") : t("no_products_available")
              }
            />
          )}
          {!loading && visibleProducts.length > 0 && (
            <section
              className="storefront-products"
              aria-label={t("shop_products")}
            >
              <div className="storefront-section-heading" id="catalog">
                <div>
                  <small>{t("fresh_picks")}</small>
                  <h2>{t("shop_products")}</h2>
                </div>
                <span>
                  {t("product_count", { count: visibleProducts.length })}
                </span>
              </div>
              <div className="storefront-product-grid">
                {visibleProducts.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    onProductClick={handleProductClick}
                  />
                ))}
              </div>
            </section>
          )}
          {!loading && nextOffset !== null && (
            <button
              type="button"
              className="storefront-hero__action"
              disabled={loadingMore}
              onClick={() =>
                void loadProducts(searchSequenceRef.current, nextOffset)
              }
            >
              {t("load_more_products")}
            </button>
          )}
        </div>
      </IonContent>
    </IonPage>
  );
};

export default HomePage;
