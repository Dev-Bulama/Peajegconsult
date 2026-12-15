'use strict';
class AppError extends Error {
  constructor(message, status = 400, details) { super(message); this.status = status; this.details = details; this.expose = true; }
}
class NotFoundError extends AppError { constructor(m = 'Not found') { super(m, 404); } }
class ForbiddenError extends AppError { constructor(m = 'You do not have permission to do that.') { super(m, 403); } }
class ValidationError extends AppError { constructor(m = 'Please correct the highlighted fields.', details = {}) { super(m, 422, details); } }
module.exports = { AppError, NotFoundError, ForbiddenError, ValidationError };
