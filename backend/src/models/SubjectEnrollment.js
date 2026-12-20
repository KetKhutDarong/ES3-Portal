import mongoose from 'mongoose';

const subjectEnrollmentSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Student reference is required'],
      index: true,
    },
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
    status: {
      type: String,
      enum: ['ENROLLED', 'DROPPED', 'COMPLETED'],
      default: 'ENROLLED',
    },
    enrolledAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

// Compound constraint preventing duplicate subject enrollment in the same semester
subjectEnrollmentSchema.index({ studentId: 1, subjectId: 1, semesterId: 1 }, { unique: true });

export const SubjectEnrollment =
  mongoose.models.SubjectEnrollment || mongoose.model('SubjectEnrollment', subjectEnrollmentSchema);
