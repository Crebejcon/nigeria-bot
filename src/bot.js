const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  Client,
  Events,
  GatewayIntentBits,
  ModalBuilder,
  PermissionFlagsBits,
  SlashCommandBuilder,
  TextInputBuilder,
  TextInputStyle
} = require('discord.js');
const db = require('./database');
const { roleIds, hasRole, isAdmin } = require('./config');

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers]
});

const commands = [
  new SlashCommandBuilder()
    .setName('cadastro')
    .setDescription('Faça seu cadastro interno após receber aprovação do LIRO.'),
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
      if (!interaction.guild) {
        return interaction.reply({ content: 'Use este comando dentro do servidor da Nigéria.', ephemeral: true });
      }
      const guildMember = await interaction.guild.members.fetch(interaction.user.id);

      if (interaction.commandName === 'cadastro') {
        if (!roleIds.approved || !roleIds.member) {
          return interaction.reply({ content: 'O cadastro ainda não foi configurado pela administração.', ephemeral: true });
        }
        if (!hasRole(guildMember, roleIds.approved)) {
          return interaction.reply({ content: 'Seu cadastro ainda não foi aprovado pelo LIRO. Assim que receber o cargo **Aprovado**, use /cadastro novamente.', ephemeral: true });
        }
        if (hasRole(guildMember, roleIds.member)) {
          return interaction.reply({ content: 'Você já concluiu seu cadastro interno.', ephemeral: true });
        }
        const modal = new ModalBuilder().setCustomId('member_registration').setTitle('Cadastro interno — Nigéria');
        const rpName = new TextInputBuilder()
          .setCustomId('rp_name').setLabel('Nome do personagem')
          .setStyle(TextInputStyle.Short).setMinLength(2).setMaxLength(50).setRequired(true);
        const gameId = new TextInputBuilder()
          .setCustomId('game_id').setLabel('ID do jogo')
          .setStyle(TextInputStyle.Short).setMinLength(1).setMaxLength(32).setRequired(true);
        modal.addComponents(
          new ActionRowBuilder().addComponents(rpName),
          new ActionRowBuilder().addComponents(gameId)
        );
        return interaction.showModal(modal);
      }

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

    if (interaction.isModalSubmit() && interaction.customId === 'member_registration') {
      const guild = await client.guilds.fetch(process.env.DISCORD_GUILD_ID);
      const guildMember = await guild.members.fetch(interaction.user.id);
      if (!hasRole(guildMember, roleIds.approved)) {
        return interaction.reply({ content: 'Não encontrei o cargo Aprovado. Peça à administração para verificar sua aprovação no LIRO.', ephemeral: true });
      }
      if (!roleIds.member) {
        return interaction.reply({ content: 'O cargo Membro ainda não foi configurado.', ephemeral: true });
      }
      const rpName = interaction.fields.getTextInputValue('rp_name').trim();
      const gameId = interaction.fields.getTextInputValue('game_id').trim();
      if (!rpName || !gameId) {
        return interaction.reply({ content: 'Preencha os dois campos para concluir.', ephemeral: true });
      }

      db.prepare(`INSERT INTO members (discord_id, username, display_name, rp_name, game_id)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(discord_id) DO UPDATE SET username=excluded.username, display_name=excluded.display_name,
        rp_name=excluded.rp_name, game_id=excluded.game_id`)
        .run(interaction.user.id, interaction.user.username, rpName, rpName, gameId);
      await guildMember.roles.add(roleIds.member, 'Cadastro interno concluído pelo Nigéria Bot');
      db.prepare('INSERT INTO activity (discord_id, action, details) VALUES (?, ?, ?)')
        .run(interaction.user.id, 'cadastro_concluido', `ID do jogo: ${gameId}`);
      return interaction.reply({ content: 'Cadastro concluído! Seu cargo **Membro** foi atribuído. Bem-vindo à organização interna da Nigéria.', ephemeral: true });
    }

    if (interaction.isButton() && interaction.customId.startsWith('shift_')) {
      if (!interaction.guild) return interaction.reply({ content: 'Use este painel no servidor da Nigéria.', ephemeral: true });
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
      await interaction.reply({ content: 'Ocorreu um erro ao processar. Confira se o bot tem as permissões necessárias e avise a administração.', ephemeral: true }).catch(() => {});
    }
  }
});

module.exports = { client };
