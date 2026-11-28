import {
  requireGuildAccess,
  botRequest
} from "./_lib.js";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  const guildId = req.query?.guildId;

  if (!guildId || !/^\d{17,20}$/.test(guildId)) {
    return res.status(400).json({
      error: "Valid guildId required"
    });
  }

  const guild = requireGuildAccess(req, res, guildId);
  if (!guild) return;

  try {
    const data = await botRequest(
      `/dashboard?guildId=${encodeURIComponent(guildId)}`
    );

    return res.status(200).json({
      installed: true,
      online: data.online,
      guild: data.guild,
      bot: data.bot
    });
  } catch (error) {
    console.error("Bot check error:", error);

    return res.status(502).json({
      installed: false,
      online: false,
      error: "Lobby is not available in this server or the bot is offline."
    });
  }
}
