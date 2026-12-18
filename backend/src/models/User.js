const mongoose = require('mongoose');
const bcrypt = require('bcrypt');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    pin: { type: String, default: null },
    role: { type: String, enum: ['ADMIN', 'STAFF'], default: 'STAFF' },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

// Hash password and PIN before saving
userSchema.pre('save', async function() {
  if (this.isModified('password')) {
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
  }
  if (this.isModified('pin') && this.pin) {
    const salt = await bcrypt.genSalt(10);
    this.pin = await bcrypt.hash(this.pin, salt);
  }
});

// Method to compare passwords
userSchema.methods.matchPassword = async function(enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

// Method to compare PIN
userSchema.methods.matchPin = async function(enteredPin) {
  if (!this.pin) return false;
  return await bcrypt.compare(String(enteredPin), this.pin);
};

module.exports = mongoose.model('User', userSchema);
