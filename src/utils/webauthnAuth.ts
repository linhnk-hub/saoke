export interface SecurityAuthConfig {
  enabled: boolean;
  credentialId?: string; // Base64URL encoded WebAuthn credential rawId
  registeredRpId?: string; // Hostname where the credential was created (e.g. linhnk-hub.github.io)
  registeredDeviceLabel?: string;
  updatedAt?: string;
}

const STORAGE_KEY_SECURITY = 'saoke_ipcas_security_auth_v1';

// One-way PBKDF2-SHA256 cryptographic verifier (1,000,000 iterations + 16-byte random salt).
// Plaintext passcode is never stored in source code, bundle, or localStorage.
const MASTER_LOCK_VERIFIER = {
  salt: 'YqmOKBZba8NOHfSRZMUd_w',
  hash: 'wr9Rb9rof8upUKj2Crt6Ygn6gwAw0kaI_SENaV1ZpG0',
  iterations: 1000000
} as const;

export function loadSecurityConfig(): SecurityAuthConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_SECURITY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        enabled: true,
        credentialId: typeof parsed.credentialId === 'string' ? parsed.credentialId : undefined,
        registeredRpId: typeof parsed.registeredRpId === 'string' ? parsed.registeredRpId : undefined,
        registeredDeviceLabel:
          typeof parsed.registeredDeviceLabel === 'string' ? parsed.registeredDeviceLabel : undefined,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : undefined
      };
    }
  } catch {
    // ignore
  }
  return { enabled: true };
}

export function saveSecurityConfig(config: SecurityAuthConfig): void {
  try {
    const sanitized: SecurityAuthConfig = {
      enabled: true,
      credentialId: config.credentialId,
      registeredRpId: config.registeredRpId,
      registeredDeviceLabel: config.registeredDeviceLabel,
      updatedAt: config.updatedAt
    };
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

export async function verifyMasterPassword(password: string): Promise<boolean> {
  const cleaned = password.trim();
  if (!cleaned || typeof crypto === 'undefined' || !crypto.subtle) {
    return false;
  }
  try {
    const saltBytes = new Uint8Array(base64UrlToBuffer(MASTER_LOCK_VERIFIER.salt));
    const expectedBytes = new Uint8Array(base64UrlToBuffer(MASTER_LOCK_VERIFIER.hash));
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(cleaned),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const derivedBits = await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: saltBytes,
        iterations: MASTER_LOCK_VERIFIER.iterations,
        hash: 'SHA-256'
      },
      keyMaterial,
      256
    );
    const actualBytes = new Uint8Array(derivedBits);
    return constantTimeEqual(expectedBytes, actualBytes);
  } catch {
    return false;
  }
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
        ? `Chưa tìm thấy Passkey đã lưu cho "${hostname || 'trang này'}" trên thiết bị bạn vừa chọn (hoặc thao tác đã bị hủy). Hãy mở khóa bằng mật khẩu, rồi vào phần Đăng ký Face ID / Passkey để bấm "Đăng ký Passkey bằng iPhone / iPad (quét QR)" hoặc đăng ký trực tiếp trên iPhone trước khi dùng tính năng mở khóa chéo.`
        : rawMsg || 'Xác thực bị từ chối.'
    };
  }
}
