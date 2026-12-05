const { isAdminEmail } = require("../utils/isAdmin");

// Use SEMPRE depois do protect: router.patch("/x", protect, adminOnly, handler)
module.exports = function adminOnly(req, res, next) {
  if (!req.user || !isAdminEmail(req.user.email)) {
    return res.status(403).json({ error: "Acesso restrito ao administrador da loja." });
  }
  next();
};