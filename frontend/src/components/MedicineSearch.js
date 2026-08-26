import { useState } from "react";

export default function MedicineSearch({ value, medicines = [], onPick }) {
  const [query, setQuery] = useState(value || "");
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);

  const filtered = query.trim()
    ? medicines.filter(
        (m) =>
          m.name.toLowerCase().includes(query.toLowerCase()) ||
          m.generic_name?.toLowerCase().includes(query.toLowerCase())
      ).slice(0, 8)
    : [];

  const handlePick = (m) => {
    setQuery(m.name);
    setOpen(false);
    onPick(m);
  };

  const handleKeyDown = (e) => {
    if (!open || !filtered.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHi((prev) => (prev + 1) % filtered.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHi((prev) => (prev - 1 + filtered.length) % filtered.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (filtered[hi]) handlePick(filtered[hi]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div className="relative">
      <input
        type="text"
        className="w-full border rounded-lg px-2 py-1.5 text-sm"
        placeholder="Type medicine / generic name..."
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          setHi(0);
          onPick({ name: e.target.value });
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 200)}
        onKeyDown={handleKeyDown}
      />
      {open && filtered.length > 0 && (
        <div className="absolute left-0 right-0 top-full mt-1 bg-white border rounded-lg shadow-lg z-50 max-h-48 overflow-y-auto">
          {filtered.map((m, i) => {
            const low = m.stock <= m.reorder_level;
            return (
              <button
                key={m.id}
                type="button"
                className={`w-full text-left px-3 py-2 text-sm flex items-center justify-between ${
                  hi === i ? "bg-blue-50" : "hover:bg-slate-50"
                }`}
                onMouseDown={() => handlePick(m)}
              >
                <div>
                  <div className="font-medium text-slate-800">{m.name}</div>
                  <div className="text-xs text-slate-400">{m.generic_name}</div>
                </div>
                <div className={`text-[10px] ${low ? "text-blue-700 font-semibold" : "text-emerald-700"}`}>
                  Stock: {m.stock}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
