export function StatCard({ title, value, subtitle, subtitleIcon, color = 'green' }) {
  // Increased opacity to 0.20 for vivid card backgrounds and higher border opacity (0.45)
  const colorMap = {
    green: {
      bg: 'rgba(0, 214, 126, 0.20)',
      border: 'rgba(0, 214, 126, 0.45)',
      text: '#059669'
    },
    yellow: {
      bg: 'rgba(234, 179, 8, 0.20)',
      border: 'rgba(234, 179, 8, 0.45)',
      text: '#B45309'
    },
    red: {
      bg: 'rgba(239, 68, 68, 0.20)',
      border: 'rgba(239, 68, 68, 0.45)',
      text: '#DC2626'
    },
    orange: {
      bg: 'rgba(249, 115, 22, 0.20)',
      border: 'rgba(249, 115, 22, 0.45)',
      text: '#EA580C'
    }
  };
  const c = colorMap[color] || colorMap.green;

  return (
    <div
      className='rounded-xl p-5 flex flex-col gap-2 transition-all hover:scale-105 shadow-xs'
      style={{ backgroundColor: c.bg, border: `1px solid ${c.border}` }}
    >
      <span className='text-sm font-semibold' style={{ color: c.text }}>
        {title}
      </span>
      {/* Changed font color from text-white to bold black */}
      <span className='text-3xl font-extrabold text-black dark:text-white tabular-nums'>
        {value}
      </span>
      <div className='flex items-center gap-1.5 text-xs font-medium' style={{ color: c.text }}>
        {subtitleIcon}
        <span>{subtitle}</span>
      </div>
    </div>
  );
}
