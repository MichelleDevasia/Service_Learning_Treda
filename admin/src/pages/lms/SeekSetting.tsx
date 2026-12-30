export default function SeekSetting({ value, onChange }: {
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2 py-1 text-xs font-medium text-slate-200 cursor-pointer">
      <input type="checkbox" className="h-4 w-4 accent-amber-400"
        checked={value} onChange={e => onChange(e.target.checked)} />
      Allow students to skip ahead
    </label>
  );
}
