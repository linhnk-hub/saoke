export interface SecurityAuthConfig {
  enabled: boolean;
  credentialId?: string; // Base64URL encoded WebAuthn credential rawId
  registeredRpId?: string; // Hostname where the credential was created (e.g. linhnk-hub.github.io)
  pinHash?: string; // Base64URL PBKDF2-SHA256 digest (no plaintext PIN ever stored)
  pinSalt?: string; // Base64URL 16-byte cryptographic random salt
  pinIterations?: number; // KDF iterations (210000)
  pinFallback?: string; // Legacy field (automatically migrated & wiped)
  registeredDeviceLabel?: string;
  updatedAt?: string;
}

const STORAGE_KEY_SECURITY = 'saoke_ipcas_security_auth_v1';
const DEFAULT_PBKDF2_ITERATIONS = 210000;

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
    const sanitized: SecurityAuthConfig = { ...config };
    delete sanitized.pinFallback;
    localStorage.setItem(STORAGE_KEY_SECURITY, JSON.stringify(sanitized));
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

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  let diff = a.length ^ b.length;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export async function hashPinWithSalt(
  pin: string,
  existingSaltB64?: string,
  iterations: number = DEFAULT_PBKDF2_ITERATIONS
): Promise<{ pinHash: string; pinSalt: string; pinIterations: number }> {
  const saltBytes = existingSaltB64
    ? new Uint8Array(base64UrlToBuffer(existingSaltB64))
    : crypto.getRandomValues(new Uint8Array(16));

  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(pin.trim()),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations,
      hash: 'SHA-256'
    },
    keyMaterial,
    256
  );

  return {
    pinHash: bufferToBase64Url(derivedBits),
    pinSalt: bufferToBase64Url(saltBytes.buffer),
    pinIterations: iterations
  };
}

export async function verifyPinHash(
  pin: string,
  config: SecurityAuthConfig
): Promise<boolean> {
  const cleaned = pin.trim();
  if (!cleaned || !config.pinHash || !config.pinSalt) {
    return false;
  }
  try {
    const derived = await hashPinWithSalt(
      cleaned,
      config.pinSalt,
      config.pinIterations || DEFAULT_PBKDF2_ITERATIONS
    );
    const expectedBytes = new Uint8Array(base64UrlToBuffer(config.pinHash));
    const actualBytes = new Uint8Array(base64UrlToBuffer(derived.pinHash));
    return constantTimeEqual(expectedBytes, actualBytes);
  } catch {
    return false;
  }
}

export async function migrateLegacySecurityConfig(
  config: SecurityAuthConfig
): Promise<SecurityAuthConfig> {
  if (!config.pinFallback) return config;
  const legacyPin = config.pinFallback.trim();
  const next: SecurityAuthConfig = { ...config };
  delete next.pinFallback;
  if (legacyPin && !next.pinHash) {
    const hashed = await hashPinWithSalt(legacyPin);
    next.pinHash = hashed.pinHash;
    next.pinSalt = hashed.pinSalt;
    next.pinIterations = hashed.pinIterations;
  }
  saveSecurityConfig(next);
  return next;
}

export function detectDeviceAuthLabel(): string {
  if (typeof navigator === 'undefined') return 'Bảo mật';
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
  return 'Bảo mật';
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
 * Registers a discoverable Passkey (residentKey: 'required') bound to the current hostname.
 * - mode 'platform': Face ID / Touch ID on iOS/Mac or Windows Hello on PC.
 * - mode 'any': Lets PC browsers show QR code so user can save the Passkey directly in iPhone / iPad Passwords.
 */
export async function registerPasskeyOrFaceId(
  mode: 'platform' | 'any' = 'platform'
): Promise<{
  success: boolean;
  credentialId?: string;
  registeredRpId?: string;
  deviceLabel: string;
  error?: string;
}> {
  const deviceLabel =
    mode === 'any' ? 'Passkey đa thiết bị (iPhone / iPad / QR)' : detectDeviceAuthLabel();
  const hostname = typeof window !== 'undefined' ? window.location.hostname : '';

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

    const authenticatorSelection: AuthenticatorSelectionCriteria =
      mode === 'platform'
        ? {
            authenticatorAttachment: 'platform',
            userVerification: 'required',
            residentKey: 'required',
            requireResidentKey: true
          }
        : {
            // Omit authenticatorAttachment so PC Windows/Chrome offers QR code to save Passkey on iPhone/iPad
            userVerification: 'required',
            residentKey: 'required',
            requireResidentKey: true
          };

    const createOptions: CredentialCreationOptions = {
      publicKey: {
        challenge,
        rp: {
          name: 'SAO KÊ',
          id: hostname || undefined
        },
        user: {
          id: userId,
          name: `saoke-${hostname || 'local'}`,
          displayName: `SAO KÊ (${hostname || 'Tài khoản'})`
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 }, // ES256
          { type: 'public-key', alg: -257 } // RS256
        ],
        authenticatorSelection,
        timeout: 90000,
        attestation: 'none'
      }
    };

    const credential = (await navigator.credentials.create(createOptions)) as PublicKeyCredential | null;
    if (!credential) {
      return {
        success: false,
        deviceLabel,
        error: 'Đã hủy thiết lập bảo mật.'
      };
    }

    return {
      success: true,
      credentialId: bufferToBase64Url(credential.rawId),
      registeredRpId: hostname || undefined,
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
 * Verifies a Passkey / Face ID (iOS) / Windows Hello (PC) or cross-device iPhone Passkey.
 * Uses discoverable credentials when credentialId was not registered on this exact browser/domain.
 */
export async function verifyPasskeyOrFaceId(
  credentialId?: string,
  registeredRpId?: string
): Promise<{
  success: boolean;
  error?: string;
}> {
  const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
  try {
    if (!window.PublicKeyCredential || !navigator.credentials) {
      return {
        success: false,
        error: 'Thiết bị hoặc trình duyệt không hỗ trợ xác thực sinh trắc học WebAuthn.'
      };
    }

    const challenge = new Uint8Array(32);
    crypto.getRandomValues(challenge);

    // Only restrict to credentialId if it was created on this same hostname;
    // otherwise allow discoverable Passkeys (e.g., saved in iCloud Passwords from iPhone)
    const sameOriginCred =
      credentialId && (!registeredRpId || registeredRpId === hostname);

    const allowCredentials: PublicKeyCredentialDescriptor[] = sameOriginCred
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
        rpId: hostname || undefined,
        allowCredentials: allowCredentials.length > 0 ? allowCredentials : undefined,
        userVerification: 'required',
        timeout: 90000
      }
    };

    const assertion = (await navigator.credentials.get(getOptions)) as PublicKeyCredential | null;
    if (!assertion) {
      return {
        success: false,
        error: 'Xác thực bảo mật không thành công.'
      };
    }

    return { success: true };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : '';
    const isMissingOrCancelled =
      /not allowed|timed out|no credentials|cancelled|canceled/i.test(rawMsg);
    return {
      success: false,
      error: isMissingOrCancelled
        ? `Chưa tìm thấy Passkey đã lưu cho "${hostname || 'trang này'}" trên thiết bị bạn vừa chọn (hoặc thao tác đã bị hủy). Hãy mở khóa bằng mã PIN dự phòng, rồi vào mục Bảo mật để bấm "Đăng ký Passkey bằng iPhone / iPad (quét QR)" hoặc đăng ký trực tiếp trên iPhone trước khi dùng tính năng mở khóa chéo.`
        : rawMsg || 'Xác thực bị từ chối.'
    };
  }
}
