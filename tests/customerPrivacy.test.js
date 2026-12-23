process.env.OPENAI_API_KEY ||= 'test'; // the client needs one to be created

const { test, beforeEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const ecommerceService = require('../src/services/ecommerceIntegrationService');
const { handleEcommerceFunction } = require('../src/handlers/ecommerceFunctionHandler');
const { executeToolCall } = require('../src/services/openaiService');
const configurationService = require('../src/services/configurationService');
const ticketService = require('../src/services/ticketService');
const Customer = require('../src/models/Customer');
const { TICKET_TOOLS, ECOMMERCE_TOOLS } = require('../src/shared/toolDefinitions');

const OWN_PHONE = '520000000001';
const OTHER_PHONE = '520000000002';

const order = phone => ({ orderId: 'ORD-1', total: 10, items: [], createdAt: new Date(), customer: { phone } });

let service;
beforeEach(() => {
  mock.restoreAll();
  service = {
    isAvailable: mock.method(ecommerceService, 'isAvailable', async () => true),
    getOrderById: mock.method(ecommerceService, 'getOrderById', async () => null),
    getOrdersByPhone: mock.method(ecommerceService, 'getOrdersByPhone', async () => []),
    getActiveOrders: mock.method(ecommerceService, 'getActiveOrders', async () => []),
    createOrder: mock.method(ecommerceService, 'createOrder', async () => ({ orderId: 'ORD-1' })),
  };
});

test('no lookup tool lets the customer choose a phone number or email', () => {
  for (const tool of [...TICKET_TOOLS, ...ECOMMERCE_TOOLS]) {
    const names = Object.keys(tool.parameters.properties);
    assert.deepEqual(names.filter(name => /phone|email|search_/.test(name)), []);
  }
});

test('order lookups ignore any phone number that comes from the conversation', async () => {
  const typed = { phone: OTHER_PHONE, search_type: 'phone', search_value: OTHER_PHONE, customer_phone: OTHER_PHONE, items: [{ product_id: '1' }] };

  await handleEcommerceFunction('get_ecommerce_order', typed, OWN_PHONE);
  await handleEcommerceFunction('get_active_orders', typed, OWN_PHONE);
  await handleEcommerceFunction('create_ecommerce_order', typed, OWN_PHONE);

  assert.equal(service.getOrdersByPhone.mock.calls[0].arguments[0], OWN_PHONE);
  assert.equal(service.getActiveOrders.mock.calls[0].arguments[0], OWN_PHONE);
  assert.equal(service.createOrder.mock.calls[0].arguments[0].customerPhone, OWN_PHONE);
});

test('an order ID only works for its owner', async () => {
  const lookup = async phone => {
    service.getOrderById.mock.mockImplementation(async () => order(phone));
    return handleEcommerceFunction('get_ecommerce_order', { order_id: 'ORD-1' }, OWN_PHONE);
  };

  assert.equal((await lookup(OWN_PHONE)).found, true);
  assert.equal((await lookup('0000000001')).found, true, 'saved without country code');
  assert.equal((await lookup('5210000000001')).found, true, 'old mobile format');
  for (const phone of [OTHER_PHONE, '10000000001', 'N/A', undefined, '1']) {
    const result = await lookup(phone);
    assert.equal(result.found, false);
    assert.deepEqual(result.orders, []);
  }
});

test('ticket lookups only return tickets of the customer who is writing', async () => {
  const ownTicket = { ticketId: 'LUX-1', subject: 'own', status: 'open', customerId: 'own-id' };
  const otherTicket = { ticketId: 'LUX-2', subject: 'private', status: 'open', customerId: 'other-id' };
  const orphanTicket = { ticketId: 'LUX-3', subject: 'private', status: 'open', customerId: null };
  const tickets = [ownTicket, otherTicket, orphanTicket];

  mock.method(configurationService, 'getTicketTerminology', async () => ({ ticketSingular: 'reporte' }));
  mock.method(ticketService, 'getTicketById', async id => tickets.find(ticket => ticket.ticketId === id));
  const findCustomer = mock.method(Customer, 'findOne', async ({ phoneNumber }) => ({
    _id: phoneNumber === OWN_PHONE ? 'own-id' : 'other-id',
    phoneNumber,
  }));
  const lookup = async ticket_id =>
    JSON.parse(await executeToolCall('get_ticket_information', { ticket_id, phone_number: OTHER_PHONE }, OWN_PHONE));

  assert.equal((await lookup('LUX-1')).ticket.subject, 'own');
  for (const id of ['LUX-2', 'LUX-3', 'LUX-4']) {
    assert.deepEqual(await lookup(id), { success: false, error: `reporte con ID "${id}" no encontrado.` });
  }
  for (const call of findCustomer.mock.calls) {
    assert.deepEqual(call.arguments[0], { phoneNumber: OWN_PHONE });
  }
});
