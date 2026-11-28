
import crypto from "node:crypto";

export const env = {
  clientId: process.env.DISCORD_CLIENT_ID,
  clientSecret: process.env.DISCORD_CLIENT_SECRET,
  guildId: process.env.DISCORD_GUILD_ID,
  botApi: process.env.BOT_API_URL,
  dashboardSecret: process.env.DASHBOARD_SECRET,
  sessionSecret: process.env.SESSION_SECRET,
  siteUrl: process.env.SITE_URL
};

export function redirectUri() {
  return `${env.siteUrl}/api/callback`;
}

function sign(data) {
  return crypto
    .createHmac("sha256", env.sessionSecret)
    .update(data)
    .digest("base64url");
}

export function makeSession(user) {
  const payload = Buffer.from(
    JSON.stringify({
      user,
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000
    })
  ).toString("base64url");

  return `${payload}.${sign(payload)}`;
}

export function getSession(req) {
  const cookie = req.headers.cookie || "";
  const match = cookie.match(/lobby_session=([^;]+)/);

  if (!match) return null;

  const value = match[1];
  const parts = value.split(".");

  if (parts.length !== 2) return null;

  const [payload, signature] = parts;
  const expected = sign(payload);

  if (!crypto.timingSafeEqual(
    Buffer.from(signature),
    Buffer.from(expected)
  )) {
    return null;
  }

  try {
    const data = JSON.parse(
      Buffer.from(payload, "base64url").toString()
    );

    if (data.exp < Date.now()) return null;

    return data.user;
  } catch {
    return null;
  }
}

export function setSession(res, user) {
  const session = makeSession(user);

  res.setHeader(
    "Set-Cookie",
    `lobby_session=${session}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=604800`
  );
}

export function clearSession(res) {
  res.setHeader(
    "Set-Cookie",
    "lobby_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0"
  );
}

export async function botRequest(endpoint) {
  if (!env.botApi || !env.dashboardSecret) {
    throw new Error("Bot API not configured");
  }

  const base = env.botApi.replace(/\/$/, "");

  const response = await fetch(`${base}${endpoint}`, {
    headers: {
      "x-dashboard-secret": env.dashboardSecret
    }
  });

  if (!response.ok) {
    throw new Error(`Bot API error ${response.status}`);
  }

  return response.json();
}

export async function requireAuth(req, res) {
  const user = getSession(req);

  if (!user) {
    res.status(401).json({ error: "Login required" });
    return null;
  }

  return user;
}
