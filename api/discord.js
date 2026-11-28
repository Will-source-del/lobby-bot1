
export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const token = process.env.DISCORD_BOT_TOKEN;
  const guildId = process.env.DISCORD_GUILD_ID;

  if (!token || !guildId) {
    return res.status(500).json({
      error: "Discord API configuration missing"
    });
  }

  try {
    const response = await fetch(
      `https://discord.com/api/v10/guilds/${guildId}?with_counts=true`,
      {
        headers: {
          Authorization: `Bot ${token}`
        }
      }
    );

    if (!response.ok) {
      return res.status(response.status).json({
        error: "Discord API request failed"
      });
    }

    const guild = await response.json();

    return res.status(200).json({
      name: guild.name,
      members: guild.approximate_member_count,
      online: guild.approximate_presence_count,
      icon: guild.icon
        ? `https://cdn.discordapp.com/icons/${guild.id}/${guild.icon}.png`
        : null
    });
  } catch {
    return res.status(500).json({
      error: "Failed to fetch Discord data"
    });
  }
}
