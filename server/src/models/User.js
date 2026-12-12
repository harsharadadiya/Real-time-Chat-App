import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';

// Colors for the letter avatars (picked once, when the account is created)
export const AVATAR_COLORS = ['#3d3bf3', '#0f9d8a', '#e2572b', '#b4338a', '#2f7de1', '#8a5cf5', '#d18b00', '#16803c'];

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 50 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 120 },
    // select: false = never returned by queries unless asked for with .select('+password')
    password: { type: String, required: true, select: false },
    about: { type: String, trim: true, maxlength: 140, default: 'Hey there! I am using Relay.' },
    avatarColor: { type: String, default: () => AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)] },
    lastSeen: { type: Date, default: Date.now },
    // Goes up by 1 when the password changes or the account is deleted: older tokens stop working
    tokenVersion: { type: Number, default: 0, select: false },
  },
  { timestamps: true }
);

// Hash the password before saving (only when it is new or changed). bcrypt cost 12.
userSchema.pre('save', async function hashPassword() {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, 12);
  if (!this.isNew) this.tokenVersion = (this.tokenVersion ?? 0) + 1;
});

userSchema.methods.comparePassword = function comparePassword(plain) {
  return bcrypt.compare(plain, this.password);
};

// Never send secrets to the browser
userSchema.set('toJSON', {
  versionKey: false,
  transform(_doc, ret) {
    delete ret.password;
    delete ret.tokenVersion;
    return ret;
  },
});

/** Public fields other users may see */
export const PUBLIC_USER_FIELDS = 'name email about avatarColor lastSeen';

export const User = mongoose.model('User', userSchema);
