import 'express';

// Tożsamość zalogowanego użytkownika dokładana przez middleware requireAuth.
declare global {
  namespace Express {
    interface Request {
      user?: { id: number; role: 'farmer' | 'customer' | 'admin' };
    }
  }
}
