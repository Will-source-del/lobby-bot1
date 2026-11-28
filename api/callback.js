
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

    setSession(res, {
      id: user.id,
      username: user.username,
      global_name: user.global_name,
      avatar: user.avatar,
      discriminator: user.discriminator
    });

    res.redirect(`${env.siteUrl}/`);
  } catch (error) {
    console.error(error);
    res.status(500).send("Login failed");
  }
}
