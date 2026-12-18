
import React, { useEffect, useState } from 'react';
import Auth from './Auth.jsx';
import Profile from './Profile.jsx';
import StudentDirectory from './StudentDirectory.jsx';
import Messages from './Messages.jsx';
import StudyGroups from './StudyGroups.jsx';
import Friends from './Friends.jsx';
import PhotoSharing from './PhotoSharing.jsx';
import PhotoEditor from './PhotoEditor.jsx';
import Timetable from './Timetable.jsx';
import Notes from './Notes.jsx';
import Calls from './Calls.jsx';
import { supabase } from './supabase.js';

import {
  enableNotificationSound,
  requestNotificationPermission,
  startMessageNotifications
} from './notificationService.js';

export default function App() {
  const [session, setSession] = useState(null);
  const [checking, setChecking] = useState(true);
  const [activeTab, setActiveTab] = useState('Home');
  const [notificationStatus, setNotificationStatus] =
    useState('Enable Notifications');

  const [passwordRecovery, setPasswordRecovery] = useState(
    () => window.location.hash.includes('type=recovery')
  );

  const menu = [
    { name: 'Home', icon: '🏠' },
    { name: 'Messages', icon: '💬' },
    { name: 'Friends', icon: '👥' },
    { name: 'My Profile', icon: '👤' },
    { name: 'Students', icon: '🎓' },
    { name: 'Study Groups', icon: '🎓' },
    { name: 'Photo Sharing', icon: '📸' },
    { name: 'Photo Editor', icon: '🎨' },
    { name: 'Timetable', icon: '📅' },
    { name: 'My Notes', icon: '📝' },
    { name: 'Calls', icon: '📞' },
    { name: 'Settings', icon: '⚙️' }
  ];

  useEffect(() => {
    const { data: listener } =
      supabase.auth.onAuthStateChange((event, newSession) => {
        setSession(newSession);

        if (event === 'PASSWORD_RECOVERY') {
          setPasswordRecovery(true);
        }
      });

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setChecking(false);
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!session?.user?.id || passwordRecovery) return;

    const stopNotifications = startMessageNotifications(
      supabase,
      session.user.id
    );

    return stopNotifications;
  }, [session?.user?.id, passwordRecovery]);

  async function activateNotifications() {
    const soundReady = await enableNotificationSound();
    const permissionGranted =
      await requestNotificationPermission();

    if (soundReady && permissionGranted) {
      setNotificationStatus('🔔 Notifications Enabled');
    } else if (soundReady) {
      setNotificationStatus('🔔 Sound Enabled');
    } else {
      setNotificationStatus('Could not enable sound');
    }
  }

  if (checking) {
    return (
      <div className="auth-page">
        Loading CampusConnect...
      </div>
    );
  }

  if (!session || passwordRecovery) {
    return (
      <Auth
        onLogin={setSession}
        recoveryMode={passwordRecovery}
        onRecoveryComplete={() => setPasswordRecovery(false)}
      />
    );
  }

  return (
    <div className="app">
      <aside className="sidebar">
        <h2 className="logo">
          Campus<span>Connect</span>
        </h2>

        <p className="menu-title">MAIN MENU</p>

        <nav>
          {menu.map(item => (
            <button
              key={item.name}
              className={
                activeTab === item.name
                  ? 'nav-item active'
                  : 'nav-item'
              }
              onClick={() => setActiveTab(item.name)}
            >
              <span>{item.icon}</span>
              {item.name}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <p>Made for students 🎓</p>
          <small>CampusConnect v1.0</small>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div>
            <h3>{activeTab}</h3>
            <p>Your university community</p>
          </div>

          <div className="profile">
            <button onClick={activateNotifications}>
              {notificationStatus}
            </button>

            <span>{session.user.email}</span>

            <button onClick={() => supabase.auth.signOut()}>
              Sign Out
            </button>
          </div>
        </header>

        <section className="content">
          {activeTab === 'My Profile' ? (
            <Profile />
          ) : activeTab === 'Friends' ? (
            <Friends />
          ) : activeTab === 'Photo Sharing' ? (
            <PhotoSharing />
          ) : activeTab === 'Photo Editor' ? (
            <PhotoEditor />
          ) : activeTab === 'Students' ? (
            <StudentDirectory />
          ) : activeTab === 'Messages' ? (
            <Messages />
          ) : activeTab === 'Study Groups' ? (
            <StudyGroups />
          ) : activeTab === 'Timetable' ? (
            <Timetable />
          ) : activeTab === 'My Notes' ? (
            <Notes />
          ) : activeTab === 'Calls' ? (
            <Calls />
          ) : activeTab === 'Home' ? (
            <>
              <div className="welcome">
                <h1>Welcome to CampusConnect 👋</h1>
                <p>
                  Connect with friends, share knowledge
                  and organize your university life.
                </p>
              </div>

              <div className="stats">
                {[
                  ['💬', 'Messages', 'Chat with friends'],
                  ['👥', 'Friends', 'Build connections'],
                  ['🎓', 'Study Groups', 'Learn together'],
                  ['📝', 'My Notes', 'Save your ideas']
                ].map(item => (
                  <div className="stat-card" key={item[1]}>
                    <span>{item[0]}</span>
                    <h2>{item[1]}</h2>
                    <p>{item[2]}</p>
                  </div>
                ))}
              </div>

              <div className="welcome-card">
                <h2>Your student community</h2>
                <p>
                  A place to communicate, collaborate
                  and grow together.
                </p>
                <button
                  className="primary-btn"
                  onClick={() => setActiveTab('Study Groups')}
                >
                  Explore Study Groups
                </button>
              </div>
            </>
          ) : (
            <div className="welcome-card">
              <h1>{activeTab}</h1>
              <p>
                This section is under development.
                More features will be added soon.
              </p>
              <button
                className="primary-btn"
                onClick={() => setActiveTab('Home')}
              >
                Back to Home
              </button>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
