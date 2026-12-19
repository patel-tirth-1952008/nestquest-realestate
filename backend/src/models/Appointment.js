import mongoose from 'mongoose';

export const APPOINTMENT_STATUS = ['pending', 'confirmed', 'cancelled'];

/**
 * A property viewing. One model serves both guests (user = null, identified by email plus a
 * secret cancel token) and logged-in users (user set).
 */
const appointmentSchema = new mongoose.Schema(
  {
    property: { type: mongoose.Schema.Types.ObjectId, ref: 'Property', required: true, index: true },
    /** Denormalised so "requests on my listings" is a single indexed query. */
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    isGuest: { type: Boolean, default: false },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },
    phone: { type: String, trim: true, maxlength: 20, default: '' },
    message: { type: String, trim: true, maxlength: 1000, default: '' },
    scheduledAt: { type: Date, required: true },
    status: { type: String, enum: APPOINTMENT_STATUS, default: 'pending' },
    /** true while pending/confirmed: backs the "no double-booking of the same slot" unique index. */
    active: { type: Boolean, default: true },
    cancelledBy: { type: String, enum: ['requester', 'owner', 'system', null], default: null },
    cancelReason: { type: String, maxlength: 300, default: '' },
    /** sha256 of the guest's cancel token (the token itself is only ever emailed/returned once). */
    cancelTokenHash: { type: String, select: false },
    /** Snapshot so the dashboard still makes sense if the listing is later deleted. */
    propertySnapshot: {
      title: String,
      city: String,
      locality: String,
      image: String,
      slug: String,
    },
    idempotencyKey: { type: String, select: false },
    /** Seeded sample visit: refreshed into the future on boot so the demo always has pending requests. */
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true },
);

// Dashboard lists ("received" for owners, "mine" for requesters), newest first.
appointmentSchema.index({ owner: 1, scheduledAt: -1 });
appointmentSchema.index({ user: 1, scheduledAt: -1 });
// Per-address limits: upcoming active bookings, and bookings made in the last 24 h.
appointmentSchema.index({ email: 1, active: 1, scheduledAt: 1 });
appointmentSchema.index({ email: 1, createdAt: -1 });
appointmentSchema.index({ idempotencyKey: 1 }, { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } });
// The same person cannot hold two active bookings for the same property at the same time.
appointmentSchema.index({ property: 1, email: 1, scheduledAt: 1 }, { unique: true, partialFilterExpression: { active: true } });

appointmentSchema.pre('save', function syncActive() {
  this.active = this.status !== 'cancelled';
});

export const Appointment = mongoose.models.Appointment || mongoose.model('Appointment', appointmentSchema);
