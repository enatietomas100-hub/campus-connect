

import React, { useState } from 'react';
import { supabase } from './supabase.js';

export default function Auth({ onLogin }) {
  const [mode, setMode] = useState('signup');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
            emailRedirectTo:
              'https://campus-connect-jade-six.vercel.app'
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
      } else {
        const { data, error } =
          await supabase.auth.signInWithPassword({
            email,
            password
          });

        if (error) throw error;
        onLogin(data.session);
      }
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={handleSubmit}>
        <h1>CampusConnect</h1>
        <p>Connect. Communicate. Learn.</p>

        <h2>
          {mode === 'signup' ? 'Create your account' : 'Welcome back'}
        </h2>

        {mode === 'signup' && (
          <input
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="Full name"
            required
          />
        )}

        <input
          type="email"
          value={email}
          onChange={e => setEmail(e.target.value)}
          placeholder="Email address"
          required
        />

        <input
          type="password"
          value={password}
          onChange={e => setPassword(e.target.value)}
          placeholder="Password (minimum 8 characters)"
          minLength={8}
          required
        />

        <button type="submit" disabled={loading}>
          {loading
            ? 'Please wait...'
            : mode === 'signup'
              ? 'Create Account'
              : 'Sign In'}
        </button>

        {message && <p role="status">{message}</p>}

        <button
          type="button"
          className="switch-auth"
          onClick={() => {
            setMode(mode === 'signup' ? 'login' : 'signup');
            setMessage('');
          }}
        >
          {mode === 'signup'
            ? 'Already registered? Sign in'
            : 'New student? Create an account'}
        </button>
      </form>
    </div>
  );
}
