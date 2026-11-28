
import { getSession } from "./_lib.js";

export default async function handler(req, res) {
  const user = getSession(req);

  if (!user) {
    return res.status(401).json({ loggedIn: false });
  }

  res.json({
    loggedIn: true,
    user
  });
}
