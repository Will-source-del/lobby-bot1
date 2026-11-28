
import { clearSession } from "./_lib.js";

export default async function handler(req, res) {
  clearSession(res);
  res.status(200).json({ success: true });
}
