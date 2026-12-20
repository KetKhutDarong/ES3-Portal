import mongoose from 'mongoose';

export const SESSION_STATUS = {
  SCHEDULED: 'SCHEDULED',
  OPEN: 'OPEN',
  CLOSED: 'CLOSED',
  FINALIZED: 'FINALIZED',
  CANCELLED: 'CANCELLED',
};

const attendanceSessionSchema = new mongoose.Schema(
  {
    subjectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subject',
      required: [true, 'Subject reference is required'],
      index: true,
    },
    semesterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Semester',
      required: [true, 'Semester reference is required'],
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Session title/topic is required'],
      trim: true,
    },
    sessionDate: {
      type: String, // YYYY-MM-DD
      required: [true, 'Session date is required'],
      index: true,
    },
    startTime: {
      type: String, // HH:mm
      required: [true, 'Start time is required'],
    },
    endTime: {
      type: String, // HH:mm
      required: [true, 'End time is required'],
    },
    checkInOpensAt: {
      type: Date,
    },
    checkInClosesAt: {
      type: Date,
    },
    status: {
      type: String,
      enum: Object.values(SESSION_STATUS),
      default: SESSION_STATUS.SCHEDULED,
      index: true,
    },
    qrTokenHash: {
      type: String, // Cryptographic SHA-256 hash of the random token
      select: false, // Never expose token hash to clients
    },
    qrExpiresAt: {
      type: Date,
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    finalizedAt: {
      type: Date,
    },
    gpsCheckMode: {
      type: String,
      enum: ['OFF', 'FLAG', 'STRICT'],
      default: 'OFF',
    },
    gpsLat: {
      type: Number,
      default: null,
    },
    gpsLng: {
      type: Number,
      default: null,
    },
    gpsRadiusMeters: {
      type: Number,
      default: 200,
    },
  },
  {
    timestamps: true,
  }
);

export const AttendanceSession =
  mongoose.models.AttendanceSession || mongoose.model('AttendanceSession', attendanceSessionSchema);
