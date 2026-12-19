
import React, { useEffect, useState } from 'react';
import {
  getTimetable,
  addClass,
  updateClass,
  deleteClass
} from './timetableService.js';

const days = [
  'Monday', 'Tuesday', 'Wednesday',
  'Thursday', 'Friday', 'Saturday', 'Sunday'
];

const emptyForm = {
  course_name: '',
  course_code: '',
  day_of_week: '1',
  start_time: '',
  end_time: '',
  classroom: '',
  lecturer: '',
  notes: ''
};

export default function Timetable() {
  const [classes, setClasses] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);

  async function loadClasses() {
    try {
      const data = await getTimetable();
      setClasses(data || []);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadClasses();
  }, []);

  function handleChange(event) {
    setForm(previous => ({
      ...previous,
      [event.target.name]: event.target.value
    }));
  }

  function resetForm() {
    setForm(emptyForm);
    setEditingId(null);
    setShowForm(false);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setMessage('');

    if (form.end_time <= form.start_time) {
      setMessage('End time must be later than start time.');
      return;
    }

    try {
      setSaving(true);

      const classData = {
        ...form,
        day_of_week: Number(form.day_of_week)
      };

      if (editingId) {
        await updateClass(editingId, classData);
        setMessage('Class updated successfully!');
      } else {
        await addClass(classData);
        setMessage('Class added successfully!');
      }

      resetForm();
      await loadClasses();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setSaving(false);
    }
  }

  function startEdit(item) {
    setEditingId(item.id);

    setForm({
      course_name: item.course_name || '',
      course_code: item.course_code || '',
      day_of_week: String(item.day_of_week),
      start_time: item.start_time?.slice(0, 5) || '',
      end_time: item.end_time?.slice(0, 5) || '',
      classroom: item.classroom || '',
      lecturer: item.lecturer || '',
      notes: item.notes || ''
    });

    setShowForm(true);
    setMessage('');

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleDelete(id) {
    if (!window.confirm('Are you sure you want to delete this class?')) {
      return;
    }

    try {
      setMessage('');
      await deleteClass(id);
      setMessage('Class deleted successfully.');
      await loadClasses();
    } catch (error) {
      setMessage(error.message);
    }
  }

  const totalHours = classes.reduce((total, item) => {
    const [startHour, startMinute] = item.start_time.split(':').map(Number);
    const [endHour, endMinute] = item.end_time.split(':').map(Number);

    const duration =
      (endHour * 60 + endMinute - startHour * 60 - startMinute) / 60;

    return total + Math.max(0, duration);
  }, 0);

  if (loading) {
    return <div className="timetable-page">Loading your timetable...</div>;
  }

  return (
    <div className="timetable-page">

      <header className="timetable-header">
        <div>
          <h1>My Timetable 📅</h1>
          <p>Organize your weekly university classes.</p>
        </div>

        <button
          className="timetable-add-button"
          onClick={() => {
            resetForm();
            setShowForm(true);
            setMessage('');
          }}
        >
          + Add New Class
        </button>
      </header>

      {message && (
        <div className="timetable-message" role="status">
          {message}
        </div>
      )}

      <section className="timetable-stats">
        <div className="timetable-stat-card">
          <span>Total Courses</span>
          <strong>{classes.length}</strong>
        </div>

        <div className="timetable-stat-card">
          <span>Weekly Class Hours</span>
          <strong>{totalHours.toFixed(1)}</strong>
        </div>

        <div className="timetable-stat-card">
          <span>Scheduled Days</span>
          <strong>
            {new Set(classes.map(item => item.day_of_week)).size}
          </strong>
        </div>
      </section>

      {showForm && (
        <section className="timetable-form-card">

          <div className="timetable-form-heading">
            <div>
              <h2>{editingId ? 'Edit Class' : 'Add New Class'}</h2>
              <p>Enter your course schedule information.</p>
            </div>
          </div>

          <form className="timetable-form" onSubmit={handleSubmit}>

            <div className="timetable-form-grid">

              <div className="timetable-field">
                <label>Course Name *</label>
                <input
                  name="course_name"
                  placeholder="e.g. Digital Logic Design"
                  value={form.course_name}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="timetable-field">
                <label>Course Code</label>
                <input
                  name="course_code"
                  placeholder="e.g. CENG 203"
                  value={form.course_code}
                  onChange={handleChange}
                />
              </div>

              <div className="timetable-field">
                <label>Day *</label>
                <select
                  name="day_of_week"
                  value={form.day_of_week}
                  onChange={handleChange}
                >
                  {days.map((day, index) => (
                    <option key={day} value={index + 1}>
                      {day}
                    </option>
                  ))}
                </select>
              </div>

              <div className="timetable-field">
                <label>Classroom</label>
                <input
                  name="classroom"
                  placeholder="e.g. Room 204"
                  value={form.classroom}
                  onChange={handleChange}
                />
              </div>

              <div className="timetable-field">
                <label>Start Time *</label>
                <input
                  type="time"
                  name="start_time"
                  value={form.start_time}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="timetable-field">
                <label>End Time *</label>
                <input
                  type="time"
                  name="end_time"
                  value={form.end_time}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="timetable-field">
                <label>Lecturer</label>
                <input
                  name="lecturer"
                  placeholder="Lecturer name"
                  value={form.lecturer}
                  onChange={handleChange}
                />
              </div>

              <div className="timetable-field timetable-notes-field">
                <label>Additional Notes</label>
                <textarea
                  name="notes"
                  placeholder="Add any useful information..."
                  value={form.notes}
                  onChange={handleChange}
                  rows={3}
                />
              </div>

            </div>

            <div className="timetable-form-actions">
              <button type="submit" disabled={saving}>
                {saving
                  ? 'Saving...'
                  : editingId
                    ? 'Save Changes'
                    : 'Add Class'}
              </button>

              <button
                type="button"
                className="timetable-cancel-button"
                onClick={resetForm}
              >
                Cancel
              </button>
            </div>

          </form>
        </section>
      )}

      <section className="timetable-schedule">

        <div className="timetable-section-heading">
          <div>
            <h2>Weekly Schedule</h2>
            <p>Your classes organized by day.</p>
          </div>
        </div>

        <div className="timetable-days">

          {days.map((day, index) => {
            const dayClasses = classes
              .filter(item => item.day_of_week === index + 1)
              .sort((a, b) =>
                a.start_time.localeCompare(b.start_time)
              );

            return (
              <div className="timetable-day" key={day}>

                <div className="timetable-day-heading">
                  <h3>{day}</h3>
                  <span>
                    {dayClasses.length} {dayClasses.length === 1
                      ? 'class'
                      : 'classes'}
                  </span>
                </div>

                {dayClasses.length === 0 ? (
                  <div className="timetable-no-classes">
                    No classes scheduled.
                  </div>
                ) : (
                  <div className="timetable-class-list">

                    {dayClasses.map(item => (
                      <article
                        className="timetable-class-card"
                        key={item.id}
                      >

                        <div className="timetable-class-time">
                          <strong>{item.start_time.slice(0, 5)}</strong>
                          <span>to</span>
                          <strong>{item.end_time.slice(0, 5)}</strong>
                        </div>

                        <div className="timetable-class-details">
                          <h4>{item.course_name}</h4>

                          {item.course_code && (
                            <span className="timetable-course-code">
                              {item.course_code}
                            </span>
                          )}

                          <div className="timetable-class-meta">
                            {item.classroom && (
                              <span>📍 {item.classroom}</span>
                            )}

                            {item.lecturer && (
                              <span>👨‍🏫 {item.lecturer}</span>
                            )}
                          </div>

                          {item.notes && (
                            <p className="timetable-class-notes">
                              {item.notes}
                            </p>
                          )}
                        </div>

                        <div className="timetable-class-actions">
                          <button
                            className="timetable-edit-button"
                            onClick={() => startEdit(item)}
                          >
                            Edit
                          </button>

                          <button
                            className="timetable-delete-button"
                            onClick={() => handleDelete(item.id)}
                          >
                            Delete
                          </button>
                        </div>

                      </article>
                    ))}

                  </div>
                )}

              </div>
            );
          })}

        </div>
      </section>
    </div>
  );
}
