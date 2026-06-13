import { describe, it, expect } from 'vitest';
import { updateProfileSchema, changePasswordSchema, deleteAccountSchema } from '../schemas';

describe('updateProfileSchema', () => {
  const base = { displayName: 'Rolnik', farmName: 'Pole', bio: null, avatarUrl: null };
  it('akceptuje poprawny profil', () => { expect(updateProfileSchema.safeParse(base).success).toBe(true); });
  it('akceptuje poprawny URL awatara', () => { expect(updateProfileSchema.safeParse({ ...base, avatarUrl: '/upload/5/avatar-abc.webp' }).success).toBe(true); });
  it('odrzuca obcy/niepoprawny URL awatara', () => {
    expect(updateProfileSchema.safeParse({ ...base, avatarUrl: 'http://evil/x.webp' }).success).toBe(false);
    expect(updateProfileSchema.safeParse({ ...base, avatarUrl: '/upload/5/abc.webp' }).success).toBe(false);
  });
  it('odrzuca za krótki nick', () => { expect(updateProfileSchema.safeParse({ ...base, displayName: 'a' }).success).toBe(false); });
});
describe('changePasswordSchema', () => {
  it('wymaga bieżącego i poprawnego nowego hasła', () => {
    expect(changePasswordSchema.safeParse({ currentPassword: 'x', newPassword: 'Haslo123!' }).success).toBe(true);
    expect(changePasswordSchema.safeParse({ currentPassword: '', newPassword: 'Haslo123!' }).success).toBe(false);
    expect(changePasswordSchema.safeParse({ currentPassword: 'x', newPassword: 'slabe' }).success).toBe(false);
  });
});
describe('deleteAccountSchema', () => {
  it('wymaga bieżącego hasła', () => {
    expect(deleteAccountSchema.safeParse({ currentPassword: 'x' }).success).toBe(true);
    expect(deleteAccountSchema.safeParse({ currentPassword: '' }).success).toBe(false);
  });
});
