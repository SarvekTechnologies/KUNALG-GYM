"use client";

import React, { useState } from "react";
import { Lock, Plus, UserCheck } from "lucide-react";
import { api, setAuthToken } from "../lib/api";
import type { UserProfile } from "../types";

interface AuthAccountOption {
  id: string;
  name: string;
  email: string;
  avatar_url: string;
  has_password: number;
}

interface AuthGateProps {
  accounts: AuthAccountOption[];
  onAuthenticated: (user: UserProfile) => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  accounts,
  onAuthenticated,
}) => {
  const [selectedId, setSelectedId] = useState<string>(accounts[0]?.id || "");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"login" | "register">(
    accounts.length > 0 ? "login" : "register",
  );
  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const selectedAccount =
    accounts.find((a) => a.id === selectedId) || accounts[0];

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAccount) return;
    setError("");
    setSubmitting(true);
    try {
      const res = await api.post<{ token: string; user: UserProfile }>(
        "/auth/login",
        {
          userId: selectedAccount.id,
          password: selectedAccount.has_password ? password : undefined,
        },
      );
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err: any) {
      setError(err.message || "Could not sign in");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regName.trim()) {
      setError("Please enter your name");
      return;
    }
    setError("");
    setSubmitting(true);
    try {
      const res = await api.post<{ token: string; user: UserProfile }>(
        "/auth/register",
        {
          name: regName.trim(),
          email: regEmail.trim(),
          password: regPassword || undefined,
        },
      );
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err: any) {
      setError(err.message || "Could not create profile");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0F1114] text-[#F4F5F6] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#171A1F] border border-[#2A2F38] rounded-2xl p-6 sm:p-8">
        <div className="mb-6">
          <h1 className="font-display text-3xl font-bold tracking-tight text-white">
            KUNAL&apos;S GYM TRACKER
          </h1>
          <p className="text-sm text-[#9CA3AF] mt-1">
            CHAL KUNAL, TU KAR LEGA! 🔥
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#0F1114] rounded-xl mb-6 border border-[#2A2F38]">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError("");
            }}
            className={`flex-1 py-2 px-3 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
              mode === "login"
                ? "bg-[#222730] text-white"
                : "text-[#9CA3AF] hover:text-white"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("register");
              setError("");
            }}
            className={`flex-1 py-2 px-3 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
              mode === "register"
                ? "bg-[#222730] text-white"
                : "text-[#9CA3AF] hover:text-white"
            }`}
          >
            New Profile
          </button>
        </div>

        {error && (
          <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-sm text-red-300">
            {error}
          </div>
        )}

        {mode === "login" && accounts.length > 0 ? (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#9CA3AF] mb-2">
                Select Athlete Profile
              </label>
              <div className="space-y-2">
                {accounts.map((acc) => (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(acc.id);
                      setPassword("");
                      setError("");
                    }}
                    className={`w-full flex items-center justify-between p-3 rounded-xl border text-left transition-colors min-h-[56px] ${
                      selectedAccount?.id === acc.id
                        ? "bg-[#1E232B] border-lime-400/60 text-white"
                        : "bg-[#111317] border-[#262B34] text-[#D1D5DB] hover:border-[#3A414E]"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={
                          acc.avatar_url ||
                          "/images/profile_athlete_avatar_1796577770371.jpg"
                        }
                        alt={acc.name}
                        referrerPolicy="no-referrer"
                        className="w-9 h-9 rounded-lg object-cover shrink-0 bg-[#262B34]"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold truncate">
                          {acc.name}
                        </div>
                        {acc.email && (
                          <div className="text-xs text-[#9CA3AF] truncate">
                            {acc.email}
                          </div>
                        )}
                      </div>
                    </div>
                    {acc.has_password ? (
                      <Lock className="w-4 h-4 text-[#9CA3AF] shrink-0" />
                    ) : (
                      <UserCheck className="w-4 h-4 text-lime-400 shrink-0" />
                    )}
                  </button>
                ))}
              </div>
            </div>

            {selectedAccount?.has_password ? (
              <div>
                <label className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                  Password
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0F1114] border border-[#2A2F38] text-white focus:outline-none focus:border-lime-400 min-h-[44px]"
                  required
                />
              </div>
            ) : null}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 px-4 rounded-xl bg-lime-400 hover:bg-lime-300 text-[#0F1114] font-semibold text-sm transition-colors min-h-[48px] cursor-pointer disabled:opacity-60"
            >
              {submitting
                ? "Signing in..."
                : `Continue as ${selectedAccount?.name}`}
            </button>
          </form>
        ) : (
          <form onSubmit={handleRegister} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                Name
              </label>
              <input
                type="text"
                value={regName}
                onChange={(e) => setRegName(e.target.value)}
                placeholder="Your name"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0F1114] border border-[#2A2F38] text-white focus:outline-none focus:border-lime-400 min-h-[44px]"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                Email (optional)
              </label>
              <input
                type="email"
                value={regEmail}
                onChange={(e) => setRegEmail(e.target.value)}
                placeholder="athlete@example.com"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0F1114] border border-[#2A2F38] text-white focus:outline-none focus:border-lime-400 min-h-[44px]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                Password (optional)
              </label>
              <input
                type="password"
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                placeholder="Min 4 characters or leave blank"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0F1114] border border-[#2A2F38] text-white focus:outline-none focus:border-lime-400 min-h-[44px]"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-lime-400 hover:bg-lime-300 text-[#0F1114] font-semibold text-sm transition-colors min-h-[48px] cursor-pointer disabled:opacity-60"
            >
              <Plus className="w-4 h-4" />
              <span>
                {submitting ? "Creating Profile..." : "Create Training Profile"}
              </span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
