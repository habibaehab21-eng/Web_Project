// Observer pattern: routes publish what happened; observers decide how to react.
// A new reaction (SMS, push notification) is one more listener, with no change to the routes.
const { EventEmitter } = require('node:events');
const mailer = require('./mailer');

const events = new EventEmitter();

// Observer 1: confirmation email for every new booking (never throws: mail errors are only logged).
events.on('reservation:created', (r) => mailer.sendReservationConfirmation(r));

// Observer 2: activity log in the terminal.
events.on('order:created', (o) => console.log(`[order] ${o.tracking_code} placed, ${o.total} EGP`));
events.on('order:status', (e) => console.log(`[order] #${e.id} is now ${e.status}`));
events.on('reservation:status', (e) => console.log(`[booking] #${e.id} is now ${e.status}`));

module.exports = events;
