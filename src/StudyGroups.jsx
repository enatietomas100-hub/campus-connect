
import React, { useEffect, useState } from 'react';
import { supabase } from './supabase.js';
import {
  getStudyGroups,
  createStudyGroup,
  joinStudyGroup,
  leaveStudyGroup
} from './studyGroupService.js';

export default function StudyGroups() {
  const [groups, setGroups] = useState([]);
  const [memberships, setMemberships] = useState([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');

  async function loadGroups() {
    try {
      const { data: { user } } = await supabase.auth.getUser();

      const groupData = await getStudyGroups();

      const { data: memberData, error } = await supabase
        .from('cc_group_members')
        .select('group_id')
        .eq('user_id', user.id);

      if (error) throw error;

      setGroups(groupData);
      setMemberships((memberData || []).map(item => item.group_id));
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadGroups();
  }, []);

  async function handleCreate(event) {
    event.preventDefault();

    try {
      setMessage('');
      if (!name.trim()) {
        setMessage('Enter a group name.');
        return;
      }

      await createStudyGroup(name, description);
      setName('');
      setDescription('');
      setMessage('Study group created successfully!');
      await loadGroups();
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function handleJoin(groupId) {
    try {
      await joinStudyGroup(groupId);
      setMessage('You joined the study group!');
      await loadGroups();
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function handleLeave(groupId) {
    try {
      await leaveStudyGroup(groupId);
      setMessage('You left the study group.');
      await loadGroups();
    } catch (error) {
      setMessage(error.message);
    }
  }

  if (loading) return <p>Loading study groups...</p>;

  return (
    <div className="welcome-card">
      <h1>Study Groups 🎓</h1>
      <p>Create a group and learn together.</p>

      {message && <p>{message}</p>}

      <form onSubmit={handleCreate}>
        <h2>Create a Study Group</h2>

        <input
          value={name}
          onChange={event => setName(event.target.value)}
          placeholder="Group name"
          maxLength={100}
          required
        />

        <textarea
          value={description}
          onChange={event => setDescription(event.target.value)}
          placeholder="Group description"
        />

        <button type="submit" className="primary-btn">
          Create Group
        </button>
      </form>

      <h2>Available Groups</h2>

      {groups.length === 0 && <p>No study groups yet.</p>}

      <div className="stats">
        {groups.map(group => {
          const joined = memberships.includes(group.id);

          return (
            <div className="stat-card" key={group.id}>
              <h2>{group.name}</h2>
              <p>{group.description || 'No description'}</p>

              {joined ? (
                <button
                  onClick={() => handleLeave(group.id)}
                >
                  Leave Group
                </button>
              ) : (
                <button
                  onClick={() => handleJoin(group.id)}
                  className="primary-btn"
                >
                  Join Group
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
