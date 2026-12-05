const express = require("express");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const rateLimit = require("express-rate-limit");
const EmailCode = require("../models/EmailCode");
const User = require("../models/User");
const { sendVerificationCode } = require("../services/emailService");

const router = express.Router();

const CODE_TTL_MS = 10 * 60 * 1000; // código vale 10 min
const RESEND_COOLDOWN_MS = 60 * 1000; // 1 reenvio por minuto
const MAX_ATTEMPTS = 5;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// HMAC com segredo do servidor: se o banco vazar, os códigos não saem de graça
const hashCode = (email, code) =>
  crypto
    .createHmac("sha256", process.env.EMAIL_CODE_SECRET)
    .update(`${email}:${code}`)
    .digest("hex");

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Muitas tentativas. Aguarde alguns minutos." },
});

// POST /api/email/enviar-codigo  { email }
router.post("/enviar-codigo", limiter, async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  if (!EMAIL_RE.test(email)) {
    return res.status(400).json({ error: "Email inválido." });
  }

  try {
    // Código só para quem ainda não tem conta (confirmação acontece no cadastro)
    const jaTemConta = await User.exists({ email });
    if (jaTemConta) {
      return res.status(400).json({ error: "Já existe uma conta com esse e-mail." });
    }

    const existing = await EmailCode.findOne({ email, purpose: "verify_email" });
    if (existing) {
      const wait = RESEND_COOLDOWN_MS - (Date.now() - existing.createdAt.getTime());
      if (wait > 0) {
        return res.status(429).json({
          error: "Aguarde antes de pedir outro código.",
          retryAfterSeconds: Math.ceil(wait / 1000),
        });
      }
    }

    const code = String(crypto.randomInt(0, 1000000)).padStart(6, "0");

    await EmailCode.findOneAndUpdate(
      { email, purpose: "verify_email" },
      {
        codeHash: hashCode(email, code),
        attempts: 0,
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + CODE_TTL_MS),
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    try {
      await sendVerificationCode(email, code);
    } catch (err) {
      console.error("Falha ao enviar código:", err.message);
      await EmailCode.deleteOne({ email, purpose: "verify_email" });
      return res.status(502).json({ error: "Não foi possível enviar o email agora. Tente de novo." });
    }

    return res.json({ ok: true, expiresInSeconds: CODE_TTL_MS / 1000 });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Erro interno." });
  }
});

// POST /api/email/verificar-codigo  { email, code }
router.post("/verificar-codigo", limiter, async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const code = String(req.body?.code || "").trim();

  if (!EMAIL_RE.test(email) || !/^\d{6}$/.test(code)) {
    return res.status(400).json({ error: "Dados inválidos." });
  }

  try {
    // Incrementa ANTES de comparar (atômico): impede disparar várias tentativas em paralelo
    const doc = await EmailCode.findOneAndUpdate(
      { email, purpose: "verify_email", expiresAt: { $gt: new Date() } },
      { $inc: { attempts: 1 } },
      { new: true }
    );

    if (!doc) {
      return res.status(400).json({ error: "Código inválido ou expirado." });
    }

    if (doc.attempts > MAX_ATTEMPTS) {
      await EmailCode.deleteOne({ _id: doc._id });
      return res.status(429).json({ error: "Tentativas esgotadas. Peça um novo código." });
    }

    const expected = Buffer.from(doc.codeHash, "hex");
    const received = Buffer.from(hashCode(email, code), "hex");
    const ok = expected.length === received.length && crypto.timingSafeEqual(expected, received);

    if (!ok) {
      return res.status(400).json({
        error: "Código incorreto.",
        attemptsLeft: Math.max(0, MAX_ATTEMPTS - doc.attempts),
      });
    }

    await EmailCode.deleteOne({ _id: doc._id }); // código de uso único

    // Prova de que este email foi confirmado: o /api/auth/register exige este token.
    // Assinado com EMAIL_CODE_SECRET (e não com o JWT_SECRET do login) de propósito.
    const emailToken = jwt.sign(
      { email, purpose: "email_verified" },
      process.env.EMAIL_CODE_SECRET,
      { expiresIn: "15m" }
    );

    return res.json({ ok: true, verified: true, emailToken });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Erro interno." });
  }
});

module.exports = router;