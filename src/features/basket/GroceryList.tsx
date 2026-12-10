import { useState } from "react";
import { IonButton } from "@ionic/react";
import { useTranslation } from "react-i18next";
import { apiService } from "@services/api";
import { storageService } from "@services/storage";
import { formatCurrency } from "@utils/currency";
import { BasketReview } from "./BasketReview";
import type { BasketReference } from "./resolveBasket";
import "../checkout/CheckoutValidation.css";

type Match = { reference: BasketReference; label: string; price: number };

export function GroceryList() {
  const { t } = useTranslation();
  const [listError, setListError] = useState<string>();
  const [text, setText] = useState("");
  const [lines, setLines] = useState<string[]>([]);
  const [active, setActive] = useState(0);
  const [searched, setSearched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [matches, setMatches] = useState<Match[]>([]);
  const [selected, setSelected] = useState<Record<number, BasketReference>>({});
  const [revision, setRevision] = useState(0);
  const shop = storageService.getStorefront()?.tenantId;
  const current = lines[active];
  const entries = Object.values(selected);

  function start() {
    const next = text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    if (!next.length || next.length > 30) {
      setListError(t("grocery_list_invalid"));
      return;
    }
    setListError(undefined);
    setLines(next);
    setActive(0);
    setMatches([]);
    setSelected({});
    setError(false);
    setSearched(false);
    setRevision((value) => value + 1);
  }

  async function search() {
    if (!current || busy || !shop) return;
    const quantityPrefix = /^(\d{1,3})\s*[x×]\s+/i.exec(current);
    const quantity = quantityPrefix ? Number(quantityPrefix[1]) : 1;
    const term = current.slice(quantityPrefix?.[0].length ?? 0).slice(0, 100);
    setMatches([]);
    setBusy(true);
    setError(false);
    setSearched(false);
    try {
      const response = await apiService.getProducts({ search: term, take: 8 });
      if (storageService.getStorefront()?.tenantId !== shop) return;
      const items = (response.data?.products ?? []) as Array<{
        id: string;
        name: string;
        variants: {
          id: string;
          size: string;
          in_stock: boolean;
          selling_price: number;
        }[];
      }>;
      setMatches(
        items
          .flatMap((product) =>
            product.variants
              .filter((variant) => variant.in_stock && quantity > 0)
              .map((variant) => ({
                reference: {
                  product_id: product.id,
                  variant_id: variant.id,
                  quantity,
                  product_name: product.name,
                },
                label: [product.name, variant.size].filter(Boolean).join(" · "),
                price: variant.selling_price,
              })),
          )
          .slice(0, 12),
      );
      setSearched(true);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  function move(index: number) {
    setActive(index);
    setMatches([]);
    setSearched(false);
    setError(false);
  }

  return (
    <details className="basket-review ion-padding-horizontal">
      <summary>{t("grocery_list")}</summary>
      <label>
        <span>{t("grocery_list_hint")}</span>
        <textarea
          rows={4}
          value={text}
          maxLength={2500}
          disabled={busy}
          aria-invalid={Boolean(listError)}
          aria-describedby={listError ? "grocery-list-error" : undefined}
          onChange={(event) => {
            setText(event.target.value);
            setListError(undefined);
          }}
        />
        {listError && (
          <small id="grocery-list-error" className="checkout-field-error">
            {listError}
          </small>
        )}
      </label>
      <IonButton fill="outline" disabled={busy} onClick={start}>
        {t("grocery_prepare")}
      </IonButton>
      {current && (
        <div>
          <p>
            <strong>
              {active + 1}/{lines.length} · {current}
            </strong>
          </p>
          {selected[active] && (
            <p role="status">
              {selected[active].product_name} × {selected[active].quantity}
            </p>
          )}
          <IonButton
            fill="outline"
            disabled={busy}
            onClick={() => void search()}
          >
            {t("grocery_find")}
          </IonButton>
          <IonButton
            fill="clear"
            disabled={busy || active === 0}
            onClick={() => move(active - 1)}
          >
            {t("grocery_previous")}
          </IonButton>
          <IonButton
            fill="clear"
            disabled={busy || active === lines.length - 1}
            onClick={() => move(active + 1)}
          >
            {t("grocery_next")}
          </IonButton>
          {busy && <p role="status">{t("loading")}</p>}
          {error && <p role="alert">{t("basket_review_failed")}</p>}
          {searched && !matches.length && (
            <p role="status">{t("grocery_no_matches")}</p>
          )}
          <ul>
            {matches.map(({ reference, label, price }) => (
              <li key={reference.variant_id}>
                <IonButton
                  fill="outline"
                  onClick={() => {
                    setSelected((previous) => ({
                      ...previous,
                      [active]: reference,
                    }));
                    setRevision((value) => value + 1);
                    if (active < lines.length - 1) move(active + 1);
                  }}
                >
                  {label} · {formatCurrency(price)}
                </IonButton>
              </li>
            ))}
          </ul>
        </div>
      )}
      {!!entries.length && (
        <BasketReview
          key={revision}
          entries={entries}
          label={t("grocery_review", { count: entries.length })}
        />
      )}
    </details>
  );
}
