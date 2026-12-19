import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import config from '../config.js';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
    phone: { type: String, trim: true, maxlength: 20, default: '' },
    passwordHash: { type: String, required: true, select: false },
    /** Bumped on password change/reset: every JWT issued before that stops working. */
    tokenVersion: { type: Number, default: 0 },
    /** Shared public demo account (credentials are in the README): can't change password or profile. */
    isDemo: { type: Boolean, default: false },
    /** Saved / shortlisted properties, most recent last. Capped at 200 by the route. */
    saved: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Property' }],
    resetTokenHash: { type: String, select: false, index: { sparse: true } },
    resetTokenExpires: { type: Date, select: false },
  },
  { timestamps: true },
);

userSchema.methods.setPassword = async function setPassword(plain) {
  this.passwordHash = await bcrypt.hash(plain, config.bcryptRounds);
};

userSchema.methods.checkPassword = function checkPassword(plain) {
  return bcrypt.compare(plain, this.passwordHash || '');
};

userSchema.methods.toPublic = function toPublic() {
  return { id: this._id.toString(), name: this.name, email: this.email, phone: this.phone, isDemo: Boolean(this.isDemo), createdAt: this.createdAt };
};

export const User = mongoose.models.User || mongoose.model('User', userSchema);
