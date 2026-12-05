const jwt = require("jsonwebtoken");
const User = require("../models/User");
const generateToken = require("../utils/generateToken");
const { sendError } = require("../middleware/errorHandler");
const { isAdminEmail } = require("../utils/isAdmin");

const isText = (v) => typeof v === "string" && v.trim() !== "";

module.exports = {
  // POST /api/auth/register
  async register(req, res) {
    const { name, email, password, address, emailToken } = req.body;

    // Só texto: objetos como { "$ne": null } nunca podem chegar numa busca do banco
    if (!isText(name) || !isText(email) || !isText(password)) {
      return res.status(400).json({ error: "Preencha nome, e-mail e senha." });
    }

    const normalizedEmail = email.trim().toLowerCase();

    // NOVO: o e-mail precisa ter sido confirmado por código antes de criar a conta.
    // O emailToken é emitido por POST /api/email/verificar-codigo (vale 15 min).
    if (!isText(emailToken)) {
      return res.status(400).json({ error: "Confirme seu e-mail com o código antes de criar a conta." });
    }
    try {
      const payload = jwt.verify(emailToken, process.env.EMAIL_CODE_SECRET);
      if (payload.purpose !== "email_verified" || payload.email !== normalizedEmail) {
        throw new Error("token não bate com o e-mail");
      }
    } catch (err) {
      return res
        .status(400)
        .json({ error: "Confirmação de e-mail inválida ou expirada. Peça um novo código." });
    }

    try {
      const userExists = await User.findOne({ email: normalizedEmail });
      if (userExists) {
        return res.status(400).json({ error: "Já existe uma conta com esse e-mail." });
      }

      const user = await User.create({
        name,
        email: normalizedEmail,
        password,
        address,
        emailVerified: true, // NOVO: chegou aqui, então o código foi confirmado
      });

      res.status(201).json({
        _id: user._id,
        name: user.name,
        email: user.email,
        emailVerified: user.emailVerified,
        isAdmin: isAdminEmail(user.email), // NOVO: o front usa pra mostrar o painel admin
        address: user.address,
        token: generateToken(user._id),
      });
    } catch (error) {
      sendError(res, error, "Erro ao criar a conta.");
    }
  },

  // POST /api/auth/login
  async login(req, res) {
    const { email, password } = req.body;

    if (!isText(email) || !isText(password)) {
      return res.status(400).json({ error: "Informe e-mail e senha." });
    }

    try {
      const user = await User.findOne({ email });
      if (!user) {
        return res.status(400).json({ error: "E-mail ou senha inválidos." });
      }

      const isMatch = await user.matchPassword(password);
      if (!isMatch) {
        return res.status(400).json({ error: "E-mail ou senha inválidos." });
      }

      res.status(200).json({
        _id: user._id,
        name: user.name,
        email: user.email,
        emailVerified: user.emailVerified,
        isAdmin: isAdminEmail(user.email), // NOVO: o front usa pra mostrar o painel admin
        address: user.address,
        token: generateToken(user._id),
      });
    } catch (error) {
      sendError(res, error, "Erro ao fazer login.");
    }
  },

  // GET /api/auth/me (rota protegida, exige token)
  async me(req, res) {
    res.json({ ...req.user.toObject(), isAdmin: isAdminEmail(req.user.email) });
  },
};