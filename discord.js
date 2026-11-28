import {
  Client,
  GatewayIntentBits,
  Events
} from "discord.js";
import express from "express";
import fs from "node:fs";
import path from "node:path";

const TOKEN = process.env.DISCORD_BOT_TOKEN;
const DASHBOARD_SECRET = process.env.DASHBOARD_SECRET;
const PORT = process.env.PORT || 3000;

if (!TOKEN || !DASHBOARD_SECRET) {
  console.error("Missing required environment variables.");
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ]
});

const app = express();
app.use(express.json());

const DATA_DIR = process.env.DATA_DIR || "./data";
const XP_FILE = path.join(DATA_DIR, "xp.json");

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

if (!fs.existsSync(XP_FILE)) {
  fs.writeFileSync(XP_FILE, JSON.stringify({}));
}

function loadXP() {
  try {
    return JSON.parse(fs.readFileSync(XP_FILE, "utf8"));
  } catch {
    return {};
  }
}

function saveXP(data) {
  fs.writeFileSync(XP_FILE, JSON.stringify(data, null, 2));
}

let xpData = loadXP();

function getLevel(xp) {
  return Math.floor(Math.sqrt(xp / 100));
}

function authorized(req, res, next) {
  const supplied = req.headers["x-dashboard-secret"];

  if (!supplied || supplied !== DASHBOARD_SECRET) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  next();
}

function getGuildId(req, res) {
  const guildId = req.query.guildId;

  if (!guildId || !/^\d{17,20}$/.test(guildId)) {
    res.status(400).json({ error: "Valid guildId required" });
    return null;
  }

  return guildId;
}

async function getGuild(guildId) {
  return client.guilds.fetch(guildId);
}

/* HEALTH */

app.get("/health", (req, res) => {
  res.json({
    online: client.isReady(),
    name: client.user?.tag || null
  });
});

/* SERVER INSTALLATION CHECK */

app.get("/check", authorized, async (req, res) => {
  try {
    const guildId = getGuildId(req, res);
    if (!guildId) return;

    if (!client.isReady()) {
      return res.status(503).json({
        installed: false,
        error: "Bot is not ready"
      });
    }

    const guild = await client.guilds.fetch(guildId);

    res.json({
      installed: true,
      guildId: guild.id,
      name: guild.name
    });
  } catch {
    res.status(404).json({
      installed: false,
      error: "Lobby is not in this server"
    });
  }
});

/* DASHBOARD */

app.get("/dashboard", authorized, async (req, res) => {
  try {
    if (!client.isReady()) {
      return res.status(503).json({ error: "Bot not ready" });
    }

    const guildId = getGuildId(req, res);
    if (!guildId) return;

    const guild = await getGuild(guildId);
    await guild.fetch();

    res.json({
      online: true,
      guild: {
        id: guild.id,
        name: guild.name,
        icon: guild.iconURL({ size: 256 }),
        members: guild.memberCount
      },
      bot: {
        id: client.user.id,
        tag: client.user.tag,
        avatar: client.user.displayAvatarURL()
      },
      uptime: process.uptime()
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Failed to load dashboard" });
  }
});

/* CHANNELS */

app.get("/channels", authorized, async (req, res) => {
  try {
    const guildId = getGuildId(req, res);
    if (!guildId) return;

    const guild = await getGuild(guildId);
    const channels = await guild.channels.fetch();

    res.json(
      channels
        .filter(channel => channel !== null)
        .map(channel => ({
          id: channel.id,
          name: channel.name,
          type: channel.type,
          parentId: channel.parentId
        }))
    );
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Failed to load channels" });
  }
});

/* ROLES */

app.get("/roles", authorized, async (req, res) => {
  try {
    const guildId = getGuildId(req, res);
    if (!guildId) return;

    const guild = await getGuild(guildId);
    const roles = await guild.roles.fetch();

    res.json(
      roles.map(role => ({
        id: role.id,
        name: role.name,
        color: role.hexColor,
        position: role.position,
        members: role.members.size
      }))
    );
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Failed to load roles" });
  }
});

/* MEMBERS */

app.get("/members", authorized, async (req, res) => {
  try {
    const guildId = getGuildId(req, res);
    if (!guildId) return;

    const guild = await getGuild(guildId);
    const members = await guild.members.fetch({ limit: 100 });

    res.json(
      members.map(member => ({
        id: member.id,
        username: member.user.username,
        displayName: member.displayName,
        avatar: member.displayAvatarURL(),
        bot: member.user.bot,
        joinedAt: member.joinedAt
      }))
    );
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Failed to load members" });
  }
});

/* LEADERBOARD */

app.get("/leaderboard", authorized, async (req, res) => {
  try {
    const guildId = getGuildId(req, res);
    if (!guildId) return;

    const guild = await getGuild(guildId);

    const rows = Object.entries(xpData)
      .filter(([key]) => key.startsWith(`${guildId}:`))
      .map(([key, value]) => ({
        userId: key.split(":")[1],
        xp: value.xp || 0,
        level: getLevel(value.xp || 0)
      }))
      .sort((a, b) => b.xp - a.xp)
      .slice(0, 100);

    const enriched = await Promise.all(
      rows.map(async row => {
        try {
          const member = await guild.members.fetch(row.userId);

          return {
            ...row,
            username: member.user.username,
            displayName: member.displayName,
            avatar: member.displayAvatarURL()
          };
        } catch {
          return row;
        }
      })
    );

    res.json(enriched);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Failed to load leaderboard" });
  }
});

/* XP */

app.get("/xp/:userId", authorized, (req, res) => {
  const guildId = getGuildId(req, res);
  if (!guildId) return;

  const key = `${guildId}:${req.params.userId}`;
  const entry = xpData[key] || { xp: 0 };

  res.json({
    xp: entry.xp,
    level: getLevel(entry.xp)
  });
});

app.post("/xp/:userId", authorized, (req, res) => {
  const guildId = getGuildId(req, res);
  if (!guildId) return;

  const key = `${guildId}:${req.params.userId}`;
  const amount = Number(req.body.amount);

  if (!Number.isFinite(amount) || amount < 0 || amount > 100000) {
    return res.status(400).json({ error: "Invalid XP amount" });
  }

  xpData[key] ||= { xp: 0 };
  xpData[key].xp += amount;

  saveXP(xpData);

  res.json({
    xp: xpData[key].xp,
    level: getLevel(xpData[key].xp)
  });
});

/* START */

app.listen(PORT, () => {
  console.log(`Dashboard bot API listening on ${PORT}`);
});

client.once(Events.ClientReady, readyClient => {
  console.log(`Bot ready: ${readyClient.user.tag}`);
});

client.on(Events.MessageCreate, message => {
  if (!message.guildId || message.author.bot) {
    return;
  }

  const key = `${message.guildId}:${message.author.id}`;
  const now = Date.now();

  xpData[key] ||= { xp: 0, lastMessage: 0 };

  if (now - xpData[key].lastMessage < 60_000) {
    return;
  }

  xpData[key].lastMessage = now;
  xpData[key].xp += Math.floor(Math.random() * 11) + 10;

  saveXP(xpData);
});

client.login(TOKEN);
