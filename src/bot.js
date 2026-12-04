const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  Client,
  Events,
  GatewayIntentBits,
  PermissionFlagsBits,
  SlashCommandBuilder
} = require('discord.js');
const db = require('./database');
const { roleIds, hasRole, isAdmin } = require('./config');

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers]
});

const commands = [
  new SlashCommandBuilder()
    .setName('turnos')
    .setDescription('Publica o painel para os membros escolherem seu turno.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  new SlashCommandBuilder()
    .setName('nigeria-status')
    .setDescription('Mostra um resumo da organização interna.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
];

client.once(Events.ClientReady, async (readyClient) => {
  console.log(`Nigéria Bot conectado como ${readyClient.user.tag}`);
  const guildId = process.env.DISCORD_GUILD_ID;
  if (!guildId) return console.warn('DISCORD_GUILD_ID não configurado; comandos não publicados.');
  try {
    const guild = await readyClient.guilds.fetch(guildId);
    await guild.commands.set(commands.map((command) => command.toJSON()));
    console.log('Comandos slash publicados.');
  } catch (error) {
    console.error('Falha ao publicar comandos:', error.message);
  }
});

client.on(Events.InteractionCreate, async (interaction) => {
  try {
    if (interaction.isChatInputCommand()) {
      const guildMember = await interaction.guild.members.fetch(interaction.user.id);
      if (!isAdmin(guildMember)) {
        return interaction.reply({ content: 'Você não tem autorização para usar esta função.', ephemeral: true });
      }

      if (interaction.commandName === 'turnos') {
        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId('shift_manha').setLabel('Manhã').setStyle(ButtonStyle.Success),
          new ButtonBuilder().setCustomId('shift_tarde').setLabel('Tarde').setStyle(ButtonStyle.Primary),
          new ButtonBuilder().setCustomId('shift_noite').setLabel('Noite').setStyle(ButtonStyle.Secondary)
        );
        return interaction.reply({
          content: '**PAINEL DE TURNOS — NIGÉRIA**\nEscolha seu turno. Se selecionar outro, sua escolha anterior será substituída.',
          components: [row]
        });
      }

      if (interaction.commandName === 'nigeria-status') {
        const members = db.prepare('SELECT COUNT(*) AS total FROM members').get().total;
        const shifts = db.prepare('SELECT shift_name, COUNT(*) AS total FROM shifts GROUP BY shift_name').all();
        const summary = ['**Resumo interno da Nigéria**', `Membros cadastrados: **${members}**`,
          ...['Manhã', 'Tarde', 'Noite'].map((name) => {
            const found = shifts.find((item) => item.shift_name === name);
            return `${name}: **${found?.total || 0}**`;
          })].join('\n');
        return interaction.reply({ content: summary, ephemeral: true });
      }
    }

    if (interaction.isButton() && interaction.customId.startsWith('shift_')) {
      const guildMember = await interaction.guild.members.fetch(interaction.user.id);
      if (!hasRole(guildMember, roleIds.member)) {
        return interaction.reply({ content: 'Conclua seu cadastro interno para escolher um turno.', ephemeral: true });
      }
      const shifts = { shift_manha: 'Manhã', shift_tarde: 'Tarde', shift_noite: 'Noite' };
      const shiftName = shifts[interaction.customId];
      if (!shiftName) return;
      const displayName = guildMember.displayName || interaction.user.username;
      db.prepare(`INSERT INTO members (discord_id, username, display_name)
        VALUES (?, ?, ?) ON CONFLICT(discord_id) DO UPDATE SET username=excluded.username, display_name=excluded.display_name`)
        .run(interaction.user.id, interaction.user.username, displayName);
      db.prepare(`INSERT INTO shifts (discord_id, shift_name, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(discord_id) DO UPDATE SET shift_name=excluded.shift_name, updated_at=CURRENT_TIMESTAMP`)
        .run(interaction.user.id, shiftName);
      db.prepare('INSERT INTO activity (discord_id, action, details) VALUES (?, ?, ?)').run(interaction.user.id, 'turno_atualizado', shiftName);
      return interaction.reply({ content: `Turno definido: **${shiftName}**. Sua escolha anterior foi substituída, se existia.`, ephemeral: true });
    }
  } catch (error) {
    console.error('Erro em interação:', error);
    if (interaction.isRepliable() && !interaction.replied && !interaction.deferred) {
      await interaction.reply({ content: 'Ocorreu um erro ao processar. Tente novamente ou avise a administração.', ephemeral: true }).catch(() => {});
    }
  }
});

module.exports = { client };
