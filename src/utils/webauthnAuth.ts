export interface SecurityAuthConfig {
  enabled: boolean;
  credentialId?: string; // Base64URL encoded WebAuthn credential rawId
  pinFallback?: string; // 4-6 digit PIN fallback when in restricted iframe or local file://
  registeredDeviceLabel?: string;
  updatedAt?: string;
}

const STORAGE_KEY_SECURITY = 'saoke_ipcas_security_auth_v1';

export function loadSecurityConfig(): SecurityAuthConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_SECURITY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return { enabled: false };
}

export function saveSecurityConfig(config: SecurityAuthConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY_SECURITY, JSON.stringify(config));
  } catch {
    // ignore
  }
}

function bufferToBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBuffer(base64url: string): ArrayBuffer {
  const padding = '='.repeat((4 - (base64url.length % 4)) % 4);
  const base64 = (base64url + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray.buffer;
}

export function detectDeviceAuthLabel(): string {
  if (typeof navigator === 'undefined') return 'Face ID / Passkey';
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua)) {
    return 'Face ID / Touch ID (iOS)';
  }
  if (/Mac/i.test(ua)) {
    return 'Passkey / Touch ID (Mac)';
  }
  if (/Windows/i.test(ua)) {
    return 'Passkey / Windows Hello (PC)';
  }
  return 'Face ID / Passkey';
}

export async function isPlatformAuthenticatorSupported(): Promise<boolean> {
  try {
    if (
      typeof window !== 'undefined' &&
      window.PublicKeyCredential &&
      typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function'
    ) {
      return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    }
  } catch {
    // ignore
  }
  return false;
}

/**
 * Registers a hardware-bound Passkey / Face ID (iOS) / Windows Hello (PC) credential using WebAuthn.
 */
export async function registerPasskeyOrFaceId(): Promise<{
  success: boolean;
  credentialId?: string;
  deviceLabel: string;
  error?: string;
}> {
  const deviceLabel = detectDeviceAuthLabel();
  try {
    if (!window.PublicKeyCredential || !navigator.credentials) {
      return {
        success: false,
        deviceLabel,
        error: 'Trình duyệt hoặc môi trường hiện tại không hỗ trợ WebAuthn trực tiếp.'
      };
    }

    const challenge = new Uint8Array(32);
    crypto.getRandomValues(challenge);

    const userId = new Uint8Array(16);
    crypto.getRandomValues(userId);

    const createOptions: CredentialCreationOptions = {
      publicKey: {
        challenge,
        rp: {
          name: 'SAO KÊ',
          id: window.location.hostname || undefined
        },
        user: {
          id: userId,
          name: 'saoke-owner',
          displayName: 'Chủ sổ sao kê'
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 }, // ES256
          { type: 'public-key', alg: -257 } // RS256
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred'
        },
        timeout: 60000,
        attestation: 'none'
      }
    };

    const credential = (await navigator.credentials.create(createOptions)) as PublicKeyCredential | null;
    if (!credential) {
      return {
        success: false,
        deviceLabel,
        error: 'Đã hủy thiết lập Face ID / Passkey.'
      };
    }

    return {
      success: true,
      credentialId: bufferToBase64Url(credential.rawId),
      deviceLabel
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Không thể khởi tạo Passkey';
    return {
      success: false,
      deviceLabel,
      error: msg
    };
  }
}

/**
 * Verifies an existing Passkey / Face ID (iOS) / Windows Hello (PC) credential using WebAuthn.
 */
export async function verifyPasskeyOrFaceId(credentialId?: string): Promise<{
  success: boolean;
  error?: string;
}> {
  try {
    if (!window.PublicKeyCredential || !navigator.credentials) {
      return {
        success: false,
        error: 'Thiết bị hoặc trình duyệt không hỗ trợ xác thực sinh trắc học WebAuthn.'
      };
    }

    const challenge = new Uint8Array(32);
    crypto.getRandomValues(challenge);

    const allowCredentials: PublicKeyCredentialDescriptor[] = credentialId
      ? [
          {
            type: 'public-key',
            id: base64UrlToBuffer(credentialId),
            transports: ['internal', 'hybrid']
          }
        ]
      : [];

    const getOptions: CredentialRequestOptions = {
      publicKey: {
        challenge,
        rpId: window.location.hostname || undefined,
        allowCredentials: allowCredentials.length > 0 ? allowCredentials : undefined,
        userVerification: 'required',
        timeout: 60000
      }
    };

    const assertion = (await navigator.credentials.get(getOptions)) as PublicKeyCredential | null;
    if (!assertion) {
      return {
        success: false,
        error: 'Xác thực Face ID / Passkey không thành công.'
      };
    }

    return { success: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Xác thực bị từ chối';
    return {
      success: false,
      error: msg
    };
  }
}
