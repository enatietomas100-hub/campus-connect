
import React, { useState } from 'react';
import { supabase } from './supabase.js';

const APP_URL = 'https://campus-connect-jade-six.vercel.app';

export default function Auth({
  onLogin,
  recoveryMode = false,
  onRecoveryComplete = () => {}
}) {
  const [mode, setMode] = useState(
    recoveryMode ? 'updatePassword' : 'signup'
  );

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setMessage('');

    try {
      if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: name },
            emailRedirectTo: APP_URL
          }
        });

        if (error) throw error;

        if (data.session) {
          onLogin(data.session);
        } else {
          setMessage(
            'Registration successful! Check your email to confirm your account.'
          );
        }

      } else if (mode === 'login') {
        const { data, error } =
          await supabase.auth.signInWithPassword({
            email,
            password
          });

        if (error) throw error;
        onLogin(data.session);

      } else if (mode === 'forgot') {
        const { error } =
          await supabase.auth.resetPasswordForEmail(email, {
            redirectTo: APP_URL
          });

        if (error) throw error;

        setMessage(
          'If an account exists for this email, a password reset link has been sent. Check your inbox and spam folder.'
        );

        setMode('login');

      } else if (mode === 'updatePassword') {
        if (password !== confirmPassword) {
          throw new Error('The passwords do not match.');
        }

        const { error } = await supabase.auth.updateUser({
          password
        });

        if (error) throw error;

        setMessage('Your password has been updated successfully.');
        setPassword('');
        setConfirmPassword('');
        onRecoveryComplete();
      }

    } catch (error) {
      setMessage(error.message || 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  }

  function changeMode(nextMode) {
    setMode(nextMode);
    setMessage('');
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
  }

  const isSignup = mode === 'signup';
  const isForgot = mode === 'forgot';
  const isUpdatingPassword = mode === 'updatePassword';

  return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={handleSubmit}>

        <h1>CampusConnect</h1>
        <p>Connect. Communicate. Learn.</p>

        <h2>
          {isSignup
            ? 'Create your account'
            : isForgot
              ? 'Reset your password'
              : isUpdatingPassword
                ? 'Choose a new password'
                : 'Welcome back'}
        </h2>

        {isSignup && (
          <input
            className="auth-input"
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="Full name"
            autoComplete="name"
            required
          />
        )}

        {(isSignup || mode === 'login' || isForgot) && (
          <input
            className="auth-input"
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            placeholder="Email address"
            autoComplete="email"
            required
          />
        )}

        {!isForgot && (
          <div className="password-field">
            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder={
                isUpdatingPassword
                  ? 'New password (minimum 8 characters)'
                  : 'Password (minimum 8 characters)'
              }
              autoComplete={
                isUpdatingPassword || isSignup
                  ? 'new-password'
                  : 'current-password'
              }
              minLength={8}
              required
            />

            <button
              type="button"
              className="password-toggle"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? '🙈' : '👁️'}
            </button>
          </div>
        )}

        {isUpdatingPassword && (
          <div className="password-field">
            <input
              type={showConfirmPassword ? 'text' : 'password'}
              value={confirmPassword}
              onChange={e => setConfirmPassword(e.target.value)}
              placeholder="Confirm new password"
              autoComplete="new-password"
              minLength={8}
              required
            />

            <button
              type="button"
              className="password-toggle"
              onClick={() =>
                setShowConfirmPassword(!showConfirmPassword)
              }
              aria-label={
                showConfirmPassword ? 'Hide password' : 'Show password'
              }
            >
              {showConfirmPassword ? '🙈' : '👁️'}
            </button>
          </div>
        )}

        <button type="submit" disabled={loading}>
          {loading
            ? 'Please wait...'
            : isSignup
              ? 'Create Account'
              : isForgot
                ? 'Send Reset Link'
                : isUpdatingPassword
                  ? 'Update Password'
                  : 'Sign In'}
        </button>

        {message && (
          <p role="status" className="auth-message">
            {message}
          </p>
        )}

        {mode === 'login' && (
          <button
            type="button"
            className="switch-auth"
            onClick={() => changeMode('forgot')}
          >
            Forgot password?
          </button>
        )}

        {!isUpdatingPassword && (
          <button
            type="button"
            className="switch-auth"
            onClick={() =>
              changeMode(isSignup ? 'login' : 'signup')
            }
          >
            {isSignup
              ? 'Already registered? Sign in'
              : 'Back to sign in'}
          </button>
        )}

      </form>
    </div>
  );
}
