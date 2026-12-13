import mongoose from 'mongoose';

const auditLogSchema = new mongoose.Schema(
  {
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    actorRole: {
      type: String,
      enum: ['CLASS_MONITOR', 'STUDENT', 'SYSTEM'],
      required: true,
    },
    action: {
      type: String,
      required: true,
      index: true,
    },
    entityType: {
      type: String,
      required: true,
      index: true,
    },
    entityId: {
      type: String,
      required: true,
      index: true,
    },
    before: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    after: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    reason: {
      type: String,
      trim: true,
      default: '',
    },
    timestamp: {
      type: Date,
      default: Date.now,
      index: true,
    },
    requestId: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: false,
  }
);

// Sanitization hook before saving audit logs: never store passwords, tokens, or OTP secrets
auditLogSchema.pre('save', function (next) {
  const sanitize = (obj) => {
    if (!obj || typeof obj !== 'object') return obj;
    const clean = { ...obj };
    const blacklisted = ['password', 'passwordHash', 'token', 'qrSecret', 'otp', 'otpHash', 'secret'];
    for (const key of Object.keys(clean)) {
      if (blacklisted.some((b) => key.toLowerCase().includes(b))) {
        delete clean[key];
      }
    }
    return clean;
  };

  if (this.before) this.before = sanitize(this.before);
  if (this.after) this.after = sanitize(this.after);
  next();
});

export const AuditLog = mongoose.models.AuditLog || mongoose.model('AuditLog', auditLogSchema);
