import React, { useState, useContext, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import { FiLock, FiMail, FiLogIn, FiEye, FiEyeOff, FiDelete, FiKey } from 'react-icons/fi';

const PIN_LENGTH = 4;

const LoginPage = () => {
  const [mode, setMode] = useState('pin'); // 'pin' (default) | 'email'
  const [pin, setPin] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const { login, loginWithPin } = useContext(AuthContext);
  const navigate = useNavigate();

  const submitPin = useCallback(
    async (enteredPin) => {
      if (loading || enteredPin.length !== PIN_LENGTH) return;
      setError('');
      setLoading(true);

      const result = await loginWithPin(enteredPin);
      if (result.success) {
        navigate('/');
      } else {
        setError(result.message || 'Invalid PIN');
        setPin('');
        setLoading(false);
      }
    },
    [loading, loginWithPin, navigate]
  );

  const handleDigit = useCallback(
    (digit) => {
      if (loading) return;
      setError('');
      setPin((prev) => {
        if (prev.length >= PIN_LENGTH) return prev;
        const next = prev + digit;
        if (next.length === PIN_LENGTH) {
          submitPin(next);
        }
        return next;
      });
    },
    [loading, submitPin]
  );

  const handleBackspace = useCallback(() => {
    if (loading) return;
    setError('');
    setPin((prev) => prev.slice(0, -1));
  }, [loading]);

  const handleClear = useCallback(() => {
    if (loading) return;
    setError('');
    setPin('');
  }, [loading]);

  // Support physical keyboard input in PIN mode
  useEffect(() => {
    if (mode !== 'pin') return;
    const onKeyDown = (e) => {
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        handleClear();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, handleDigit, handleBackspace, handleClear]);

  const handleEmailSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const result = await login(email, password);

    if (result.success) {
      navigate('/');
    } else {
      setError(result.message);
      setLoading(false);
    }
  };

  const switchMode = (targetMode) => {
    setError('');
    setPin('');
    setMode(targetMode);
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col justify-center py-8 px-4 sm:px-6 lg:px-8 bg-gradient-to-br from-blue-50 to-gray-100">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center">
          <div className="w-16 h-16 bg-blue-600 rounded-full flex items-center justify-center shadow-lg">
            <FiLock className="w-8 h-8 text-white" />
          </div>
        </div>
        <h2 className="mt-5 text-center text-2xl sm:text-3xl font-extrabold text-gray-900">
          {mode === 'pin' ? 'Enter Access PIN' : 'Sign in to your account'}
        </h2>
        <p className="mt-1.5 text-center text-sm text-gray-600">
          Hamdan Traders Inventory Management
        </p>
      </div>

      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-7 px-5 shadow-xl rounded-2xl sm:px-10 border border-gray-100">
          {error && (
            <div className="bg-red-50 border-l-4 border-red-500 p-3.5 mb-5 rounded-md">
              <p className="text-sm text-red-700 font-medium text-center">{error}</p>
            </div>
          )}

          {mode === 'pin' ? (
            <div>
              {/* 4-Digit PIN Dots */}
              <div className="flex justify-center items-center gap-4 my-4">
                {Array.from({ length: PIN_LENGTH }).map((_, idx) => {
                  const isFilled = idx < pin.length;
                  return (
                    <div
                      key={idx}
                      className={`w-4 h-4 rounded-full transition-all duration-150 ${
                        isFilled
                          ? 'bg-blue-600 scale-110 shadow-sm'
                          : 'bg-gray-200 border border-gray-300'
                      }`}
                    />
                  );
                })}
              </div>

              <p className="text-center text-xs text-gray-500 mb-5 h-4">
                {loading ? 'Verifying PIN...' : 'Enter 4-digit PIN to unlock'}
              </p>

              {/* Numeric Keypad */}
              <div className="grid grid-cols-3 gap-3 max-w-[260px] mx-auto">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                  <button
                    key={digit}
                    type="button"
                    disabled={loading}
                    onClick={() => handleDigit(digit)}
                    className="h-14 rounded-xl bg-gray-50 hover:bg-blue-50 active:bg-blue-100 border border-gray-200 text-xl font-bold text-gray-800 transition-colors cursor-pointer disabled:opacity-50 select-none"
                  >
                    {digit}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={loading || pin.length === 0}
                  onClick={handleClear}
                  className="h-14 rounded-xl bg-gray-50 hover:bg-gray-100 active:bg-gray-200 border border-gray-200 text-xs font-semibold text-gray-500 transition-colors cursor-pointer disabled:opacity-40 select-none"
                >
                  Clear
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleDigit('0')}
                  className="h-14 rounded-xl bg-gray-50 hover:bg-blue-50 active:bg-blue-100 border border-gray-200 text-xl font-bold text-gray-800 transition-colors cursor-pointer disabled:opacity-50 select-none"
                >
                  0
                </button>
                <button
                  type="button"
                  disabled={loading || pin.length === 0}
                  onClick={handleBackspace}
                  aria-label="Backspace"
                  className="h-14 rounded-xl bg-gray-50 hover:bg-gray-100 active:bg-gray-200 border border-gray-200 flex items-center justify-center text-gray-600 transition-colors cursor-pointer disabled:opacity-40 select-none"
                >
                  <FiDelete className="w-5 h-5" />
                </button>
              </div>

              {/* Optional Switch to Email & Password */}
              <div className="mt-6 pt-4 border-t border-gray-100 text-center">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => switchMode('email')}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:text-blue-700 cursor-pointer"
                >
                  <FiMail className="w-4 h-4" />
                  Use Email &amp; Password instead
                </button>
              </div>
            </div>
          ) : (
            <div>
              <form className="space-y-5" onSubmit={handleEmailSubmit}>
                <div>
                  <label className="block text-sm font-medium text-gray-700">
                    Email address
                  </label>
                  <div className="mt-1 relative rounded-md shadow-sm">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <FiMail className="h-5 w-5 text-gray-400" />
                    </div>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="focus:ring-blue-500 focus:border-blue-500 block w-full pl-10 sm:text-sm border-gray-300 rounded-md py-2 border"
                      placeholder="admin@example.com"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700">
                    Password
                  </label>
                  <div className="mt-1 relative rounded-md shadow-sm">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <FiLock className="h-5 w-5 text-gray-400" />
                    </div>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="focus:ring-blue-500 focus:border-blue-500 block w-full pl-10 pr-10 sm:text-sm border-gray-300 rounded-md py-2 border"
                      placeholder="••••••••"
                    />
                    <div className="absolute inset-y-0 right-0 pr-3 flex items-center">
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="text-gray-400 hover:text-gray-600 focus:outline-none cursor-pointer"
                      >
                        {showPassword ? <FiEyeOff className="h-5 w-5" /> : <FiEye className="h-5 w-5" />}
                      </button>
                    </div>
                  </div>
                </div>

                <div>
                  <button
                    type="submit"
                    disabled={loading}
                    className={`w-full flex justify-center py-2.5 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 cursor-pointer ${loading ? 'opacity-70 cursor-not-allowed' : ''}`}
                  >
                    {loading ? (
                      <span className="flex items-center">
                        <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                        </svg>
                        Signing in...
                      </span>
                    ) : (
                      <span className="flex items-center">
                        <FiLogIn className="mr-2 h-5 w-5" /> Sign in
                      </span>
                    )}
                  </button>
                </div>
              </form>

              <div className="mt-5 pt-4 border-t border-gray-100 text-center">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => switchMode('pin')}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:text-blue-700 cursor-pointer"
                >
                  <FiKey className="w-4 h-4" />
                  Back to PIN Login
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
