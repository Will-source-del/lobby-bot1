
import { botRequest, requireAuth } from "./_lib.js";

export default async function handler(req, res) {
  if (!await requireAuth(req, res)) return;

  try {
    res.json(await botRequest("/leaderboard"));
  } catch {
    res.status(502).json({ error: "Bot unavailable" });
  }
}
