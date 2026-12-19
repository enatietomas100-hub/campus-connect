
import React, { useEffect, useState } from 'react';
import {
  getNotes,
  addNote,
  updateNote,
  deleteNote,
  togglePin,
  uploadNoteImage,
  removeNoteImage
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
  const [selectedImage, setSelectedImage] = useState(null);
  const [currentImage, setCurrentImage] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadNotes();
  }, []);

  useEffect(() => {
    if (!selectedImage) {
      setPreviewUrl('');
      return;
    }

    const url = URL.createObjectURL(selectedImage);
    setPreviewUrl(url);

    return () => URL.revokeObjectURL(url);
  }, [selectedImage]);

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

  function handleChange(event) {
    setForm({
      ...form,
      [event.target.name]: event.target.value
    });
  }

  function handleImageChange(event) {
    const file = event.target.files?.[0];

    if (!file) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setMessage('Choose a JPG, PNG or WebP image.');
      event.target.value = '';
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setMessage('Image must be 5 MB or smaller.');
      event.target.value = '';
      return;
    }

    setSelectedImage(file);
    setMessage('');
  }

  function resetForm() {
    setForm(emptyNote);
    setEditingId(null);
    setSelectedImage(null);
    setCurrentImage(null);
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (saving) return;

    setSaving(true);
    setMessage('');

    try {
      let savedNote;

      if (editingId) {
        savedNote = await updateNote(editingId, form);
      } else {
        savedNote = await addNote(form);
      }

      if (selectedImage) {
        await uploadNoteImage(savedNote.id, selectedImage);
      }

      setMessage(editingId ? 'Note updated successfully!' : 'Note saved successfully!');
      resetForm();
      await loadNotes();
    } catch (error) {
      setMessage(error.message || 'Could not save note.');
      await loadNotes();
    } finally {
      setSaving(false);
    }
  }

  function editNote(note) {
    setEditingId(note.id);

    setForm({
      title: note.title,
      subject: note.subject || '',
      content: note.content
    });

    setCurrentImage(note.imageUrl || null);
    setSelectedImage(null);

    window.scrollTo({
      top: 0,
      behavior: 'smooth'
    });
  }

  async function handleRemoveImage() {
    if (!editingId || !currentImage) return;

    if (!window.confirm('Remove this note image?')) return;

    try {
      await removeNoteImage(editingId);
      setCurrentImage(null);
      setMessage('Image removed.');
      await loadNotes();
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function removeNote(id) {
    if (!window.confirm('Delete this note and its attached image?')) return;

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

  if (loading) {
    return <div className="notes-page">Loading your notes...</div>;
  }

  return (
    <div className="notes-page">

      <div className="notes-header">
        <div>
          <h1>My Notes 📝</h1>
          <p>Organize your study materials in one place.</p>
        </div>

        <div className="notes-total">
          <strong>{notes.length}</strong>
          <span>Saved Notes</span>
        </div>
      </div>

      {message && (
        <div className="notes-notice">
          {message}
        </div>
      )}

      <section className="notes-editor">

        <h2>{editingId ? 'Edit Your Note' : 'Create New Note'}</h2>

        <form className="notes-form" onSubmit={handleSubmit}>

          <div className="notes-form-grid">

            <div className="notes-field">
              <label>Note Title</label>
              <input
                name="title"
                placeholder="Enter note title"
                value={form.title}
                onChange={handleChange}
                required
              />
            </div>

            <div className="notes-field">
              <label>Subject or Course</label>
              <input
                name="subject"
                placeholder="e.g. Signals and Systems"
                value={form.subject}
                onChange={handleChange}
              />
            </div>

          </div>

          <div className="notes-field">
            <label>Note Content</label>
            <textarea
              name="content"
              placeholder="Write your study notes here..."
              value={form.content}
              onChange={handleChange}
              rows={10}
              required
            />
          </div>

          <div className="notes-field">
            <label>Attach Study Image</label>

            <input
              className="notes-image-input"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleImageChange}
            />

            <small>
              JPG, PNG or WebP. Maximum size: 5 MB.
            </small>
          </div>

          {(previewUrl || currentImage) && (
            <div className="notes-image-preview">

              <img
                src={previewUrl || currentImage}
                alt="Study note attachment preview"
              />

              {selectedImage ? (
                <button
                  type="button"
                  onClick={() => setSelectedImage(null)}
                >
                  Cancel New Image
                </button>
              ) : (
                editingId && (
                  <button
                    type="button"
                    onClick={handleRemoveImage}
                  >
                    Remove Image
                  </button>
                )
              )}

            </div>
          )}

          <div className="notes-form-actions">

            <button type="submit" disabled={saving}>
              {saving
                ? 'Saving...'
                : editingId
                  ? 'Update Note'
                  : 'Save Note'}
            </button>

            {editingId && (
              <button
                type="button"
                className="notes-cancel-button"
                onClick={resetForm}
              >
                Cancel
              </button>
            )}

          </div>

        </form>
      </section>

      <section className="notes-saved-section">

        <div className="notes-section-heading">
          <h2>Saved Notes</h2>
          <span>{notes.length} notes</span>
        </div>

        {notes.length === 0 ? (
          <div className="notes-empty">
            <div>📚</div>
            <h3>No notes saved yet</h3>
            <p>Create your first study note above.</p>
          </div>
        ) : (

          <div className="notes-grid">

            {notes.map(note => (

              <article className="notes-card" key={note.id}>

                {note.imageUrl && (
                  <img
                    className="notes-card-image"
                    src={note.imageUrl}
                    alt="Attached study material"
                  />
                )}

                <div className="notes-card-content">

                  <div className="notes-card-heading">

                    <h3>
                      {note.is_pinned ? '📌 ' : ''}
                      {note.title}
                    </h3>

                  </div>

                  <span className="notes-subject">
                    {note.subject || 'General'}
                  </span>

                  <p className="notes-card-text">
                    {note.content}
                  </p>

                  <div className="notes-card-actions">

                    <button onClick={() => pinNote(note)}>
                      {note.is_pinned ? 'Unpin' : '📌 Pin'}
                    </button>

                    <button onClick={() => editNote(note)}>
                      ✏️ Edit
                    </button>

                    <button
                      className="notes-delete-button"
                      onClick={() => removeNote(note.id)}
                    >
                      Delete
                    </button>

                  </div>

                </div>
              </article>

            ))}

          </div>
        )}

      </section>

    </div>
  );
}
