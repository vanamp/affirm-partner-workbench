export interface AffirmCheckoutSuccessPayload {
  readonly checkout_token: string;
  readonly created?: string;
}

export interface AffirmCheckoutOpenCallbacks {
  onFail?: (error: { reason?: string }) => void;
  onSuccess?: (payload: AffirmCheckoutSuccessPayload) => void;
  onOpen?: (token?: string) => void;
}

export interface AffirmCheckoutNamespace {
  (payload: Record<string, unknown>): void;
  open: (callbacks?: AffirmCheckoutOpenCallbacks) => void;
}

export interface AffirmUiNamespace {
  ready: (callback: () => void) => void;
  refresh: () => void;
}

export interface AffirmGlobalSdk {
  ui: AffirmUiNamespace;
  checkout: AffirmCheckoutNamespace;
}

export interface AffirmGlobalConfig {
  public_api_key: string;
  script: string;
  locale?: string;
  country_code?: string;
}

declare global {
  interface Window {
    affirm?: AffirmGlobalSdk;
    _affirm_config?: AffirmGlobalConfig;
  }
}

export {};
