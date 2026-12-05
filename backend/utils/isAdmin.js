// Diz se um e-mail é o do administrador da loja (definido em ADMIN_EMAIL no .env).
// É a mesma regra que o seu requireAdmin do app.js já usa.
const isAdminEmail = (email) => {
  const admin = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  return Boolean(admin) && String(email || "").trim().toLowerCase() === admin;
};

module.exports = { isAdminEmail };