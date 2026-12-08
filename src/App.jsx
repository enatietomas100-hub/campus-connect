
import React, { useState } from 'react';

export default function App() {
  const [activeTab, setActiveTab] = useState('Home');

  const menu = [
    { name: 'Home', icon: '🏠' },
    { name: 'Messages', icon: '💬' },
    { name: 'Friends', icon: '👥' },
    { name: 'Study Groups', icon: '🎓' },
    { name: 'Photo Editor', icon: '🎨' },
    { name: 'Timetable', icon: '📅' },
    { name: 'My Notes', icon: '📝' },
    { name: 'Calls', icon: '📞' },
    { name: 'Settings', icon: '⚙️' }
  ];

  return (
    <div className="app">
      <aside className="sidebar">
        <h2 className="logo">Campus<span>Connect</span></h2>

        <p className="menu-title">MAIN MENU</p>

        <nav>
          {menu.map(item => (
            <button
              key={item.name}
              className={
                activeTab === item.name ? 'nav-item active' : 'nav-item'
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
            <div className="avatar">T</div>
            <span>My Account</span>
          </div>
        </header>

        <section className="content">
          {activeTab === 'Home' ? (
            <>
              <div className="welcome">
                <h1>Welcome to CampusConnect 👋</h1>
                <p>
                  Connect with friends, share knowledge
                  and organize your university life.
                </p>
              </div>

              <div className="stats">
                <div className="stat-card">
                  <span>💬</span>
                  <h2>Messages</h2>
                  <p>Chat with friends</p>
                </div>

                <div className="stat-card">
                  <span>👥</span>
                  <h2>Friends</h2>
                  <p>Build connections</p>
                </div>

                <div className="stat-card">
                  <span>🎓</span>
                  <h2>Study Groups</h2>
                  <p>Learn together</p>
                </div>

                <div className="stat-card">
                  <span>📝</span>
                  <h2>My Notes</h2>
                  <p>Save your ideas</p>
                </div>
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
                Welcome to {activeTab}.
                This section is part of CampusConnect.
                We will implement its full functionality
                in the next development stages.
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
