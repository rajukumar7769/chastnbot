import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { authAPI } from '../services/api';
import { toast } from 'sonner';
import { MessageSquare, Mail, Lock, User, Loader2 } from 'lucide-react';

const Signup = () => {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [step, setStep] = useState(1); // 1: signup, 2: OTP
  const [formData, setFormData] = useState({
    email: '',
    username: '',
    password: '',
    display_name: '',
  });
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSignup = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      await authAPI.signup(formData);
      await authAPI.sendOTP({ email: formData.email, purpose: 'signup' });
      toast.success('OTP sent to your email');
      setStep(2);
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Signup failed');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOTP = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      await authAPI.verifyOTP({ email: formData.email, otp, purpose: 'signup' });
      // Login after successful verification
      const loginResponse = await authAPI.login({
        email: formData.email,
        password: formData.password,
      });
      login(loginResponse.data.access_token, loginResponse.data.user);
      toast.success('Account verified! Welcome to Chat Builder');
      navigate('/chat');
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Verification failed');
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  if (step === 2) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-6">
        <div className="w-full max-w-md">
          <div className="clay-card bg-card rounded-3xl p-8 fade-in">
            <div className="flex justify-center mb-8">
              <div className="clay-card bg-primary rounded-full p-4">
                <Mail className="w-12 h-12 text-primary-foreground" />
              </div>
            </div>

            <h1 className="text-4xl font-heading font-bold text-center mb-2" data-testid="otp-title">
              Verify Email
            </h1>
            <p className="text-center text-muted-foreground mb-8">
              Enter the 6-digit code sent to {formData.email}
            </p>

            <form onSubmit={handleVerifyOTP} className="space-y-6" data-testid="otp-form">
              <div>
                <input
                  type="text"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  maxLength={6}
                  className="w-full px-6 py-4 clay-input rounded-2xl bg-background border-none focus:ring-2 focus:ring-primary/50 transition-all text-center text-2xl font-mono tracking-widest"
                  placeholder="000000"
                  data-testid="otp-input"
                />
              </div>

              <button
                type="submit"
                disabled={loading || otp.length !== 6}
                className="w-full bg-primary text-primary-foreground py-4 rounded-full font-bold text-lg shadow-[8px_8px_16px_0px_rgba(0,0,0,0.15),inset_-2px_-2px_4px_0px_rgba(0,0,0,0.2),inset_2px_2px_4px_0px_rgba(255,255,255,0.4)] hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                data-testid="verify-button"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Verifying...
                  </>
                ) : (
                  'Verify & Continue'
                )}
              </button>
            </form>

            <button
              onClick={() => setStep(1)}
              className="mt-4 text-sm text-muted-foreground hover:text-foreground w-full text-center"
              data-testid="back-button"
            >
              ← Back to signup
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-6">
      <div className="w-full max-w-md">
        <div className="clay-card bg-card rounded-3xl p-8 fade-in">
          <div className="flex justify-center mb-8">
            <div className="clay-card bg-primary rounded-full p-4">
              <MessageSquare className="w-12 h-12 text-primary-foreground" />
            </div>
          </div>

          <h1 className="text-4xl font-heading font-bold text-center mb-2" data-testid="signup-title">
            Create Account
          </h1>
          <p className="text-center text-muted-foreground mb-8">
            Join Chat Builder today
          </p>

          <form onSubmit={handleSignup} className="space-y-6" data-testid="signup-form">
            <div>
              <label className="block text-sm font-medium mb-2" htmlFor="email">
                Email
              </label>
              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                <input
                  id="email"
                  name="email"
                  type="email"
                  required
                  value={formData.email}
                  onChange={handleChange}
                  className="w-full pl-12 pr-4 py-4 clay-input rounded-2xl bg-background border-none focus:ring-2 focus:ring-primary/50 transition-all"
                  placeholder="your@email.com"
                  data-testid="email-input"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium mb-2" htmlFor="username">
                Username
              </label>
              <div className="relative">
                <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                <input
                  id="username"
                  name="username"
                  type="text"
                  required
                  value={formData.username}
                  onChange={handleChange}
                  className="w-full pl-12 pr-4 py-4 clay-input rounded-2xl bg-background border-none focus:ring-2 focus:ring-primary/50 transition-all"
                  placeholder="johndoe"
                  data-testid="username-input"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium mb-2" htmlFor="password">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                <input
                  id="password"
                  name="password"
                  type="password"
                  required
                  value={formData.password}
                  onChange={handleChange}
                  className="w-full pl-12 pr-4 py-4 clay-input rounded-2xl bg-background border-none focus:ring-2 focus:ring-primary/50 transition-all"
                  placeholder="••••••••"
                  data-testid="password-input"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-primary text-primary-foreground py-4 rounded-full font-bold text-lg shadow-[8px_8px_16px_0px_rgba(0,0,0,0.15),inset_-2px_-2px_4px_0px_rgba(0,0,0,0.2),inset_2px_2px_4px_0px_rgba(255,255,255,0.4)] hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              data-testid="signup-button"
            >
              {loading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Creating account...
                </>
              ) : (
                'Create Account'
              )}
            </button>
          </form>

          <div className="mt-8 text-center text-sm text-muted-foreground">
            Already have an account?{' '}
            <Link
              to="/login"
              className="text-primary font-semibold hover:underline"
              data-testid="login-link"
            >
              Sign in
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Signup;
