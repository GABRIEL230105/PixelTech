const mongoose = require("mongoose");

const emailCodeSchema = new mongoose.Schema({
  email: { type: String, required: true, lowercase: true, trim: true },
  purpose: { type: String, enum: ["verify_email"], default: "verify_email" },
  codeHash: { type: String, required: true }, // nunca guardamos o código puro
  attempts: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true },
  createdAt: { type: Date, default: Date.now },
});

// Um código ativo por email+finalidade (reenviar substitui o anterior)
emailCodeSchema.index({ email: 1, purpose: 1 }, { unique: true });

// O MongoDB apaga o documento sozinho quando expiresAt passa
emailCodeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model("EmailCode", emailCodeSchema);