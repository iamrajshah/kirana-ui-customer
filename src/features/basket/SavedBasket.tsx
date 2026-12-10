import { useState } from 'react';
import { IonButton } from '@ionic/react';
import { useTranslation } from 'react-i18next';
import { useCartStore } from '@store/cart.store';
import { storageService } from '@services/storage';
import { BasketReview } from './BasketReview';
import type { BasketReference } from './resolveBasket';

export function SavedBasket() {
  const tenantId = storageService.getStorefront()?.tenantId;
  if (!tenantId) return null;
  return <ShopBasket key={tenantId} storageKey={`kirana-saved-basket:${tenantId}`} />;
}

function ShopBasket({ storageKey }: Readonly<{ storageKey: string }>) {
  const { t } = useTranslation();
  const items = useCartStore((state) => state.items);
  const [error, setError] = useState(false);
  const [basket, setBasket] = useState<BasketReference[]>(() => {
    try {
      const value: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
      if (!Array.isArray(value)) return [];
      return value.filter((item): item is BasketReference => !!item &&
        typeof item.product_id === 'string' && typeof item.variant_id === 'string' &&
        typeof item.product_name === 'string' && Number.isSafeInteger(item.quantity) && item.quantity > 0);
    } catch { return []; }
  });
  return <div className="ion-padding-horizontal">
    {!!items.length && <IonButton fill="clear" onClick={() => {
      const next = items.map(({ variant_id, product_id, quantity, product_name }) => ({
        variant_id, product_id, quantity, product_name,
      }));
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
        setBasket(next);
        setError(false);
      } catch { setError(true); }
    }}>{t(basket.length ? 'basket_replace' : 'basket_save')}</IonButton>}
    {!!basket.length && <BasketReview key={JSON.stringify(basket)} entries={basket} label={t('basket_load')} />}
    {error && <p role="alert">{t('basket_review_failed')}</p>}
  </div>;
}
