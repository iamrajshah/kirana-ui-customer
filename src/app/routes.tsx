import React, { Suspense, lazy } from "react";
import { Route, Navigate } from "react-router-dom";
import { IonRouterOutlet, IonSpinner } from "@ionic/react";
import { useTranslation } from "react-i18next";

const StorefrontEntryPage = lazy(
  () => import("@features/storefront/StorefrontEntryPage"),
);
const StorefrontLandingPage = lazy(
  () => import("@features/storefront/StorefrontLandingPage"),
);

const AppRoutes: React.FC = () => {
  const { t } = useTranslation();
  const loading = (
    <div
      role="status"
      style={{ minHeight: "100%", display: "grid", placeItems: "center" }}
    >
      <div style={{ textAlign: "center" }}>
        <IonSpinner />
        <p>{t("loading")}</p>
      </div>
    </div>
  );

  return (
    <Suspense fallback={loading}>
      <IonRouterOutlet>
        <Route path="/shop/:slug/*" element={<StorefrontEntryPage />} />
        <Route path="/" element={<StorefrontLandingPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </IonRouterOutlet>
    </Suspense>
  );
};

export default AppRoutes;
