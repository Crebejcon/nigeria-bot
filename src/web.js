const express = require('express');
const { randomBytes, timingSafeEqual } = require('node:crypto');
const session = require('express-session');
const SQLiteStoreFactory = require('connect-sqlite3');
const path = require('node:path');
const db = require('./database');
const { isAdmin } = require('./config');

const SQLiteStore = SQLiteStoreFactory(session);
const app = express();
app.set('trust proxy', 1);
app.use(express.urlencoded({ extended: false }));
app.use(session({
  store: new SQLiteStore({ db: 'sessions.sqlite', dir: path.resolve('data') }),
  secret: process.env.SESSION_SECRET || 'development-only-change-this-secret',
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 1000 * 60 * 60 * 8
  }
}));

const baseUrl = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
const oauthRedirect = `${baseUrl}/auth/discord/callback`;

function requireAdmin(req, res, next) {
  if (!req.session.user) return res.redirect('/auth/discord');
  if (!req.session.user.isAdmin) return res.status(403).send('Acesso restrito aos cargos 00, 01, 02, Recrutador e ADM.');
  next();
}

app.get('/health', (_req, res) => res.json({ ok: true, service: 'nigeria-bot' }));

app.get('/auth/discord', (req, res) => {
  const state = randomBytes(24).toString('hex');
  req.session.oauthState = state;
  const params = new URLSearchParams({
    client_id: process.env.DISCORD_CLIENT_ID || '',
    redirect_uri: oauthRedirect,
    response_type: 'code',
    scope: 'identify guilds.members.read',
    state
  });
  res.redirect(`https://discord.com/oauth2/authorize?${params}`);
});

app.get('/auth/discord/callback', async (req, res) => {
  try {
    if (!req.query.code) return res.status(400).send('Código OAuth ausente.');
    const receivedState = String(req.query.state || '');
    const expectedState = String(req.session.oauthState || '');
    if (!expectedState || receivedState.length !== expectedState.length || !timingSafeEqual(Buffer.from(receivedState), Buffer.from(expectedState))) {
      return res.status(400).send('Validação de segurança OAuth falhou. Inicie o login novamente.');
    }
    delete req.session.oauthState;
    const tokenResponse = await fetch('https://discord.com/api/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: process.env.DISCORD_CLIENT_ID || '',
        client_secret: process.env.DISCORD_CLIENT_SECRET || '',
        grant_type: 'authorization_code',
        code: String(req.query.code),
        redirect_uri: oauthRedirect
      })
    });
    if (!tokenResponse.ok) throw new Error('Falha ao autenticar no Discord.');
    const token = await tokenResponse.json();
    const userResponse = await fetch('https://discord.com/api/users/@me', {
      headers: { Authorization: `Bearer ${token.access_token}` }
    });
    if (!userResponse.ok) throw new Error('Não foi possível obter o usuário Discord.');
    const user = await userResponse.json();

    const memberResponse = await fetch(`https://discord.com/api/users/@me/guilds/${process.env.DISCORD_GUILD_ID}/member`, {
      headers: { Authorization: `Bearer ${token.access_token}` }
    });
    if (!memberResponse.ok) throw new Error('Entre no servidor da Nigéria e tente novamente.');
    const guildMember = await memberResponse.json();
    const adminRoleIds = [
      process.env.ROLE_ADMIN_00_ID, process.env.ROLE_ADMIN_01_ID,
      process.env.ROLE_ADMIN_02_ID, process.env.ROLE_RECRUITER_ID,
      process.env.ROLE_ADM_ID
    ].filter(Boolean);
    await new Promise((resolve, reject) => req.session.regenerate((error) => error ? reject(error) : resolve()));
    req.session.user = {
      id: user.id,
      username: user.username,
      avatar: user.avatar,
      isAdmin: adminRoleIds.some((id) => guildMember.roles.includes(id))
    };
    res.redirect('/');
  } catch (error) {
    console.error('OAuth error:', error.message);
    res.status(401).send('Não foi possível entrar. Confira as configurações OAuth2 e tente novamente.');
  }
});

app.get('/logout', (req, res) => req.session.destroy(() => res.redirect('/')));

app.get('/', (req, res) => {
  if (!req.session.user) {
    return res.send(`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Nigéria • Painel</title><link rel="stylesheet" href="/style.css"><body><main class="login"><div class="mark">N</div><p class="eyebrow">GESTÃO INTERNA</p><h1>Nigéria <span>Bot</span></h1><p class="muted">Organização, turnos e atividade da facção em um só lugar.</p><a class="button" href="/auth/discord">Entrar com Discord</a><small>Acesso administrativo protegido por cargos do servidor.</small></main></body></html>`);
  }
  if (!req.session.user.isAdmin) return res.status(403).send('Seu Discord não possui um dos cargos administrativos autorizados.');
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/api/summary', requireAdmin, (_req, res) => {
  const members = db.prepare('SELECT COUNT(*) AS total FROM members').get().total;
  const shifts = db.prepare('SELECT shift_name, COUNT(*) AS total FROM shifts GROUP BY shift_name').all();
  const recent = db.prepare(`SELECT a.action, a.details, a.created_at, m.display_name
    FROM activity a LEFT JOIN members m ON m.discord_id=a.discord_id
    ORDER BY a.id DESC LIMIT 12`).all();
  res.json({ members, shifts, recent });
});

app.get('/api/members', requireAdmin, (_req, res) => {
  res.json(db.prepare(`SELECT m.discord_id, m.display_name, m.username, m.registered_at, s.shift_name
    FROM members m LEFT JOIN shifts s ON s.discord_id=m.discord_id
    ORDER BY m.display_name COLLATE NOCASE`).all());
});

app.use('/style.css', express.static(path.join(__dirname, 'public', 'style.css')));
app.use('/app.js', express.static(path.join(__dirname, 'public', 'app.js')));

module.exports = { app };
