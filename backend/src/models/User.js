import mongoose from 'mongoose';
import { ROLES, ALLOWED_ROLES } from '../constants/roles.js';

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: false,
      sparse: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    phone: {
      type: String,
      trim: true,
      sparse: true,
      index: true,
    },
    nameKhmer: {
      type: String,
      trim: true,
      default: '',
    },
    nameEnglish: {
      type: String,
      required: [true, 'English full name is required'],
      trim: true,
    },
    studentId: {
      type: String,
      trim: true,
      uppercase: true,
      sparse: true,
      index: true,
    },
    dateOfBirth: {
      type: String,
      trim: true,
      default: null,
    },
    joinedDate: {
      type: String,
      trim: true,
      default: null,
    },
    gender: {
      type: String,
      enum: ['MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY'],
      default: 'PREFER_NOT_TO_SAY',
    },
    passwordHash: {
      type: String,
      required: [
        function () {
          return this.accountStatus === 'ACTIVE';
        },
        'Password hash is required for active accounts',
      ],
      select: false, // Never return in default queries
    },
    role: {
      type: String,
      enum: ALLOWED_ROLES,
      default: ROLES.STUDENT,
      required: true,
      index: true,
    },
    isSubMonitor: {
      type: Boolean,
      default: false,
      index: true,
    },
    major: {
      type: String,
      trim: true,
      default: 'Computer Science',
    },
    department: {
      type: String,
      trim: true,
      default: 'Computer Science & Engineering',
    },
    year: {
      type: Number,
      min: 1,
      max: 6,
      default: 3,
    },
    classGroup: {
      type: String,
      trim: true,
      default: '',
    },
    profilePicture: {
      type: String,
      default: null,
    },
    accountStatus: {
      type: String,
      enum: ['PENDING_ACTIVATION', 'ACTIVE', 'DEACTIVATED', 'SUSPENDED', 'INVITED'],
      default: 'PENDING_ACTIVATION',
      index: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    emailVerified: {
      type: Boolean,
      default: false,
    },
    pendingEmail: {
      type: String,
      lowercase: true,
      trim: true,
      default: null,
    },
    activationTokenHash: {
      type: String,
      default: null,
      select: false,
    },
    activationTokenExpiresAt: {
      type: Date,
      default: null,
    },
    activationTokenExpires: {
      type: Date,
      default: null,
    },
    resetTokenHash: {
      type: String,
      default: null,
      select: false,
    },
    resetPasswordTokenHash: {
      type: String,
      default: null,
      select: false,
    },
    resetTokenExpires: {
      type: Date,
      default: null,
    },
    resetPasswordExpires: {
      type: Date,
      default: null,
    },
    activatedAt: {
      type: Date,
      default: null,
    },
    failedActivationAttempts: {
      type: Number,
      default: 0,
    },
    activationLockedUntil: {
      type: Date,
      default: null,
    },
    mustChangePassword: {
      type: Boolean,
      default: false,
    },
    passwordChangedAt: {
      type: Date,
      default: null,
    },
    tokenVersion: {
      type: Number,
      default: 1,
    },
    invitationTokenHash: {
      type: String,
      default: null,
      select: false,
    },
    invitationExpiresAt: {
      type: Date,
      default: null,
    },
    invitationSentAt: {
      type: Date,
      default: null,
    },
    invitationDeliveryStatus: {
      type: String,
      enum: ['DELIVERED', 'SIMULATED', 'FAILED', 'NONE'],
      default: 'NONE',
    },
    invitationDeliveryError: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Pre-validate hook for role-specific rules
userSchema.pre('validate', function (next) {
  if (this.role === ROLES.STUDENT && !this.studentId) {
    this.studentId = `STU-${Date.now().toString().slice(-4)}`;
  }
  next();
});

export const User = mongoose.models.User || mongoose.model('User', userSchema);
