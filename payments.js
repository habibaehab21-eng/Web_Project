// Strategy pattern: every payment method is an object with the same interface,
// so the order and booking routes ask the chosen strategy instead of using if/else on the method.
const crypto = require('node:crypto');

const fawryRef = () => `FW-${crypto.randomInt(1000, 9999)}-${crypto.randomInt(1000, 9999)}`;

const strategies = {
    // Card details are checked in the browser and never reach the server, so these keep no reference.
    cash: { reference: () => null },
    visa: { reference: () => null },
    apple: { reference: () => null },
    // Keeps the reference the customer already saw on screen; otherwise makes a new one.
    fawry: { reference: (shown) => (/^FW-\d{4}-\d{4}$/.test(shown) ? shown : fawryRef()) },
};

const ORDER_METHODS = ['cash', 'visa', 'apple'];
const BOOKING_METHODS = ['visa', 'fawry'];

// The strategy for a method, or null when that method is not allowed here.
const paymentFor = (method, allowed) => (allowed.includes(method) ? strategies[method] : null);

module.exports = { paymentFor, ORDER_METHODS, BOOKING_METHODS };
