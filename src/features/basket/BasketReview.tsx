import { useState } from 'react';
import { IonButton } from '@ionic/react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { storefrontPath } from '@features/storefront/storefrontPath';
import { apiService } from '@services/api';
import { storageService } from '@services/storage';
import { useCartStore } from '@store/cart.store';
import { formatCurrency } from '@utils/currency';
import { reviewBasket, type BasketReference } from './resolveBasket';
import './basketReview.css';

export function BasketReview({ entries, label, openCart = false }: Readonly<{
  entries: BasketReference[];
  label: string;
  openCart?: boolean;
}>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const add = useCartStore((state) => state.addReviewedItems);
  const [rows, setRows] = useState<Awaited<ReturnType<typeof reviewBasket>>>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [done, setDone] = useState(false);
  const shop = storageService.getStorefront()?.tenantId;

  async function prepare() {
    if (busy || !shop) return;
    setBusy(true);
    setError(false);
    setDone(false);
    setRows([]);
    try {
      const result = await reviewBasket(entries, async (id) => {
        if (storageService.getStorefront()?.tenantId !== shop) throw new Error('Shop changed');
        try {
          const response = await apiService.getProductById(id);
          return response.success ? response.data : null;
        } catch (error) {
          if ((error as { response?: { status?: number } }).response?.status === 404) return null;
          throw error;
        }
      });
      if (storageService.getStorefront()?.tenantId !== shop) return;
      setRows(result);
      setSelected(new Set(result.flatMap(({ item }, index) => item ? [index] : [])));
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  function commit() {
    if (busy || !shop || storageService.getStorefront()?.tenantId !== shop) return;
    setBusy(true);
    setError(false);
    try {
      add(rows.flatMap(({ item }, index) => item && selected.has(index) ? [item] : []));
      setRows([]);
      setDone(true);
      if (openCart) navigate(storefrontPath('/cart'));
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return <section className="basket-review">
    <IonButton fill="outline" disabled={busy || !entries.length || !shop} onClick={() => void prepare()}>{label}</IonButton>
    {busy && <p role="status">{t('loading')}</p>}
    {error && <p role="alert">{t('basket_review_failed')}</p>}
    {done && <p role="status">{t('added_to_cart')}</p>}
    {!!rows.length && <div>
      <h3>{t('basket_review_current')}</h3>
      <ul>
        {rows.map(({ item, reference }, index) => <li key={reference.variant_id}>
          {item ? <label>
            <input type="checkbox" checked={selected.has(index)} disabled={busy} onChange={(event) => {
              setSelected((previous) => {
                const next = new Set(previous);
                if (event.target.checked) next.add(index);
                else next.delete(index);
                return next;
              });
            }} />
            {item.product_name} · {item.unit} · {item.quantity} × {formatCurrency(item.price)}
          </label> : <span>{reference.product_name} · {t('out_of_stock')}</span>}
        </li>)}
      </ul>
      <IonButton disabled={busy || !selected.size} onClick={commit}>{t('add_to_cart')}</IonButton>
      <IonButton fill="clear" disabled={busy} onClick={() => setRows([])}>{t('cancel')}</IonButton>
    </div>}
  </section>;
}
