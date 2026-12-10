import "./CheckoutValidation.css";
import React, { useEffect, useRef, useState } from "react";
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardTitle,
  IonCheckbox,
  IonContent,
  IonHeader,
  IonInput,
  IonItem,
  IonLabel,
  IonList,
  IonNote,
  IonPage,
  IonSegment,
  IonSegmentButton,
  IonTextarea,
  IonTitle,
  IonToolbar,
} from "@ionic/react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { apiService } from "@services/api";
import { storageService } from "@services/storage";
import { toast } from "@services/toast";
import { useAuthStore } from "@store/auth.store";
import { useCartStore } from "@store/cart.store";
import { formatCurrency } from "@utils/currency";
import { createSingleFlight } from "@utils/singleFlight";
import { storefrontPath } from "@features/storefront/storefrontPath";

const responseFieldErrors = (error: unknown): Record<string, string> => {
  const errors = (error as { response?: { data?: { errors?: unknown } } })
    ?.response?.data?.errors;
  if (!errors || typeof errors !== "object") return {};
  return Object.fromEntries(
    Object.entries(errors).flatMap(([path, details]) => {
      const messages = Array.isArray(details)
        ? details.filter((value) => typeof value === "string")
        : [];
      return messages.length ? [[path, messages.join("\n")]] : [];
    }),
  );
};

const CheckoutPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const items = useCartStore((state) => state.items);
  const total = useCartStore((state) => state.getTotal());
  const clearCart = useCartStore((state) => state.clearCart);
  const { isAuthenticated, customer, login } = useAuthStore();
  const storefront = storageService.getStorefront();
  const [name, setName] = useState(customer?.name ?? "");
  const [phone, setPhone] = useState(customer?.phone ?? "");
  const [otp, setOtp] = useState("");
  const [otpRequested, setOtpRequested] = useState(false);
  const [fulfillment, setFulfillment] = useState<"PICKUP" | "DELIVERY">(
    "PICKUP",
  );
  const savedAddress = customer?.addresses?.[0];
  const [addressLine1, setAddressLine1] = useState(
    savedAddress?.address_line1 ?? "",
  );
  const [addressLine2, setAddressLine2] = useState(
    savedAddress?.address_line2 ?? "",
  );
  const [landmark, setLandmark] = useState(savedAddress?.landmark ?? "");
  const [city, setCity] = useState(savedAddress?.city ?? "");
  const [postalCode, setPostalCode] = useState(savedAddress?.postal_code ?? "");
  const [saveAddress, setSaveAddress] = useState(true);
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const otpSubmission = useRef(createSingleFlight());
  const orderSubmission = useRef(createSingleFlight());
  const leavingCheckout = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (items.length === 0 && !leavingCheckout.current) {
      navigate(storefrontPath("/cart"), { replace: true });
    }
  }, [navigate, items.length]);

  useEffect(() => {
    const address = customer?.addresses?.[0];
    if (!address) return;
    setAddressLine1(address.address_line1);
    setAddressLine2(address.address_line2 ?? "");
    setLandmark(address.landmark ?? "");
    setCity(address.city ?? "");
    setPostalCode(address.postal_code ?? "");
  }, [customer]);

  const identityErrors = () => ({
    ...(name.trim().length < 2 ? { name: t("checkout_name_min") } : {}),
    ...(name.trim().length > 100
      ? { name: t("checkout_field_max", { max: 100 }) }
      : {}),
    ...(!/^\d{10}$/.test(phone) ? { phone: t("valid_mobile") } : {}),
  });

  const orderErrors = () => {
    const fields: Array<[string, string, number]> = [
      ["customer_note", note, 500],
    ];
    const invalid: Record<string, string> = {};
    if (fulfillment === "DELIVERY") {
      fields.push(
        ["address.address_line1", addressLine1, 150],
        ["address.address_line2", addressLine2, 150],
        ["address.landmark", landmark, 120],
        ["address.city", city, 100],
      );
      if (addressLine1.trim().length < 3) {
        invalid["address.address_line1"] = t("delivery_address_required");
      }
      if (postalCode.trim() && !/^\d{6}$/.test(postalCode.trim())) {
        invalid["address.postal_code"] = t("checkout_postal_code_invalid");
      }
    }
    for (const [key, value, max] of fields) {
      if (value.trim().length > max)
        invalid[key] = t("checkout_field_max", { max });
    }
    return invalid;
  };

  const clearField = (path: string) => {
    setErrors((previous) => {
      if (!previous[path]) return previous;
      const next = { ...previous };
      delete next[path];
      return next;
    });
  };

  const requestOtp = () =>
    otpSubmission.current.run(async () => {
      const invalid = identityErrors();
      setErrors(invalid);
      if (Object.keys(invalid).length) {
        toast.error(t("checkout_identity_required"));
        return;
      }
      setLoading(true);
      try {
        const response = await apiService.requestOtp(phone);
        setOtpRequested(true);
        if (response.data?.debugOtp) setOtp(response.data.debugOtp);
        toast.success(t("otp_sent"));
      } catch (cause) {
        if (mounted.current) setErrors(responseFieldErrors(cause));
      } finally {
        setLoading(false);
      }
    });

  const verifyOtp = () =>
    otpSubmission.current.run(async () => {
      const invalid = {
        ...identityErrors(),
        ...(!/^\d{6}$/.test(otp)
          ? { otp: t("verification_code_required") }
          : {}),
      };
      setErrors(invalid);
      if (Object.keys(invalid).length) return;
      setLoading(true);
      try {
        const response = await apiService.verifyOtp({
          phone,
          otp,
          name: name.trim(),
        });
        login(
          response.data.token,
          response.data.customer,
          storefront
            ? { id: storefront.tenantId, name: storefront.name }
            : undefined,
        );
        toast.success(t("phone_verified"));
      } catch (cause) {
        if (mounted.current) setErrors(responseFieldErrors(cause));
      } finally {
        setLoading(false);
      }
    });

  const placeOrder = () =>
    orderSubmission.current.run(async () => {
      if (!isAuthenticated) {
        toast.error(t("verify_phone_before_order"));
        return;
      }
      const invalid = orderErrors();
      setErrors(invalid);
      if (Object.keys(invalid).length) return;
      setLoading(true);
      try {
        const response = await apiService.checkout({
          items: items.map((item) => ({
            variant_id: item.variant_id,
            quantity: item.quantity,
          })),
          fulfillment_type: fulfillment,
          customer_note: note.trim() || undefined,
          address:
            fulfillment === "DELIVERY"
              ? {
                  label: t("home_address"),
                  address_line1: addressLine1.trim(),
                  address_line2: addressLine2.trim() || undefined,
                  landmark: landmark.trim() || undefined,
                  city: city.trim() || undefined,
                  postal_code: postalCode.trim() || undefined,
                  save: saveAddress,
                }
              : undefined,
        });
        leavingCheckout.current = true;
        await clearCart(true);
        toast.success(response.message || t("order_placed_successfully"));
        navigate(storefrontPath(`/order/${response.data.id}`), { replace: true });
      } catch (cause) {
        if (mounted.current) setErrors(responseFieldErrors(cause));
      } finally {
        if (mounted.current && !leavingCheckout.current) setLoading(false);
      }
    });

  if (items.length === 0) return null;

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonBackButton defaultHref={storefrontPath("/cart")} />
          </IonButtons>
          <IonTitle>{t("checkout")}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding storefront-checkout-content">
        <IonCard>
          <IonCardHeader>
            <IonCardTitle>{t("contact_and_verification")}</IonCardTitle>
          </IonCardHeader>
          <IonCardContent>
            <IonList>
              <IonItem>
                <div className="checkout-field">
                  <IonInput
                    label={t("name")}
                    labelPlacement="stacked"
                    value={name}
                    disabled={isAuthenticated}
                    onIonInput={(e) => {
                      setName(String(e.detail.value ?? ""));
                      clearField("name");
                    }}
                    className={errors["name"] ? "ion-invalid ion-touched" : undefined}
                    errorText={errors["name"]}
                  />
                </div>
              </IonItem>
              <IonItem>
                <div className="checkout-field">
                  <IonInput
                    label={t("phone")}
                    labelPlacement="stacked"
                    inputMode="tel"
                    maxlength={10}
                    value={phone}
                    disabled={isAuthenticated}
                    onIonInput={(e) => {
                      setPhone(String(e.detail.value ?? ""));
                      clearField("phone");
                    }}
                    className={errors["phone"] ? "ion-invalid ion-touched" : undefined}
                    errorText={errors["phone"]}
                  />
                </div>
              </IonItem>
              {!isAuthenticated && otpRequested && (
                <IonItem>
                  <div className="checkout-field">
                    <IonInput
                      label={t("verification_code")}
                      labelPlacement="stacked"
                      inputMode="numeric"
                      autocomplete="one-time-code"
                      maxlength={6}
                      value={otp}
                      onIonInput={(e) => {
                        setOtp(String(e.detail.value ?? ""));
                        clearField("otp");
                      }}
                      className={errors["otp"] ? "ion-invalid ion-touched" : undefined}
                      errorText={errors["otp"]}
                    />
                  </div>
                </IonItem>
              )}
            </IonList>
            {!isAuthenticated && (
              <IonButton
                type="button"
                expand="block"
                fill={otpRequested ? "solid" : "outline"}
                disabled={loading}
                onClick={otpRequested ? verifyOtp : requestOtp}
              >
                {otpRequested ? t("verify_phone") : t("send_verification_code")}
              </IonButton>
            )}
            {isAuthenticated && (
              <IonNote color="success">{t("phone_verified")}</IonNote>
            )}
          </IonCardContent>
        </IonCard>

        <IonCard>
          <IonCardHeader>
            <IonCardTitle>{t("how_receive_order")}</IonCardTitle>
          </IonCardHeader>
          <IonCardContent>
            <IonSegment
              value={fulfillment}
              onIonChange={(e) =>
                setFulfillment(e.detail.value as "PICKUP" | "DELIVERY")
              }
            >
              <IonSegmentButton value="PICKUP">
                <IonLabel>{t("pickup")}</IonLabel>
              </IonSegmentButton>
              <IonSegmentButton value="DELIVERY">
                <IonLabel>{t("home_delivery")}</IonLabel>
              </IonSegmentButton>
            </IonSegment>
            {fulfillment === "DELIVERY" && (
              <IonList>
                <IonItem>
                  <div className="checkout-field">
                    <IonTextarea
                      label={t("address")}
                      labelPlacement="stacked"
                      autoGrow
                      value={addressLine1}
                      onIonInput={(e) => {
                        setAddressLine1(String(e.detail.value ?? ""));
                        clearField("address.address_line1");
                      }}
                      className={errors["address.address_line1"] ? "ion-invalid ion-touched" : undefined}
                      errorText={errors["address.address_line1"]}
                    />
                  </div>
                </IonItem>
                <IonItem>
                  <div className="checkout-field">
                    <IonInput
                      label={t("address_line_2")}
                      labelPlacement="stacked"
                      value={addressLine2}
                      onIonInput={(e) => {
                        setAddressLine2(String(e.detail.value ?? ""));
                        clearField("address.address_line2");
                      }}
                      className={errors["address.address_line2"] ? "ion-invalid ion-touched" : undefined}
                      errorText={errors["address.address_line2"]}
                    />
                  </div>
                </IonItem>
                <IonItem>
                  <div className="checkout-field">
                    <IonInput
                      label={t("landmark")}
                      labelPlacement="stacked"
                      value={landmark}
                      onIonInput={(e) => {
                        setLandmark(String(e.detail.value ?? ""));
                        clearField("address.landmark");
                      }}
                      className={errors["address.landmark"] ? "ion-invalid ion-touched" : undefined}
                      errorText={errors["address.landmark"]}
                    />
                  </div>
                </IonItem>
                <IonItem>
                  <div className="checkout-field">
                    <IonInput
                      label={t("city")}
                      labelPlacement="stacked"
                      value={city}
                      onIonInput={(e) => {
                        setCity(String(e.detail.value ?? ""));
                        clearField("address.city");
                      }}
                      className={errors["address.city"] ? "ion-invalid ion-touched" : undefined}
                      errorText={errors["address.city"]}
                    />
                  </div>
                </IonItem>
                <IonItem>
                  <div className="checkout-field">
                    <IonInput
                      label={t("postal_code")}
                      labelPlacement="stacked"
                      inputMode="numeric"
                      maxlength={6}
                      value={postalCode}
                      onIonInput={(e) => {
                        setPostalCode(String(e.detail.value ?? ""));
                        clearField("address.postal_code");
                      }}
                      className={errors["address.postal_code"] ? "ion-invalid ion-touched" : undefined}
                      errorText={errors["address.postal_code"]}
                    />
                  </div>
                </IonItem>
                <IonItem>
                  <IonCheckbox
                    checked={saveAddress}
                    onIonChange={(e) => setSaveAddress(e.detail.checked)}
                  >
                    {t("save_address")}
                  </IonCheckbox>
                </IonItem>
              </IonList>
            )}
            <IonItem>
              <div className="checkout-field">
                <IonTextarea
                  label={t("order_note_optional")}
                  labelPlacement="stacked"
                  autoGrow
                  value={note}
                  onIonInput={(e) => {
                    setNote(String(e.detail.value ?? ""));
                    clearField("customer_note");
                  }}
                  className={errors["customer_note"] ? "ion-invalid ion-touched" : undefined}
                  errorText={errors["customer_note"]}
                />
              </div>
            </IonItem>
          </IonCardContent>
        </IonCard>

        <IonCard>
          <IonCardHeader>
            <IonCardTitle>{t("order_summary")}</IonCardTitle>
          </IonCardHeader>
          <IonCardContent>
            {items.map((item) => (
              <p key={item.variant_id}>
                {item.quantity} × {item.product_name}
                <strong style={{ float: "right" }}>
                  {formatCurrency(item.price * item.quantity)}
                </strong>
              </p>
            ))}
            <hr />
            <p>
              <strong>{t("total")}</strong>
              <strong style={{ float: "right" }}>
                {formatCurrency(total)}
              </strong>
            </p>
            <IonNote>{t("shop_confirms_order_note")}</IonNote>
          </IonCardContent>
        </IonCard>
        <IonButton
          expand="block"
          size="large"
          aria-busy={loading}
          onClick={placeOrder}
        >
          {loading
            ? t("please_wait")
            : `${t("send_order_request")} · ${formatCurrency(total)}`}
        </IonButton>
      </IonContent>
    </IonPage>
  );
};

export default CheckoutPage;
