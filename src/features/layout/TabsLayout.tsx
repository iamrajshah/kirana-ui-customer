import React, { Suspense, lazy } from "react";
import {
  Link,
  matchPath,
  Route,
  Navigate,
  useLocation,
  useParams,
} from "react-router-dom";
import {
  IonRouterOutlet,
  IonIcon,
  IonLabel,
  IonBadge,
  IonSpinner,
} from "@ionic/react";
import { cart, compassOutline, home, receipt } from "ionicons/icons";
import { useTranslation } from "react-i18next";
import { storefrontPath } from "@features/storefront/storefrontPath";
import { useCartStore } from "@store/cart.store";
import { useAuthStore } from "@store/auth.store";

const HomePage = lazy(() => import("@features/catalog/HomePage"));
const ProductDetailPage = lazy(
  () => import("@features/catalog/ProductDetailPage"),
);
const CartPage = lazy(() => import("@features/cart/CartPage"));
const CheckoutPage = lazy(() => import("@features/checkout/CheckoutPage"));
const OrdersPage = lazy(() => import("@features/orders/OrdersPage"));
const OrderDetailPage = lazy(() => import("@features/orders/OrderDetailPage"));
const ProfilePage = lazy(() => import("@features/profile/ProfilePage"));
const LoginPage = lazy(() => import("@features/auth/LoginPage"));
const RegisterPage = lazy(() => import("@features/auth/RegisterPage"));

const TabsLayout: React.FC = () => {
  const { t } = useTranslation();
  const itemCount = useCartStore((state) => state.getItemCount());
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const { slug = "" } = useParams<"slug">();
  const location = useLocation();
  const base = `/shop/${encodeURIComponent(slug)}`;
  const afterLogin =
    new URLSearchParams(location.search).get("continue") === "orders"
      ? `${base}/orders`
      : `${base}/home`;

  // Ionic keeps prior pages mounted. Only the active auth route can redirect.
  const redirectFrom = (path: string) =>
    matchPath(path, location.pathname) ? (
      <Navigate to={afterLogin} replace />
    ) : null;

  const navClassName = (path: string) =>
    `storefront-bottom-nav__item${
      location.pathname === path ? " storefront-bottom-nav__item--active" : ""
    }`;

  return (
    <>
      <Suspense
        fallback={
          <div
            role="status"
            style={{
              minHeight: "100%",
              display: "grid",
              placeItems: "center",
            }}
          >
            <IonSpinner aria-label={t("loading")} />
          </div>
        }
      >
        <IonRouterOutlet ionPage>
          <Route path="home" element={<HomePage />} />
          <Route path="product/:id" element={<ProductDetailPage />} />
          <Route path="cart" element={<CartPage />} />
          <Route path="checkout" element={<CheckoutPage />} />
          <Route
            path="login"
            element={
              isAuthenticated ? redirectFrom(`${base}/login`) : <LoginPage />
            }
          />
          <Route
            path="register"
            element={
              isAuthenticated ? (
                redirectFrom(`${base}/register`)
              ) : (
                <RegisterPage />
              )
            }
          />
          <Route
            path="orders"
            element={
              isAuthenticated ? (
                <OrdersPage />
              ) : (
                <Navigate to={`${base}/login?continue=orders`} replace />
              )
            }
          />
          <Route
            path="order/:id"
            element={
              isAuthenticated ? (
                <OrderDetailPage />
              ) : (
                <Navigate to={`${base}/home`} replace />
              )
            }
          />
          <Route
            path="profile"
            element={
              isAuthenticated ? (
                <ProfilePage />
              ) : (
                <Navigate to={`${base}/home`} replace />
              )
            }
          />
          <Route
            index
            element={<Navigate to={storefrontPath("/home")} replace />}
          />
        </IonRouterOutlet>
      </Suspense>

      <nav
        className="storefront-bottom-nav"
        aria-label={t("primary_navigation")}
      >
        <Link className={navClassName(`${base}/home`)} to={`${base}/home`}>
          <IonIcon icon={home} />
          <IonLabel>{t("home")}</IonLabel>
        </Link>

        <Link
          className="storefront-bottom-nav__item"
          to={`${base}/home#catalog`}
          onClick={() =>
            document
              .getElementById("catalog")
              ?.scrollIntoView({ behavior: "smooth" })
          }
        >
          <IonIcon icon={compassOutline} />
          <IonLabel>{t("browse")}</IonLabel>
        </Link>

        <Link className={navClassName(`${base}/orders`)} to={`${base}/orders`}>
          <IonIcon icon={receipt} />
          <IonLabel>{t("orders")}</IonLabel>
        </Link>

        <Link className={navClassName(`${base}/cart`)} to={`${base}/cart`}>
          <IonIcon icon={cart} />
          <IonLabel>{t("basket")}</IonLabel>
          {itemCount > 0 && (
            <IonBadge color="danger" className="storefront-bottom-nav__badge">
              {itemCount}
            </IonBadge>
          )}
        </Link>
      </nav>
    </>
  );
};

export default TabsLayout;
