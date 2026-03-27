/**
 * Constrói pares de Pergunta/Resposta a partir das mensagens exportadas.
 *
 * Lógica:
 * - Uma "pergunta" é uma mensagem do paciente (from_me = false)
 * - Uma "resposta" é a próxima mensagem da clínica (from_me = true) após a pergunta
 * - Agrupa mensagens consecutivas do mesmo remetente (para capturar mensagens multi-parte)
 * - Filtra mensagens muito curtas ou que são só mídia
 * - Por padrão, exclui grupos (configurável via options.includeGroups)
 */

const MAX_GAP_MINUTES = parseInt(process.env.QA_MAX_GAP_MINUTES, 10) || 60;
const MIN_BODY_LENGTH = parseInt(process.env.QA_MIN_BODY_LENGTH, 10) || 3;

// Labels de mídia que devem ser ignoradas no agrupamento e nos pares
const MEDIA_LABELS = ['[Imagem]', '[Áudio]', '[Vídeo]', '[Documento]', '[Figurinha]', '[Localização]', '[Contato]', '[Contatos]', '[Mensagem]'];

function isMediaMessage(body) {
  return MEDIA_LABELS.includes(body.trim());
}

// ─── Agrupar mensagens consecutivas do mesmo remetente ───────────────────────

function groupConsecutive(messages) {
  const groups = [];
  let current = null;

  for (const msg of messages) {
    // Pula mensagens de mídia sem texto
    if (isMediaMessage(msg.body)) continue;

    if (
      current &&
      current.from_me === msg.from_me &&
      current.chat_name === msg.chat_name &&
      Math.abs(msg.timestamp_unix - current.last_ts) < 3 * 60 // até 3min de gap
    ) {
      current.body = current.body + '\n' + msg.body;
      current.last_ts = msg.timestamp_unix;
    } else {
      current = {
        chat_name: msg.chat_name,
        timestamp: msg.timestamp,
        timestamp_unix: msg.timestamp_unix,
        last_ts: msg.timestamp_unix,
        from_me: msg.from_me,
        body: msg.body
      };
      groups.push(current);
    }
  }

  return groups;
}

// ─── Builder principal ────────────────────────────────────────────────────────

function buildQAPairs(allMessages, options = {}) {
  const { includeGroups = false } = options;

  // Agrupa por chat
  const byChat = {};
  for (const msg of allMessages) {
    // Filtra grupos se necessário
    if (!includeGroups && msg.is_group) continue;

    const key = msg.chat_id || msg.chat_name;
    if (!byChat[key]) byChat[key] = [];
    byChat[key].push(msg);
  }

  const pairs = [];

  for (const chatId in byChat) {
    const msgs = byChat[chatId].sort((a, b) => a.timestamp_unix - b.timestamp_unix);
    const grouped = groupConsecutive(msgs);

    for (let i = 0; i < grouped.length - 1; i++) {
      const curr = grouped[i];
      const next = grouped[i + 1];

      // Par válido: paciente pergunta → clínica responde
      if (!curr.from_me && next.from_me) {
        const question = curr.body.trim();
        const answer = next.body.trim();
        const gapMinutes = (next.timestamp_unix - curr.timestamp_unix) / 60;

        // Ignora pares onde pergunta ou resposta é mídia
        if (isMediaMessage(question) || isMediaMessage(answer)) continue;

        if (
          question.length < MIN_BODY_LENGTH ||
          answer.length < MIN_BODY_LENGTH ||
          gapMinutes > MAX_GAP_MINUTES
        ) continue;

        // Confiança baseada no tempo de resposta e tamanho
        const confidence = calcConfidence(question, answer, gapMinutes);

        pairs.push({
          chat_name: curr.chat_name,
          timestamp: curr.timestamp,
          question,
          answer,
          gap_minutes: Math.round(gapMinutes),
          confidence
        });
      }
    }
  }

  // Ordena por confiança (melhores pares primeiro)
  return pairs.sort((a, b) => b.confidence - a.confidence);
}

// ─── Cálculo de confiança (0.0 a 1.0) ────────────────────────────────────────

function calcConfidence(question, answer, gapMinutes) {
  let score = 0.7;

  // Penaliza respostas demoradas (mutuamente exclusivo)
  if (gapMinutes > 30) score -= 0.2;
  else if (gapMinutes > 15) score -= 0.1;
  else if (gapMinutes <= 5) score += 0.1; // Bonifica respostas rápidas

  // Penaliza respostas muito curtas
  if (answer.length < 20) score -= 0.15;
  if (question.length < 10) score -= 0.05;

  // Bonifica respostas substantivas
  if (answer.length > 100) score += 0.1;
  if (answer.length > 200) score += 0.05;

  // Bonifica termos relevantes da clínica
  const termos = ['horário', 'consulta', 'agendamento', 'disponível', 'doutor', 'doutora', 'exame', 'retorno'];
  for (const t of termos) {
    if (answer.toLowerCase().includes(t)) { score += 0.05; break; }
  }

  return Math.min(1.0, Math.max(0.0, parseFloat(score.toFixed(2))));
}

module.exports = { buildQAPairs };
