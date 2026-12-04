import { useEffect } from 'react';

export default function Toast({ message, onDone, ms = 2500 }) {
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => onDone?.(), ms);
    return () => clearTimeout(t);
  }, [message, ms, onDone]);
  return message ? <div className="toast" role="status">{message}</div> : null;
}
