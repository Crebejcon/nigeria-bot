require('dotenv').config();
const { client } = require('./bot');
const { app } = require('./web');

const required = ['DISCORD_TOKEN', 'DISCORD_CLIENT_ID', 'DISCORD_CLIENT_SECRET', 'DISCORD_GUILD_ID', 'SESSION_SECRET'];
const missing = required.filter((key) => !process.env[key]);
if (missing.length) {
  console.error('Variáveis obrigatórias ausentes:', missing.join(', '));
  process.exit(1);
}

const port = Number(process.env.PORT || 3000);
app.listen(port, () => console.log(`Painel Nigéria disponível na porta ${port}`));
client.login(process.env.DISCORD_TOKEN);
