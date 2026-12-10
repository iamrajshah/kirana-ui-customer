import React, { useState } from "react";
import { storefrontPath } from "@features/storefront/storefrontPath";
import {
  IonPage,
  IonContent,
  IonCard,
  IonCardContent,
  IonInput,
  IonButton,
  IonLoading,
  IonToast,
  IonIcon,
  IonSelect,
  IonSelectOption,
  IonToggle,
  IonItem,
  IonLabel,
} from "@ionic/react";
import {
  eye,
  eyeOff,
  language as languageIcon,
  contrast,
} from "ionicons/icons";
import { useTranslation } from "react-i18next";
import { useNavigate, useLocation } from "react-router-dom";
import { useAuthStore } from "@store/auth.store";
import { apiService } from "@services/api";
import { useTheme } from "../../contexts/ThemeContext";
import { toast } from "@services/toast";
import { storageService } from "@services/storage";

const LoginPage: React.FC = () => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { search } = useLocation();
  const fromOrders = new URLSearchParams(search).get("continue") === "orders";
  const { login } = useAuthStore();
  const { theme, toggleTheme } = useTheme();

  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const storefront = storageService.getStorefront();

  const languages = [
    { code: "en", name: "English" },
    { code: "hi", name: "हिंदी" },
    { code: "mr", name: "मराठी" },
    { code: "gu", name: "ગુજરાતી" },
  ];

  const handleLogin = async () => {
    if (phone.length !== 10) {
      setError(t("valid_mobile"));
      return;
    }

    if (!password || password.length < 6) {
      setError(t("password_min"));
      return;
    }

    setLoading(true);
    try {
      const response = await apiService.login(phone, password);

      if (response.success) {
        login(
          response.data.token,
          response.data.customer,
          response.data.tenant,
        );
        toast.success(t("login_success"));
        navigate(storefrontPath(fromOrders ? "/orders" : "/home"), { replace: true });

      } else {
        setError(response.message || t("login_failed"));
      }
    } catch (err: any) {
      setError(err.response?.data?.message || t("invalid_credentials"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <IonPage>
      <IonContent className="ion-padding">
        {fromOrders && <p role="status">{t("sign_in_to_view_orders")}</p>}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            minHeight: "100%",
          }}
        >
          <div style={{ marginBottom: "40px", textAlign: "center" }}>
            {storefront?.logoUrl && (
              <img
                src={storefront.logoUrl}
                alt=""
                style={{ width: 72, height: 72, objectFit: "contain" }}
              />
            )}
            <h1
              style={{
                fontSize: "32px",
                fontWeight: "bold",
                margin: "0 0 8px 0",
              }}
            >
              {storefront?.name || t("app_name")}
            </h1>
            <p
              style={{
                fontSize: "16px",
                color: "var(--ion-color-medium, #666)",
              }}
            >
              {t("welcome")}
            </p>
          </div>

          {/* Language and Theme Settings */}
          <IonCard
            style={{ width: "100%", maxWidth: "400px", marginBottom: "16px" }}
          >
            <IonItem lines="none">
              <IonIcon icon={languageIcon} slot="start" />
              <IonLabel>{t("language")}</IonLabel>
              <IonSelect
                value={i18n.language}
                placeholder={t("select_language")}
                onIonChange={(e) => i18n.changeLanguage(e.detail.value)}
                interface="action-sheet"
              >
                {languages.map((lang) => (
                  <IonSelectOption key={lang.code} value={lang.code}>
                    {lang.name}
                  </IonSelectOption>
                ))}
              </IonSelect>
            </IonItem>
            <IonItem lines="none">
              <IonIcon icon={contrast} slot="start" />
              <IonLabel>{t("theme")}</IonLabel>
              <IonToggle
                checked={theme === "dark"}
                onIonChange={toggleTheme}
                slot="end"
              />
            </IonItem>
          </IonCard>

          <IonCard style={{ width: "100%", maxWidth: "400px" }}>
            <IonCardContent>
              <IonInput
                type="tel"
                placeholder={t("enter_mobile")}
                value={phone}
                onIonInput={(e) => setPhone(e.detail.value || "")}
                maxlength={10}
                style={{ fontSize: "18px", marginBottom: "20px" }}
              />
              <div style={{ position: "relative", marginBottom: "20px" }}>
                <IonInput
                  type={showPassword ? "text" : "password"}
                  placeholder={t("enter_password")}
                  value={password}
                  onIonInput={(e) => setPassword(e.detail.value || "")}
                  style={{ fontSize: "18px" }}
                />
                <IonIcon
                  icon={showPassword ? eyeOff : eye}
                  onClick={() => setShowPassword(!showPassword)}
                  style={{
                    position: "absolute",
                    right: "12px",
                    top: "50%",
                    transform: "translateY(-50%)",
                    cursor: "pointer",
                    fontSize: "20px",
                    color: "var(--ion-color-medium, #666)",
                  }}
                />
              </div>
              <IonButton
                expand="block"
                onClick={handleLogin}
                disabled={loading || !storefront}
                style={{ fontSize: "16px", height: "48px" }}
              >
                {t("login")}
              </IonButton>
              {!storefront && (
                <p
                  style={{
                    color: "var(--ion-color-danger)",
                    textAlign: "center",
                  }}
                >
                  {t("open_shop_link")}
                </p>
              )}
              <IonButton
                expand="block"
                fill="clear"
                onClick={() =>
                  navigate(
                    storefrontPath("/register") +
                      (fromOrders ? "?continue=orders" : ""),
                  )
                }
                style={{ marginTop: "8px" }}
              >
                {t("create_account")}
              </IonButton>
            </IonCardContent>
          </IonCard>
        </div>

        <IonLoading isOpen={loading} message={t("loading")} />
        <IonToast
          isOpen={!!error}
          message={error}
          duration={3000}
          onDidDismiss={() => setError("")}
          color="danger"
        />
      </IonContent>
    </IonPage>
  );
};

export default LoginPage;
