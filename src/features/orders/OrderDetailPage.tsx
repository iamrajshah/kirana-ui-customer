import { BasketReview } from '../basket/BasketReview';
import React, { useCallback, useEffect, useRef, useState } from "react";
import { storefrontPath } from "@features/storefront/storefrontPath";
import {
  IonPage,
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonBackButton,
  IonButtons,
  IonButton,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardTitle,
  IonList,
  IonItem,
  IonLabel,
  IonBadge,
  IonSpinner,
  IonThumbnail,
} from "@ionic/react";
import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { apiService } from "@services/api";
import { formatCurrency } from "@utils/currency";
import { toast } from "@services/toast";
import ImageWithFallback from "@components/ImageWithFallback";
import { startForegroundPolling } from "@utils/foregroundPolling";
import {
  activeOrderJourney,
  getOrderJourneyIndex,
  getOrderStatusColor,
  getOrderStatusTranslationKey,
} from "./orderStatus";

const OrderDetailPage: React.FC = () => {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const [order, setOrder] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const activePage = useRef(true);

  const loadOrder = useCallback(
    async ({ showLoader = false, notifyError = false } = {}) => {
      if (showLoader) setLoading(true);
      try {
        const response = await apiService.getOrderById(id);
        if (response.success) {
          setOrder(response.data);
        }
      } catch (error) {
        console.error("Failed to load order:", error);
        if (notifyError) toast.error(t("failed_to_load"));
      } finally {
        if (showLoader) setLoading(false);
      }
    },
    [id, t],
  );

  const refreshOrderStatus = useCallback(async () => {
    try {
      const response = await apiService.getOrderStatus(id);
      if (response.success && response.data) {
        setOrder((current: any) =>
          current
            ? {
                ...current,
                status: response.data.status,
                invoice_id: response.data.invoice_id,
                invoice_number: response.data.invoice_number,
                invoice_status: response.data.invoice_status,
                paid_amount: response.data.paid_amount,
                total_amount: response.data.total_amount,
                updated_at: response.data.updated_at,
              }
            : current,
        );
      }
    } catch (error) {
      console.debug("Order status refresh skipped:", error);
    }
  }, [id]);

  useEffect(() => {
    activePage.current = true;
    void loadOrder({ showLoader: true, notifyError: true });
    return () => {
      activePage.current = false;
    };
  }, [loadOrder]);

  useEffect(
    () =>
      startForegroundPolling({
        poll: refreshOrderStatus,
        intervalMs: 5_000,
        isHidden: () => document.hidden || !activePage.current,
      }),
    [refreshOrderStatus],
  );

  const handleCancelOrder = async () => {
    try {
      await apiService.cancelOrder(id);
      toast.success(t("order_cancelled_success"));
      await loadOrder();
    } catch (error) {
      console.error("Failed to cancel order:", error);
      toast.error(t("order_cancel_failed"));
    }
  };

  if (loading) {
    return (
      <IonPage>
        <IonHeader>
          <IonToolbar>
            <IonButtons slot="start">
              <IonBackButton defaultHref={storefrontPath("/orders")} />
            </IonButtons>
            <IonTitle>{t("order_details")}</IonTitle>
          </IonToolbar>
        </IonHeader>
        <IonContent>
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              padding: "40px",
            }}
          >
            <IonSpinner />
          </div>
        </IonContent>
      </IonPage>
    );
  }

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonBackButton defaultHref={storefrontPath("/orders")} />
          </IonButtons>
          <IonTitle>{t("order_details")}</IonTitle>
        </IonToolbar>
      </IonHeader>

      <IonContent className="ion-padding">
        {order && (
          <>
            {/* Order Header */}
            <IonCard>
              <IonCardHeader>
                <IonCardTitle>
                  {t("order_id")}: #{order.invoice_number || order.id}
                </IonCardTitle>
              </IonCardHeader>
              <IonCardContent>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <div>
                    <p
                      style={{
                        fontSize: "14px",
                        color: "var(--ion-color-medium)",
                        margin: "0 0 8px 0",
                      }}
                    >
                      {new Date(order.created_at).toLocaleDateString()}{" "}
                      {new Date(order.created_at).toLocaleTimeString()}
                    </p>
                    <IonBadge color={getOrderStatusColor(order.status)}>
                      {t(getOrderStatusTranslationKey(order.status))}
                    </IonBadge>
                  </div>
                </div>
              </IonCardContent>
            </IonCard>

            {order.status !== "CANCELLED" && (
              <section className="customer-order-journey" aria-label={t("order_progress")}>
                <div className="customer-order-journey__heading">
                  <small>{t("live_order_updates")}</small>
                  <strong>{t("order_progress")}</strong>
                </div>
                <ol>
                  {activeOrderJourney.map((status, index) => {
                    const currentIndex = getOrderJourneyIndex(order.status);
                    const reached = index <= currentIndex;
                    const current = index === currentIndex;
                    return (
                      <li
                        key={status}
                        className={reached ? "is-reached" : ""}
                        aria-current={current ? "step" : undefined}
                      >
                        <span>{reached ? "✓" : index + 1}</span>
                        <small>{t(getOrderStatusTranslationKey(status))}</small>
                      </li>
                    );
                  })}
                </ol>
              </section>
            )}

            {order.items?.length > 0 && <div className="ion-padding-horizontal">
              <BasketReview key={id} entries={order.items.map((item: { product_id: string; variant_id: string; product_name: string; quantity: number | string }) => ({ ...item, quantity: Number(item.quantity) }))} label={t("basket_buy_again")} openCart />
            </div>}
            {/* Order Items */}
            <IonCard>
              <IonCardHeader>
                <IonCardTitle>{t("order_summary")}</IonCardTitle>
              </IonCardHeader>
              <IonCardContent>
                <IonList>
                  {order.items?.map((item: any) => (
                    <IonItem key={item.id} lines="full">
                      <IonThumbnail
                        slot="start"
                        style={{ width: "60px", height: "60px" }}
                      >
                        <ImageWithFallback
                          src={item.variant_image_url || item.product_image_url}
                          alt={item.product_name}
                          style={{
                            width: "100%",
                            height: "100%",
                            objectFit: "cover",
                            borderRadius: "4px",
                          }}
                        />
                      </IonThumbnail>
                      <IonLabel>
                        <h2 style={{ fontWeight: "bold", marginBottom: "4px" }}>
                          {item.product_name?.replace(/_/g, " ")}
                        </h2>
                        <p
                          style={{
                            fontSize: "13px",
                            color: "var(--ion-color-medium)",
                            marginBottom: "2px",
                          }}
                        >
                          {item.brand && `${item.brand} • `}
                          {item.size} {item.packaging && `• ${item.packaging}`}
                        </p>
                        <p
                          style={{
                            fontSize: "13px",
                            color: "var(--ion-color-medium)",
                          }}
                        >
                          {t("sku")}: {item.sku}
                        </p>
                        <p style={{ fontSize: "14px", marginTop: "4px" }}>
                          {item.quantity} × {formatCurrency(item.unit_price)}
                        </p>
                      </IonLabel>
                      <IonLabel slot="end" style={{ textAlign: "right" }}>
                        <h2 style={{ fontWeight: "bold", fontSize: "16px" }}>
                          {formatCurrency(item.total_price)}
                        </h2>
                      </IonLabel>
                    </IonItem>
                  ))}
                </IonList>

                {/* Totals */}
                <div
                  style={{
                    borderTop: "2px solid var(--ion-color-light)",
                    paddingTop: "16px",
                    marginTop: "16px",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      marginBottom: "8px",
                      fontSize: "14px",
                    }}
                  >
                    <span style={{ color: "var(--ion-color-medium)" }}>
                      {t("subtotal")}:
                    </span>
                    <span>{formatCurrency(order.total_amount)}</span>
                  </div>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      fontSize: "20px",
                      fontWeight: "bold",
                      color: "var(--ion-color-primary)",
                    }}
                  >
                    <span>{t("total")}:</span>
                    <span>{formatCurrency(order.total_amount)}</span>
                  </div>
                </div>
              </IonCardContent>
            </IonCard>

            {/* Payment status exists only after the shop accepts and creates a bill. */}
            {order.invoice_id && (
              <IonCard>
                <IonCardContent>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <div>
                      <p
                        style={{
                          fontSize: "14px",
                          color: "var(--ion-color-medium)",
                          margin: "0 0 4px 0",
                        }}
                      >
                        {t("payment_status")}
                      </p>
                      <IonBadge
                        color={
                          order.invoice_status === "PAID"
                            ? "success"
                            : order.invoice_status === "CANCELLED"
                              ? "danger"
                              : "warning"
                        }
                      >
                        {order.invoice_status}
                      </IonBadge>
                    </div>
                    {order.status !== "CANCELLED" && (
                      <div style={{ textAlign: "right" }}>
                        <p
                          style={{
                            fontSize: "12px",
                            color: "var(--ion-color-medium)",
                            margin: "0 0 4px 0",
                          }}
                        >
                          {t("paid")}: {formatCurrency(order.paid_amount || 0)}
                        </p>
                        {order.paid_amount < order.total_amount && (
                          <p
                            style={{
                              fontSize: "14px",
                              fontWeight: "bold",
                              color: "var(--ion-color-danger)",
                              margin: 0,
                            }}
                          >
                            {t("due")}:{" "}
                            {formatCurrency(
                              order.total_amount - (order.paid_amount || 0),
                            )}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </IonCardContent>
              </IonCard>
            )}

            {order.status === "PLACED" && (
              <IonButton
                expand="block"
                color="danger"
                onClick={handleCancelOrder}
                style={{ margin: "16px 0" }}
              >
                {t("cancel_order")}
              </IonButton>
            )}
          </>
        )}
      </IonContent>
    </IonPage>
  );
};

export default OrderDetailPage;
