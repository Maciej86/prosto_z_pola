const KEY = 'pzp.eventAttendToken';

/** Trwały, anonimowy identyfikator tej przeglądarki (uuid v4). Tworzony leniwie przy 1. użyciu. */
export const getAnonToken = (): string => {
  let token = localStorage.getItem(KEY);
  if (!token) {
    token = crypto.randomUUID();
    localStorage.setItem(KEY, token);
  }
  return token;
};
