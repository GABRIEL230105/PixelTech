# ⚡ PixelTech — E-commerce Full-Stack de Tecnologia & Setup

Aplicação web full-stack de e-commerce voltada para periféricos, áudio, energia e acessórios de setup. O sistema conta com vitrine interativa, carrinho de compras, autenticação com verificação por e-mail via **Brevo**, pagamentos integrados via **Mercado Pago (Pix e Checkout)**, painel administrativo com **CRUD completo de produtos**, ambiente local containerizado com **Docker** e deploy em produção na **Vercel** e no **Render**.

## 🌐 Ambientes em Produção

* **Frontend (Vercel):** `https://pixel-tech-chi.vercel.app/` — Hospedagem da aplicação React/Vite com build otimizado, CDN global e HTTPS automático.

* **Backend API (Render):** `https://pixeltech-obxa.onrender.com` — Servidor Node.js/Express conectado ao banco de dados em nuvem (MongoDB Atlas), responsável pela API REST, autenticação JWT, automação de e-mails com Brevo e integração com Mercado Pago.

## 🚀 Funcionalidades Principais

* **Vitrine e Catálogo Dinâmico:** Exibição de produtos com busca em tempo real, filtro por categorias (*Tudo*, *Áudio*, *Periféricos*, *Energia* e *Acessórios*), modal de especificações e carrinho de compras.

* **Automação de E-mails com Brevo:** Disparo automatizado de e-mails transacionais e códigos de verificação (**OTP**) para autenticação, cadastro e comunicação com clientes.

* **Pagamentos Online:** Geração de cobranças via **Pix** e preferências de pagamento integradas à API do **Mercado Pago**.

* **Painel Administrativo Protegido:** Acesso restrito por **JWT** e validação de e-mail administrador (`ADMIN_EMAIL`), permitindo:

  * **Produtos:** Cadastrar, listar, editar e excluir itens do catálogo (com *seed* automático dos 80 produtos iniciais).

  * **Pedidos:** Acompanhar status e detalhes das compras realizadas.

  * **Leads e Clientes:** Consultar contatos captados e usuários cadastrados.

* **Segurança e Monitoramento:** Proteção de cabeçalhos HTTP com `helmet`, controle de taxa de requisições (`express-rate-limit`) e rastreamento de erros em tempo real com **Sentry**.

## 🛠️ Stack Tecnológica

### Frontend

* **React** + **Vite**

* **Lucide React** (ícones) e **CSS3** modular (`pixeltech.css`)

* **Deploy:** Vercel

### Backend

* **Node.js** + **Express**

* **JWT (`jsonwebtoken`)** para autenticação e controle de acesso

* **Helmet** & **Express Rate Limit** para segurança da API

* **Sentry (`@sentry/node`)** para monitoramento de falhas e performance

* **Deploy:** Render

### Banco de Dados e Integrações

* **MongoDB** + **Mongoose** (modelagem de `Product`, `Order`, `User` e `Lead`)

* **Brevo** (automação e envio de e-mails transacionais / OTP)

* **Mercado Pago** (processamento de pagamentos e Pix)

* **Docker** & **Docker Compose** (padronização do ambiente local)

## 📁 Estrutura do Projeto

```
PixelTech/
├── backend/
│   ├── middleware/        # Tratamento global de erros (errorHandler)
│   ├── models/            # Schemas Mongoose (Product, Order, User, Lead)
│   ├── routes/            # Rotas da API (auth, otp, orders, payments, leads)
│   ├── seed/              # Catálogo inicial com 80 produtos (initialProducts.js)
│   ├── app.js             # Configuração do Express, middlewares e CRUD de produtos
│   ├── server.js          # Inicialização do servidor e conexão com MongoDB
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── components/    # Telas (Home, Cart, Login, Register, Confirm, Consulta)
│   │   ├── data/          # Dados de referência dos produtos
│   │   ├── styles/        # Estilização da aplicação
│   │   ├── utils/         # Funções auxiliares (formatação BRL)
│   │   └── PixelTechApp.jsx
│   └── Dockerfile
└── docker-compose.yml     # Orquestração dos containers (frontend, backend e mongo)

```

## ⚙️ Configuração das Variáveis de Ambiente

### Backend (`.env` local ou Environment no Render)

```
PORT=5000
MONGO_URI=mongodb://mongo:27017/pixeltech
JWT_SECRET=sua_chave_secreta_jwt
ADMIN_EMAIL=seu_email_admin@dominio.com

# Automação de E-mails (Brevo)
BREVO_API_KEY=sua_chave_api_brevo
BREVO_SENDER_EMAIL=seu_remetente_verificado@dominio.com
BREVO_SENDER_NAME=PixelTech

# Pagamentos (Mercado Pago)
MP_ACCESS_TOKEN=seu_access_token_mercadopago
MP_VERIFY_SIGNATURE=false

# Monitoramento (Opcional)
SENTRY_DSN=

```

*(Caso utilize o relay SMTP do Brevo via Nodemailer no código, configure também `SMTP_HOST=smtp-relay.brevo.com`, `SMTP_PORT=587`, `SMTP_USER` e `SMTP_PASS`.)*

### Frontend (`.env` local ou Environment Variables na Vercel)

* **Desenvolvimento local:**

  ```
  VITE_API_URL=http://localhost:5000/api
  
  ```

* **Produção (Vercel):**

  ```
  VITE_API_URL=https://pixeltech-obxa.onrender.com/api
  
  ```

## ☁️ Arquitetura de Deploy (Vercel + Render)

1. **Frontend na Vercel (`https://pixel-tech-chi.vercel.app/`):**

   * Conectado ao repositório Git com diretório raiz configurado em `frontend/`.

   * Executa `npm run build` via Vite e publica os arquivos estáticos com `VITE_API_URL` apontando para a API no Render.

2. **Backend no Render (`https://pixeltech-obxa.onrender.com`):**

   * Conectado ao repositório Git com diretório raiz configurado em `backend/` (comando `npm start`).

   * Conecta-se ao MongoDB em nuvem via `MONGO_URI` e expõe os endpoints REST sob HTTPS.

   * *Observação:* Em instâncias gratuitas do Render, o servidor hiberna após inatividade e pode levar alguns segundos para responder na primeira requisição (*cold start*).

## ▶️ Como Executar Localmente

### Opção 1: Com Docker Compose (Recomendado)

Na raiz do projeto, suba todos os containers (Frontend, Backend e MongoDB):

```
docker compose up -d --build

```

* **Frontend:** `http://localhost:5173`

* **Backend (Health Check):** `http://localhost:5000/api/health`

Na primeira inicialização com o banco vazio, o servidor importa automaticamente os **80 produtos iniciais** para o MongoDB.

### Opção 2: Execução Manual (Sem Docker)

1. **Inicie o Backend:**

   ```
   cd backend
   npm install
   npm start
   
   ```

2. **Inicie o Frontend (em outro terminal):**

   ```
   cd frontend
   npm install
   npm run dev
   
   ```

## 🔌 Principais Endpoints da API

| Método | Rota | Acesso | Descrição | 
| ----- | ----- | ----- | ----- | 
| `GET` | `/api/health` | Público | Verifica o status da API e da conexão com o MongoDB | 
| `POST` | `/api/auth/register` | Público | Cadastra um novo cliente | 
| `POST` | `/api/auth/login` | Público | Autentica o usuário e retorna o token JWT | 
| `POST` | `/api/otp` | Público | Dispara código de verificação por e-mail via Brevo | 
| `GET` | `/api/products` | Público | Lista todos os produtos disponíveis na vitrine | 
| `POST` | `/api/products` | Admin | Cadastra um novo produto no catálogo | 
| `PUT` | `/api/products/:id` | Admin | Atualiza os dados de um produto existente | 
| `DELETE` | `/api/products/:id` | Admin | Remove um produto do catálogo | 
| `POST` | `/api/products/seed` | Admin | Importa os produtos padrão caso ainda não existam no banco | 
| `POST` | `/api/orders` | Autenticado | Cria um novo pedido a partir do carrinho | 
| `POST` | `/api/payments/pix` | Autenticado | Gera cobrança Pix para o pedido | 
| `GET` | `/api/consulta` | Admin | Retorna pedidos, produtos, leads e clientes para o painel | 

## 🔐 Acesso ao Painel Administrativo

1. Cadastre uma conta utilizando exatamente o mesmo e-mail configurado na variável `ADMIN_EMAIL` do backend.

2. Na tela inicial da loja, clique no botão **Administrador** no cabeçalho superior.

3. Faça login com suas credenciais para gerenciar produtos, pedidos, leads e clientes.