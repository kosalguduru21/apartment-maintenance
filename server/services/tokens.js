import Token from '../models/Token.js';
import { randomToken, sha256 } from './crypto.js';

export async function createToken(userId, type, minutes) {
  const token = randomToken();
  await Token.deleteMany({ userId, type }); // only the newest link works
  await Token.create({
    tokenHash: sha256(token),
    userId,
    type,
    expiresAt: new Date(Date.now() + minutes * 60_000),
  });
  return token;
}

// Finds and deletes in one step, so a token can be used only once
export function useToken(token, type) {
  return Token.findOneAndDelete({
    tokenHash: sha256(token),
    type,
    expiresAt: { $gt: new Date() },
  });
}
