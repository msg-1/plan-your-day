/** The way back to the day from any activity: its own button, apart from the search panel, with how many things are planned. */
export function BackToDay({ count, onHome }: { count: number; onHome(): void }) {
  return <button type="button" className="back-day" onClick={onHome}>
    <span aria-hidden="true">‹</span>My day{count > 0 && <b>{count}</b>}
  </button>;
}
