import { useEffect, useRef, useState } from "react";
import { ChevronLeft, User, Mail, Lock, MailCheck } from "lucide-react";
import Logo from "../components/Logo";
import { onlyCepDigits, formatCep, fetchAddressByCep } from "../utils/cep";

// Mesma lógica do PixelTechApp: usa VITE_API_URL se existir (ex.: http://localhost:5000/api)
const API_URL = import.meta.env.VITE_API_URL || "https://pixeltech-obxa.onrender.com/api";

const postJson = async (path, body) => {
  const res = await fetch(`${API_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { res, data };
};

export default function RegisterScreen({ onBack, onGoToLogin, onRegistered }) {
  // Etapas: "email" -> "code" -> "details"
  const [step, setStep] = useState("email");

  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [emailToken, setEmailToken] = useState(""); // prova de que o e-mail foi confirmado

  const [nome, setNome] = useState("");
  const [password, setPassword] = useState("");
  const [street, setStreet] = useState("");
  const [number, setNumber] = useState("");
  const [neighborhood, setNeighborhood] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [zip, setZip] = useState("");

  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0); // segundos até poder reenviar o código

  // Busca de endereço pelo CEP
  const [cepStatus, setCepStatus] = useState("idle"); // idle | loading | ok | notfound | error
  const cepRequestRef = useRef(0); // ignora respostas de consultas antigas
  const numberRef = useRef(null); // depois de preencher, o cursor vai para o Nº

  // Contagem regressiva do botão "Reenviar código"
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const cleanEmail = email.trim().toLowerCase();

  // ---------- Etapa 1: enviar o código ----------
  const handleSendCode = async () => {
    setError("");
    setInfo("");
    setLoading(true);
    try {
      const { res, data } = await postJson("/email/enviar-codigo", { email: cleanEmail });

      if (!res.ok) {
        if (res.status === 429 && data.retryAfterSeconds) {
          // Já saiu um código agora há pouco: deixa o usuário digitar o mais recente
          setCooldown(data.retryAfterSeconds);
          setStep("code");
          setInfo("Já enviamos um código há pouco. Use o mais recente que chegou no seu e-mail.");
          return;
        }
        setError(data.error || "Não foi possível enviar o código.");
        return;
      }

      setCode("");
      setCooldown(60);
      setStep("code");
      setInfo(`Enviamos um código de 6 dígitos para ${cleanEmail}.`);
    } catch (err) {
      setError("Não foi possível conectar ao servidor.");
    } finally {
      setLoading(false);
    }
  };

  // ---------- Etapa 2: confirmar o código ----------
  const handleVerifyCode = async () => {
    setError("");
    setInfo("");
    setLoading(true);
    try {
      const { res, data } = await postJson("/email/verificar-codigo", { email: cleanEmail, code });

      if (!res.ok) {
        setError(data.error || "Não foi possível verificar o código.");
        return;
      }

      setEmailToken(data.emailToken);
      setStep("details");
    } catch (err) {
      setError("Não foi possível conectar ao servidor.");
    } finally {
      setLoading(false);
    }
  };

  const handleChangeEmail = () => {
    setStep("email");
    setCode("");
    setEmailToken("");
    setError("");
    setInfo("");
  };

  // ---------- CEP: preenche rua, bairro, cidade e UF ----------
  const lookupCep = async (digits) => {
    const requestId = ++cepRequestRef.current;
    setCepStatus("loading");

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);

    try {
      const address = await fetchAddressByCep(digits, controller.signal);
      if (requestId !== cepRequestRef.current) return; // o usuário já digitou outro CEP

      if (!address) {
        setCepStatus("notfound");
        return;
      }

      // Só sobrescreve o que o CEP trouxe; o que veio vazio fica como o usuário digitou
      if (address.street) setStreet(address.street);
      if (address.neighborhood) setNeighborhood(address.neighborhood);
      if (address.city) setCity(address.city);
      if (address.state) setState(address.state.toUpperCase());

      setCepStatus("ok");
      if (numberRef.current) numberRef.current.focus();
    } catch (err) {
      if (requestId === cepRequestRef.current) setCepStatus("error");
    } finally {
      clearTimeout(timer);
    }
  };

  const handleZipChange = (e) => {
    const digits = onlyCepDigits(e.target.value);
    setZip(formatCep(digits));

    if (digits.length === 8) {
      lookupCep(digits);
    } else {
      cepRequestRef.current += 1; // cancela qualquer consulta em andamento
      setCepStatus("idle");
    }
  };

  // ---------- Etapa 3: criar a conta ----------
  const handleRegister = async () => {
    setError("");
    setInfo("");
    setLoading(true);
    try {
      const { res, data } = await postJson("/auth/register", {
        name: nome,
        email: cleanEmail,
        password,
        emailToken,
        address: { street, number, neighborhood, city, state, zip },
      });

      if (!res.ok) {
        // Token expirou (15 min) ou não confere: volta pra pedir um novo código
        if (data.error && data.error.includes("Confirmação de e-mail")) {
          setEmailToken("");
          setStep("email");
        }
        setError(data.error || "Não foi possível criar a conta.");
        return;
      }

      localStorage.setItem("pixeltech_token", data.token);
      localStorage.setItem(
        "pixeltech_user",
        JSON.stringify({
          name: data.name,
          email: data.email,
          address: data.address,
          emailVerified: data.emailVerified,
          isAdmin: Boolean(data.isAdmin),
        })
      );

      if (typeof onRegistered === "function") {
        onRegistered(data);
      } else {
        window.location.reload();
      }
    } catch (err) {
      setError("Não foi possível conectar ao servidor.");
    } finally {
      setLoading(false);
    }
  };

  const emailLooksValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail);

  return (
    <div className="screen">
      <div className="home-header-bar">
        <div className="cart-header content-wrap">
          <button
            className="icon-btn"
            onClick={step === "email" ? onBack : handleChangeEmail}
            aria-label="Voltar"
          >
            <ChevronLeft size={20} />
          </button>
          <Logo size={26} />
        </div>
      </div>

      <div className="login-wrap narrow-wrap">
        {/* ================= ETAPA 1: E-MAIL ================= */}
        {step === "email" && (
          <>
            <div className="login-icon">
              <User size={22} color="white" />
            </div>
            <h2 className="login-title">Crie sua conta</h2>
            <p className="login-sub">
              Primeiro, vamos confirmar o seu e-mail. Enviaremos um código de 6 dígitos.
            </p>

            <div className="field">
              <Mail size={16} className="field-icon" />
              <input
                type="email"
                placeholder="E-mail"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && emailLooksValid && !loading && handleSendCode()}
              />
            </div>

            {error && <p className="form-feedback error">{error}</p>}

            <button
              className="primary-btn login-submit"
              onClick={handleSendCode}
              disabled={!emailLooksValid || loading}
            >
              {loading ? "Enviando..." : "Enviar código"}
            </button>

            <p className="login-alt">
              Já tem conta? <span className="login-link" onClick={onGoToLogin}>Entrar</span>
            </p>
          </>
        )}

        {/* ================= ETAPA 2: CÓDIGO ================= */}
        {step === "code" && (
          <>
            <div className="login-icon">
              <MailCheck size={22} color="white" />
            </div>
            <h2 className="login-title">Confirme seu e-mail</h2>
            <p className="login-sub">
              Digite o código enviado para <strong>{cleanEmail}</strong>. Ele vale por 10 minutos.
              Se não achar, olhe a caixa de spam.
            </p>

            <div className="field">
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="000000"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                onKeyDown={(e) => e.key === "Enter" && code.length === 6 && !loading && handleVerifyCode()}
                style={{ letterSpacing: "6px", textAlign: "center", fontSize: "18px" }}
              />
            </div>

            {error && <p className="form-feedback error">{error}</p>}
            {info && <p className="form-feedback success">{info}</p>}

            <button
              className="primary-btn login-submit"
              onClick={handleVerifyCode}
              disabled={code.length !== 6 || loading}
            >
              {loading ? "Verificando..." : "Confirmar código"}
            </button>

            <p className="login-alt">
              Não recebeu?{" "}
              {cooldown > 0 ? (
                <span style={{ opacity: 0.6 }}>Reenviar em {cooldown}s</span>
              ) : (
                <span className="login-link" onClick={loading ? undefined : handleSendCode}>
                  Reenviar código
                </span>
              )}
            </p>
            <p className="login-alt">
              <span className="login-link" onClick={handleChangeEmail}>Trocar e-mail</span>
            </p>
          </>
        )}

        {/* ================= ETAPA 3: DADOS DA CONTA ================= */}
        {step === "details" && (
          <>
            <div className="login-icon">
              <User size={22} color="white" />
            </div>
            <h2 className="login-title">Quase lá!</h2>
            <p className="login-sub">
              E-mail confirmado ✔ Agora complete os dados da sua conta.
            </p>

            <div className="field">
              <Mail size={16} className="field-icon" />
              <input type="email" value={cleanEmail} disabled />
            </div>

            <div className="field">
              <User size={16} className="field-icon" />
              <input
                type="text"
                placeholder="Nome completo"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
              />
            </div>

            <div className="field">
              <Lock size={16} className="field-icon" />
              <input
                type="password"
                placeholder="Crie uma senha"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <p className="section-label">Endereço de entrega</p>

            <div className="field">
              <input
                type="text"
                inputMode="numeric"
                autoComplete="postal-code"
                placeholder="CEP (preenche o endereço sozinho)"
                maxLength={9}
                value={zip}
                onChange={handleZipChange}
              />
            </div>
            {cepStatus === "loading" && (
              <p style={{ fontSize: "0.82rem", color: "#71717A", margin: "-4px 0 10px" }}>
                Buscando endereço...
              </p>
            )}
            {cepStatus === "ok" && (
              <p className="form-feedback success">Endereço preenchido. Confira e informe o número.</p>
            )}
            {cepStatus === "notfound" && (
              <p className="form-feedback error">CEP não encontrado. Preencha o endereço manualmente.</p>
            )}
            {cepStatus === "error" && (
              <p className="form-feedback error">
                Não foi possível buscar o CEP agora. Preencha o endereço manualmente.
              </p>
            )}

            <div className="field-row">
              <div className="field field-grow">
                <input
                  type="text"
                  placeholder="Rua"
                  value={street}
                  onChange={(e) => setStreet(e.target.value)}
                />
              </div>
              <div className="field field-small">
                <input
                  ref={numberRef}
                  type="text"
                  placeholder="Nº"
                  value={number}
                  onChange={(e) => setNumber(e.target.value)}
                />
              </div>
            </div>

            <div className="field">
              <input
                type="text"
                placeholder="Bairro"
                value={neighborhood}
                onChange={(e) => setNeighborhood(e.target.value)}
              />
            </div>

            <div className="field-row">
              <div className="field field-grow">
                <input
                  type="text"
                  placeholder="Cidade"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                />
              </div>
              <div className="field field-small">
                <input
                  type="text"
                  placeholder="UF"
                  maxLength={2}
                  value={state}
                  onChange={(e) => setState(e.target.value.toUpperCase())}
                />
              </div>
            </div>

            {error && <p className="form-feedback error">{error}</p>}

            <button
              className="primary-btn login-submit"
              onClick={handleRegister}
              disabled={!nome || !password || loading}
            >
              {loading ? "Criando..." : "Criar conta e continuar"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}