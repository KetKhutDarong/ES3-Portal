import mongoose from 'mongoose';

const semesterSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Semester name is required'],
      trim: true,
    },
    academicYear: {
      type: String,
      required: [true, 'Academic year is required'],
      trim: true,
      default: '2025-2026',
    },
    startDate: {
      type: Date,
      required: [true, 'Start date is required'],
    },
    endDate: {
      type: Date,
      required: [true, 'End date is required'],
      validate: {
        validator: function (value) {
          if (!this.startDate || !value) return true;
          return new Date(value) > new Date(this.startDate);
        },
        message: 'End date must be strictly after start date',
      },
    },
    status: {
      type: String,
      enum: ['UPCOMING', 'ACTIVE', 'COMPLETED'],
      default: 'UPCOMING',
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
  }
);

// Date range validation
semesterSchema.pre('validate', function (next) {
  if (this.startDate && this.endDate && this.startDate >= this.endDate) {
    this.invalidate('endDate', 'End date must be strictly after start date');
  }
  next();
});

// Guard against improper modification of COMPLETED semesters
semesterSchema.pre('save', function (next) {
  if (!this.isNew && this.isModified() && this._originalStatus === 'COMPLETED') {
    return next(new Error('Modifications to COMPLETED semesters are not permitted to preserve historical records'));
  }
  next();
});

export const Semester = mongoose.models.Semester || mongoose.model('Semester', semesterSchema);
