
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

  async function loadClasses() {
    try {
      const data = await getTimetable();
      setClasses(data);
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
    setForm({
      ...form,
      [event.target.name]: event.target.value
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setMessage('');

    try {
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

      setForm(emptyForm);
      setEditingId(null);
      await loadClasses();
    } catch (error) {
      setMessage(error.message);
    }
  }

  function startEdit(item) {
    setEditingId(item.id);
    setForm({
      course_name: item.course_name,
      course_code: item.course_code || '',
      day_of_week: String(item.day_of_week),
      start_time: item.start_time.slice(0, 5),
      end_time: item.end_time.slice(0, 5),
      classroom: item.classroom || '',
      lecturer: item.lecturer || '',
      notes: item.notes || ''
    });
  }

  async function handleDelete(id) {
    if (!window.confirm('Delete this class?')) return;

    try {
      await deleteClass(id);
      setMessage('Class deleted.');
      await loadClasses();
    } catch (error) {
      setMessage(error.message);
    }
  }

  if (loading) return <p>Loading timetable...</p>;

  return (
    <div className="welcome-card">
      <h1>My Timetable 📅</h1>
      <p>Organize your weekly university classes.</p>

      {message && <p>{message}</p>}

      <form onSubmit={handleSubmit}>
        <h2>{editingId ? 'Edit Class' : 'Add New Class'}</h2>

        <input
          name="course_name"
          placeholder="Course name"
          value={form.course_name}
          onChange={handleChange}
          required
        />

        <input
          name="course_code"
          placeholder="Course code"
          value={form.course_code}
          onChange={handleChange}
        />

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

        <label>Start time</label>
        <input
          type="time"
          name="start_time"
          value={form.start_time}
          onChange={handleChange}
          required
        />

        <label>End time</label>
        <input
          type="time"
          name="end_time"
          value={form.end_time}
          onChange={handleChange}
          required
        />

        <input
          name="classroom"
          placeholder="Classroom"
          value={form.classroom}
          onChange={handleChange}
        />

        <input
          name="lecturer"
          placeholder="Lecturer"
          value={form.lecturer}
          onChange={handleChange}
        />

        <textarea
          name="notes"
          placeholder="Notes"
          value={form.notes}
          onChange={handleChange}
        />

        <button type="submit">
          {editingId ? 'Update Class' : 'Add Class'}
        </button>

        {editingId && (
          <button
            type="button"
            onClick={() => {
              setEditingId(null);
              setForm(emptyForm);
            }}
          >
            Cancel
          </button>
        )}
      </form>

      <h2>Weekly Schedule</h2>

      {days.map((day, index) => {
        const dayClasses = classes.filter(
          item => item.day_of_week === index + 1
        );

        return (
          <div key={day}>
            <h3>{day}</h3>

            {dayClasses.length === 0 && (
              <p>No classes scheduled.</p>
            )}

            {dayClasses.map(item => (
              <div className="stat-card" key={item.id}>
                <h3>{item.course_name}</h3>
                <p>Code: {item.course_code || 'N/A'}</p>
                <p>
                  {item.start_time.slice(0, 5)} - 
                  {item.end_time.slice(0, 5)}
                </p>
                <p>Room: {item.classroom || 'N/A'}</p>
                <p>Lecturer: {item.lecturer || 'N/A'}</p>
                <p>{item.notes}</p>

                <button onClick={() => startEdit(item)}>
                  Edit
                </button>

                <button onClick={() => handleDelete(item.id)}>
                  Delete
                </button>
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}
