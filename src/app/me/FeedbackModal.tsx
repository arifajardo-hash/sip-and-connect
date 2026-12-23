"use client";
import { useRef } from "react";
import { Button } from "@/components/Button";
import { FeedbackForm } from "./FeedbackForm";
import { ui } from "@/lib/copy";

/** Feedback without leaving your page. Uses the native <dialog>: focus stays inside, Escape closes it. */
export function FeedbackModal() {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <Button variant="secondary" onClick={() => ref.current?.showModal()}>{ui.hub.idea}</Button>
      <dialog
        ref={ref} className="modal" aria-labelledby="fb-title"
        onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}
      >
        <div className="stack">
          <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <h2 id="fb-title">{ui.feedbackPage.title}</h2>
            <Button variant="secondary" onClick={() => ref.current?.close()} aria-label="Close">Close</Button>
          </div>
          <p className="muted">{ui.feedbackPage.body}</p>
          <FeedbackForm />
        </div>
      </dialog>
    </>
  );
}
