# 📱 WhatsApp Exporter

> Exportador profissional de conversas do WhatsApp para JSON e CSV — com geração automática de pares Q&A para treinamento de IA.

**[English version below](#-english)**

---

## 🇧🇷 Português

### O que faz?

Este script se conecta ao WhatsApp Web via **whatsapp-web.js** e exporta **todas as conversas** da conta em formatos estruturados, prontos para análise de dados ou treinamento de chatbots.

**Saídas geradas:**

| Arquivo | Descrição |
|---|---|
| `chat_[nome]_[id].json` | Arquivo individual por conversa (mensagens completas) |
| `INDICE_CONVERSAS.json` | Índice com metadados de todos os chats exportados |
| `TODAS_AS_CONVERSAS.csv` | Planilha consolidada com todas as mensagens |
| `QA_TREINAMENTO.json` | Pares pergunta/resposta para treinamento de IA |
| `QA_TREINAMENTO.csv` | Pares Q&A em formato planilha |

### Funcionalidades

- ✅ Autenticação persistente (escaneia QR Code apenas na 1ª vez)
- ✅ Exporta chats individuais e grupos
- ✅ Gera pares Q&A automaticamente (paciente pergunta → clínica responde)
- ✅ Sistema de confiança (score 0.0–1.0) para filtrar pares de melhor qualidade
- ✅ Retry automático com backoff em caso de falha
- ✅ Graceful shutdown (encerra o navegador corretamente)
- ✅ Proteção contra path traversal nos nomes de arquivo
- ✅ Configurável via `.env` (sem mexer no código)

### Pré-requisitos

- [Node.js](https://nodejs.org/) 16+
- Google Chrome ou Chromium instalado (usado pelo Puppeteer)

### Instalação

```bash
git clone https://github.com/rodrigopasa/whatsapp-exporter.git
cd whatsapp-exporter
npm install
cp .env.example .env   # Ajuste as configurações no .env
```

### Uso

```bash
npm start
```

1. Na primeira execução, um **QR Code** aparecerá no terminal
2. Escaneie com o WhatsApp (Menu > Aparelhos conectados > Conectar aparelho)
3. A exportação inicia automaticamente após a conexão
4. Arquivos são salvos na pasta `./output/`

> 💡 Nas próximas execuções, a sessão é reaproveitada automaticamente.

### Configuração (.env)

| Variável | Padrão | Descrição |
|---|---|---|
| `CLIENT_ID` | `clinica-exporter` | ID da sessão local |
| `OUTPUT_DIR` | `./output` | Diretório de saída |
| `MESSAGES_LIMIT` | `9999` | Máx. mensagens por chat |
| `DELAY_BETWEEN_CHATS` | `300` | Delay (ms) entre chats |
| `QA_MAX_GAP_MINUTES` | `60` | Tempo máx. entre pergunta e resposta |
| `QA_MIN_BODY_LENGTH` | `3` | Tamanho mínimo da mensagem |
| `QA_INCLUDE_GROUPS` | `false` | Incluir grupos no Q&A |
| `RETRY_ATTEMPTS` | `2` | Tentativas em caso de falha |

### Estrutura do Projeto

```
├── src/
│   ├── index.js          # Ponto de entrada — conexão e controle
│   ├── exporter.js       # Exportação de chats para JSON/CSV
│   └── qa-builder.js     # Gerador de pares Q&A para IA
├── output/               # Arquivos exportados (gerado automaticamente)
├── .env                  # Configurações locais
├── .env.example          # Exemplo de configuração
├── .gitignore
└── package.json
```

---

## 🇺🇸 English

### What does it do?

This script connects to WhatsApp Web via **whatsapp-web.js** and exports **all conversations** from the account into structured formats, ready for data analysis or chatbot training.

**Generated outputs:**

| File | Description |
|---|---|
| `chat_[name]_[id].json` | Individual file per conversation (full messages) |
| `INDICE_CONVERSAS.json` | Index with metadata of all exported chats |
| `TODAS_AS_CONVERSAS.csv` | Consolidated spreadsheet with all messages |
| `QA_TREINAMENTO.json` | Question/answer pairs for AI training |
| `QA_TREINAMENTO.csv` | Q&A pairs in spreadsheet format |

### Features

- ✅ Persistent authentication (scan QR Code only once)
- ✅ Exports individual chats and groups
- ✅ Automatic Q&A pair generation (patient asks → clinic answers)
- ✅ Confidence scoring system (0.0–1.0) to filter best quality pairs
- ✅ Auto-retry with backoff on failure
- ✅ Graceful shutdown (properly closes the browser)
- ✅ Path traversal protection on filenames
- ✅ Configurable via `.env` (no code changes needed)

### Prerequisites

- [Node.js](https://nodejs.org/) 16+
- Google Chrome or Chromium installed (used by Puppeteer)

### Installation

```bash
git clone https://github.com/rodrigopasa/whatsapp-exporter.git
cd whatsapp-exporter
npm install
cp .env.example .env   # Adjust settings in .env
```

### Usage

```bash
npm start
```

1. On first run, a **QR Code** will appear in the terminal
2. Scan it with WhatsApp (Menu > Linked Devices > Link a Device)
3. Export starts automatically after connection
4. Files are saved in the `./output/` folder

> 💡 On subsequent runs, the session is reused automatically.

### Configuration (.env)

| Variable | Default | Description |
|---|---|---|
| `CLIENT_ID` | `clinica-exporter` | Local session ID |
| `OUTPUT_DIR` | `./output` | Output directory |
| `MESSAGES_LIMIT` | `9999` | Max messages per chat |
| `DELAY_BETWEEN_CHATS` | `300` | Delay (ms) between chats |
| `QA_MAX_GAP_MINUTES` | `60` | Max time between Q and A |
| `QA_MIN_BODY_LENGTH` | `3` | Minimum message length |
| `QA_INCLUDE_GROUPS` | `false` | Include groups in Q&A |
| `RETRY_ATTEMPTS` | `2` | Retries on failure |

### Project Structure

```
├── src/
│   ├── index.js          # Entry point — connection and control
│   ├── exporter.js       # Chat export to JSON/CSV
│   └── qa-builder.js     # Q&A pair generator for AI
├── output/               # Exported files (auto-generated)
├── .env                  # Local settings
├── .env.example          # Settings template
├── .gitignore
└── package.json
```

---

## 📄 License

MIT
