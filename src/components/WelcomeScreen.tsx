'use client';

import React from 'react';
import { ArrowRight, Play } from 'lucide-react';
import { motion } from 'motion/react';

interface WelcomeScreenProps {
  userName: string;
  motivationalVisuals: boolean;
  todayWorkoutName?: string;
  onEnterDashboard: () => void;
  onQuickStartWorkout: () => void;
}

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({
  userName,
  motivationalVisuals,
  todayWorkoutName,
  onEnterDashboard,
  onQuickStartWorkout,
}) => {
  return (
    <div className="min-h-screen bg-[#0F1114] text-[#F4F5F6] flex flex-col justify-between relative overflow-hidden">
      {motivationalVisuals && (
        <div className="absolute inset-0 pointer-events-none">
          <img
            src="/images/welcome_gym_hero_1796577768188.jpg"
            alt="Barbell and iron plates in dark gym"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover opacity-45"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0F1114] via-[#0F1114]/75 to-[#0F1114]/55" />
        </div>
      )}

      <header className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 py-4 sm:py-6 pt-safe flex items-center justify-between gap-3 sm:gap-8">
        <span className="font-display text-lg sm:text-xl tracking-wide font-bold text-[#F4F5F6] truncate">
          KUNAL&apos;S GYM TRACKER
        </span>
        <button
          onClick={onEnterDashboard}
          className="text-xs sm:text-sm font-medium text-[#D1D5DB] hover:text-white transition-colors whitespace-nowrap shrink-0 min-h-[44px] px-2 sm:px-3"
        >
          Skip to Dashboard
        </button>
      </header>

      <main className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12 my-auto">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="max-w-2xl"
        >
          <p className="text-sm font-medium text-lime-400 tracking-wide mb-3">
            Welcome back, {userName}
          </p>
          <h1 className="font-display text-4xl sm:text-6xl lg:text-7xl font-bold tracking-tight leading-[1.02] text-white mb-4 sm:mb-5">
            CHAL KUNAL, TU KAR LEGA! 🔥
          </h1>
          <p className="text-base sm:text-xl text-[#D1D5DB] max-w-xl leading-relaxed mb-7 sm:mb-8">
            One more rep. One step stronger.
          </p>

          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 sm:gap-4">
            <button
              onClick={onQuickStartWorkout}
              className="inline-flex items-center justify-center gap-2.5 bg-lime-400 hover:bg-lime-300 text-[#0F1114] font-semibold px-6 py-3.5 rounded-xl transition-colors min-h-[48px] cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current shrink-0" />
              <span className="truncate">{todayWorkoutName ? `Start ${todayWorkoutName}` : 'Start Workout'}</span>
            </button>

            <button
              onClick={onEnterDashboard}
              className="inline-flex items-center justify-center gap-2 bg-[#1B1F26]/90 hover:bg-[#252A33] text-[#F4F5F6] border border-[#2E3440] font-medium px-6 py-3.5 rounded-xl transition-colors min-h-[48px] cursor-pointer"
            >
              <span>Open Dashboard</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </div>
        </motion.div>
      </main>

      <footer className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-6 pb-safe flex flex-wrap items-center justify-between gap-2 sm:gap-4 text-xs text-[#9CA3AF] border-t border-white/10">
        <span>Strength Progression · Split Planner · Attendance · Nutrition</span>
        <span>Persistent Local Training Log</span>
      </footer>
    </div>
  );
};
