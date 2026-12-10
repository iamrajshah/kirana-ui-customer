import React, { useEffect, useState } from "react";
import { IonContent, IonPage, IonSpinner } from "@ionic/react";
import { useParams } from "react-router-dom";
import { apiService } from "@services/api";
import { storageService } from "@services/storage";
import { useAuthStore } from "@store/auth.store";
import { useCartStore } from "@store/cart.store";
import {
  hasStorefrontChanged,
  normalizeShopSlug,
  shouldResetCustomerSession,
} from "./storefront";
import { useTranslation } from "react-i18next";
import TabsLayout from "@features/layout/TabsLayout";

const StorefrontEntryPage: React.FC = () => {
  const { slug = "" } = useParams<"slug">();
  const logout = useAuthStore((state) => state.logout);
  const clearCart = useCartStore((state) => state.clearCart);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const { t } = useTranslation();

  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      setReady(false);
      setFailed(false);
      try {
        const response = await apiService.resolveStorefront(
          normalizeShopSlug(slug),
        );
        if (!active) return;
        const previous = storageService.getStorefront();
        const storefrontChanged = hasStorefrontChanged(
          previous?.tenantId,
          response.data.tenantId,
        );
        if (
          shouldResetCustomerSession(
            useAuthStore.getState().isAuthenticated,
            previous?.tenantId,
            response.data.tenantId,
          )
        ) {
          logout();
        } else if (storefrontChanged) {
          await clearCart(true);
        }
        storageService.setStorefront(response.data);
        document.documentElement.style.setProperty(
          "--ion-color-primary",
          response.data.brandColor,
        );
        setReady(true);
      } catch {
        if (active) setFailed(true);
      }
    };
    void bootstrap();
    return () => {
      active = false;
    };
  }, [clearCart, logout, slug]);

  if (ready) return <TabsLayout />;

  return (
    <IonPage>
      <IonContent className="ion-padding">
        <div
          style={{
            minHeight: "100%",
            display: "grid",
            placeItems: "center",
            textAlign: "center",
          }}
        >
          {failed ? (
            <div>
              <h1>{t("storefront_unavailable")}</h1>
              <p>{t("storefront_unavailable_message")}</p>
            </div>
          ) : (
            <div>
              <IonSpinner />
              <p>{t("opening_shop")}</p>
            </div>
          )}
        </div>
      </IonContent>
    </IonPage>
  );
};

export default StorefrontEntryPage;
