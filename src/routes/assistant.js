'use strict';
// T-10: POST /api/assistant {question} -> {answer}. Client is null without a key (D-9).
const { handle, requireTrainee } = require('../app');
const A = require('../assistant');

function makeClient() {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  const Anthropic = require('@anthropic-ai/sdk');
  return new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, maxRetries: 1 });
}

function mount(app, { db, assistantClient }) {
  const client = assistantClient !== undefined ? assistantClient : makeClient();
  const model = process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5';
  const dailyCap = Number(process.env.ASSISTANT_DAILY_CAP || 300);
  app.post('/api/assistant', handle(async (req) => {
    const traineeId = requireTrainee(req);
    const r = await A.answer({ db, client, model, dailyCap, traineeId, question: req.body.question,
      log: (entry) => console.log('[assistant]', JSON.stringify({ traineeId, ...entry }).slice(0, 2000)) });
    return { answer: r.answer };
  }));
}

module.exports = { mount };
