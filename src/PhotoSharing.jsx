
import React, { useEffect, useState } from 'react';
import { getPosts, uploadPhoto, deletePost } from './photoService.js';
import { supabase } from './supabase.js';

export default function PhotoSharing() {
  const [posts, setPosts] = useState([]);
  const [file, setFile] = useState(null);
  const [caption, setCaption] = useState('');
  const [userId, setUserId] = useState('');
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState('');

  async function loadPosts() {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) setUserId(user.id);

      const result = await getPosts();
      setPosts(result);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPosts();
  }, []);

  async function handleUpload(event) {
    event.preventDefault();

    if (!file) {
      setMessage('Please select a photo.');
      return;
    }

    setUploading(true);
    setMessage('');

    try {
      await uploadPhoto(file, caption);
      setFile(null);
      setCaption('');
      event.target.reset();
      setMessage('Photo shared successfully!');
      await loadPosts();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(post) {
    if (!window.confirm('Delete this photo?')) return;

    try {
      await deletePost(post);
      setMessage('Photo deleted.');
      await loadPosts();
    } catch (error) {
      setMessage(error.message);
    }
  }

  if (loading) return <p>Loading photos...</p>;

  return (
    <div className="photo-sharing">
      <h1>Photo Sharing 📸</h1>
      <p>Share moments with your student community.</p>

      {message && <p>{message}</p>}

      <form onSubmit={handleUpload} className="welcome-card">
        <h2>Share a Photo</h2>

        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={event => setFile(event.target.files[0])}
        />

        <textarea
          placeholder="Write a caption..."
          value={caption}
          onChange={event => setCaption(event.target.value)}
          maxLength={500}
        />

        <button type="submit" disabled={uploading}>
          {uploading ? 'Uploading...' : 'Share Photo'}
        </button>
      </form>

      <h2>Community Photos</h2>

      <div className="stats">
        {posts.map(post => (
          <div className="stat-card" key={post.id}>
            <p><strong>Shared by:</strong> {post.authorName}</p>
            <img
              src={post.signedUrl}
              alt="Student shared photo"
              style={{
                width: '100%',
                maxHeight: '350px',
                objectFit: 'cover',
                borderRadius: '12px'
              }}
            />

            <p>{post.caption}</p>

            {post.user_id === userId && (
              <button onClick={() => handleDelete(post)}>
                Delete Photo
              </button>
            )}
          </div>
        ))}
      </div>

      {posts.length === 0 && (
        <p>No photos shared yet. Be the first to share!</p>
      )}
    </div>
  );
}
