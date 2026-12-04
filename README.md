# Nigéria Bot

Bot Discord + painel administrativo para organização interna da facção Nigéria (RP).

## Responsabilidades
- **LIRO:** recrutamento, aprovação e reprovação de candidatos.
- **Nigéria Bot:** cadastro interno após aprovação, cargo Membro, turnos, presença, atividade, histórico e relatórios.

O bot não substitui nem duplica o recrutamento do LIRO.

## Requisitos
- Node.js 20 ou superior
- Aplicação criada no Discord Developer Portal
- Servidor Discord com os cargos configurados

## Instalação
1. Copie `.env.example` para `.env`.
2. Preencha os tokens, IDs e segredos no ambiente de execução. Nunca publique o arquivo `.env`.
3. Instale dependências com `npm install`.
4. Inicie com `npm start`.

## Configuração do Discord
No Developer Portal, habilite **Server Members Intent** e **Message Content Intent** somente se forem necessários. Convide o bot com os escopos `bot` e `applications.commands`, concedendo permissões mínimas para ver canais, enviar mensagens, usar comandos e gerenciar cargos (o cargo do bot deve ficar acima do cargo Membro).

Configure os IDs de cargos em `.env`: Aprovado, Membro, 00, 01, 02, Recrutador e ADM. O bot só libera o cadastro para quem já recebeu o cargo Aprovado do LIRO.

## Painel
O painel web usa OAuth2 do Discord. O acesso é liberado apenas a membros que tenham um dos cargos administrativos configurados. Configure a URL pública e o callback OAuth2 como `https://SEU-DOMINIO/auth/discord/callback`.

## Turnos
O comando `/turnos` publica um painel com botões Manhã, Tarde e Noite. Cada membro pode manter apenas um turno; ao escolher outro, o anterior é substituído.

## Dados e hospedagem
A primeira versão usa SQLite local. Em produção, hospede em serviço que mantenha processo Node.js ativo e ofereça disco persistente/backup. Não é adequado executar o gateway do Discord como função serverless efêmera.

## Segurança
- Nunca envie o token do bot, client secret ou segredo de sessão no chat ou no Git.
- Use variáveis de ambiente do provedor.
- Mantenha o repositório privado.
- Faça backup periódico do banco SQLite.
- Configure HTTPS no domínio do painel.

## Estado
Base funcional inicial. IDs de cargos/canais, URL pública e credenciais precisam ser configurados antes de conectar ao Discord.
