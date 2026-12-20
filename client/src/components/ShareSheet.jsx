import { useEffect, useState } from 'react';
import { drawSplitImage } from '../shareImage';

const LIVE = import.meta.env.VITE_LIVE === '1';

// Shows the split as a picture and offers the ways to get it into WhatsApp.
// The WhatsApp button sends the totals as text; the picture is copied or
// saved, then pasted or attached in the chat.
export default function ShareSheet({ data, text, onClose }) {
  const [blob, setBlob] = useState(null);
  const [url, setUrl] = useState('');
  const [note, setNote] = useState('');
  const name = `SplitFair ${(data.bill.restaurant || 'bill').replace(/[^\w ]+/g, '').trim()}.png`;

  useEffect(() => {
    let u = '';
    drawSplitImage(data).then((b) => {
      setBlob(b); u = URL.createObjectURL(b); setUrl(u);
    });
    return () => u && URL.revokeObjectURL(u);
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  async function save() {
    if (LIVE) {
      const dl = await window.claude?.use?.('downloads').catch(() => null);
      if (!dl) { setNote('Saving is not available in this view. Use Copy picture instead.'); return; }
      try { await dl.save({ filename: name, data: blob }); setNote('Saved. In WhatsApp, tap the + or clip icon and choose the picture.'); } catch (e) {
        if (e?.code !== 'declined') setNote('The picture could not be saved. Use Copy picture instead.');
      }
      return;
    }
    const a = document.createElement('a'); a.href = url; a.download = name; a.click();
    setNote('Saved. In WhatsApp, tap the + or clip icon and choose the picture.');
  }
  async function copy() {
    try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); setNote('Picture copied. Paste it into the WhatsApp chat.'); } catch {
      setNote('Copying pictures is not allowed here. Save the picture instead.');
    }
  }

  return (
    <div className="modal" role="dialog" aria-label="Share the split">
      <div className="box sharebox">
        <h2>Share the split</h2>
        <div className="sharepic">{url ? <img src={url} alt="Picture of the split with each person's items and total" /> : <span className="muted">Making the picture</span>}</div>
        {note && <div className="banner info" style={{ marginTop: 12 }}>{note}</div>}
        <div className="sharebtns">
          <a className={`btn ${blob ? '' : 'off'}`} href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">Share to WhatsApp</a>
          <button className="btn ghost" onClick={copy} disabled={!blob}>Copy picture</button>
          <button className="btn ghost" onClick={save} disabled={!blob}>Save picture</button>
        </div>
        <p className="muted small" style={{ margin: '12px 2px 0' }}>Share to WhatsApp sends each person's total as text. To send the picture, copy it and paste it into the chat.</p>
        <div className="sharefoot" style={{ justifyContent: 'flex-end' }}>
          <button className="linkbtn" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
