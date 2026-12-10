import { Children, createElement, isValidElement, type ReactNode } from "react";

// DOM adapters for page-controller tests. Playwright runs the actual Ionic components.
type Change = (event: { detail: { value: string; checked?: boolean } }) => void;
interface Control {
  children?: ReactNode;
  value?: string;
  placeholder?: string;
  label?: string;
  type?: string;
  disabled?: boolean;
  checked?: boolean;
  onClick?: () => void;
  onIonChange?: Change;
  onIonInput?: Change;
  onDidDismiss?: () => void;
  isOpen?: boolean;
  message?: string;
  errorText?: string;
  onIonRefresh?: (event: { detail: { complete: () => void } }) => Promise<void>;
  className?: string;
  "aria-label"?: string;
}
export function IonButton(props: Readonly<Control>) {
  return (
    <button
      disabled={props.disabled}
      onClick={props.onClick}
      aria-label={props["aria-label"]}
    >
      {props.children}
    </button>
  );
}
export function IonIcon({ onClick }: Readonly<Control>) {
  return onClick ? (
    <button aria-label="Toggle icon action" onClick={onClick} />
  ) : null;
}
export function IonInput(props: Readonly<Control>) {
  return (
    <>
      <input
        aria-label={props.label || props["aria-label"] || props.placeholder}
        placeholder={props.placeholder}
        type={props.type}
        disabled={props.disabled}
        value={props.value ?? ""}
        onChange={(e) => {
          const event = { detail: { value: e.currentTarget.value } };
          props.onIonInput?.(event);
          props.onIonChange?.(event);
        }}
      />
      {props.errorText && <span role="alert">{props.errorText}</span>}
    </>
  );
}
export function IonSelect(props: Readonly<Control>) {
  return (
    <select
      aria-label={props["aria-label"] || props.placeholder || props.label}
      value={props.value}
      onChange={(e) =>
        props.onIonChange?.({ detail: { value: e.currentTarget.value } })
      }
    >
      {props.children}
    </select>
  );
}
export function IonSelectOption(props: Readonly<Control>) {
  return <option value={props.value}>{props.children}</option>;
}
export function IonToggle(props: Readonly<Control>) {
  return (
    <input
      type="checkbox"
      aria-label={props.label}
      checked={props.checked}
      onChange={(e) =>
        props.onIonChange?.({
          detail: { value: e.target.value, checked: e.target.checked },
        })
      }
    />
  );
}
export function IonToast(props: Readonly<Control>) {
  return props.isOpen ? (
    <div role="alert">
      {props.message}
      <button onClick={props.onDidDismiss}>Dismiss</button>
    </div>
  ) : null;
}
export function IonLoading(props: Readonly<Control>) {
  return props.isOpen ? <div role="status">{props.message}</div> : null;
}
export function IonSegment(props: Readonly<Control>) {
  return (
    <div>
      {Children.map(
        props.children,
        (child) =>
          isValidElement<Control>(child) && (
            <button
              onClick={() =>
                props.onIonChange?.({
                  detail: { value: child.props.value ?? "" },
                })
              }
            >
              {child.props.children}
            </button>
          ),
      )}
    </div>
  );
}
function container(props: Readonly<Control>) {
  return createElement("div", { className: props.className }, props.children);
}
export {
  container as IonPage,
  container as IonContent,
  container as IonCard,
  container as IonHeader,
  container as IonToolbar,
  container as IonCardContent,
  container as IonLabel,
  container as IonTitle,
  container as IonButtons,
  container as IonBackButton,
  container as IonList,
  container as IonThumbnail,
  container as IonBadge,
  container as IonNote,
  container as IonSegmentButton,
  container as IonCardHeader,
  container as IonCardTitle,
  container as IonSpinner,
};

export { IonInput as IonTextarea };
export function IonCheckbox(props: Readonly<Control>) {
  return (
    <label>
      <IonToggle {...props} />
      {props.children}
    </label>
  );
}

export { container as IonRefresherContent, IonInput as IonSearchbar };
export function IonRefresher({ onIonRefresh }: Readonly<Control>) {
  return (
    <button
      aria-label="Pull to refresh"
      onClick={() => void onIonRefresh?.({ detail: { complete: () => {} } })}
    />
  );
}

export function IonItem(props: Readonly<Control>) {
  return props.onClick ? (
    <button onClick={props.onClick}>{props.children}</button>
  ) : (
    <div>{props.children}</div>
  );
}
