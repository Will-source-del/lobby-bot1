import crypto from "node:crypto";

export const env = {
  clientId: process.env.DISCORD_CLIENT_ID,
  clientSecret: process.env.DISCORD_CLIENT_SECRET,
  guildId: process.env.DISCORD_GUILD_ID,
  botApiUrl: process.env.BOT_API_URL,
  dashboardSecret: process.env.DASHBOARD_SECRET,
  sessionSecret: process.env.SESSION_SECRET,
  siteUrl: process.env.SITE_URL
};

export function redirectUri() {
  return `${env.siteUrl}/api/callback`;
}

function sign(value) {
  return crypto
    .createHmac("sha256", env.sessionSecret || "")
    .update(value)
    .digest("base64url");
}

function makeSession(user) {
  const payload = Buffer.from(
    JSON.stringify({
      user,
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000
    })
  ).toString("base64url");

  return `${payload}.${sign(payload)}`;
}

export function getSession(req) {
  try {
    if (!env.sessionSecret) return null;

    const cookie = req.headers.cookie || "";
    const match = cookie.match(/(?:^|;\s*)lobby_session=([^;]+)/);

    if (!match) return null;

    const token = decodeURIComponent(match[1]);
    const parts = token.split(".");

    if (parts.length !== 2) return null;

    const [payload, signature] = parts;
    const expected = sign(payload);

    const suppliedBuffer = Buffer.from(signature);
    const expectedBuffer = Buffer.from(expected);

    if (suppliedBuffer.length !== expectedBuffer.length) {
      return null;
    }

    if (!crypto.timingSafeEqual(suppliedBuffer, expectedBuffer)) {
      return null;
    }

    const data = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    );

    if (!data.user || !data.exp || data.exp < Date.now()) {
      return null;
    }

    return data.user;
  } catch {
    return null;
  }
}

export function setSession(res, user) {
  const token = makeSession(user);

  res.setHeader(
    "Set-Cookie",
    `lobby_session=${encodeURIComponent(token)}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=604800`
  );
}

export function clearSession(res) {
  res.setHeader(
    "Set-Cookie",
    "lobby_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0"
  );
}

export function requireAuth(req, res) {
  const user = getSession(req);

  if (!user) {
    res.status(401).json({ error: "Not logged in" });
    return null;
  }

  return user;
}

export function requireGuildAccess(req, res, guildId) {
  const user = requireAuth(req, res);
  if (!user) return null;

  const guild = (user.guilds || []).find(
    item => item.id === guildId
  );

  if (!guild) {
    res.status(403).json({
      error: "You do not have permission to manage this server"
    });
    return null;
  }

  return guild;
}

export async function botRequest(endpoint) {
  if (!env.botApiUrl || !env.dashboardSecret) {
    throw new Error("Bot API configuration missing");
  }

  const base = env.botApiUrl.replace(/\/+$/, "");
  const path = endpoint.startsWith("/")
    ? endpoint
    : `/${endpoint}`;

  const response = await fetch(`${base}${path}`, {
    headers: {
      "x-dashboard-secret": env.dashboardSecret
    }
  });

  if (!response.ok) {
    throw new Error(`Bot API returned ${response.status}`);
  }

  return response.json();
}
