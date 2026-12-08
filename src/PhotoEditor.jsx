
import React, { useState } from 'react';

export default function PhotoEditor() {
  const [image, setImage] = useState(null);
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturation, setSaturation] = useState(100);
  const [rotation, setRotation] = useState(0);

  function selectImage(event) {
    const file = event.target.files[0];

    if (!file) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      alert('Choose a JPG, PNG or WebP image.');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      alert('Image must be 5 MB or smaller.');
      return;
    }

    setImage(URL.createObjectURL(file));
  }

  function resetEditor() {
    setBrightness(100);
    setContrast(100);
    setSaturation(100);
    setRotation(0);
  }

  function downloadImage() {
    if (!image) return;

    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const rotated = rotation % 180 !== 0;

      canvas.width = rotated ? img.height : img.width;
      canvas.height = rotated ? img.width : img.height;

      const ctx = canvas.getContext('2d');

      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((rotation * Math.PI) / 180);

      ctx.filter =
        `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`;

      ctx.drawImage(
        img,
        -img.width / 2,
        -img.height / 2
      );

      const link = document.createElement('a');
      link.download = 'campusconnect-edited-photo.png';
      link.href = canvas.toDataURL('image/png');
      link.click();
    };

    img.src = image;
  }

  return (
    <div className="welcome-card">
      <h1>Photo Editor 🎨</h1>
      <p>Edit your photos with simple tools.</p>

      <input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={selectImage}
      />

      {image && (
        <>
          <div style={{ marginTop: '20px', textAlign: 'center' }}>
            <img
              src={image}
              alt="Photo preview"
              style={{
                maxWidth: '100%',
                maxHeight: '400px',
                objectFit: 'contain',
                filter: `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`,
                transform: `rotate(${rotation}deg)`
              }}
            />
          </div>

          <p>Brightness: {brightness}%</p>
          <input
            type="range"
            min="0"
            max="200"
            value={brightness}
            onChange={e => setBrightness(Number(e.target.value))}
          />

          <p>Contrast: {contrast}%</p>
          <input
            type="range"
            min="0"
            max="200"
            value={contrast}
            onChange={e => setContrast(Number(e.target.value))}
          />

          <p>Saturation: {saturation}%</p>
          <input
            type="range"
            min="0"
            max="200"
            value={saturation}
            onChange={e => setSaturation(Number(e.target.value))}
          />

          <p>Rotation: {rotation}°</p>
          <button onClick={() => setRotation((rotation + 90) % 360)}>
            Rotate 90°
          </button>

          <button onClick={resetEditor}>
            Reset
          </button>

          <button onClick={downloadImage}>
            Download Edited Photo
          </button>
        </>
      )}
    </div>
  );
}
