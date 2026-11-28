import {
  requireGuildAccess,
  botRequest
} from "./_lib.js";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const guildId = req.query?.guildId;

  if (!guildId || !/^\d{17,20}$/.test(guildId)) {
    return res.status(400).json({ error: "Valid guildId required" });
  }

  const guild = requireGuildAccess(req, res, guildId);
  if (!guild) return;

  try {
    const data = await botRequest(
      `/leaderboard?guildId=${encodeURIComponent(guildId)}`
    );

    res.status(200).json(data);
  } catch (error) {
    console.error("Leaderboard API error:", error);
    res.status(502).json({ error: "Failed to retrieve leaderboard" });
  }
}
