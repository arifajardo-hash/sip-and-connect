/** Round history as a row of holes. Pass punchNew to stamp the latest punch in. */
export function PunchCard({ total = 8, done, punchNew = false }: { total?: number; done: number; punchNew?: boolean }) {
  return (
    <div className="punches" role="img" aria-label={`${done} of ${total} coffees`}>
      {Array.from({ length: total }, (_, i) => {
        const isDone = i < done;
        const isNew = punchNew && i === done - 1;
        return <span key={i} className={`punch${isDone ? " done" : ""}${isNew ? " new" : ""}`} />;
      })}
    </div>
  );
}
