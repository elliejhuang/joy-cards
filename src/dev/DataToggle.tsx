// Dev-only (break-ui): flips between demo and worst-case data. Plain on purpose — it is
// chrome, not part of the design under test. Reloads, so the choice lives in the URL.
export function DataToggle({ worst }: { worst: boolean }) {
  const seg = (on: boolean) => ({
    padding: '4px 12px',
    borderRadius: 999,
    background: on ? '#fff' : 'transparent',
    color: '#222',
    textDecoration: 'none',
    font: '12px system-ui, sans-serif',
  })
  return (
    <div
      style={{
        position: 'fixed',
        bottom: 8,
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 99999,
        display: 'flex',
        gap: 2,
        padding: 2,
        borderRadius: 999,
        background: '#c8c8c8',
      }}
    >
      <a href="?data=demo" style={seg(!worst)}>
        Demo data
      </a>
      <a href="?data=worst" style={seg(worst)}>
        Worst case
      </a>
    </div>
  )
}
