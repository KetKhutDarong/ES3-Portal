import mongoose from 'mongoose';
import { ATTENDANCE_STATUS } from '../constants/status.js';

const attendanceRecordSchema = new mongoose.Schema(
  {
    sessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AttendanceSession',
      required: [true, 'Session reference is required'],
      index: true,
    },
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Student reference is required'],
      index: true,
    },
    status: {
      type: String,
      enum: Object.values(ATTENDANCE_STATUS),
      required: [true, 'Attendance status is required'],
      default: ATTENDANCE_STATUS.ABSENT,
      index: true,
    },
    checkInAt: {
      type: Date,
    },
    checkInMethod: {
      type: String,
      enum: ['QR_SCAN', 'MANUAL_MONITOR', 'SYSTEM_FINALIZATION'],
      default: 'QR_SCAN',
    },
    correctedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    correctionReason: {
      type: String,
      trim: true,
    },
    deviceHash: {
      type: String,
      index: true,
    },
    deviceTag: {
      type: String,
    },
    ipHash: {
      type: String,
    },
    distanceMeters: {
      type: Number,
    },
    gpsAccuracyMeters: {
      type: Number,
    },
    reviewStatus: {
      type: String,
      enum: ['CLEAR', 'FLAGGED', 'VERIFIED', 'REJECTED'],
      default: 'CLEAR',
    },
    antiProxyFlags: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

// CRITICAL CONSTRAINT: Unique compound index preventing duplicate attendance per session/student
attendanceRecordSchema.index({ sessionId: 1, studentId: 1 }, { unique: true });

export const AttendanceRecord =
  mongoose.models.AttendanceRecord || mongoose.model('AttendanceRecord', attendanceRecordSchema);
