import { getSession } from "./_lib.js";

export default async function handler(req, res) {
  const user = getSession(req);

  if (!user) {
    return res.status(401).json({ loggedIn: false });
  }

  res.status(200).json({
    loggedIn: true,
    user,
    guilds: user.guilds || []
  });
}
