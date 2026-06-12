import bcrypt from 'bcrypt';
import { env } from '../config/env.js';

/**
 * Stały, fałszywy hash bcrypt do wyrównywania czasu w /login (obrona przed
 * user enumeration). Gdy konta nie ma, i tak wykonujemy `bcrypt.compare` na tym
 * hashu, żeby czas odpowiedzi był taki sam jak dla istniejącego konta.
 *
 * KLUCZOWE: liczony z `env.bcryptRounds` (a nie wpisany na sztywno), więc gdy
 * podbijesz `BCRYPT_ROUNDS`, koszt dummy hasha rośnie razem z realnymi hasłami —
 * inaczej różnica czasu znów zdradzałaby, które e‑maile istnieją. Liczony raz
 * przy starcie procesu.
 */
export const dummyPasswordHash = bcrypt.hashSync('niezgadniesz', env.bcryptRounds);
