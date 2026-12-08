
import React, { useEffect, useState } from 'react';
import {
  getNotes,
  addNote,
  updateNote,
  deleteNote,
  togglePin
} from './notesService.js';

const emptyNote = {
  title: '',
  subject: '',
  content: ''
};

export default function Notes() {
  const [notes, setNotes] = useState([]);
  const [form, setForm] = useState(emptyNote);
  const [editingId, setEditingId] = useState(null);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);

  async function loadNotes() {
    try {
      const data = await getNotes();
      setNotes(data);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadNotes();
  }, []);

  function handleChange(event) {
    setForm({
      ...form,
      [event.target.name]: event.target.value
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();

    try {
      if (editingId) {
        await updateNote(editingId, form);
        setMessage('Note updated!');
      } else {
        await addNote(form);
        setMessage('Note saved!');
      }

      setForm(emptyNote);
      setEditingId(null);
      await loadNotes();
    } catch (error) {
      setMessage(error.message);
    }
  }

  function editNote(note) {
    setEditingId(note.id);
    setForm({
      title: note.title,
      subject: note.subject || '',
      content: note.content
    });
  }

  async function removeNote(id) {
    if (!window.confirm('Delete this note?')) return;

    try {
      await deleteNote(id);
      setMessage('Note deleted.');
      await loadNotes();
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function pinNote(note) {
    try {
      await togglePin(note.id, note.is_pinned);
      await loadNotes();
    } catch (error) {
      setMessage(error.message);
    }
  }

  if (loading) return <p>Loading notes...</p>;

  return (
    <div className="welcome-card">
      <h1>My Notes 📝</h1>
      <p>Save and organize your study notes.</p>

      {message && <p>{message}</p>}

      <form onSubmit={handleSubmit}>
        <h2>{editingId ? 'Edit Note' : 'Create New Note'}</h2>

        <input
          name="title"
          placeholder="Note title"
          value={form.title}
          onChange={handleChange}
          required
        />

        <input
          name="subject"
          placeholder="Subject or course"
          value={form.subject}
          onChange={handleChange}
        />

        <textarea
          name="content"
          placeholder="Write your notes here..."
          value={form.content}
          onChange={handleChange}
          rows="8"
          required
        />

        <button type="submit">
          {editingId ? 'Update Note' : 'Save Note'}
        </button>

        {editingId && (
          <button
            type="button"
            onClick={() => {
              setEditingId(null);
              setForm(emptyNote);
            }}
          >
            Cancel
          </button>
        )}
      </form>

      <h2>Saved Notes ({notes.length})</h2>

      {notes.map(note => (
        <div className="stat-card" key={note.id}>
          <h3>
            {note.is_pinned ? '📌 ' : ''}
            {note.title}
          </h3>

          <p>Subject: {note.subject || 'General'}</p>
          <p>{note.content}</p>

          <button onClick={() => pinNote(note)}>
            {note.is_pinned ? 'Unpin' : 'Pin'}
          </button>

          <button onClick={() => editNote(note)}>
            Edit
          </button>

          <button onClick={() => removeNote(note.id)}>
            Delete
          </button>
        </div>
      ))}

      {notes.length === 0 && <p>No notes saved yet.</p>}
    </div>
  );
}
