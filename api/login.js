import { env, redirectUri } from "./_lib.js";

export default async function handler(req, res) {
  if (!env.clientId) {
    return res.status(500).send("OAuth not configured");
  }

  const params = new URLSearchParams({
    client_id: env.clientId,
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: "identify guilds"
  });

  res.redirect(
    `https://discord.com/oauth2/authorize?${params}`
  );
}
