import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

// Szyfrowanie sekretów zapisywanych w bazie (np. klucze API modeli AI).
// AES-256-GCM: szyfruje I podpisuje — podmiana bajtów w bazie kończy się błędem, a nie
// „innym kluczem”. Klucz główny (32 bajty, hex) siedzi w env SECRETS_KEY, nie w bazie,
// więc sama kopia bazy nie wystarczy do odczytania kluczy.
// Format zapisu: v1:<iv base64>:<tag base64>:<szyfrogram base64>.

export class SecretsKeyMissingError extends Error {
  constructor() {
    super('SECRETS_KEY nie jest ustawiony (64 znaki hex)');
    this.name = 'SecretsKeyMissingError';
  }
}

const toKey = (hexKey: string): Buffer => {
  if (!/^[0-9a-fA-F]{64}$/.test(hexKey)) throw new SecretsKeyMissingError();
  return Buffer.from(hexKey, 'hex');
};

export const encryptSecret = (plain: string, hexKey: string): string => {
  const key = toKey(hexKey);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ['v1', iv.toString('base64'), tag.toString('base64'), data.toString('base64')].join(':');
};

export const decryptSecret = (stored: string, hexKey: string): string => {
  const key = toKey(hexKey);
  const [version, iv, tag, data] = stored.split(':');
  if (version !== 'v1' || !iv || !tag || !data) throw new Error('Nieznany format sekretu');
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64'));
  decipher.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString('utf8');
};

/** Ostatnie 4 znaki — do pokazania w panelu („…a1b2”), żeby rozpoznać klucz bez jego ujawniania. */
export const last4 = (secret: string): string => secret.slice(-4);
