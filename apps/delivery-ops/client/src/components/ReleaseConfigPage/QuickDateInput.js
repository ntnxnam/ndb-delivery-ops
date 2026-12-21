import React, { useState } from 'react';

function QuickDateInput({ onCommit }) {
  const [open, setOpen] = useState(false);
  const inputRef = React.useRef(null);

  function handleOpen() {
    setOpen(true);
    setTimeout(() => inputRef.current?.showPicker?.(), 50);
  }

  function handleChange(e) {
    if (e.target.value) {
      onCommit(e.target.value);
      setOpen(false);
    }
  }

  if (open) {
    return (
      <input
        ref={inputRef}
        type="date"
        className="quick-date-input"
        autoFocus
        onChange={handleChange}
        onBlur={() => setOpen(false)}
      />
    );
  }

  return (
    <button className="quick-date-btn" onClick={handleOpen} title="Add date">
      +
    </button>
  );
}

export default QuickDateInput;
