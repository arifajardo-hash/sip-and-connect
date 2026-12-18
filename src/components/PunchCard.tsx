/** Round history as a row of holes; each completed coffee is punched. */
export function PunchCard({ total = 8, done }: { total?: number; done: number }) {
  return (
    <div className="punches" role="img" aria-label={`${done} of ${total} coffees`}>
      {Array.from({ length: total }, (_, i) => <span key={i} className={`punch${i < done ? " done" : ""}`} />)}
    </div>
  );
}
