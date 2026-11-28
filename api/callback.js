import {
  env,
  redirectUri,
  setSession
} from "./_lib.js";

export default async function handler(req, res) {
  const code = req.query?.code;

  if (!code) {
    return res.status(400).send("Missing OAuth code");
  }

  if (!env.clientId || !env.clientSecret) {
    return res.status(500).send("OAuth configuration missing");
  }

  try {
    const response = await fetch(
      "https://discord.com/api/v10/oauth2/token",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded"
        },
        body: new URLSearchParams({
          client_id: env.clientId,
          client_secret: env.clientSecret,
          grant_type: "authorization_code",
          code,
          redirect_uri: redirectUri()
        })
      }
    );

    if (!response.ok) {
      return res.status(401).send("OAuth exchange failed");
    }

    const tokenData = await response.json();

    const userResponse = await fetch(
      "https://discord.com/api/v10/users/@me",
      {
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`
        }
      }
    );

    if (!userResponse.ok) {
      return res.status(401).send("User lookup failed");
    }

    const user = await userResponse.json();

    const guildResponse = await fetch(
      "https://discord.com/api/v10/users/@me/guilds",
      {
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`
        }
      }
    );

    if (!guildResponse.ok) {
      return res.status(401).send("Guild lookup failed");
    }

    const guilds = await guildResponse.json();

    const manageableGuilds = guilds
      .filter(guild => {
        const permissions = BigInt(guild.permissions || "0");

        const isOwner = guild.owner === true;
        const canManageGuild = (permissions & 0x20n) === 0x20n;
        const isAdministrator = (permissions & 0x8n) === 0x8n;

        return isOwner || canManageGuild || isAdministrator;
      })
      .map(guild => ({
        id: guild.id,
        name: guild.name,
        icon: guild.icon,
        owner: guild.owner,
        permissions: guild.permissions
      }));

    setSession(res, {
      id: user.id,
      username: user.username,
      global_name: user.global_name,
      avatar: user.avatar,
      discriminator: user.discriminator,
      guilds: manageableGuilds
    });

    res.redirect(`${env.siteUrl}/`);
  } catch (error) {
    console.error(error);
    res.status(500).send("Login failed");
  }
}
