import React from 'react';
import { FiTool } from 'react-icons/fi';

const UnderProgress = () => {
  return (
    <div
      className="min-h-screen flex items-center justify-center p-4"
      style={{
        background: 'linear-gradient(180deg, #18181b 0%, #141416 50%, #111113 100%)',
        fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      }}
    >
      <div
        className="w-full max-w-md rounded-2xl p-2.5 shadow-2xl"
        style={{ backgroundColor: '#141416' }}
      >
        <div
          className="rounded-xl px-6 py-8 text-center"
          style={{ border: '1px solid rgba(212, 175, 55, 0.36)' }}
        >
          <img
            src="/receipt-logo.png"
            alt="Hamdan Traders"
            className="w-56 h-auto mx-auto mb-5 select-none"
          />

          <div
            className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-widest border mb-5"
            style={{
              color: '#fbbf24',
              borderColor: 'rgba(251, 191, 36, 0.5)',
              backgroundColor: 'rgba(245, 158, 11, 0.1)',
            }}
          >
            <FiTool className="w-3.5 h-3.5" />
            Under Progress
          </div>

          <h1 className="text-xl font-bold text-white mb-2">
            System Upgrade in Progress
          </h1>
          <p className="text-sm text-gray-300 leading-relaxed mb-6">
            Hamdan Traders Inventory &amp; Billing System is currently being updated with new features. We&apos;ll be live shortly.
          </p>

          <div
            className="h-px w-full my-5"
            style={{
              background:
                'linear-gradient(90deg, rgba(212,175,55,0.05) 0%, rgba(212,175,55,0.5) 50%, rgba(212,175,55,0.05) 100%)',
            }}
          />

          <p className="text-xs text-gray-400">
            For urgent inquiries, contact support at{' '}
            <span className="font-semibold text-amber-400">0342-7066034</span>
          </p>
        </div>
      </div>
    </div>
  );
};

export default UnderProgress;
