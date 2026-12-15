'use strict';
/** Gateway registry: add new providers (e.g. Flutterwave) here with the same interface. */
const gateways = { paystack: require('./paystack') };
module.exports = { get: (name = 'paystack') => gateways[name], gateways };
