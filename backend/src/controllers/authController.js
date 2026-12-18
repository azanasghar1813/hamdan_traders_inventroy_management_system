const User = require('../models/User');
const generateToken = require('../utils/generateToken');

// @desc    Register a new user
// @route   POST /api/auth/register
// @access  Public (Initial setup if 0 users exist) or Admin
const registerUser = async (req, res) => {
  try {
    const { name, email, password, role } = req.body;

    const userCount = await User.countDocuments();
    const isFirstUser = userCount === 0;

    // If users already exist, only authenticated ADMIN can register new users
    if (!isFirstUser) {
      if (!req.user || req.user.role !== 'ADMIN') {
        return res.status(403).json({
          success: false,
          message: 'Only administrators can register new users'
        });
      }
    }

    const userExists = await User.findOne({ email });

    if (userExists) {
      return res.status(400).json({ success: false, message: 'User already exists' });
    }

    const user = await User.create({
      name,
      email,
      password,
      role: isFirstUser ? 'ADMIN' : (role || 'STAFF')
    });

    if (user) {
      res.status(201).json({
        success: true,
        data: {
          _id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
          token: generateToken(user._id)
        },
        message: isFirstUser ? 'Initial Administrator account created successfully' : 'User registered successfully'
      });
    } else {
      res.status(400).json({ success: false, message: 'Invalid user data' });
    }
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Auth user & get token
// @route   POST /api/auth/login
// @access  Public
const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email });

    if (user && (await user.matchPassword(password))) {
      if (!user.isActive) {
        return res.status(401).json({ success: false, message: 'Account is inactive' });
      }

      res.json({
        success: true,
        data: {
          _id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
          token: generateToken(user._id)
        }
      });
    } else {
      res.status(401).json({ success: false, message: 'Invalid email or password' });
    }
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Auth user via 4-digit PIN & get token
// @route   POST /api/auth/pin-login
// @access  Public
const pinLoginUser = async (req, res) => {
  try {
    const { pin, email } = req.body;
    const pinStr = String(pin || '').trim();

    if (!/^\d{4,6}$/.test(pinStr)) {
      return res.status(400).json({ success: false, message: 'Please enter a valid 4-digit PIN' });
    }

    let matchedUser = null;

    if (email) {
      const user = await User.findOne({ email, isActive: true });
      if (user && (await user.matchPin(pinStr))) {
        matchedUser = user;
      }
    } else {
      const usersWithPin = await User.find({ isActive: true, pin: { $ne: null } });
      for (const candidate of usersWithPin) {
        if (await candidate.matchPin(pinStr)) {
          matchedUser = candidate;
          break;
        }
      }

      // Bootstrap default PIN (0300) for primary active ADMIN if no user has a custom PIN set yet
      if (!matchedUser && usersWithPin.length === 0) {
        const defaultPin = process.env.DEFAULT_LOGIN_PIN || '0300';
        if (pinStr === defaultPin) {
          matchedUser = await User.findOne({ isActive: true, role: 'ADMIN' }).sort({ createdAt: 1 });
        }
      }
    }

    if (!matchedUser) {
      return res.status(401).json({ success: false, message: 'Invalid PIN' });
    }

    res.json({
      success: true,
      data: {
        _id: matchedUser._id,
        name: matchedUser.name,
        email: matchedUser.email,
        role: matchedUser.role,
        token: generateToken(matchedUser._id)
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get user profile
// @route   GET /api/auth/me
// @access  Private
const getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('-password -pin');
    res.json({ success: true, data: user });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  registerUser,
  loginUser,
  pinLoginUser,
  getMe
};
