require('dotenv').config();
const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const chalk = require('chalk');
const ora = require('ora');
const exporter = require('./exporter');

const CLIENT_ID = process.env.CLIENT_ID || 'clinica-exporter';

const client = new Client({
  authStrategy: new LocalAuth({ clientId: CLIENT_ID }),
  puppeteer: {
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-accelerated-2d-canvas',
      '--no-first-run',
      '--no-zygote',
      '--disable-gpu'
    ]
  }
});

console.log(chalk.cyan.bold('\n📱 WhatsApp Exporter — Clínica\n'));
console.log(chalk.gray('Sessão salva em .wwebjs_auth/ (não precisa escanear toda vez)\n'));

// ─── Graceful Shutdown ──────────────────────────────────────────────────────

async function shutdown(reason) {
  console.log(chalk.yellow(`\n⏳ Encerrando sessão (${reason})...`));
  try {
    await client.destroy();
    console.log(chalk.green('✅ Sessão encerrada com segurança.\n'));
  } catch (_) { /* já desconectado */ }
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

// ─── Eventos ────────────────────────────────────────────────────────────────

client.on('qr', (qr) => {
  console.log(chalk.yellow('🔑 Escaneie o QR Code abaixo com o WhatsApp da clínica:\n'));
  qrcode.generate(qr, { small: true });
  console.log(chalk.gray('\n(WhatsApp > ... > Aparelhos conectados > Conectar aparelho)\n'));
});

client.on('authenticated', () => {
  console.log(chalk.green('✅ Autenticado com sucesso!\n'));
});

client.on('auth_failure', (msg) => {
  console.error(chalk.red('❌ Falha na autenticação:'), msg);
  process.exit(1);
});

client.on('ready', async () => {
  console.log(chalk.green.bold('✅ WhatsApp conectado! Iniciando exportação...\n'));
  await runExport(client);
});

client.on('disconnected', (reason) => {
  console.log(chalk.red('⚠️  Desconectado:'), reason);
});

// ─── Export ──────────────────────────────────────────────────────────────────

async function runExport(client) {
  const spinner = ora('Carregando lista de conversas...').start();

  try {
    const chats = await client.getChats();
    spinner.succeed(`${chats.length} conversas encontradas`);

    console.log(chalk.cyan(`\n📂 Exportando mensagens...\n`));

    await exporter.exportAll(client, chats);

    console.log(chalk.green.bold('\n✅ Exportação concluída! Arquivos salvos em ./output/\n'));
  } catch (err) {
    spinner.fail('Erro durante a exportação');
    console.error(chalk.red(err));
  } finally {
    await shutdown('exportação finalizada');
  }
}

// ─── Init ────────────────────────────────────────────────────────────────────

client.initialize();
