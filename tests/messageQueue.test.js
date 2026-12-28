process.env.OPENAI_API_KEY ||= 'test'; // the client needs one to be created

const { test, beforeEach, mock } = require('node:test');
const assert = require('node:assert/strict');
require('../src/models/server').io = { emit() {}, to: () => ({ emit() {} }) };
const Conversation = require('../src/models/Conversation');
const Message = require('../src/models/Message');
const Ticket = require('../src/models/Ticket');
const openaiService = require('../src/services/openaiService');
const takeoverSuggestionService = require('../src/services/takeoverSuggestionService');
const whatsappService = require('../src/services/whatsappService');
const handlers = require('../src/handlers/messageHandlers');

const PHONE = '520000000001';
const CONVERSATION = '64b000000000000000000001';
const CUSTOMER = '64b000000000000000000002';
const QUEUE_WAIT = 2000;

const text = (id, body) => handlers.handleTextMessage({ id, text: { body } }, PHONE, CONVERSATION, CUSTOMER);
const settle = async () => { for (let i = 0; i < 50; i++) await new Promise(setImmediate); };
const waitForQueue = async () => { mock.timers.tick(QUEUE_WAIT); await settle(); };

let conversation;
let saved;
let sent;
let aiCalls; // each one waits until the test resolves it
beforeEach(() => {
  mock.timers.reset();
  mock.restoreAll();
  mock.timers.enable({ apis: ['setTimeout'] });
  saved = [];
  sent = [];
  aiCalls = [];
  conversation = { isAIEnabled: true };
  mock.method(Conversation, 'findById', () => ({ populate: async () => conversation }));
  mock.method(Conversation, 'findByIdAndUpdate', async () => ({}));
  mock.method(Ticket, 'find', () => ({ populate: () => ({ sort: async () => [] }) }));
  mock.method(Message, 'findOne', async () => null);
  mock.method(Message.prototype, 'save', async function () {
    await this.validate();
    saved.push(`${this.sender}: ${this.content}`);
  });
  mock.method(takeoverSuggestionService, 'analyzeForTakeover', async () => null);
  mock.method(whatsappService, 'sendTypingIndicator', async () => {});
  mock.method(whatsappService, 'sendWhatsappResponse', async payload => { sent.push(payload); return { messageId: 'wamid.reply' }; });
  mock.method(openaiService, 'getAIResponse', message => new Promise((resolve, reject) => aiCalls.push({ message, resolve, reject })));
});

test('quick messages are answered together', async () => {
  await text('m1', 'hola');
  await text('m2', 'tengo un problema');
  await waitForQueue();
  assert.deepEqual(aiCalls.map(call => call.message), ['hola\n\ntengo un problema']);
  aiCalls[0].resolve('respuesta');
  await settle();
  assert.equal(sent.length, 1);
});

test('messages sent while the bot is answering wait and are processed once', async () => {
  await text('m3', 'primero');
  await waitForQueue();
  await text('m4', 'segundo');
  await waitForQueue();
  assert.equal(aiCalls.length, 1, 'the second one waits');
  assert.deepEqual(saved, ['customer: primero', 'customer: segundo'], 'agents see it at once');

  aiCalls[0].resolve('respuesta 1');
  await settle();
  assert.deepEqual(aiCalls.map(call => call.message), ['primero', 'segundo']);

  aiCalls[1].resolve('respuesta 2');
  await settle();
  assert.deepEqual(saved, ['customer: primero', 'customer: segundo', 'ai: respuesta 1', 'ai: respuesta 2']);
  assert.equal(sent.length, 2);
});

test('a message whose timer is still running when the answer is sent is not lost', async () => {
  await text('m5', 'primero');
  await waitForQueue();
  await text('m6', 'segundo');
  aiCalls[0].resolve('respuesta 1');
  await settle();
  assert.equal(aiCalls.length, 1, 'it still waits for more messages');
  await waitForQueue();
  assert.equal(aiCalls[1].message, 'segundo');
  aiCalls[1].resolve('respuesta 2');
  await settle();
});

test('the bot stays quiet when an agent takes the conversation meanwhile', async () => {
  await text('m12', 'primero');
  await waitForQueue();
  await text('m13', 'segundo');
  await waitForQueue();
  conversation = { isAIEnabled: false, assignedAgent: { _id: 'agent' } };
  aiCalls[0].resolve('respuesta 1');
  await settle();
  assert.equal(aiCalls.length, 1);
});

test('an answer that could not be sent is saved as failed', async () => {
  const statuses = [];
  Message.prototype.save.mock.mockImplementation(async function () { statuses.push(this.status); });
  whatsappService.sendWhatsappResponse.mock.mockImplementation(async () => ({ messageId: null }));
  await text('m14', 'hola');
  await waitForQueue();
  aiCalls[0].resolve('respuesta');
  await settle();
  assert.deepEqual(statuses, ['delivered', 'failed']);
});

test('an error does not block the next message', async () => {
  await text('m7', 'primero');
  await waitForQueue();
  aiCalls[0].reject(new Error('AI down'));
  await settle();
  await text('m8', 'segundo');
  await waitForQueue();
  assert.equal(aiCalls[1].message, 'segundo');
  aiCalls[1].resolve('respuesta');
  await settle();
});

test('button and list replies are saved and answered', async () => {
  const button = { type: 'button_reply', button_reply: { id: 'b1', title: 'Sí' } };
  const list = { type: 'list_reply', list_reply: { id: 'l1', title: 'Opción 2' } };
  await handlers.handleInteractiveMessage({ id: 'm9', interactive: button }, PHONE, CONVERSATION, CUSTOMER);
  await handlers.handleInteractiveMessage({ id: 'm10', interactive: list }, PHONE, CONVERSATION, CUSTOMER);
  await handlers.handleButtonMessage({ id: 'm11', button: { text: 'Bueno', payload: 'p' } }, PHONE, CONVERSATION, CUSTOMER);
  await waitForQueue();
  assert.equal(aiCalls[0].message, 'Sí\n\nOpción 2\n\nBueno');
  assert.deepEqual(saved, ['customer: Sí', 'customer: Opción 2', 'customer: Bueno']);
  aiCalls[0].resolve('respuesta');
  await settle();
});
