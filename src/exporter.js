const fs = require('fs');
const path = require('path');
const { createObjectCsvWriter } = require('csv-writer');
const chalk = require('chalk');
const ora = require('ora');
const dayjs = require('dayjs');
const { buildQAPairs } = require('./qa-builder');

const OUTPUT_DIR = path.resolve(process.env.OUTPUT_DIR || './output');
const MESSAGES_LIMIT = parseInt(process.env.MESSAGES_LIMIT, 10) || 9999;
const DELAY_BETWEEN_CHATS = parseInt(process.env.DELAY_BETWEEN_CHATS, 10) || 300;
const RETRY_ATTEMPTS = parseInt(process.env.RETRY_ATTEMPTS, 10) || 2;

// Tipos de mensagem a ignorar na exportação
const IGNORED_TYPES = ['revoked', 'e2e_notification', 'notification_template', 'call_log'];

// ─── Utilitários ─────────────────────────────────────────────────────────────

function ensureOutputDir() {
  if (!fs.existsSync(OUTPUT_DIR)) fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

function sanitizeFilename(name) {
  const clean = name
    .replace(/[^a-zA-Z0-9_\-\u00C0-\u00FF ]/g, '')
    .trim()
    .replace(/\s+/g, '_')
    .substring(0, 60);
  // Garante que o nome é seguro (sem path traversal)
  return path.basename(clean) || 'chat';
}

function formatTimestamp(ts) {
  return dayjs.unix(ts).format('YYYY-MM-DD HH:mm:ss');
}

const MEDIA_LABELS = {
  image: '[Imagem]',
  audio: '[Áudio]',
  ptt: '[Áudio]',
  video: '[Vídeo]',
  document: '[Documento]',
  sticker: '[Figurinha]',
  location: '[Localização]',
  vcard: '[Contato]',
  multi_vcard: '[Contatos]',
};

function getMessageText(msg) {
  if (msg.body) return msg.body;
  return MEDIA_LABELS[msg.type] || '[Mensagem]';
}

// ─── Exportação de um chat ────────────────────────────────────────────────────

async function withRetry(fn, retries = RETRY_ATTEMPTS) {
  for (let i = 0; i <= retries; i++) {
    try {
      return await fn();
    } catch (err) {
      if (i === retries) throw err;
      await sleep(1000 * (i + 1));
    }
  }
}

async function exportChat(chat) {
  const messages = await withRetry(() => chat.fetchMessages({ limit: MESSAGES_LIMIT }));

  const filtered = messages.filter(m => !IGNORED_TYPES.includes(m.type));

  return filtered.map(msg => ({
    chat_id: chat.id._serialized,
    chat_name: chat.name || chat.id.user,
    is_group: chat.isGroup,
    message_id: msg.id.id,
    timestamp: formatTimestamp(msg.timestamp),
    timestamp_unix: msg.timestamp,
    from: msg.fromMe ? 'CLINICA' : (msg.author || msg.from),
    from_me: msg.fromMe,
    type: msg.type,
    body: getMessageText(msg),
    has_media: msg.hasMedia,
    is_forwarded: msg.isForwarded,
    quoted_msg_id: msg.hasQuotedMsg ? (msg._data?.quotedMsg?.id || '') : ''
  }));
}

// ─── Salvar JSON ──────────────────────────────────────────────────────────────

function saveJSON(data, filename) {
  const filepath = path.join(OUTPUT_DIR, filename);
  fs.writeFileSync(filepath, JSON.stringify(data, null, 2), 'utf8');
  return filepath;
}

// ─── Salvar CSV ───────────────────────────────────────────────────────────────

async function saveCSV(rows, filename) {
  if (!rows.length) return;

  const filepath = path.join(OUTPUT_DIR, filename);
  const writer = createObjectCsvWriter({
    path: filepath,
    header: [
      { id: 'chat_name',    title: 'Chat' },
      { id: 'timestamp',    title: 'Data/Hora' },
      { id: 'from',         title: 'Remetente' },
      { id: 'from_me',      title: 'É da Clínica?' },
      { id: 'type',         title: 'Tipo' },
      { id: 'body',         title: 'Mensagem' },
      { id: 'is_group',     title: 'É Grupo?' },
      { id: 'has_media',    title: 'Tem Mídia?' },
      { id: 'is_forwarded', title: 'Encaminhada?' },
    ]
  });

  await writer.writeRecords(rows);
  return filepath;
}

// ─── Exportar TODOS os chats ──────────────────────────────────────────────────

async function exportAll(client, chats) {
  ensureOutputDir();

  const allMessages = [];
  const perChatJSON = [];
  let totalMessages = 0;
  let skipped = 0;

  for (let i = 0; i < chats.length; i++) {
    const chat = chats[i];
    const chatLabel = chat.name || chat.id.user;
    const spinner = ora(`[${i + 1}/${chats.length}] ${chatLabel}`).start();

    try {
      const messages = await exportChat(chat);

      if (messages.length === 0) {
        spinner.warn(`[${i + 1}/${chats.length}] ${chatLabel} — vazio`);
        skipped++;
        continue;
      }

      for (const m of messages) allMessages.push(m);
      totalMessages += messages.length;

      // JSON individual por chat (inclui ID para evitar colisão de nomes)
      const chatSlug = sanitizeFilename(chatLabel);
      const chatIdShort = chat.id.user || chat.id._serialized.slice(0, 15);
      const filename = `chat_${chatSlug}_${chatIdShort}.json`;
      const chatData = {
        chat_id: chat.id._serialized,
        chat_name: chatLabel,
        is_group: chat.isGroup,
        total_messages: messages.length,
        exported_at: new Date().toISOString(),
        messages
      };

      saveJSON(chatData, filename);
      // Guarda metadados sem mensagens para o consolidado (economia de RAM)
      perChatJSON.push({
        chat_id: chat.id._serialized,
        chat_name: chatLabel,
        is_group: chat.isGroup,
        total_messages: messages.length,
        file: filename
      });

      spinner.succeed(
        chalk.green(`[${i + 1}/${chats.length}] ${chatLabel}`) +
        chalk.gray(` — ${messages.length} msgs`)
      );

      // Delay para não sobrecarregar o WhatsApp
      await sleep(DELAY_BETWEEN_CHATS);

    } catch (err) {
      spinner.fail(`[${i + 1}/${chats.length}] ${chatLabel} — ERRO: ${err.message}`);
      skipped++;
    }
  }

  console.log(chalk.cyan(`\n📊 Salvando arquivos consolidados...\n`));

  // ── Índice consolidado (sem duplicar mensagens em RAM) ────────────────────
  const indexJSON = {
    exported_at: new Date().toISOString(),
    total_chats: perChatJSON.length,
    total_messages: totalMessages,
    skipped_empty_chats: skipped,
    chats: perChatJSON
  };

  saveJSON(indexJSON, 'INDICE_CONVERSAS.json');
  await saveCSV(allMessages, 'TODAS_AS_CONVERSAS.csv');

  // ── Pares Q&A para treinamento ────────────────────────────────────────────
  const includeGroups = process.env.QA_INCLUDE_GROUPS === 'true';
  console.log(chalk.cyan('🤖 Gerando pares Q&A para treinamento de IA...'));
  if (!includeGroups) console.log(chalk.gray('   (grupos excluídos — altere QA_INCLUDE_GROUPS=true no .env para incluir)\n'));

  const qaPairs = buildQAPairs(allMessages, { includeGroups });

  saveJSON(qaPairs, 'QA_TREINAMENTO.json');
  await saveCSVQA(qaPairs, 'QA_TREINAMENTO.csv');

  // ── Resumo final ──────────────────────────────────────────────────────────
  console.log(chalk.bold('\n📁 Arquivos gerados em ./output/:\n'));
  console.log(chalk.white('  • INDICE_CONVERSAS.json    — índice com metadados dos chats'));
  console.log(chalk.white('  • TODAS_AS_CONVERSAS.csv   — planilha completa'));
  console.log(chalk.white('  • QA_TREINAMENTO.json      — pares pergunta/resposta para IA'));
  console.log(chalk.white('  • QA_TREINAMENTO.csv       — pares Q&A em planilha'));
  console.log(chalk.white('  • chat_[nome]_[id].json    — arquivo individual por conversa'));
  console.log(chalk.gray(`\n  Total: ${totalMessages} mensagens | ${qaPairs.length} pares Q&A | ${skipped} chats vazios ignorados\n`));
}

async function saveCSVQA(pairs, filename) {
  if (!pairs.length) return;
  const filepath = path.join(OUTPUT_DIR, filename);
  const writer = createObjectCsvWriter({
    path: filepath,
    header: [
      { id: 'chat_name',   title: 'Chat' },
      { id: 'timestamp',   title: 'Data/Hora' },
      { id: 'question',    title: 'Pergunta (Paciente)' },
      { id: 'answer',      title: 'Resposta (Clínica)' },
      { id: 'confidence',  title: 'Confiança' },
    ]
  });
  await writer.writeRecords(pairs);
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

module.exports = { exportAll };
